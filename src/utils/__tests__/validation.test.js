import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  createCheckoutSchema,
  normalizeIndonesianPhone,
  sanitizeText,
  validateProofImageFile,
  couponCodeSchema,
  cancelOrderSchema,
} from '@/utils/validation'
import {
  buildDynamicQrisPayload,
  computeEmvCrc16,
  convertStaticQrisToDynamic,
  DEFAULT_STATIC_QRIS,
  parseAndValidateQris,
} from '@/utils/qris'
import { useCartStore } from '@/stores/cart'
import { PRODUCTS } from '@/data/catalog'

describe('Sanitization & Indonesian Phone Normalization', () => {
  it('strips HTML tags and extra spaces', () => {
    expect(sanitizeText('  <script>alert(1)</script> Budi   Santoso  ')).toBe('alert(1) Budi Santoso')
  })

  it('normalizes valid Indonesian WhatsApp numbers', () => {
    expect(normalizeIndonesianPhone('0812-3456-7890')).toBe('6281234567890')
    expect(normalizeIndonesianPhone('+62 857 1122 3344')).toBe('6285711223344')
    expect(normalizeIndonesianPhone('628961234567')).toBe('628961234567')
  })

  it('rejects invalid phone numbers', () => {
    expect(normalizeIndonesianPhone('02112345')).toBeNull()
    expect(normalizeIndonesianPhone('0800123456')).toBeNull()
    expect(normalizeIndonesianPhone('abc')).toBeNull()
  })
})

describe('Checkout Zod Validation (QRIS & COD)', () => {
  const baseValidQris = {
    customerName: 'Siti Aminah',
    customerPhone: '081234567890',
    fulfillmentType: 'DELIVER_CLASS',
    roomOrLocation: 'XII Pemasaran 1',
    deliveryAddress: '',
    customerNotes: 'Es sedikit ya',
    paymentMethod: 'QRIS',
    codMode: 'EXACT',
    cashNominal: null,
    qrisRefCode: 'RRN123456',
    qrisProofDataUrl: null,
    qrisConfirmedPaid: true,
    humanVerified: true,
  }

  it('accepts valid QRIS checkout payload', () => {
    const schema = createCheckoutSchema(25000)
    const res = schema.safeParse(baseValidQris)
    expect(res.success).toBe(true)
  })

  it('rejects QRIS checkout without confirmation, proof, or RRN', () => {
    const schema = createCheckoutSchema(25000)
    const res = schema.safeParse({
      ...baseValidQris,
      qrisRefCode: '',
      qrisProofDataUrl: null,
      qrisConfirmedPaid: false,
    })
    expect(res.success).toBe(false)
    expect(res.error.issues.some((i) => i.path[0] === 'qrisConfirmedPaid')).toBe(true)
  })

  it('accepts valid COD checkout with custom cash nominal >= total', () => {
    const schema = createCheckoutSchema(18000)
    const res = schema.safeParse({
      ...baseValidQris,
      paymentMethod: 'COD',
      codMode: 'CUSTOM',
      cashNominal: 50000,
    })
    expect(res.success).toBe(true)
  })

  it('rejects COD checkout when cash nominal is less than total', () => {
    const schema = createCheckoutSchema(25000)
    const res = schema.safeParse({
      ...baseValidQris,
      paymentMethod: 'COD',
      codMode: 'CUSTOM',
      cashNominal: 20000,
    })
    expect(res.success).toBe(false)
    expect(res.error.issues.some((i) => i.path[0] === 'cashNominal')).toBe(true)
  })

  it('rejects courier delivery without detailed address', () => {
    const schema = createCheckoutSchema(30000)
    const res = schema.safeParse({
      ...baseValidQris,
      fulfillmentType: 'DELIVER_COURIER',
      deliveryAddress: 'Pekalongan',
    })
    expect(res.success).toBe(false)
    expect(res.error.issues.some((i) => i.path[0] === 'deliveryAddress')).toBe(true)
  })

  it('rejects checkout if human verification is false', () => {
    const schema = createCheckoutSchema(25000)
    const res = schema.safeParse({
      ...baseValidQris,
      humanVerified: false,
    })
    expect(res.success).toBe(false)
    expect(res.error.issues.some((i) => i.path[0] === 'humanVerified')).toBe(true)
  })

  it('validates proof image file type and size', () => {
    expect(validateProofImageFile({ type: 'image/png', size: 1024 }).valid).toBe(true)
    expect(validateProofImageFile({ type: 'application/pdf', size: 1024 }).valid).toBe(false)
    expect(validateProofImageFile({ type: 'image/jpeg', size: 3 * 1024 * 1024 }).valid).toBe(false)
  })

  it('validates coupon code and cancel order reason', () => {
    expect(couponCodeSchema.safeParse('sakpore10').success).toBe(true)
    expect(couponCodeSchema.safeParse('ab').success).toBe(false)
    expect(cancelOrderSchema.safeParse({ reason: 'Salah pesan produk' }).success).toBe(true)
    expect(cancelOrderSchema.safeParse({ reason: 'ok' }).success).toBe(false)
  })
})

describe('Dynamic EMVCo QRIS Generator & Static-to-Dynamic Converter', () => {
  it('computes standard CRC-16/CCITT-FALSE checksum correctly', () => {
    expect(computeEmvCrc16('123456789')).toBe('29B1')
  })

  it('parses and validates uploaded static QRIS (Zhar store / PEKALONGAN)', () => {
    const parsed = parseAndValidateQris(DEFAULT_STATIC_QRIS)
    expect(parsed.valid).toBe(true)
    expect(parsed.isDynamic).toBe(false)
    expect(parsed.merchantName).toBe('Zhar store')
    expect(parsed.merchantCity).toBe('PEKALONGAN')
    expect(parsed.nmid).toBe('ID1026637793641')
    expect(parsed.acquirer).toBe('ID.CO.SHOPEE.WWW')
  })

  it('converts static QRIS to dynamic QRIS with locked amount and valid CRC-16', () => {
    const dynamicQris = convertStaticQrisToDynamic(DEFAULT_STATIC_QRIS, { amount: 15500 })
    expect(dynamicQris).toContain('000201010212')
    expect(dynamicQris).toContain('ID.CO.SHOPEE.WWW')
    expect(dynamicQris).toContain('ID1026637793641')
    expect(dynamicQris).toContain('5405155005802ID')

    const recheck = parseAndValidateQris(dynamicQris)
    expect(recheck.valid).toBe(true)
    expect(recheck.isDynamic).toBe(true)

    // Tampered CRC must fail validation
    const tampered = dynamicQris.slice(0, -1) + (dynamicQris.endsWith('0') ? '1' : '0')
    expect(parseAndValidateQris(tampered).valid).toBe(false)
  })

  it('buildDynamicQrisPayload uses baseStaticQris and embeds dynamic amount tag 54', () => {
    const payload = buildDynamicQrisPayload({ amount: 24000, orderCode: 'SKP-20261204-ABCD' })
    expect(payload).toContain('540524000')
    expect(payload).toContain('Zhar store')
    const body = payload.slice(0, -4)
    const crc = payload.slice(-4)
    expect(computeEmvCrc16(body)).toBe(crc)
  })
})

describe('Cart Store & Coupon Rules', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('enforces stock limits and applies coupon discounts accurately', () => {
    const cart = useCartStore()
    const snack = PRODUCTS.find((p) => p.id === 107) // stock 35, flashSalePrice 12000
    expect(cart.addItem(snack, null, 2).ok).toBe(true)
    expect(cart.selectedSubtotal).toBe(24000)

    // Exceeds stock
    expect(cart.addItem(snack, null, 100).ok).toBe(false)

    // Coupon SAKPORE10 (10%, minOrder 15000)
    const couponRes = cart.applyCoupon('SAKPORE10')
    expect(couponRes.ok).toBe(true)
    expect(cart.discountAmount).toBe(2400)
    expect(cart.selectedTotalAfterDiscount).toBe(21600)
  })
})

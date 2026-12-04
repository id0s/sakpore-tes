import { z } from 'zod'
import { STORE_CONFIG } from '@/data/catalog'
import { parseAndValidateQris } from '@/utils/qris'

/**
 * Strip dangerous HTML/control characters and normalize whitespace.
 */
export function sanitizeText(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Normalize Indonesian mobile / WhatsApp number to 628xxxxxxxxxx format.
 * Returns null if clearly invalid.
 */
export function normalizeIndonesianPhone(raw) {
  if (typeof raw !== 'string') return null
  const stripped = raw.replace(/[\s().-]/g, '')
  if (!stripped) return null

  let normalized = stripped
  if (normalized.startsWith('+62')) {
    normalized = `62${normalized.slice(3)}`
  } else if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`
  } else if (normalized.startsWith('8')) {
    normalized = `62${normalized}`
  }

  // Must match Indonesian cellular prefix: 628[1-9] + 7..11 digits (total 11..15 chars)
  if (!/^628[1-9][0-9]{7,11}$/.test(normalized)) {
    return null
  }
  return normalized
}

/**
 * Format clean digit input into numeric value for Rupiah fields.
 */
export function parseRupiahInput(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0
  }
  const digits = String(raw || '').replace(/[^0-9]/g, '')
  if (!digits) return 0
  const parsed = Number(digits)
  return Number.isSafeInteger(parsed) ? parsed : 0
}

export const INDONESIAN_PHONE_REGEX = /^(?:\+62|62|0)8[1-9][0-9]{7,11}$/
export const NAME_REGEX = /^[a-zA-ZÀ-ÿ\s.'-]+$/

export const couponCodeSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(
    z
      .string()
      .min(3, 'Kode kupon minimal 3 karakter.')
      .max(24, 'Kode kupon maksimal 24 karakter.')
      .regex(/^[A-Z0-9_-]+$/, 'Kode kupon hanya boleh berisi huruf, angka, "-" atau "_".')
  )

export const cancelOrderSchema = z.object({
  reason: z
    .string()
    .transform(sanitizeText)
    .pipe(
      z
        .string()
        .min(5, 'Alasan pembatalan minimal 5 karakter.')
        .max(200, 'Alasan pembatalan maksimal 200 karakter.')
    ),
})

export const productVariantSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .transform(sanitizeText)
    .pipe(z.string().min(1, 'Nama varian wajib diisi.').max(50, 'Nama varian maks. 50 karakter.')),
  priceDelta: z.number().int().min(0, 'Selisih harga tidak boleh negatif.').max(10000000),
  stock: z.number().int().min(0, 'Stok varian minimal 0.').max(100000),
})

export const productAdminSchema = z
  .object({
    name: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(3, 'Nama produk minimal 3 karakter.').max(100, 'Nama produk maks. 100 karakter.')),
    sku: z
      .string()
      .transform((v) => sanitizeText(v).toUpperCase())
      .pipe(
        z
          .string()
          .min(3, 'SKU minimal 3 karakter.')
          .max(30, 'SKU maksimal 30 karakter.')
          .regex(/^[A-Z0-9-]+$/, 'SKU hanya boleh berisi huruf kapital, angka, dan tanda "-".')
      ),
    category: z.enum(['makanan', 'minuman', 'snack', 'batik-kriya', 'alat-tulis', 'sembako'], {
      errorMap: () => ({ message: 'Pilih kategori produk yang valid.' }),
    }),
    price: z
      .number({ invalid_type_error: 'Harga normal wajib berupa angka.' })
      .int('Harga harus bilangan bulat.')
      .min(500, 'Harga minimal Rp500.')
      .max(100000000, 'Harga maksimal Rp100.000.000.'),
    isFlashSale: z.boolean().default(false),
    flashSalePrice: z.number().int().nonnegative().nullable().optional().default(null),
    stock: z
      .number({ invalid_type_error: 'Stok wajib berupa angka.' })
      .int('Stok harus bilangan bulat.')
      .min(0, 'Stok tidak boleh negatif.')
      .max(100000, 'Stok maksimal 100.000.'),
    emoji: z.string().transform(sanitizeText).optional().default('🛍️'),
    imageUrl: z.string().nullable().optional().default(null),
    isFeatured: z.boolean().default(false),
    isPreorder: z.boolean().default(false),
    isMitra: z.boolean().default(false),
    partnerName: z.string().transform(sanitizeText).nullable().optional().default(null),
    description: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(10, 'Deskripsi produk minimal 10 karakter.').max(500, 'Deskripsi maksimal 500 karakter.')),
    variants: z.array(productVariantSchema).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (data.isFlashSale) {
      if (data.flashSalePrice === null || data.flashSalePrice === undefined || data.flashSalePrice < 500) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['flashSalePrice'],
          message: 'Harga Flash Sale wajib diisi (minimal Rp500).',
        })
      } else if (data.flashSalePrice >= data.price) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['flashSalePrice'],
          message: 'Harga Flash Sale harus lebih murah dari Harga Normal.',
        })
      }
    }
    if (data.isMitra && (!data.partnerName || data.partnerName.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['partnerName'],
        message: 'Nama Mitra / Kelompok Siswa wajib diisi (min. 3 karakter).',
      })
    }
  })

export const paymentSettingsSchema = z
  .object({
    qrisEnabled: z.boolean(),
    codEnabled: z.boolean(),
    qrisMode: z.enum(['DYNAMIC_EMV', 'STATIC_IMAGE']),
    baseStaticQris: z.string().transform((v) => String(v || '').trim()).optional().default(''),
    merchantName: z
      .string()
      .transform((v) => sanitizeText(v))
      .pipe(z.string().min(3, 'Nama merchant QRIS minimal 3 karakter.').max(25, 'Nama merchant QRIS maksimal 25 karakter.')),
    merchantCity: z
      .string()
      .transform((v) => sanitizeText(v).toUpperCase())
      .pipe(z.string().min(3, 'Kota merchant minimal 3 karakter.').max(15, 'Kota merchant maksimal 15 karakter.')),
    nmid: z
      .string()
      .transform((v) => sanitizeText(v).toUpperCase())
      .pipe(z.string().min(6, 'NMID minimal 6 karakter.').max(30, 'NMID maksimal 30 karakter.')),
    postalCode: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().regex(/^[0-9]{5}$/, 'Kode pos harus 5 digit angka.')),
    expiryMinutes: z.number().int().min(5, 'Batas bayar minimal 5 menit.').max(120, 'Batas bayar maksimal 120 menit.'),
    staticQrisImageUrl: z.string().nullable().optional().default(null),
    codMaxOrderTotal: z.number().int().min(10000, 'Batas maks. COD minimal Rp10.000.').max(10000000),
    codMaxCashNominal: z.number().int().min(10000, 'Batas uang tunai minimal Rp10.000.').max(20000000),
    courierFeePekalongan: z.number().int().min(0, 'Ongkir tidak boleh negatif.').max(200000),
    waAdmin: z
      .string()
      .transform((val) => String(val || '').replace(/[\s().-]/g, ''))
      .pipe(
        z.string().regex(INDONESIAN_PHONE_REGEX, 'Nomor WhatsApp Admin tidak valid (awalan 08xx / 628xx).')
      ),
  })
  .superRefine((data, ctx) => {
    if (!data.qrisEnabled && !data.codEnabled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['qrisEnabled'],
        message: 'Minimal satu metode pembayaran (QRIS atau COD) harus diaktifkan.',
      })
    }
    if (data.qrisEnabled && data.qrisMode === 'DYNAMIC_EMV' && data.baseStaticQris) {
      const qrisCheck = parseAndValidateQris(data.baseStaticQris)
      if (!qrisCheck.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['baseStaticQris'],
          message: qrisCheck.error || 'String QRIS Statis tidak valid.',
        })
      }
    }
    if (data.qrisEnabled && data.qrisMode === 'STATIC_IMAGE' && !data.staticQrisImageUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['staticQrisImageUrl'],
        message: 'Unggah gambar QRIS toko terlebih dahulu untuk mode QRIS Gambar Statis.',
      })
    }
    if (data.codMaxCashNominal < data.codMaxOrderTotal) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['codMaxCashNominal'],
        message: 'Batas nominal uang tunai tidak boleh lebih kecil dari batas maksimal transaksi COD.',
      })
    }
  })

export const couponAdminSchema = z
  .object({
    code: couponCodeSchema,
    type: z.enum(['percent', 'fixed']),
    value: z.number().int().min(1, 'Nilai diskon minimal 1.'),
    maxDiscount: z.number().int().min(500, 'Maksimal potongan minimal Rp500.').max(10000000),
    minOrder: z.number().int().min(0, 'Minimal belanja tidak boleh negatif.').max(10000000),
    label: z.string().transform(sanitizeText).pipe(z.string().min(5, 'Keterangan kupon minimal 5 karakter.').max(120)),
    active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'percent' && data.value > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'Diskon persentase maksimal 90%.',
      })
    }
    if (data.type === 'fixed' && data.value < 500) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'Diskon nominal minimal Rp500.',
      })
    }
  })

export const adminLoginSchema = z.object({
  username: z
    .string()
    .transform((v) => sanitizeText(v).toLowerCase())
    .pipe(
      z
        .string()
        .min(3, 'Username / email admin wajib diisi (min. 3 karakter).')
        .max(80, 'Username / email terlalu panjang.')
    ),
  password: z
    .string()
    .min(6, 'Password wajib diisi (minimal 6 karakter).')
    .max(100, 'Password terlalu panjang.'),
  humanVerified: z.boolean().refine((val) => val === true, {
    message: 'Selesaikan verifikasi keamanan terlebih dahulu.',
  }),
})

export const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Password saat ini wajib diisi.'),
    newPassword: z
      .string()
      .min(8, 'Password baru minimal 8 karakter.')
      .max(100, 'Password baru maksimal 100 karakter.')
      .regex(
        STRONG_PASSWORD_REGEX,
        'Password baru wajib mengandung minimal 1 huruf besar, 1 huruf kecil, dan 1 angka.'
      ),
    confirmPassword: z.string().min(1, 'Konfirmasi password wajib diisi.'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Konfirmasi password tidak cocok dengan password baru.',
      })
    }
    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['newPassword'],
        message: 'Password baru tidak boleh sama dengan password saat ini.',
      })
    }
  })

/**
 * Validate uploaded QRIS proof file (type, extension, and size <= 2 MB).
 */
export function validateProofImageFile(file) {
  if (!file) return { valid: true, error: null }
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
  const maxSizeBytes = 2 * 1024 * 1024 // 2 MB

  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'Format bukti transfer harus berupa JPG, PNG, atau WEBP.',
    }
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'File bukti transfer kosong atau rusak.',
    }
  }
  if (file.size > maxSizeBytes) {
    return {
      valid: false,
      error: 'Ukuran file bukti transfer maksimal 2 MB.',
    }
  }
  return { valid: true, error: null }
}

/**
 * Build dynamic checkout Zod schema bound to the active cart totalAmount.
 * Provides comprehensive cross-field validation for Delivery, QRIS, COD, and anti-bot verification.
 */
export function createCheckoutSchema(totalAmount, options = {}) {
  const codMaxOrderTotal = options.codMaxOrderTotal ?? STORE_CONFIG.cod.maxOrderTotal
  const codMaxCashNominal = options.codMaxCashNominal ?? STORE_CONFIG.cod.maxCashNominal
  const qrisEnabled = options.qrisEnabled ?? true
  const codEnabled = options.codEnabled ?? true

  return z
    .object({
      customerName: z
        .string()
        .transform(sanitizeText)
        .pipe(
          z
            .string()
            .min(3, 'Nama lengkap minimal 3 karakter.')
            .max(80, 'Nama lengkap maksimal 80 karakter.')
            .regex(NAME_REGEX, 'Nama hanya boleh berisi huruf, spasi, titik, koma/apostrof, atau tanda hubung.')
        ),
      customerPhone: z
        .string()
        .transform((val) => String(val || '').replace(/[\s().-]/g, ''))
        .pipe(
          z
            .string()
            .min(1, 'Nomor WhatsApp / HP aktif wajib diisi.')
            .regex(
              INDONESIAN_PHONE_REGEX,
              'Format nomor WhatsApp tidak valid. Gunakan awalan 08xx atau 628xx (10–14 digit).'
            )
        ),
      fulfillmentType: z.enum(['DELIVER_CLASS', 'PICKUP_STORE', 'DELIVER_COURIER'], {
        errorMap: () => ({ message: 'Pilih metode pengiriman atau pengambilan pesanan.' }),
      }),
      roomOrLocation: z.string().transform(sanitizeText).optional().default(''),
      deliveryAddress: z.string().transform(sanitizeText).optional().default(''),
      customerNotes: z
        .string()
        .transform(sanitizeText)
        .pipe(z.string().max(250, 'Catatan pesanan maksimal 250 karakter.'))
        .optional()
        .default(''),
      paymentMethod: z.enum(['QRIS', 'COD'], {
        errorMap: () => ({ message: 'Pilih metode pembayaran QRIS atau COD.' }),
      }),
      codMode: z.enum(['EXACT', 'CUSTOM']).optional().default('EXACT'),
      cashNominal: z.number().nonnegative().nullable().optional().default(null),
      qrisRefCode: z
        .string()
        .transform((v) => sanitizeText(v).toUpperCase())
        .optional()
        .default(''),
      qrisProofDataUrl: z.string().nullable().optional().default(null),
      qrisConfirmedPaid: z.boolean().optional().default(false),
      humanVerified: z.boolean().refine((val) => val === true, {
        message: 'Selesaikan verifikasi keamanan anti-bot sebelum membuat pesanan.',
      }),
    })
    .superRefine((data, ctx) => {
      // 1. Validate cart total
      if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paymentMethod'],
          message: 'Total tagihan tidak valid. Periksa kembali keranjang belanja Anda.',
        })
      }

      // 2. Conditional delivery location checks
      if (data.fulfillmentType === 'DELIVER_CLASS') {
        if (!data.roomOrLocation || data.roomOrLocation.length < 3) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['roomOrLocation'],
            message: 'Pilih atau tuliskan nama kelas / ruangan tujuan di SMKN 2 Pekalongan (min. 3 karakter).',
          })
        } else if (data.roomOrLocation.length > 80) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['roomOrLocation'],
            message: 'Nama ruangan maksimal 80 karakter.',
          })
        }
      }

      if (data.fulfillmentType === 'DELIVER_COURIER') {
        if (!data.deliveryAddress || data.deliveryAddress.length < 12) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['deliveryAddress'],
            message: 'Alamat pengantaran luar sekolah wajib diisi lengkap (min. 12 karakter beserta patokan).',
          })
        } else if (data.deliveryAddress.length > 250) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['deliveryAddress'],
            message: 'Alamat pengantaran maksimal 250 karakter.',
          })
        }
      }

      // 3. Payment Method: COD strict checks
      if (data.paymentMethod === 'COD') {
        if (!codEnabled) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['paymentMethod'],
            message: 'Metode pembayaran COD sedang dinonaktifkan oleh admin.',
          })
        }
        if (totalAmount > codMaxOrderTotal) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['paymentMethod'],
            message: `Pembayaran COD dibatasi maksimal Rp${codMaxOrderTotal.toLocaleString('id-ID')}. Gunakan QRIS untuk nominal lebih besar.`,
          })
        }

        if (data.codMode === 'CUSTOM') {
          if (data.cashNominal === null || !Number.isFinite(data.cashNominal) || data.cashNominal <= 0) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['cashNominal'],
              message: 'Masukkan nominal uang tunai yang akan Anda bayarkan.',
            })
          } else if (data.cashNominal < totalAmount) {
            const kurang = totalAmount - data.cashNominal
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['cashNominal'],
              message: `Nominal tunai kurang Rp${kurang.toLocaleString('id-ID')} dari total tagihan (Rp${totalAmount.toLocaleString('id-ID')}).`,
            })
          } else if (data.cashNominal > codMaxCashNominal) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['cashNominal'],
              message: `Nominal uang tunai maksimal Rp${codMaxCashNominal.toLocaleString('id-ID')}.`,
            })
          }
        }
      }

      // 4. Payment Method: QRIS strict checks
      if (data.paymentMethod === 'QRIS') {
        if (!qrisEnabled) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['paymentMethod'],
            message: 'Metode pembayaran QRIS sedang dinonaktifkan oleh admin.',
          })
        }
        if (data.qrisRefCode && !/^[A-Z0-9-]{6,32}$/.test(data.qrisRefCode)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['qrisRefCode'],
            message: 'Kode referensi QRIS / RRN harus 6–32 karakter alfanumerik.',
          })
        }
        if (!data.qrisConfirmedPaid && !data.qrisProofDataUrl && !data.qrisRefCode) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['qrisConfirmedPaid'],
            message:
              'Centang konfirmasi pembayaran QRIS, unggah bukti transfer, atau isi nomor referensi QRIS sebelum menyelesaikan pesanan.',
          })
        }
      }
    })
}

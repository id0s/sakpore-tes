import QRCode from 'qrcode'
import jsQR from 'jsqr'

export const DEFAULT_STATIC_QRIS =
  '00020101021126610016ID.CO.SHOPEE.WWW01189360091800241576270208241576270303UBE51440014ID.CO.QRIS.WWW0215ID10266377936410303UBE5204481253033605802ID5910Zhar store6010PEKALONGAN61055111162070703A0163041111'

/**
 * Compute EMVCo CRC-16/CCITT-FALSE checksum (polynomial 0x1021, initial 0xFFFF).
 * Required by Bank Indonesia QRIS specification on tag 6304.
 * @param {string} payloadWithoutCrc
 * @returns {string} 4-character uppercase hex CRC
 */
export function computeEmvCrc16(payloadWithoutCrc) {
  let crc = 0xffff
  for (let i = 0; i < payloadWithoutCrc.length; i += 1) {
    crc ^= payloadWithoutCrc.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff
      } else {
        crc = (crc << 1) & 0xffff
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function tlv(tag, value) {
  const str = String(value)
  const len = String(str.length).padStart(2, '0')
  return `${tag}${len}${str}`
}

/**
 * Parse EMVCo TLV string into ordered tag-value pairs.
 * @param {string} raw
 * @returns {Array<{ tag: string, value: string }>}
 */
export function parseEmvTlv(raw) {
  const str = String(raw || '').trim()
  const tags = []
  let idx = 0
  while (idx + 4 <= str.length) {
    const tag = str.slice(idx, idx + 2)
    const lenStr = str.slice(idx + 2, idx + 4)
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      throw new Error('Format tag TLV QRIS tidak valid.')
    }
    const len = Number(lenStr)
    const valueStart = idx + 4
    const valueEnd = valueStart + len
    if (valueEnd > str.length) {
      throw new Error('Panjang data TLV QRIS terpotong atau tidak valid.')
    }
    tags.push({ tag, value: str.slice(valueStart, valueEnd) })
    idx = valueEnd
  }
  if (idx !== str.length) {
    throw new Error('Struktur QRIS memiliki sisa byte tidak valid.')
  }
  return tags
}

/**
 * Parse and strictly validate an Indonesian EMVCo QRIS string (TLV + CRC-16).
 */
export function parseAndValidateQris(raw) {
  const clean = String(raw || '').trim()
  if (!clean.startsWith('000201')) {
    return { valid: false, error: 'String QRIS harus diawali dengan Payload Format Indicator 000201.' }
  }
  if (clean.length < 40) {
    return { valid: false, error: 'String QRIS terlalu pendek.' }
  }

  let tags
  try {
    tags = parseEmvTlv(clean)
  } catch (err) {
    return { valid: false, error: err.message }
  }

  const crcTag = tags.find((t) => t.tag === '63')
  if (!crcTag || crcTag.value.length !== 4) {
    return { valid: false, error: 'Checksum CRC-16 (tag 63) tidak ditemukan pada QRIS.' }
  }

  const bodyWithoutCrc = clean.slice(0, -4)
  const expectedCrc = computeEmvCrc16(bodyWithoutCrc)
  if (crcTag.value.toUpperCase() !== expectedCrc) {
    return {
      valid: false,
      error: `Checksum CRC-16 QRIS tidak cocok (terbaca ${crcTag.value}, seharusnya ${expectedCrc}).`,
    }
  }

  const getTag = (id) => tags.find((t) => t.tag === id)?.value || ''

  // Extract NMID from tag 51 (National QRIS) or fallback to merchant tag 26..45
  let nmid = ''
  let acquirer = ''
  const tag51 = getTag('51')
  if (tag51) {
    try {
      const sub51 = parseEmvTlv(tag51)
      acquirer = sub51.find((s) => s.tag === '00')?.value || ''
      nmid = sub51.find((s) => s.tag === '02')?.value || ''
    } catch {
      // Ignore subtag parse issue
    }
  }
  for (const t of tags) {
    const num = Number(t.tag)
    if (num >= 26 && num <= 45) {
      try {
        const sub = parseEmvTlv(t.value)
        const domain = sub.find((s) => s.tag === '00')?.value
        if (domain) acquirer = domain
        if (!nmid) {
          nmid = sub.find((s) => s.tag === '02')?.value || sub.find((s) => s.tag === '01')?.value || ''
        }
      } catch {
        // Ignore
      }
    }
  }

  return {
    valid: true,
    raw: clean,
    tags,
    isDynamic: getTag('01') === '12',
    merchantName: getTag('59') || 'MERCHANT QRIS',
    merchantCity: getTag('60') || 'INDONESIA',
    postalCode: getTag('61') || '',
    nmid: nmid || 'QRIS-VERIFIED',
    acquirer: acquirer || 'ID.CO.QRIS.WWW',
    crc: expectedCrc,
  }
}

/**
 * Convert any valid static QRIS string into a dynamic QRIS with exact Rupiah amount
 * while preserving all merchant acquirer tags (26..51) and recalculating CRC-16.
 */
export function convertStaticQrisToDynamic(
  baseStaticQris = DEFAULT_STATIC_QRIS,
  { amount = 0, merchantName = null, merchantCity = null, postalCode = null } = {}
) {
  const parsed = parseAndValidateQris(baseStaticQris)
  if (!parsed.valid) {
    throw new Error(parsed.error || 'Base QRIS tidak valid.')
  }

  const cleanAmount = Math.max(0, Math.round(Number(amount) || 0))
  const tagMap = new Map()
  for (const t of parsed.tags) {
    if (t.tag !== '63') {
      tagMap.set(t.tag, t.value)
    }
  }

  // Tag 01: '12' for dynamic QRIS (fixed amount), '11' for static
  tagMap.set('01', cleanAmount > 0 ? '12' : '11')

  // Tag 54: Transaction Amount
  if (cleanAmount > 0) {
    tagMap.set('54', String(cleanAmount))
  } else {
    tagMap.delete('54')
  }

  if (merchantName && String(merchantName).trim()) {
    tagMap.set('59', String(merchantName).trim().slice(0, 25))
  }
  if (merchantCity && String(merchantCity).trim()) {
    tagMap.set('60', String(merchantCity).trim().slice(0, 15))
  }
  if (postalCode && /^\d{5}$/.test(String(postalCode).trim())) {
    tagMap.set('61', String(postalCode).trim())
  }

  // Sort tags numerically per EMVCo spec so tag 54 sits cleanly between 53 and 58
  const orderedKeys = Array.from(tagMap.keys()).sort((a, b) => Number(a) - Number(b))
  const body = orderedKeys.map((k) => tlv(k, tagMap.get(k))).join('') + '6304'
  return body + computeEmvCrc16(body)
}

/**
 * Build dynamic QRIS payload from either a base static QRIS string (preferred)
 * or fallback merchant parameters.
 */
export function buildDynamicQrisPayload({
  amount,
  orderCode = 'SAKPORE',
  baseStaticQris = DEFAULT_STATIC_QRIS,
  merchantName = null,
  merchantCity = null,
  nmid = null,
  postalCode = null,
}) {
  if (baseStaticQris) {
    const check = parseAndValidateQris(baseStaticQris)
    if (check.valid) {
      return convertStaticQrisToDynamic(baseStaticQris, {
        amount,
        merchantName,
        merchantCity,
        postalCode,
      })
    }
  }

  const cleanAmount = Math.max(0, Math.round(Number(amount) || 0))
  const safeName = String(merchantName || 'Zhar store').slice(0, 25)
  const safeCity = String(merchantCity || 'PEKALONGAN').slice(0, 15)
  const safeOrder = String(orderCode).replace(/[^A-Za-z0-9-]/g, '').slice(0, 20) || 'SAKPORE'

  const merchantAccountInfo =
    tlv('00', 'ID.CO.QRIS.WWW') + tlv('02', nmid || 'ID1026637793641') + tlv('03', 'UBE')
  const additionalData = tlv('01', safeOrder) + tlv('07', 'A01')

  const body =
    tlv('00', '01') +
    tlv('01', cleanAmount > 0 ? '12' : '11') +
    tlv('51', merchantAccountInfo) +
    tlv('52', '4812') +
    tlv('53', '360') +
    (cleanAmount > 0 ? tlv('54', String(cleanAmount)) : '') +
    tlv('58', 'ID') +
    tlv('59', safeName) +
    tlv('60', safeCity) +
    tlv('61', postalCode || '51111') +
    tlv('62', additionalData) +
    '6304'

  return body + computeEmvCrc16(body)
}

/**
 * Render QRIS payload as a crisp PNG Data URL using qrcode.
 * @param {string} payload
 * @returns {Promise<string>}
 */
export async function generateQrisDataUrl(payload) {
  return QRCode.toDataURL(payload, {
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  })
}

/**
 * Decode an uploaded QRIS image file in browser and validate its EMVCo payload.
 * @param {File} file
 */
export function decodeQrisFromImageFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onerror = () => resolve({ ok: false, error: 'Gagal membaca file gambar.' })
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => resolve({ ok: false, error: 'File bukan gambar yang valid.' })
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || img.width
        canvas.height = img.naturalHeight || img.height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve({ ok: false, error: 'Canvas context tidak tersedia.' })
          return
        }
        ctx.drawImage(img, 0, 0)
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const decoded = jsQR(imageData.data, imageData.width, imageData.height)
        if (!decoded?.data) {
          resolve({
            ok: false,
            error: 'QR Code tidak terbaca dari gambar. Pastikan gambar QRIS jelas dan tidak terpotong.',
          })
          return
        }
        const validated = parseAndValidateQris(decoded.data)
        if (!validated.valid) {
          resolve({ ok: false, error: validated.error })
          return
        }
        resolve({ ok: true, raw: validated.raw, parsed: validated })
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

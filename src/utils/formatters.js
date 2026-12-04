/**
 * Format integer/number into Indonesian Rupiah string.
 * @param {number|string} amount
 * @returns {string}
 */
export function formatRupiah(amount) {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num)
}

/**
 * Format ISO timestamp to readable Indonesian date-time.
 * @param {string} isoString
 * @returns {string}
 */
export function formatDateTimeID(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * Compute effective unit price of a product + optional variant.
 */
export function getEffectivePrice(product, variant = null) {
  if (!product) return 0
  const base =
    product.isFlashSale && product.flashSalePrice != null
      ? Number(product.flashSalePrice)
      : Number(product.price)
  const delta = variant ? Number(variant.priceDelta || 0) : 0
  return Math.max(0, base + delta)
}

/**
 * Compute discount percentage if product is on flash sale.
 */
export function getDiscountPercent(product) {
  if (!product?.isFlashSale || !product.flashSalePrice || product.price <= 0) return 0
  return Math.round(((product.price - product.flashSalePrice) / product.price) * 100)
}

/**
 * Build WhatsApp deep link with formatted order confirmation message.
 */
export function buildOrderWhatsAppUrl(order, waAdminNumber) {
  const cleanPhone = String(waAdminNumber || '').replace(/[^0-9]/g, '')
  const lines = [
    `🛒 *PESANAN BARU SAKPORE SMKN 2 PEKALONGAN*`,
    ``,
    `🆔 Kode Pesanan: *${order.orderCode}*`,
    `👤 Pemesan: *${order.customerName}*`,
    `📱 WhatsApp: ${order.customerPhone}`,
    `📍 Pengiriman: ${order.fulfillmentLabel} — ${order.destinationDetail}`,
    `💳 Pembayaran: *${order.paymentMethodLabel}*`,
    order.paymentMethod === 'COD' && order.cashNominal
      ? `💵 Uang Tunai Disiapkan: ${formatRupiah(order.cashNominal)} (Kembalian: ${formatRupiah(order.changeAmount)})`
      : null,
    order.paymentMethod === 'QRIS' && order.qrisRefCode
      ? `🔖 Referensi QRIS: ${order.qrisRefCode}`
      : null,
    ``,
    `*DETAIL ITEM:*`,
    ...order.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.name}${item.variantName ? ` (${item.variantName})` : ''} × ${item.quantity} = ${formatRupiah(item.unitPrice * item.quantity)}`
    ),
    ``,
    `Subtotal: ${formatRupiah(order.subtotal)}`,
    order.discountAmount > 0 ? `Diskon (${order.couponCode}): -${formatRupiah(order.discountAmount)}` : null,
    order.shippingFee > 0 ? `Ongkir Kurir: ${formatRupiah(order.shippingFee)}` : null,
    `*TOTAL BAYAR: ${formatRupiah(order.totalAmount)}*`,
    order.customerNotes ? `📝 Catatan: ${order.customerNotes}` : null,
    ``,
    `_Mohon diproses ya Admin Business Center SAKPORE. Terima kasih!_`,
  ].filter(Boolean)

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`
}

import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { apiRequest, isApiEnabled } from '@/utils/api'
import { useCatalogStore } from '@/stores/catalog'
import { cancelOrderSchema } from '@/utils/validation'

const ORDERS_STORAGE_KEY = 'sakpore_orders_v1'
const DEVICE_CODES_KEY = 'sakpore_device_order_codes_v1'

export const ORDER_STATUS_META = {
  PENDING: {
    label: 'Menunggu Konfirmasi',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    stepIndex: 0,
  },
  PROCESSING: {
    label: 'Sedang Disiapkan',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    stepIndex: 1,
  },
  READY: {
    label: 'Siap Diambil / Diantar',
    badgeClass: 'bg-emerald-50 text-[#014530] border-emerald-200',
    stepIndex: 2,
  },
  COMPLETED: {
    label: 'Selesai',
    badgeClass: 'bg-[#014530] text-white border-[#014530]',
    stepIndex: 3,
  },
  CANCELLED_BY_CUSTOMER: {
    label: 'Dibatalkan Pelanggan',
    badgeClass: 'bg-rose-50 text-[#E51F2C] border-rose-200',
    stepIndex: -1,
  },
  CANCELLED: {
    label: 'Dibatalkan Toko',
    badgeClass: 'bg-rose-50 text-[#E51F2C] border-rose-200',
    stepIndex: -1,
  },
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function generateOrderCode() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `SKP-${y}${m}${d}-${rand}`
}

export const useOrdersStore = defineStore('orders', () => {
  const orders = ref(loadJson(ORDERS_STORAGE_KEY, []))
  const deviceCodes = ref(loadJson(DEVICE_CODES_KEY, []))

  watch(
    orders,
    (val) => {
      try {
        localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(val))
      } catch {
        // Ignore
      }
    },
    { deep: true }
  )

  watch(
    deviceCodes,
    (val) => {
      try {
        localStorage.setItem(DEVICE_CODES_KEY, JSON.stringify(val))
      } catch {
        // Ignore
      }
    },
    { deep: true }
  )

  const activeOrders = computed(() =>
    orders.value.filter(
      (o) => !['COMPLETED', 'CANCELLED', 'CANCELLED_BY_CUSTOMER'].includes(o.status)
    )
  )

  const completedOrders = computed(() =>
    orders.value.filter((o) =>
      ['COMPLETED', 'CANCELLED', 'CANCELLED_BY_CUSTOMER'].includes(o.status)
    )
  )

  function upsertOrderLocal(order) {
    if (!order?.orderCode) return
    const idx = orders.value.findIndex(
      (o) => o.orderCode.toUpperCase() === order.orderCode.toUpperCase()
    )
    if (idx !== -1) {
      orders.value[idx] = order
    } else {
      orders.value.unshift(order)
    }
  }

  function rememberDeviceCode(orderCode) {
    const clean = String(orderCode || '').toUpperCase()
    if (clean && !deviceCodes.value.includes(clean)) {
      deviceCodes.value.unshift(clean)
    }
  }

  async function fetchOrderByCode(code) {
    const clean = String(code || '').trim().toUpperCase()
    if (!clean) return null
    if (!isApiEnabled()) return findByCode(clean)
    try {
      const res = await apiRequest(`/orders?code=${encodeURIComponent(clean)}`)
      if (res?.order) {
        upsertOrderLocal(res.order)
        return res.order
      }
      return null
    } catch {
      return findByCode(clean)
    }
  }

  async function syncDeviceOrders() {
    if (!isApiEnabled() || deviceCodes.value.length === 0) return
    try {
      const res = await apiRequest(`/orders?codes=${encodeURIComponent(deviceCodes.value.join(','))}`)
      if (Array.isArray(res?.orders)) {
        orders.value = res.orders
      }
    } catch {
      // Keep local cache
    }
  }

  async function fetchAllAdminOrders() {
    if (!isApiEnabled()) return orders.value
    try {
      const res = await apiRequest('/orders')
      if (Array.isArray(res?.orders)) {
        orders.value = res.orders
      }
      return orders.value
    } catch {
      return orders.value
    }
  }

  async function createOrder(payload) {
    if (isApiEnabled()) {
      const res = await apiRequest('/orders', { method: 'POST', body: payload })
      const created = res.order
      upsertOrderLocal(created)
      rememberDeviceCode(created.orderCode)
      const catalogStore = useCatalogStore()
      catalogStore.initFromServer().catch(() => {})
      return created
    }

    const orderCode = payload.orderCode || generateOrderCode()
    const nowIso = new Date().toISOString()

    const order = {
      orderCode,
      createdAt: nowIso,
      updatedAt: nowIso,
      status: 'PENDING',
      paymentStatus:
        payload.paymentMethod === 'QRIS' && payload.qrisConfirmedPaid
          ? 'WAITING_VERIFICATION'
          : 'UNPAID',
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      fulfillmentType: payload.fulfillmentType,
      fulfillmentLabel: payload.fulfillmentLabel,
      destinationDetail: payload.destinationDetail,
      customerNotes: payload.customerNotes || '',
      paymentMethod: payload.paymentMethod,
      paymentMethodLabel:
        payload.paymentMethod === 'QRIS'
          ? 'QRIS (Non-Tunai)'
          : 'COD (Bayar di Tempat / Tunai)',
      cashNominal: payload.cashNominal || null,
      changeAmount: payload.changeAmount || 0,
      qrisPayload: payload.qrisPayload || null,
      qrisRefCode: payload.qrisRefCode || '',
      qrisProofDataUrl: payload.qrisProofDataUrl || null,
      couponCode: payload.couponCode || null,
      subtotal: payload.subtotal,
      discountAmount: payload.discountAmount || 0,
      shippingFee: payload.shippingFee || 0,
      totalAmount: payload.totalAmount,
      items: payload.items,
      cancelReason: null,
      timeline: [
        {
          status: 'PENDING',
          label: 'Pesanan Dibuat',
          note:
            payload.paymentMethod === 'QRIS'
              ? 'Menunggu verifikasi pembayaran QRIS oleh kasir Business Center Sakpore.'
              : 'Pesanan COD diterima. Kurir siswa akan menyiapkan kembalian sesuai nominal.',
          timestamp: nowIso,
        },
      ],
    }

    orders.value.unshift(order)
    rememberDeviceCode(orderCode)
    return order
  }

  function findByCode(code) {
    const clean = String(code || '').trim().toUpperCase()
    return orders.value.find((o) => o.orderCode.toUpperCase() === clean) || null
  }

  async function updateOrderStatus(orderCode, nextStatus, note = '') {
    if (isApiEnabled()) {
      try {
        const res = await apiRequest(`/admin/orders/${encodeURIComponent(orderCode)}/status`, {
          method: 'PATCH',
          body: { status: nextStatus, note },
        })
        if (res?.order) {
          upsertOrderLocal(res.order)
        }
        return { ok: true, order: res?.order }
      } catch (err) {
        return { ok: false, message: err.message }
      }
    }

    const order = findByCode(orderCode)
    if (!order) return { ok: false, message: 'Pesanan tidak ditemukan.' }
    const nowIso = new Date().toISOString()
    order.status = nextStatus
    order.updatedAt = nowIso
    if (nextStatus === 'PROCESSING' || nextStatus === 'READY' || nextStatus === 'COMPLETED') {
      if (order.paymentMethod === 'QRIS') {
        order.paymentStatus = 'PAID'
      } else if (nextStatus === 'COMPLETED') {
        order.paymentStatus = 'PAID'
      }
    }
    const meta = ORDER_STATUS_META[nextStatus]
    order.timeline.push({
      status: nextStatus,
      label: meta?.label || nextStatus,
      note: note || `Status diperbarui menjadi ${meta?.label || nextStatus}.`,
      timestamp: nowIso,
    })
    return { ok: true, order }
  }

  async function cancelOrderByCustomer(orderCode, rawReason) {
    const parsed = cancelOrderSchema.safeParse({ reason: rawReason })
    if (!parsed.success) {
      return {
        ok: false,
        message: parsed.error.errors[0]?.message || 'Alasan pembatalan tidak valid.',
      }
    }

    if (isApiEnabled()) {
      try {
        const res = await apiRequest(`/orders/${encodeURIComponent(orderCode)}/cancel`, {
          method: 'POST',
          body: { reason: parsed.data.reason },
        })
        if (res?.order) upsertOrderLocal(res.order)
        const catalogStore = useCatalogStore()
        catalogStore.initFromServer().catch(() => {})
        return { ok: true, order: res?.order }
      } catch (err) {
        return { ok: false, message: err.message }
      }
    }

    const order = findByCode(orderCode)
    if (!order) return { ok: false, message: 'Pesanan tidak ditemukan.' }
    if (order.status !== 'PENDING') {
      return {
        ok: false,
        message: 'Pesanan hanya bisa dibatalkan selama masih berstatus Menunggu Konfirmasi.',
      }
    }
    const nowIso = new Date().toISOString()
    order.status = 'CANCELLED_BY_CUSTOMER'
    order.cancelReason = parsed.data.reason
    order.updatedAt = nowIso
    order.timeline.push({
      status: 'CANCELLED_BY_CUSTOMER',
      label: 'Dibatalkan Pelanggan',
      note: `Alasan: ${parsed.data.reason}`,
      timestamp: nowIso,
    })
    return { ok: true, order }
  }

  return {
    orders,
    activeOrders,
    completedOrders,
    createOrder,
    findByCode,
    fetchOrderByCode,
    syncDeviceOrders,
    fetchAllAdminOrders,
    updateOrderStatus,
    cancelOrderByCustomer,
  }
})

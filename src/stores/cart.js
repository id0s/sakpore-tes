import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useCatalogStore } from '@/stores/catalog'
import { getEffectivePrice } from '@/utils/formatters'
import { couponCodeSchema } from '@/utils/validation'

const CART_STORAGE_KEY = 'sakpore_cart_v1'
const WISHLIST_STORAGE_KEY = 'sakpore_wishlist_v1'

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export async function computeCartIntegritySeal(items) {
  const canonical = items
    .map((i) => `${i.productId}:${i.variantId || 'none'}:${i.unitPrice}:${i.quantity}`)
    .sort()
    .join('|')
  const rawPayload = `SAKPORE_SEAL##${canonical}`
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(rawPayload)
    const digest = await window.crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  // Deterministic fallback for non-secure test contexts
  let hash = 2166136261
  for (let i = 0; i < rawPayload.length; i += 1) {
    hash ^= rawPayload.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export const useCartStore = defineStore('cart', () => {
  const catalogStore = useCatalogStore()
  const items = ref(loadJson(CART_STORAGE_KEY, []))
  const wishlistIds = ref(loadJson(WISHLIST_STORAGE_KEY, []))
  const appliedCoupon = ref(null)
  const integritySeal = ref('')

  const totalCount = computed(() => items.value.reduce((acc, item) => acc + item.quantity, 0))

  const selectedItems = computed(() => items.value.filter((i) => i.selected !== false))

  async function refreshSeal() {
    integritySeal.value = await computeCartIntegritySeal(selectedItems.value)
  }

  watch(
    items,
    (val) => {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(val))
      } catch {
        // Ignore storage quota error
      }
      refreshSeal()
    },
    { deep: true, immediate: true }
  )

  watch(
    wishlistIds,
    (val) => {
      try {
        localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(val))
      } catch {
        // Ignore
      }
    },
    { deep: true }
  )

  const selectedSubtotal = computed(() =>
    selectedItems.value.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
  )

  const discountAmount = computed(() => {
    if (!appliedCoupon.value || selectedSubtotal.value <= 0) return 0
    const c = appliedCoupon.value
    if (selectedSubtotal.value < c.minOrder) return 0
    if (c.type === 'percent') {
      const raw = Math.round((selectedSubtotal.value * c.value) / 100)
      return Math.min(raw, c.maxDiscount || raw)
    }
    return Math.min(c.value, selectedSubtotal.value)
  })

  const selectedTotalAfterDiscount = computed(() =>
    Math.max(0, selectedSubtotal.value - discountAmount.value)
  )

  function findProductAndVariant(productId, variantId = null) {
    const product = catalogStore.products.find((p) => p.id === productId)
    if (!product) return { product: null, variant: null, maxStock: 0 }
    const variant = variantId
      ? product.variants?.find((v) => v.id === variantId) || null
      : null
    const maxStock = variant ? variant.stock : product.stock
    return { product, variant, maxStock }
  }

  function addItem(product, variant = null, qty = 1) {
    if (!product) return { ok: false, message: 'Produk tidak ditemukan.' }
    const cleanQty = Math.max(1, Math.floor(Number(qty) || 1))

    if (product.variants?.length > 0 && !variant) {
      return { ok: false, message: 'Silakan pilih varian produk terlebih dahulu.' }
    }

    const maxStock = variant ? variant.stock : product.stock
    if (maxStock <= 0) {
      return { ok: false, message: `Stok ${product.name} sedang habis.` }
    }

    const variantId = variant ? variant.id : null
    const unitPrice = getEffectivePrice(product, variant)
    const existing = items.value.find(
      (i) => i.productId === product.id && i.variantId === variantId
    )

    if (existing) {
      const nextQty = existing.quantity + cleanQty
      if (nextQty > maxStock) {
        return {
          ok: false,
          message: `Stok maksimal tersedia hanya ${maxStock} item.`,
        }
      }
      existing.quantity = nextQty
      existing.unitPrice = unitPrice
      existing.selected = true
    } else {
      if (cleanQty > maxStock) {
        return {
          ok: false,
          message: `Stok maksimal tersedia hanya ${maxStock} item.`,
        }
      }
      items.value.push({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        emoji: product.emoji,
        imageUrl: product.imageUrl || null,
        categoryLabel: product.categoryLabel,
        isMitra: product.isMitra,
        partnerName: product.partnerName,
        variantId,
        variantName: variant ? variant.name : null,
        unitPrice,
        quantity: cleanQty,
        maxStock,
        selected: true,
      })
    }

    return { ok: true, message: `${product.name} ditambahkan ke keranjang.` }
  }

  function updateQuantity(productId, variantId, nextQty) {
    const item = items.value.find((i) => i.productId === productId && i.variantId === variantId)
    if (!item) return { ok: false, message: 'Item tidak ditemukan.' }
    const { maxStock } = findProductAndVariant(productId, variantId)
    const cleanQty = Math.floor(Number(nextQty) || 0)

    if (cleanQty <= 0) {
      removeItem(productId, variantId)
      return { ok: true, message: 'Item dihapus dari keranjang.' }
    }
    if (cleanQty > maxStock) {
      item.quantity = maxStock
      return { ok: false, message: `Jumlah dibatasi sesuai stok tersedia (${maxStock}).` }
    }
    item.quantity = cleanQty
    return { ok: true }
  }

  function toggleSelect(productId, variantId) {
    const item = items.value.find((i) => i.productId === productId && i.variantId === variantId)
    if (item) {
      item.selected = item.selected === false
    }
  }

  function toggleSelectAll(selectAll) {
    items.value.forEach((i) => {
      i.selected = Boolean(selectAll)
    })
  }

  function removeItem(productId, variantId) {
    items.value = items.value.filter(
      (i) => !(i.productId === productId && i.variantId === variantId)
    )
    if (selectedItems.value.length === 0) {
      appliedCoupon.value = null
    }
  }

  function clearSelectedItems() {
    items.value = items.value.filter((i) => i.selected === false)
    appliedCoupon.value = null
  }

  function clearCart() {
    items.value = []
    appliedCoupon.value = null
  }

  function applyCoupon(rawCode) {
    const parsed = couponCodeSchema.safeParse(rawCode)
    if (!parsed.success) {
      return { ok: false, message: parsed.error.errors[0]?.message || 'Format kode kupon tidak valid.' }
    }
    const code = parsed.data
    const coupon = catalogStore.coupons.find((c) => c.code === code && c.active)
    if (!coupon) {
      return { ok: false, message: `Kode kupon "${code}" tidak ditemukan atau sudah tidak berlaku.` }
    }
    if (selectedSubtotal.value < coupon.minOrder) {
      return {
        ok: false,
        message: `Minimal belanja untuk kupon ${coupon.code} adalah Rp${coupon.minOrder.toLocaleString('id-ID')}.`,
      }
    }
    appliedCoupon.value = coupon
    return { ok: true, coupon, message: `Kupon ${coupon.code} berhasil dipasang!` }
  }

  function removeCoupon() {
    appliedCoupon.value = null
  }

  function toggleWishlist(productId) {
    if (wishlistIds.value.includes(productId)) {
      wishlistIds.value = wishlistIds.value.filter((id) => id !== productId)
      return false
    }
    wishlistIds.value.push(productId)
    return true
  }

  function isWishlisted(productId) {
    return wishlistIds.value.includes(productId)
  }

  async function verifyIntegrity(expectedSeal) {
    const current = await computeCartIntegritySeal(selectedItems.value)
    return current === expectedSeal
  }

  return {
    items,
    wishlistIds,
    appliedCoupon,
    integritySeal,
    totalCount,
    selectedItems,
    selectedSubtotal,
    discountAmount,
    selectedTotalAfterDiscount,
    addItem,
    updateQuantity,
    toggleSelect,
    toggleSelectAll,
    removeItem,
    clearSelectedItems,
    clearCart,
    applyCoupon,
    removeCoupon,
    toggleWishlist,
    isWishlisted,
    verifyIntegrity,
  }
})

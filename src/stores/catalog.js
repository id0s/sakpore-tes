import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { CATEGORIES, COUPONS, HERO_BANNERS, PRODUCTS, STORE_CONFIG } from '@/data/catalog'
import { apiRequest, isApiEnabled } from '@/utils/api'
import { DEFAULT_STATIC_QRIS, parseAndValidateQris } from '@/utils/qris'
import {
  couponAdminSchema,
  normalizeIndonesianPhone,
  paymentSettingsSchema,
  productAdminSchema,
} from '@/utils/validation'

const PRODUCTS_STORAGE_KEY = 'sakpore_admin_products_v1'
const SETTINGS_STORAGE_KEY = 'sakpore_admin_settings_v1'
const COUPONS_STORAGE_KEY = 'sakpore_admin_coupons_v1'

function cloneDeep(obj) {
  return JSON.parse(JSON.stringify(obj))
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : cloneDeep(fallback)
  } catch {
    return cloneDeep(fallback)
  }
}

export function buildDefaultSettings() {
  return {
    ...cloneDeep(STORE_CONFIG),
    qris: {
      ...cloneDeep(STORE_CONFIG.qris),
      baseStaticQris: STORE_CONFIG.qris.baseStaticQris || DEFAULT_STATIC_QRIS,
      enabled: true,
      mode: 'DYNAMIC_EMV',
      staticImageUrl: null,
    },
    cod: {
      ...cloneDeep(STORE_CONFIG.cod),
      enabled: true,
    },
  }
}

function loadSettingsWithMigration() {
  const defaults = buildDefaultSettings()
  const saved = loadJson(SETTINGS_STORAGE_KEY, null)
  if (!saved) return defaults
  const merged = {
    ...defaults,
    ...saved,
    qris: {
      ...defaults.qris,
      ...(saved.qris || {}),
    },
    cod: {
      ...defaults.cod,
      ...(saved.cod || {}),
    },
  }
  if (!merged.qris.baseStaticQris || merged.qris.nmid === 'ID1024319804521') {
    merged.qris.baseStaticQris = defaults.qris.baseStaticQris
    merged.qris.merchantName = defaults.qris.merchantName
    merged.qris.merchantCity = defaults.qris.merchantCity
    merged.qris.nmid = defaults.qris.nmid
    merged.qris.acquirer = defaults.qris.acquirer
    merged.qris.postalCode = defaults.qris.postalCode
  }
  return merged
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

export const useCatalogStore = defineStore('catalog', () => {
  const products = ref(loadJson(PRODUCTS_STORAGE_KEY, PRODUCTS))
  const settings = ref(loadSettingsWithMigration())
  const coupons = ref(loadJson(COUPONS_STORAGE_KEY, COUPONS))
  const dbConnected = ref(false)
  const isLoaded = ref(false)

  watch(
    products,
    (val) => {
      try {
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(val))
      } catch {
        // Ignore
      }
    },
    { deep: true }
  )

  watch(
    settings,
    (val) => {
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(val))
      } catch {
        // Ignore
      }
    },
    { deep: true }
  )

  watch(
    coupons,
    (val) => {
      try {
        localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(val))
      } catch {
        // Ignore
      }
    },
    { deep: true }
  )

  const activeCoupons = computed(() => coupons.value.filter((c) => c.active))
  const heroBanners = computed(() => {
    const custom = settings.value?.heroBanners
    if (Array.isArray(custom) && custom.length > 0) return custom
    return HERO_BANNERS
  })

  async function initFromServer() {
    if (!isApiEnabled()) {
      isLoaded.value = true
      return false
    }
    try {
      const data = await apiRequest('/bootstrap')
      if (Array.isArray(data?.products)) products.value = data.products
      if (data?.settings) settings.value = data.settings
      if (Array.isArray(data?.coupons)) coupons.value = data.coupons
      dbConnected.value = true
      isLoaded.value = true
      return true
    } catch {
      dbConnected.value = false
      isLoaded.value = true
      return false
    }
  }

  function findCategoryLabel(catId) {
    return CATEGORIES.find((c) => c.id === catId)?.name || 'Lainnya'
  }

  async function saveProduct(rawInput, editingId = null) {
    const parsed = productAdminSchema.safeParse(rawInput)
    if (!parsed.success) {
      const errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'general')
        if (!errors[key]) errors[key] = issue.message
      }
      return { ok: false, errors, message: parsed.error.issues[0]?.message || 'Data produk tidak valid.' }
    }

    const data = parsed.data

    if (isApiEnabled()) {
      try {
        const endpoint = editingId ? `/admin/products/${editingId}` : '/admin/products'
        const method = editingId ? 'PUT' : 'POST'
        const res = await apiRequest(endpoint, { method, body: data })
        if (Array.isArray(res?.products)) products.value = res.products
        return {
          ok: true,
          message: editingId
            ? `Produk "${data.name}" berhasil diperbarui di MySQL.`
            : `Produk "${data.name}" berhasil ditambahkan ke MySQL.`,
        }
      } catch (err) {
        return {
          ok: false,
          errors: err.data?.errors || {},
          message: err.message,
        }
      }
    }

    const duplicateSku = products.value.find(
      (p) => p.sku.toUpperCase() === data.sku && p.id !== editingId
    )
    if (duplicateSku) {
      return {
        ok: false,
        errors: { sku: `SKU "${data.sku}" sudah digunakan produk lain.` },
        message: `SKU "${data.sku}" sudah digunakan produk lain.`,
      }
    }

    const variantTotalStock =
      data.variants && data.variants.length > 0
        ? data.variants.reduce((sum, v) => sum + Number(v.stock || 0), 0)
        : data.stock

    const normalizedRecord = {
      id: editingId || Date.now(),
      name: data.name,
      slug:
        editingId
          ? products.value.find((p) => p.id === editingId)?.slug || `${slugify(data.name)}-${editingId}`
          : `${slugify(data.name)}-${String(Date.now()).slice(-4)}`,
      sku: data.sku,
      category: data.category,
      categoryLabel: findCategoryLabel(data.category),
      price: data.price,
      isFlashSale: data.isFlashSale,
      flashSalePrice: data.isFlashSale ? data.flashSalePrice : null,
      flashSaleEndsOffsetHours: 5,
      isFeatured: data.isFeatured,
      isPreorder: data.isPreorder,
      isMitra: data.isMitra,
      partnerName: data.isMitra ? data.partnerName : null,
      stock: variantTotalStock,
      emoji: data.emoji || '🛍️',
      imageUrl: data.imageUrl || null,
      badgeColor: data.isMitra ? '#E51F2C' : '#014530',
      description: data.description,
      variants: data.variants || [],
    }

    if (editingId) {
      const idx = products.value.findIndex((p) => p.id === editingId)
      if (idx === -1) return { ok: false, errors: {}, message: 'Produk tidak ditemukan.' }
      products.value[idx] = normalizedRecord
      return { ok: true, product: normalizedRecord, message: `Produk "${normalizedRecord.name}" berhasil diperbarui.` }
    }

    products.value.unshift(normalizedRecord)
    return { ok: true, product: normalizedRecord, message: `Produk "${normalizedRecord.name}" berhasil ditambahkan.` }
  }

  async function quickUpdateProduct(productId, patch) {
    if (isApiEnabled()) {
      try {
        const res = await apiRequest(`/admin/products/${productId}`, { method: 'PATCH', body: patch })
        if (Array.isArray(res?.products)) products.value = res.products
        return { ok: true }
      } catch (err) {
        return { ok: false, message: err.message }
      }
    }
    const prod = products.value.find((p) => p.id === productId)
    if (!prod) return { ok: false, message: 'Produk tidak ditemukan.' }
    Object.assign(prod, patch)
    return { ok: true, product: prod }
  }

  async function deleteProduct(productId) {
    if (isApiEnabled()) {
      try {
        const prodName = products.value.find((p) => p.id === productId)?.name || 'Produk'
        const res = await apiRequest(`/admin/products/${productId}`, { method: 'DELETE' })
        if (Array.isArray(res?.products)) products.value = res.products
        return { ok: true, message: `"${prodName}" dihapus dari MySQL.` }
      } catch (err) {
        return { ok: false, message: err.message }
      }
    }
    const idx = products.value.findIndex((p) => p.id === productId)
    if (idx === -1) return { ok: false, message: 'Produk tidak ditemukan.' }
    const [removed] = products.value.splice(idx, 1)
    return { ok: true, message: `Produk "${removed.name}" dihapus.` }
  }

  async function savePaymentSettings(rawInput) {
    const parsed = paymentSettingsSchema.safeParse(rawInput)
    if (!parsed.success) {
      const errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'general')
        if (!errors[key]) errors[key] = issue.message
      }
      return {
        ok: false,
        errors,
        message: parsed.error.issues[0]?.message || 'Pengaturan pembayaran tidak valid.',
      }
    }

    const d = parsed.data

    if (isApiEnabled()) {
      try {
        const res = await apiRequest('/admin/settings', { method: 'PUT', body: d })
        if (res?.settings) settings.value = res.settings
        return { ok: true, message: 'Pengaturan pembayaran, QRIS, & COD tersimpan ke MySQL.' }
      } catch (err) {
        return { ok: false, errors: err.data?.errors || {}, message: err.message }
      }
    }

    const cleanWa = normalizeIndonesianPhone(d.waAdmin) || d.waAdmin
    const qrisMeta = d.baseStaticQris ? parseAndValidateQris(d.baseStaticQris) : null
    settings.value.waAdmin = cleanWa
    settings.value.qris = {
      ...settings.value.qris,
      enabled: d.qrisEnabled,
      mode: d.qrisMode,
      baseStaticQris: d.baseStaticQris || DEFAULT_STATIC_QRIS,
      merchantName: d.merchantName,
      merchantCity: d.merchantCity,
      nmid: d.nmid,
      acquirer: qrisMeta?.valid ? qrisMeta.acquirer : settings.value.qris.acquirer,
      postalCode: d.postalCode,
      expiryMinutes: d.expiryMinutes,
      staticImageUrl: d.staticQrisImageUrl || null,
    }
    settings.value.cod = {
      ...settings.value.cod,
      enabled: d.codEnabled,
      maxOrderTotal: d.codMaxOrderTotal,
      maxCashNominal: d.codMaxCashNominal,
      courierFeePekalongan: d.courierFeePekalongan,
    }
    return { ok: true, message: 'Pengaturan pembayaran, QRIS, & COD berhasil disimpan.' }
  }

  async function saveCoupon(rawInput) {
    const parsed = couponAdminSchema.safeParse(rawInput)
    if (!parsed.success) {
      const errors = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || 'general')
        if (!errors[key]) errors[key] = issue.message
      }
      return { ok: false, errors, message: parsed.error.issues[0]?.message || 'Data kupon tidak valid.' }
    }
    const d = parsed.data

    if (isApiEnabled()) {
      try {
        const res = await apiRequest('/admin/coupons', { method: 'POST', body: d })
        if (Array.isArray(res?.coupons)) coupons.value = res.coupons
        return { ok: true, message: `Kupon ${d.code} tersimpan ke MySQL.` }
      } catch (err) {
        return { ok: false, errors: {}, message: err.message }
      }
    }

    const existingIdx = coupons.value.findIndex((c) => c.code === d.code)
    if (existingIdx !== -1) {
      coupons.value[existingIdx] = d
      return { ok: true, message: `Kupon ${d.code} diperbarui.` }
    }
    coupons.value.unshift(d)
    return { ok: true, message: `Kupon ${d.code} ditambahkan.` }
  }

  async function toggleCouponActive(code) {
    if (isApiEnabled()) {
      try {
        const res = await apiRequest(`/admin/coupons/${encodeURIComponent(code)}/toggle`, { method: 'PATCH' })
        if (Array.isArray(res?.coupons)) coupons.value = res.coupons
      } catch {
        // Ignore
      }
      return
    }
    const c = coupons.value.find((x) => x.code === code)
    if (c) c.active = !c.active
  }

  async function deleteCoupon(code) {
    if (isApiEnabled()) {
      try {
        const res = await apiRequest(`/admin/coupons/${encodeURIComponent(code)}`, { method: 'DELETE' })
        if (Array.isArray(res?.coupons)) coupons.value = res.coupons
      } catch {
        // Ignore
      }
      return
    }
    coupons.value = coupons.value.filter((x) => x.code !== code)
  }

  async function saveHeroBanners(banners) {
    if (!Array.isArray(banners) || banners.length === 0) {
      return { ok: false, message: 'Minimal harus ada 1 slide Hero Banner.' }
    }
    if (isApiEnabled()) {
      try {
        const res = await apiRequest('/admin/hero', {
          method: 'PUT',
          body: { banners },
        })
        if (res?.settings) {
          settings.value = res.settings
        } else if (Array.isArray(res?.heroBanners)) {
          settings.value = { ...settings.value, heroBanners: res.heroBanners }
        }
        return { ok: true, message: 'Hero Banner berhasil disimpan ke database.' }
      } catch (err) {
        return { ok: false, message: err.message || 'Gagal menyimpan Hero Banner.' }
      }
    }
    settings.value = { ...settings.value, heroBanners: cloneDeep(banners) }
    return { ok: true, message: 'Hero Banner berhasil disimpan.' }
  }

  async function resetHeroBanners() {
    if (isApiEnabled()) {
      try {
        const res = await apiRequest('/admin/hero', {
          method: 'PUT',
          body: { banners: null },
        })
        if (res?.settings) settings.value = res.settings
        else settings.value = { ...settings.value, heroBanners: null }
        return { ok: true, message: 'Hero Banner dikembalikan ke pengaturan default.' }
      } catch (err) {
        return { ok: false, message: err.message || 'Gagal mereset Hero Banner.' }
      }
    }
    settings.value = { ...settings.value, heroBanners: null }
    return { ok: true, message: 'Hero Banner dikembalikan ke pengaturan default.' }
  }

  async function resetCatalogToDefault() {
    if (isApiEnabled()) {
      const res = await apiRequest('/admin/reset', { method: 'POST' })
      if (Array.isArray(res?.products)) products.value = res.products
      if (res?.settings) settings.value = res.settings
      if (Array.isArray(res?.coupons)) coupons.value = res.coupons
      return
    }
    products.value = cloneDeep(PRODUCTS)
    settings.value = buildDefaultSettings()
    coupons.value = cloneDeep(COUPONS)
  }

  return {
    products,
    settings,
    coupons,
    activeCoupons,
    heroBanners,
    dbConnected,
    isLoaded,
    initFromServer,
    saveProduct,
    quickUpdateProduct,
    deleteProduct,
    savePaymentSettings,
    saveHeroBanners,
    resetHeroBanners,
    saveCoupon,
    toggleCouponActive,
    deleteCoupon,
    resetCatalogToDefault,
  }
})

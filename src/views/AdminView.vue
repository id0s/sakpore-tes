<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  ShieldCheck,
  QrCode,
  Banknote,
  PackageCheck,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Package,
  CreditCard,
  Tag,
  Plus,
  Pencil,
  Trash2,
  Upload,
  RotateCcw,
  Zap,
  AlertCircle,
  Search,
  X,
  LogOut,
  KeyRound,
  Image as ImageIcon,
  Sparkles,
  ArrowRight,
  ChevronUp,
  ChevronDown,
} from 'lucide-vue-next'
import { CATEGORIES } from '@/data/catalog'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import { useCatalogStore } from '@/stores/catalog'
import { ORDER_STATUS_META, useOrdersStore } from '@/stores/orders'
import { useToastStore } from '@/stores/toast'
import { formatDateTimeID, formatRupiah, getEffectivePrice } from '@/utils/formatters'
import { buildDynamicQrisPayload, decodeQrisFromImageFile, DEFAULT_STATIC_QRIS, generateQrisDataUrl } from '@/utils/qris'
import { parseRupiahInput, validateProofImageFile } from '@/utils/validation'

const router = useRouter()
const authStore = useAuthStore()
const cartStore = useCartStore()
const catalogStore = useCatalogStore()
const ordersStore = useOrdersStore()
const toast = useToastStore()

onMounted(async () => {
  const valid = await authStore.verifySessionWithServer()
  if (!valid) {
    router.replace('/admin/login')
    return
  }
  await catalogStore.initFromServer()
  await ordersStore.fetchAllAdminOrders()
  syncPaymentFormFromStore()
  syncHeroDraftsFromStore()
})

// ==========================================
// 0. ADMIN ACCOUNT ACTIONS (LOGOUT & PASSWORD)
// ==========================================
const showPasswordModal = ref(false)
const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})
const passwordErrors = ref({})

function handleLogout() {
  authStore.logout()
  toast.info('Anda telah keluar dari Panel Admin.')
  router.replace('/admin/login')
}

async function submitChangePassword() {
  passwordErrors.value = {}
  const res = await authStore.changePassword({
    currentPassword: passwordForm.currentPassword,
    newPassword: passwordForm.newPassword,
    confirmPassword: passwordForm.confirmPassword,
  })
  if (!res.ok) {
    passwordErrors.value = res.errors || {}
    toast.error(res.message)
    return
  }
  toast.success(res.message)
  showPasswordModal.value = false
  Object.assign(passwordForm, {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
}

const activeTab = ref('products') // 'orders' | 'products' | 'payment' | 'coupons'

// ==========================================
// 1. ORDERS TAB STATE
// ==========================================
const filterPayment = ref('ALL')

const filteredOrders = computed(() => {
  if (filterPayment.value === 'ALL') return ordersStore.orders
  return ordersStore.orders.filter((o) => o.paymentMethod === filterPayment.value)
})

const totalRevenue = computed(() =>
  ordersStore.orders
    .filter((o) => !['CANCELLED', 'CANCELLED_BY_CUSTOMER'].includes(o.status))
    .reduce((sum, o) => sum + o.totalAmount, 0)
)
const qrisCount = computed(() => ordersStore.orders.filter((o) => o.paymentMethod === 'QRIS').length)
const codCount = computed(() => ordersStore.orders.filter((o) => o.paymentMethod === 'COD').length)

async function advanceStatus(orderCode, nextStatus) {
  const res = await ordersStore.updateOrderStatus(orderCode, nextStatus)
  if (res.ok) {
    toast.success(`Pesanan #${orderCode} diperbarui ke ${ORDER_STATUS_META[nextStatus].label}`)
  } else if (res.message) {
    toast.error(res.message)
  }
}

// ==========================================
// 2. PRODUCTS & PRICING TAB STATE
// ==========================================
const productSearch = ref('')
const productCatFilter = ref('all')
const productQuickFilter = ref('all') // 'all' | 'flash' | 'low_stock' | 'mitra'
const productViewMode = ref('cards') // 'cards' | 'table'
const showProductModal = ref(false)
const editingProductId = ref(null)
const productFormErrors = ref({})
const deleteTarget = ref(null)
const isDeletingProduct = ref(false)

const EMOJI_PRESETS = ['🧋', '🍱', '👜', '🥛', '🍜', '💧', '✏️', '🍘', '🍯', '📓', '🧀', '🛍️', '🔑', '🧁', '☕', '🥐']

const productForm = reactive({
  name: '',
  sku: '',
  category: 'makanan',
  price: 5000,
  isFlashSale: false,
  flashSalePrice: 4000,
  stock: 20,
  emoji: '🛍️',
  imageUrl: null,
  isFeatured: false,
  isPreorder: false,
  isMitra: false,
  partnerName: '',
  description: '',
  variants: [],
})

const productStats = computed(() => {
  const all = catalogStore.products
  return {
    total: all.length,
    flash: all.filter((p) => p.isFlashSale).length,
    lowStock: all.filter((p) => p.stock <= 5).length,
    mitra: all.filter((p) => p.isMitra).length,
  }
})

const filteredProducts = computed(() => {
  const q = productSearch.value.trim().toLowerCase()
  return catalogStore.products.filter((p) => {
    if (productCatFilter.value !== 'all' && p.category !== productCatFilter.value) return false
    if (productQuickFilter.value === 'flash' && !p.isFlashSale) return false
    if (productQuickFilter.value === 'low_stock' && p.stock > 5) return false
    if (productQuickFilter.value === 'mitra' && !p.isMitra) return false
    if (!q) return true
    return `${p.name} ${p.sku} ${p.partnerName || ''}`.toLowerCase().includes(q)
  })
})

function openAddProductModal() {
  editingProductId.value = null
  productFormErrors.value = {}
  Object.assign(productForm, {
    name: '',
    sku: `SKP-${String(Math.floor(100 + Math.random() * 900))}`,
    category: 'makanan',
    price: 5000,
    isFlashSale: false,
    flashSalePrice: 4000,
    stock: 25,
    emoji: '🛍️',
    imageUrl: null,
    isFeatured: false,
    isPreorder: false,
    isMitra: false,
    partnerName: '',
    description: '',
    variants: [],
  })
  showProductModal.value = true
}

function openEditProductModal(product) {
  editingProductId.value = product.id
  productFormErrors.value = {}
  Object.assign(productForm, {
    name: product.name,
    sku: product.sku,
    category: product.category,
    price: product.price,
    isFlashSale: Boolean(product.isFlashSale),
    flashSalePrice: product.flashSalePrice || Math.max(500, Math.round(product.price * 0.85)),
    stock: product.stock,
    emoji: product.emoji || '🛍️',
    imageUrl: product.imageUrl || null,
    isFeatured: Boolean(product.isFeatured),
    isPreorder: Boolean(product.isPreorder),
    isMitra: Boolean(product.isMitra),
    partnerName: product.partnerName || '',
    description: product.description || '',
    variants: (product.variants || []).map((v) => ({ ...v })),
  })
  showProductModal.value = true
}

function addVariantRow() {
  productForm.variants.push({
    id: `var-${Date.now()}-${productForm.variants.length + 1}`,
    name: '',
    priceDelta: 0,
    stock: 10,
  })
}

function removeVariantRow(index) {
  productForm.variants.splice(index, 1)
}

function handleProductImageUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const check = validateProofImageFile(file)
  if (!check.valid) {
    toast.error(check.error)
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    productForm.imageUrl = String(reader.result || '')
    toast.success('Foto produk berhasil dimuat.')
  }
  reader.readAsDataURL(file)
}

async function submitProductForm() {
  productFormErrors.value = {}
  const payload = {
    name: productForm.name,
    sku: productForm.sku,
    category: productForm.category,
    price: parseRupiahInput(productForm.price),
    isFlashSale: productForm.isFlashSale,
    flashSalePrice: productForm.isFlashSale ? parseRupiahInput(productForm.flashSalePrice) : null,
    stock: parseRupiahInput(productForm.stock),
    emoji: productForm.emoji,
    imageUrl: productForm.imageUrl,
    isFeatured: productForm.isFeatured,
    isPreorder: productForm.isPreorder,
    isMitra: productForm.isMitra,
    partnerName: productForm.isMitra ? productForm.partnerName : null,
    description: productForm.description,
    variants: productForm.variants.map((v) => ({
      id: v.id,
      name: v.name,
      priceDelta: parseRupiahInput(v.priceDelta),
      stock: parseRupiahInput(v.stock),
    })),
  }

  const res = await catalogStore.saveProduct(payload, editingProductId.value)
  if (!res.ok) {
    productFormErrors.value = res.errors || {}
    toast.error(res.message)
    return
  }
  toast.success(res.message)
  showProductModal.value = false
}

async function handleQuickStockDelta(product, delta) {
  const next = Math.max(0, Number(product.stock || 0) + delta)
  const res = await catalogStore.quickUpdateProduct(product.id, { stock: next })
  if (!res.ok && res.message) {
    toast.error(res.message)
  }
}

async function handleToggleFlag(product, patch) {
  const res = await catalogStore.quickUpdateProduct(product.id, patch)
  if (!res.ok && res.message) {
    toast.error(res.message)
  }
}

function requestDeleteProduct(product) {
  deleteTarget.value = product
}

async function confirmDeleteProduct() {
  if (!deleteTarget.value || isDeletingProduct.value) return
  isDeletingProduct.value = true
  const target = deleteTarget.value
  try {
    const res = await catalogStore.deleteProduct(target.id)
    if (res.ok) {
      // Remove orphaned cart/wishlist items if any
      cartStore.items = cartStore.items.filter((i) => i.productId !== target.id)
      cartStore.wishlistIds = cartStore.wishlistIds.filter((id) => id !== target.id)
      toast.success(res.message)
      deleteTarget.value = null
    } else {
      toast.error(res.message || 'Gagal menghapus produk.')
    }
  } finally {
    isDeletingProduct.value = false
  }
}

async function handleResetCatalog() {
  await catalogStore.resetCatalogToDefault()
  syncPaymentFormFromStore()
  toast.info('Data barang, kupon, & pengaturan pembayaran dikembalikan ke awal.')
}

// ==========================================
// 3. PAYMENT & QRIS SETTINGS TAB STATE
// ==========================================
const paymentForm = reactive({
  qrisEnabled: true,
  codEnabled: true,
  qrisMode: 'DYNAMIC_EMV',
  baseStaticQris: DEFAULT_STATIC_QRIS,
  merchantName: '',
  merchantCity: '',
  nmid: '',
  postalCode: '',
  expiryMinutes: 15,
  staticQrisImageUrl: null,
  codMaxOrderTotal: 1000000,
  codMaxCashNominal: 5000000,
  courierFeePekalongan: 5000,
  waAdmin: '',
})
const paymentErrors = ref({})
const previewQrDataUrl = ref('')

function syncPaymentFormFromStore() {
  const s = catalogStore.settings
  Object.assign(paymentForm, {
    qrisEnabled: s.qris?.enabled !== false,
    codEnabled: s.cod?.enabled !== false,
    qrisMode: s.qris?.mode || 'DYNAMIC_EMV',
    baseStaticQris: s.qris?.baseStaticQris || DEFAULT_STATIC_QRIS,
    merchantName: s.qris?.merchantName || 'Zhar store',
    merchantCity: s.qris?.merchantCity || 'PEKALONGAN',
    nmid: s.qris?.nmid || 'ID1026637793641',
    postalCode: s.qris?.postalCode || '51111',
    expiryMinutes: s.qris?.expiryMinutes || 15,
    staticQrisImageUrl: s.qris?.staticImageUrl || null,
    codMaxOrderTotal: s.cod?.maxOrderTotal ?? 1000000,
    codMaxCashNominal: s.cod?.maxCashNominal ?? 5000000,
    courierFeePekalongan: s.cod?.courierFeePekalongan ?? 5000,
    waAdmin: s.waAdmin || '6281252607608',
  })
}
syncPaymentFormFromStore()

watch(
  () => [
    paymentForm.qrisMode,
    paymentForm.baseStaticQris,
    paymentForm.merchantName,
    paymentForm.merchantCity,
    paymentForm.nmid,
    paymentForm.postalCode,
    paymentForm.staticQrisImageUrl,
  ],
  async () => {
    if (paymentForm.qrisMode === 'STATIC_IMAGE' && paymentForm.staticQrisImageUrl) {
      previewQrDataUrl.value = paymentForm.staticQrisImageUrl
      return
    }
    try {
      const payload = buildDynamicQrisPayload({
        amount: 15000,
        orderCode: 'PREVIEW-ADMIN',
        baseStaticQris: paymentForm.baseStaticQris,
        merchantName: paymentForm.merchantName || null,
        merchantCity: paymentForm.merchantCity || null,
        nmid: paymentForm.nmid || null,
        postalCode: paymentForm.postalCode || null,
      })
      previewQrDataUrl.value = await generateQrisDataUrl(payload)
    } catch {
      previewQrDataUrl.value = ''
    }
  },
  { immediate: true }
)

async function handleDecodeStaticQrisUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const check = validateProofImageFile(file)
  if (!check.valid) {
    toast.error(check.error)
    event.target.value = ''
    return
  }
  const decoded = await decodeQrisFromImageFile(file)
  if (!decoded.ok) {
    toast.error(decoded.error)
    event.target.value = ''
    return
  }
  paymentForm.baseStaticQris = decoded.raw
  paymentForm.merchantName = decoded.parsed.merchantName
  paymentForm.merchantCity = decoded.parsed.merchantCity
  paymentForm.nmid = decoded.parsed.nmid
  if (decoded.parsed.postalCode) {
    paymentForm.postalCode = decoded.parsed.postalCode
  }
  paymentForm.qrisMode = 'DYNAMIC_EMV'
  paymentErrors.value = {}
  toast.success(`QRIS "${decoded.parsed.merchantName}" berhasil didekode & siap dikonversi ke QRIS Dinamis!`)
}

function handleStaticQrisUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const check = validateProofImageFile(file)
  if (!check.valid) {
    toast.error(check.error)
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    paymentForm.staticQrisImageUrl = String(reader.result || '')
    toast.success('Gambar QRIS toko berhasil diunggah.')
  }
  reader.readAsDataURL(file)
}

async function submitPaymentSettings() {
  paymentErrors.value = {}
  const res = await catalogStore.savePaymentSettings({
    qrisEnabled: paymentForm.qrisEnabled,
    codEnabled: paymentForm.codEnabled,
    qrisMode: paymentForm.qrisMode,
    baseStaticQris: paymentForm.baseStaticQris,
    merchantName: paymentForm.merchantName,
    merchantCity: paymentForm.merchantCity,
    nmid: paymentForm.nmid,
    postalCode: paymentForm.postalCode,
    expiryMinutes: parseRupiahInput(paymentForm.expiryMinutes),
    staticQrisImageUrl: paymentForm.staticQrisImageUrl,
    codMaxOrderTotal: parseRupiahInput(paymentForm.codMaxOrderTotal),
    codMaxCashNominal: parseRupiahInput(paymentForm.codMaxCashNominal),
    courierFeePekalongan: parseRupiahInput(paymentForm.courierFeePekalongan),
    waAdmin: paymentForm.waAdmin,
  })
  if (!res.ok) {
    paymentErrors.value = res.errors || {}
    toast.error(res.message)
    return
  }
  toast.success(res.message)
}

// ==========================================
// 4. COUPONS TAB STATE
// ==========================================
const couponForm = reactive({
  code: '',
  type: 'percent',
  value: 10,
  maxDiscount: 15000,
  minOrder: 20000,
  label: '',
  active: true,
})
const couponErrors = ref({})

async function submitCouponForm() {
  couponErrors.value = {}
  const res = await catalogStore.saveCoupon({
    code: couponForm.code,
    type: couponForm.type,
    value: parseRupiahInput(couponForm.value),
    maxDiscount: parseRupiahInput(couponForm.maxDiscount),
    minOrder: parseRupiahInput(couponForm.minOrder),
    label: couponForm.label,
    active: couponForm.active,
  })
  if (!res.ok) {
    couponErrors.value = res.errors || {}
    toast.error(res.message)
    return
  }
  toast.success(res.message)
  Object.assign(couponForm, {
    code: '',
    type: 'percent',
    value: 10,
    maxDiscount: 15000,
    minOrder: 20000,
    label: '',
    active: true,
  })
}

// ==========================================
// 5. HERO & BANNER CUSTOMIZATION TAB STATE
// ==========================================
const HERO_IMAGE_PRESETS = [
  { label: 'Depan Sakpore Senja', url: '/banners/hero-sakpore-front.webp' },
  { label: 'Gedung SMKN 2 HD', url: '/banners/hero-smkn2.webp' },
  { label: 'Ilustrasi Flash Sale', url: '/banners/hero-flashsale.webp' },
  { label: 'Ilustrasi UMKM Mitra', url: '/banners/hero-mitra.webp' },
]

const heroDrafts = ref([])
const selectedHeroIdx = ref(0)
const isSavingHero = ref(false)

function normalizeHeroDraft(b, idx = 0) {
  return {
    id: b.id || `banner-${idx + 1}`,
    image: b.image || '/banners/hero-sakpore-front.webp',
    badge: b.badge || 'Teaching Factory • SMKN 2 Pekalongan',
    titlePrefix: b.titlePrefix ?? '',
    titleHighlight: b.titleHighlight || 'Swalayan Sakpore.',
    subtitle: b.subtitle || '',
    highlights: Array.isArray(b.highlights) ? [...b.highlights] : [],
    showHighlights: Boolean(b.showHighlights),
    ctaLabel: b.ctaLabel || 'Jelajahi Katalog',
    ctaTo: b.ctaTo || '/katalog',
    accent: b.accent === 'red' ? 'red' : 'green',
    textAlign: b.textAlign === 'right' ? 'right' : 'left',
    posX: Number.isFinite(Number(b.posX)) ? Number(b.posX) : b.textAlign === 'right' ? 0 : 100,
    posY: Number.isFinite(Number(b.posY)) ? Number(b.posY) : b.textAlign === 'right' ? 20 : 50,
    overlayOpacity: Number.isFinite(Number(b.overlayOpacity)) ? Number(b.overlayOpacity) : 85,
    blurPx: Number.isFinite(Number(b.blurPx)) ? Number(b.blurPx) : 0,
    showVignette: Boolean(b.showVignette),
  }
}

function syncHeroDraftsFromStore() {
  const list = catalogStore.heroBanners || []
  heroDrafts.value = list.map((b, i) => normalizeHeroDraft(b, i))
  if (selectedHeroIdx.value >= heroDrafts.value.length) {
    selectedHeroIdx.value = Math.max(0, heroDrafts.value.length - 1)
  }
}

syncHeroDraftsFromStore()

const activeHero = computed(() => heroDrafts.value[selectedHeroIdx.value] || heroDrafts.value[0] || null)

const activeHeroPreviewImgStyle = computed(() => {
  const b = activeHero.value
  if (!b) return {}
  const blur = Number(b.blurPx ?? 0)
  return {
    objectPosition: `${b.posX ?? 50}% ${b.posY ?? 50}%`,
    filter: blur > 0 ? `blur(${blur}px)` : undefined,
    transform: blur > 0 ? 'scale(1.03)' : undefined,
  }
})

const activeHeroPreviewScrimStyle = computed(() => {
  const b = activeHero.value
  if (!b) return {}
  const op = Math.max(0, Math.min(95, Number(b.overlayOpacity ?? 85))) / 100
  const mid = +(op * 0.65).toFixed(2)
  const low = +(op * 0.12).toFixed(2)
  const rgb = b.accent === 'red' ? '127, 15, 23' : '2, 36, 28'
  const dir = b.textAlign === 'right' ? 'to right' : 'to left'
  return {
    background: `linear-gradient(${dir}, rgba(${rgb}, ${low}) 0%, rgba(${rgb}, ${mid}) 48%, rgba(${rgb}, ${op}) 100%)`,
  }
})

function addHeroSlide() {
  if (heroDrafts.value.length >= 6) {
    toast.error('Maksimal 6 slide Hero Banner.')
    return
  }
  const idx = heroDrafts.value.length + 1
  heroDrafts.value.push(
    normalizeHeroDraft(
      {
        id: `banner-${Date.now()}`,
        image: '/banners/hero-sakpore-front.webp',
        badge: 'Promo Terbaru • SAKPORE',
        titlePrefix: 'Belanja Hemat di ',
        titleHighlight: 'Swalayan Sakpore.',
        subtitle: 'Tulis deskripsi promo atau informasi terbaru Business Center SMKN 2 Pekalongan di sini.',
        ctaLabel: 'Jelajahi Katalog',
        ctaTo: '/katalog',
        accent: 'green',
        textAlign: 'left',
        posX: 50,
        posY: 50,
        overlayOpacity: 80,
        blurPx: 0,
        showVignette: false,
        showHighlights: false,
      },
      idx
    )
  )
  selectedHeroIdx.value = heroDrafts.value.length - 1
}

function removeHeroSlide(idx) {
  if (heroDrafts.value.length <= 1) {
    toast.error('Minimal harus ada 1 slide Hero Banner.')
    return
  }
  heroDrafts.value.splice(idx, 1)
  if (selectedHeroIdx.value >= heroDrafts.value.length) {
    selectedHeroIdx.value = heroDrafts.value.length - 1
  }
}

function moveHeroSlide(idx, delta) {
  const target = idx + delta
  if (target < 0 || target >= heroDrafts.value.length) return
  const [item] = heroDrafts.value.splice(idx, 1)
  heroDrafts.value.splice(target, 0, item)
  selectedHeroIdx.value = target
}

function handleHeroImageUpload(event) {
  const file = event.target.files?.[0]
  if (!file || !activeHero.value) return
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    toast.error('Format foto harus JPG, PNG, atau WEBP.')
    event.target.value = ''
    return
  }
  if (file.size > 8 * 1024 * 1024) {
    toast.error('Ukuran foto maksimal 8 MB.')
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (activeHero.value) {
      activeHero.value.image = String(reader.result || '')
      toast.success('Foto banner dimuat ke preview. Klik "Simpan Hero Banner" untuk menerapkan.')
    }
  }
  reader.readAsDataURL(file)
  event.target.value = ''
}

async function submitHeroBanners() {
  isSavingHero.value = true
  try {
    const res = await catalogStore.saveHeroBanners(heroDrafts.value)
    if (!res.ok) {
      toast.error(res.message)
      return
    }
    syncHeroDraftsFromStore()
    toast.success(res.message)
  } finally {
    isSavingHero.value = false
  }
}

async function handleResetHeroBanners() {
  isSavingHero.value = true
  try {
    const res = await catalogStore.resetHeroBanners()
    if (!res.ok) {
      toast.error(res.message)
      return
    }
    syncHeroDraftsFromStore()
    toast.success(res.message)
  } finally {
    isSavingHero.value = false
  }
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <!-- Top Header -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <span class="text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">
          Business Center SMKN 2 Pekalongan
        </span>
        <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2">
          <ShieldCheck class="w-7 h-7 text-[#014530]" />
          Panel Admin SAKPORE
        </h1>
        <p class="text-xs sm:text-sm text-slate-500 mt-0.5">
          Kelola barang, harga &amp; promo Flash Sale, QRIS / metode pembayaran, kupon, dan pesanan masuk.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div
          v-if="authStore.currentAdmin"
          class="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#014530]"
        >
          {{ authStore.currentAdmin.name }}
          <span class="ml-1 px-1.5 py-0.5 rounded bg-[#014530] text-white text-[10px] uppercase">
            {{ authStore.currentAdmin.role === 'super_admin' ? 'Super Admin' : 'Admin' }}
          </span>
        </div>

        <button
          type="button"
          @click="showPasswordModal = true"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <KeyRound class="w-3.5 h-3.5 text-[#014530]" />
          Ganti Password
        </button>

        <button
          type="button"
          @click="handleResetCatalog"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer"
        >
          <RotateCcw class="w-3.5 h-3.5" />
          Reset Data
        </button>

        <button
          type="button"
          @click="handleLogout"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-[#E51F2C] border border-rose-200 text-[#E51F2C] hover:text-white text-xs font-extrabold transition-colors cursor-pointer"
        >
          <LogOut class="w-3.5 h-3.5" />
          Keluar
        </button>
      </div>
    </div>

    <!-- Navigation Tabs -->
    <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 p-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm">
      <button
        type="button"
        @click="activeTab = 'products'"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
        :class="activeTab === 'products' ? 'bg-[#014530] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
      >
        <Package class="w-4 h-4" />
        Barang &amp; Harga ({{ catalogStore.products.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'payment'"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
        :class="activeTab === 'payment' ? 'bg-[#014530] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
      >
        <CreditCard class="w-4 h-4" />
        QRIS &amp; Pembayaran
      </button>
      <button
        type="button"
        @click="activeTab = 'coupons'"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
        :class="activeTab === 'coupons' ? 'bg-[#014530] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
      >
        <Tag class="w-4 h-4" />
        Kupon Promo ({{ catalogStore.coupons.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'orders'"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
        :class="activeTab === 'orders' ? 'bg-[#014530] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
      >
        <PackageCheck class="w-4 h-4" />
        Pesanan Masuk ({{ ordersStore.orders.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'hero'"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
        :class="activeTab === 'hero' ? 'bg-[#014530] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'"
      >
        <ImageIcon class="w-4 h-4" />
        Hero &amp; Banner ({{ heroDrafts.length }})
      </button>
    </div>

    <!-- ===================================== -->
    <!-- TAB 1: PRODUCTS & PRICING             -->
    <!-- ===================================== -->
    <section v-if="activeTab === 'products'" class="space-y-5">
      <!-- Summary KPI Strip -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          @click="productQuickFilter = 'all'"
          class="p-4 rounded-2xl border text-left transition-all cursor-pointer"
          :class="
            productQuickFilter === 'all'
              ? 'bg-[#014530] text-white border-[#014530] shadow-sm'
              : 'bg-white border-slate-200 hover:border-slate-300'
          "
        >
          <div class="text-[11px] font-bold uppercase tracking-wider opacity-75">Total Barang</div>
          <div class="text-2xl font-extrabold mt-1">{{ productStats.total }}</div>
        </button>

        <button
          type="button"
          @click="productQuickFilter = productQuickFilter === 'flash' ? 'all' : 'flash'"
          class="p-4 rounded-2xl border text-left transition-all cursor-pointer"
          :class="
            productQuickFilter === 'flash'
              ? 'bg-[#E51F2C] text-white border-[#E51F2C] shadow-sm'
              : 'bg-white border-slate-200 hover:border-rose-200'
          "
        >
          <div class="text-[11px] font-bold uppercase tracking-wider opacity-75">Sedang Flash Sale</div>
          <div class="text-2xl font-extrabold mt-1">{{ productStats.flash }}</div>
        </button>

        <button
          type="button"
          @click="productQuickFilter = productQuickFilter === 'low_stock' ? 'all' : 'low_stock'"
          class="p-4 rounded-2xl border text-left transition-all cursor-pointer"
          :class="
            productQuickFilter === 'low_stock'
              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
              : 'bg-white border-slate-200 hover:border-amber-300'
          "
        >
          <div class="text-[11px] font-bold uppercase tracking-wider opacity-75">Stok Menipis / Habis</div>
          <div
            class="text-2xl font-extrabold mt-1"
            :class="productQuickFilter !== 'low_stock' && productStats.lowStock > 0 ? 'text-[#E51F2C]' : ''"
          >
            {{ productStats.lowStock }}
          </div>
        </button>

        <button
          type="button"
          @click="productQuickFilter = productQuickFilter === 'mitra' ? 'all' : 'mitra'"
          class="p-4 rounded-2xl border text-left transition-all cursor-pointer"
          :class="
            productQuickFilter === 'mitra'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white border-slate-200 hover:border-slate-300'
          "
        >
          <div class="text-[11px] font-bold uppercase tracking-wider opacity-75">Karya Siswa &amp; Mitra</div>
          <div class="text-2xl font-extrabold mt-1">{{ productStats.mitra }}</div>
        </button>
      </div>

      <!-- Toolbar: Search, Category, View Toggle & Add Button -->
      <div class="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
        <div class="flex flex-1 flex-wrap items-center gap-2.5">
          <div class="relative flex-1 min-w-[200px]">
            <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              v-model="productSearch"
              type="search"
              placeholder="Cari nama barang, SKU, atau nama mitra..."
              class="w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
            />
          </div>
          <select
            v-model="productCatFilter"
            class="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#014530]"
          >
            <option v-for="c in CATEGORIES" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>

          <!-- View Switcher (Desktop) -->
          <div class="hidden md:inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold">
            <button
              type="button"
              @click="productViewMode = 'cards'"
              class="px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              :class="productViewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'"
            >
              Grid Kartu
            </button>
            <button
              type="button"
              @click="productViewMode = 'table'"
              class="px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              :class="productViewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'"
            >
              Tabel
            </button>
          </div>
        </div>

        <button
          type="button"
          @click="openAddProductModal"
          class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E51F2C] hover:bg-[#c51722] text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer shrink-0"
        >
          <Plus class="w-4 h-4" />
          Tambah Barang Baru
        </button>
      </div>

      <!-- Empty Filtered State -->
      <div
        v-if="filteredProducts.length === 0"
        class="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3"
      >
        <div class="text-4xl">📦</div>
        <div class="text-base font-extrabold text-slate-900">Tidak Ada Barang yang Cocok</div>
        <p class="text-xs text-slate-500">Ubah kata kunci pencarian atau reset filter kategori di atas.</p>
        <button
          type="button"
          @click="
            productSearch = '';
            productCatFilter = 'all';
            productQuickFilter = 'all';
          "
          class="px-4 py-2 rounded-xl bg-[#014530] text-white text-xs font-bold cursor-pointer"
        >
          Tampilkan Semua Barang
        </button>
      </div>

      <!-- CARD GRID VIEW (Always on Mobile, or when Grid Kartu selected on Desktop) -->
      <div
        v-else-if="productViewMode === 'cards'"
        class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      >
        <div
          v-for="p in filteredProducts"
          :key="p.id"
          class="rounded-2xl bg-white border border-slate-200 hover:border-[#014530]/40 p-4 flex flex-col justify-between gap-4 shadow-xs transition-all"
        >
          <!-- Top: Thumb + Identity + Price -->
          <div class="flex items-start gap-3.5">
            <div
              class="w-16 h-16 rounded-2xl border border-slate-200 flex items-center justify-center overflow-hidden shrink-0"
              :class="p.badgeColor === '#E51F2C' ? 'bg-rose-50' : 'bg-emerald-50'"
            >
              <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.name" class="w-full h-full object-cover" />
              <span v-else class="text-3xl">{{ p.emoji }}</span>
            </div>

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                  {{ p.categoryLabel }}
                </span>
                <span class="text-[10px] font-mono text-slate-400">{{ p.sku }}</span>
              </div>

              <h3 class="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2">
                {{ p.name }}
              </h3>

              <div class="flex items-baseline gap-2 pt-0.5">
                <span class="text-base font-extrabold text-[#014530]">
                  {{ formatRupiah(getEffectivePrice(p)) }}
                </span>
                <span v-if="p.isFlashSale && p.flashSalePrice" class="text-xs text-slate-400 line-through">
                  {{ formatRupiah(p.price) }}
                </span>
              </div>

              <div v-if="p.isMitra" class="text-[11px] font-semibold text-[#E51F2C] truncate">
                Mitra: {{ p.partnerName }}
              </div>
            </div>
          </div>

          <!-- Middle: Quick Flags & Stock Stepper -->
          <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                @click="handleToggleFlag(p, { isFeatured: !p.isFeatured })"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors"
                :class="
                  p.isFeatured
                    ? 'bg-emerald-50 border-emerald-300 text-[#014530]'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                "
              >
                ★ Unggulan
              </button>
              <button
                type="button"
                @click="
                  handleToggleFlag(p, {
                    isFlashSale: !p.isFlashSale,
                    flashSalePrice: !p.isFlashSale
                      ? p.flashSalePrice || Math.max(500, Math.round(p.price * 0.85))
                      : null,
                  })
                "
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors"
                :class="
                  p.isFlashSale
                    ? 'bg-rose-50 border-rose-300 text-[#E51F2C]'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                "
              >
                <Zap class="w-3 h-3" />
                Promo
              </button>
            </div>

            <div class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 text-xs">
              <span class="text-[10px] font-bold text-slate-500 mr-0.5">Stok</span>
              <button
                type="button"
                @click="handleQuickStockDelta(p, -1)"
                class="w-6 h-6 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 font-extrabold text-slate-700 cursor-pointer"
              >
                -
              </button>
              <span
                class="w-8 text-center font-extrabold"
                :class="p.stock <= 5 ? 'text-[#E51F2C]' : 'text-slate-900'"
              >
                {{ p.stock }}
              </span>
              <button
                type="button"
                @click="handleQuickStockDelta(p, 1)"
                class="w-6 h-6 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 font-extrabold text-slate-700 cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <!-- Bottom: Clear Edit & Delete Actions -->
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              @click="openEditProductModal(p)"
              class="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-[#014530] text-xs font-bold text-slate-700 hover:text-[#014530] cursor-pointer transition-colors"
            >
              <Pencil class="w-3.5 h-3.5" />
              Edit Barang
            </button>
            <button
              type="button"
              @click="requestDeleteProduct(p)"
              class="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-[#E51F2C] text-xs font-bold text-[#E51F2C] hover:text-white cursor-pointer transition-colors"
            >
              <Trash2 class="w-3.5 h-3.5" />
              Hapus
            </button>
          </div>
        </div>
      </div>

      <!-- COMPACT TABLE VIEW (Optional on Desktop) -->
      <div v-else class="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-sm">
        <div class="overflow-x-auto">
          <table class="w-full text-xs sm:text-sm">
            <thead class="bg-slate-50 text-slate-500 text-left border-b border-slate-200">
              <tr>
                <th class="py-3 px-4 font-extrabold">Produk &amp; SKU</th>
                <th class="py-3 px-4 font-extrabold">Kategori</th>
                <th class="py-3 px-4 font-extrabold">Harga &amp; Promo</th>
                <th class="py-3 px-4 font-extrabold text-center">Stok</th>
                <th class="py-3 px-4 font-extrabold">Status</th>
                <th class="py-3 px-4 font-extrabold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="p in filteredProducts" :key="p.id" class="hover:bg-slate-50/70">
                <td class="py-3 px-4">
                  <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-xl bg-emerald-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                      <img v-if="p.imageUrl" :src="p.imageUrl" :alt="p.name" class="w-full h-full object-cover" />
                      <span v-else class="text-2xl">{{ p.emoji }}</span>
                    </div>
                    <div class="min-w-0">
                      <div class="font-extrabold text-slate-900 truncate max-w-[240px]">{{ p.name }}</div>
                      <div class="text-[11px] font-mono text-slate-400">{{ p.sku }}</div>
                    </div>
                  </div>
                </td>
                <td class="py-3 px-4">
                  <span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                    {{ p.categoryLabel }}
                  </span>
                  <div v-if="p.isMitra" class="text-[10px] text-[#E51F2C] font-bold mt-1">
                    Mitra: {{ p.partnerName }}
                  </div>
                </td>
                <td class="py-3 px-4">
                  <div class="font-extrabold text-[#014530]">{{ formatRupiah(getEffectivePrice(p)) }}</div>
                  <div v-if="p.isFlashSale && p.flashSalePrice" class="text-[11px] text-slate-400 line-through">
                    {{ formatRupiah(p.price) }}
                  </div>
                </td>
                <td class="py-3 px-4 text-center">
                  <div class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-1.5 py-1">
                    <button
                      type="button"
                      @click="handleQuickStockDelta(p, -1)"
                      class="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                    >
                      -
                    </button>
                    <span class="w-8 text-center font-extrabold" :class="p.stock <= 5 ? 'text-[#E51F2C]' : ''">
                      {{ p.stock }}
                    </span>
                    <button
                      type="button"
                      @click="handleQuickStockDelta(p, 1)"
                      class="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </td>
                <td class="py-3 px-4">
                  <div class="flex flex-wrap gap-1">
                    <button
                      type="button"
                      @click="handleToggleFlag(p, { isFeatured: !p.isFeatured })"
                      class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer"
                      :class="
                        p.isFeatured
                          ? 'bg-emerald-50 border-emerald-300 text-[#014530]'
                          : 'bg-white border-slate-200 text-slate-400'
                      "
                    >
                      Unggulan
                    </button>
                    <button
                      type="button"
                      @click="
                        handleToggleFlag(p, {
                          isFlashSale: !p.isFlashSale,
                          flashSalePrice: !p.isFlashSale
                            ? p.flashSalePrice || Math.max(500, Math.round(p.price * 0.85))
                            : null,
                        })
                      "
                      class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer"
                      :class="
                        p.isFlashSale
                          ? 'bg-rose-50 border-rose-300 text-[#E51F2C]'
                          : 'bg-white border-slate-200 text-slate-400'
                      "
                    >
                      <Zap class="w-2.5 h-2.5" />
                      Promo
                    </button>
                  </div>
                </td>
                <td class="py-3 px-4 text-right">
                  <div class="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      @click="openEditProductModal(p)"
                      class="p-2 rounded-lg border border-slate-200 hover:border-[#014530] text-slate-600 hover:text-[#014530] cursor-pointer"
                      title="Edit Barang & Harga"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      @click="requestDeleteProduct(p)"
                      class="p-2 rounded-lg border border-slate-200 hover:border-[#E51F2C] text-slate-400 hover:text-[#E51F2C] cursor-pointer"
                      title="Hapus Barang"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- ===================================== -->
    <!-- TAB 2: PAYMENT & QRIS CONFIGURATION   -->
    <!-- ===================================== -->
    <section v-else-if="activeTab === 'payment'" class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form @submit.prevent="submitPaymentSettings" class="lg:col-span-8 space-y-6">
        <!-- Enable / Disable Methods -->
        <div class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900">
            Aktifkan Metode Pembayaran Toko
          </h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              class="flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-colors"
              :class="paymentForm.qrisEnabled ? 'border-[#014530] bg-emerald-50/60' : 'border-slate-200 bg-slate-50'"
            >
              <input v-model="paymentForm.qrisEnabled" type="checkbox" class="mt-1 w-4 h-4 accent-[#014530]" />
              <div>
                <div class="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <QrCode class="w-4 h-4 text-[#014530]" />
                  QRIS (Non-Tunai)
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  Tampilkan opsi pembayaran scan QRIS saat pelanggan checkout.
                </div>
              </div>
            </label>

            <label
              class="flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-colors"
              :class="paymentForm.codEnabled ? 'border-[#E51F2C] bg-rose-50/60' : 'border-slate-200 bg-slate-50'"
            >
              <input v-model="paymentForm.codEnabled" type="checkbox" class="mt-1 w-4 h-4 accent-[#E51F2C]" />
              <div>
                <div class="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Banknote class="w-4 h-4 text-[#E51F2C]" />
                  COD (Bayar di Tempat)
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  Izinkan pembayaran tunai saat barang diantar atau diambil di kasir.
                </div>
              </div>
            </label>
          </div>
          <p v-if="paymentErrors.qrisEnabled" class="text-xs font-bold text-[#E51F2C] flex items-center gap-1">
            <AlertCircle class="w-4 h-4" />
            {{ paymentErrors.qrisEnabled }}
          </p>
        </div>

        <!-- QRIS Settings -->
        <div class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900">Pengaturan QRCode / QRIS</h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              @click="paymentForm.qrisMode = 'DYNAMIC_EMV'"
              class="p-3.5 rounded-2xl border text-left cursor-pointer transition-all"
              :class="
                paymentForm.qrisMode === 'DYNAMIC_EMV'
                  ? 'border-[#014530] bg-emerald-50/80 ring-2 ring-[#014530]/20'
                  : 'border-slate-200 bg-white'
              "
            >
              <div class="text-xs font-extrabold text-slate-900">QRIS Dinamis Otomatis (EMVCo)</div>
              <div class="text-[11px] text-slate-500 mt-0.5">
                QRCode otomatis mengandung total nominal tagihan &amp; kode order.
              </div>
            </button>
            <button
              type="button"
              @click="paymentForm.qrisMode = 'STATIC_IMAGE'"
              class="p-3.5 rounded-2xl border text-left cursor-pointer transition-all"
              :class="
                paymentForm.qrisMode === 'STATIC_IMAGE'
                  ? 'border-[#014530] bg-emerald-50/80 ring-2 ring-[#014530]/20'
                  : 'border-slate-200 bg-white'
              "
            >
              <div class="text-xs font-extrabold text-slate-900">Upload Gambar QRIS Toko</div>
              <div class="text-[11px] text-slate-500 mt-0.5">
                Gunakan foto/gambar QRIS statis resmi milik rekening Business Center.
              </div>
            </button>
          </div>

          <div v-if="paymentForm.qrisMode === 'DYNAMIC_EMV'" class="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs font-extrabold text-[#014530]">
                  Konverter QRIS Statis → QRIS Dinamis (EMVCo CRC-16)
                </div>
                <div class="text-[11px] text-slate-600">
                  Unggah gambar QRIS statis atau tempel string QRIS agar nominal tagihan otomatis terkunci di QR Code.
                </div>
              </div>
              <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs font-bold cursor-pointer">
                <Upload class="w-3.5 h-3.5" />
                Scan Gambar QRIS Statis
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  class="hidden"
                  @change="handleDecodeStaticQrisUpload"
                />
              </label>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-700 mb-1">
                String Payload QRIS Statis Dasar (EMVCo 000201...)
              </label>
              <textarea
                v-model="paymentForm.baseStaticQris"
                rows="2"
                placeholder="000201010211..."
                class="w-full px-3 py-2 text-[11px] font-mono rounded-xl border border-emerald-200 bg-white focus:outline-none focus:border-[#014530]"
              />
              <p v-if="paymentErrors.baseStaticQris" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.baseStaticQris }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Nama Merchant QRIS (maks. 25)</label>
              <input
                v-model="paymentForm.merchantName"
                type="text"
                maxlength="25"
                class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
              />
              <p v-if="paymentErrors.merchantName" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.merchantName }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">NMID Merchant</label>
              <input
                v-model="paymentForm.nmid"
                type="text"
                maxlength="30"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530] uppercase"
              />
              <p v-if="paymentErrors.nmid" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.nmid }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Kota Merchant</label>
              <input
                v-model="paymentForm.merchantCity"
                type="text"
                maxlength="15"
                class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530] uppercase"
              />
              <p v-if="paymentErrors.merchantCity" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.merchantCity }}
              </p>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Kode Pos</label>
                <input
                  v-model="paymentForm.postalCode"
                  type="text"
                  maxlength="5"
                  class="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                />
                <p v-if="paymentErrors.postalCode" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                  {{ paymentErrors.postalCode }}
                </p>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Batas Bayar (Mnt)</label>
                <input
                  v-model.number="paymentForm.expiryMinutes"
                  type="number"
                  min="5"
                  max="120"
                  class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                />
              </div>
            </div>
          </div>

          <div v-if="paymentForm.qrisMode === 'STATIC_IMAGE'" class="space-y-2 pt-2">
            <label class="block text-xs font-bold text-slate-700">
              Upload Gambar QRIS Resmi (JPG/PNG/WEBP, maks. 2MB)
            </label>
            <label class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-[#014530] bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
              <Upload class="w-4 h-4 text-[#014530]" />
              Pilih Gambar QRIS Toko
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="hidden"
                @change="handleStaticQrisUpload"
              />
            </label>
            <p v-if="paymentErrors.staticQrisImageUrl" class="text-[11px] font-bold text-[#E51F2C]">
              {{ paymentErrors.staticQrisImageUrl }}
            </p>
          </div>
        </div>

        <!-- COD, Ongkir & WhatsApp -->
        <div class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900">Pengaturan COD, Ongkir &amp; WhatsApp Admin</h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Batas Maksimal Transaksi COD (Rp)</label>
              <input
                v-model.number="paymentForm.codMaxOrderTotal"
                type="number"
                min="10000"
                step="1000"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
              />
              <p v-if="paymentErrors.codMaxOrderTotal" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.codMaxOrderTotal }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Batas Maksimal Nominal Tunai (Rp)</label>
              <input
                v-model.number="paymentForm.codMaxCashNominal"
                type="number"
                min="10000"
                step="1000"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
              />
              <p v-if="paymentErrors.codMaxCashNominal" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.codMaxCashNominal }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Ongkir Kurir Luar Sekolah (Rp)</label>
              <input
                v-model.number="paymentForm.courierFeePekalongan"
                type="number"
                min="0"
                step="500"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
              />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Nomor WhatsApp Admin Penerima Order</label>
              <input
                v-model="paymentForm.waAdmin"
                type="tel"
                placeholder="6281252607608"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
              />
              <p v-if="paymentErrors.waAdmin" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ paymentErrors.waAdmin }}
              </p>
            </div>
          </div>

          <button
            type="submit"
            class="px-6 py-3 rounded-2xl bg-[#014530] hover:bg-[#012e20] text-white text-sm font-extrabold shadow-md cursor-pointer"
          >
            Simpan Pengaturan Pembayaran &amp; QRIS
          </button>
        </div>
      </form>

      <!-- Live QRIS Preview -->
      <aside class="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm sticky top-24">
        <div class="text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">
          Pratinjau Live QRCode
        </div>
        <h3 class="text-base font-extrabold text-slate-900">Tampilan QRIS di Checkout</h3>
        <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center text-center space-y-3">
          <div class="text-xs font-extrabold text-[#014530]">{{ paymentForm.merchantName || 'SAKPORE' }}</div>
          <div class="text-[11px] font-mono text-slate-500">NMID: {{ paymentForm.nmid }}</div>
          <img
            v-if="previewQrDataUrl"
            :src="previewQrDataUrl"
            alt="Preview QRIS"
            class="w-44 h-44 rounded-xl bg-white p-2 border border-slate-200 object-contain"
          />
          <div class="text-[11px] text-slate-500">
            {{
              paymentForm.qrisMode === 'STATIC_IMAGE'
                ? 'Mode Gambar Statis Toko'
                : 'Contoh QRIS Dinamis (Nominal Rp15.000)'
            }}
          </div>
        </div>
      </aside>
    </section>

    <!-- ===================================== -->
    <!-- TAB 3: COUPONS                        -->
    <!-- ===================================== -->
    <section v-else-if="activeTab === 'coupons'" class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
        <h2 class="text-base sm:text-lg font-extrabold text-slate-900">Tambah / Edit Kupon Diskon</h2>
        <form @submit.prevent="submitCouponForm" class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Kode Kupon</label>
            <input
              v-model="couponForm.code"
              type="text"
              maxlength="24"
              placeholder="CONTOH: MERDEKA20"
              class="w-full px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
            />
            <p v-if="couponErrors.code" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ couponErrors.code }}
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Tipe Diskon</label>
              <select
                v-model="couponForm.type"
                class="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option value="percent">Persentase (%)</option>
                <option value="fixed">Nominal Tetap (Rp)</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">
                Nilai ({{ couponForm.type === 'percent' ? '%' : 'Rp' }})
              </label>
              <input
                v-model.number="couponForm.value"
                type="number"
                min="1"
                class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
              />
              <p v-if="couponErrors.value" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ couponErrors.value }}
              </p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Maks. Potongan (Rp)</label>
              <input
                v-model.number="couponForm.maxDiscount"
                type="number"
                min="500"
                class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Min. Belanja (Rp)</label>
              <input
                v-model.number="couponForm.minOrder"
                type="number"
                min="0"
                class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Keterangan Kupon</label>
            <input
              v-model="couponForm.label"
              type="text"
              maxlength="120"
              placeholder="Contoh: Diskon 10% untuk semua produk snack"
              class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
            />
            <p v-if="couponErrors.label" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ couponErrors.label }}
            </p>
          </div>

          <button
            type="submit"
            class="w-full py-3 rounded-2xl bg-[#014530] hover:bg-[#012e20] text-white text-sm font-extrabold cursor-pointer"
          >
            Simpan Kupon Promo
          </button>
        </form>
      </div>

      <div class="lg:col-span-7 space-y-3">
        <div
          v-for="c in catalogStore.coupons"
          :key="c.code"
          class="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4 shadow-sm"
        >
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#014530] font-mono text-xs font-extrabold">
                {{ c.code }}
              </span>
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                :class="c.active ? 'bg-emerald-100 text-[#014530]' : 'bg-slate-100 text-slate-500'"
              >
                {{ c.active ? 'Aktif' : 'Nonaktif' }}
              </span>
            </div>
            <div class="text-xs sm:text-sm font-bold text-slate-900">{{ c.label }}</div>
            <div class="text-[11px] text-slate-500">
              Potongan: {{ c.type === 'percent' ? `${c.value}%` : formatRupiah(c.value) }} •
              Maks: {{ formatRupiah(c.maxDiscount) }} • Min. Belanja: {{ formatRupiah(c.minOrder) }}
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              @click="catalogStore.toggleCouponActive(c.code)"
              class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer"
            >
              {{ c.active ? 'Nonaktifkan' : 'Aktifkan' }}
            </button>
            <button
              type="button"
              @click="catalogStore.deleteCoupon(c.code)"
              class="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-[#E51F2C] cursor-pointer"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================== -->
    <!-- TAB 4: ORDERS QUEUE                   -->
    <!-- ===================================== -->
    <section v-else class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          <div class="rounded-2xl bg-white border border-slate-200 p-4">
            <div class="text-xs font-bold text-slate-500">Total Omzet Aktif</div>
            <div class="text-xl sm:text-2xl font-extrabold text-[#014530] mt-1">
              {{ formatRupiah(totalRevenue) }}
            </div>
          </div>
          <div class="rounded-2xl bg-white border border-slate-200 p-4">
            <div class="text-xs font-bold text-slate-500">Pesanan Aktif</div>
            <div class="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
              {{ ordersStore.activeOrders.length }}
            </div>
          </div>
          <div class="rounded-2xl bg-white border border-slate-200 p-4">
            <div class="text-xs font-bold text-slate-500 flex items-center gap-1">
              <QrCode class="w-3.5 h-3.5 text-[#014530]" /> Transaksi QRIS
            </div>
            <div class="text-xl sm:text-2xl font-extrabold text-[#014530] mt-1">{{ qrisCount }}</div>
          </div>
          <div class="rounded-2xl bg-white border border-slate-200 p-4">
            <div class="text-xs font-bold text-slate-500 flex items-center gap-1">
              <Banknote class="w-3.5 h-3.5 text-[#E51F2C]" /> Transaksi COD
            </div>
            <div class="text-xl sm:text-2xl font-extrabold text-[#E51F2C] mt-1">{{ codCount }}</div>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          v-for="opt in ['ALL', 'QRIS', 'COD']"
          :key="opt"
          type="button"
          @click="filterPayment = opt"
          class="px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors"
          :class="
            filterPayment === opt
              ? 'border-[#014530] bg-[#014530] text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          "
        >
          {{ opt === 'ALL' ? 'Semua Metode' : opt }}
        </button>
      </div>

      <div v-if="filteredOrders.length > 0" class="space-y-3">
        <div
          v-for="ord in filteredOrders"
          :key="ord.orderCode"
          class="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
        >
          <div class="space-y-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-sm font-extrabold text-[#014530]">#{{ ord.orderCode }}</span>
              <span
                class="px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold"
                :class="ORDER_STATUS_META[ord.status]?.badgeClass"
              >
                {{ ORDER_STATUS_META[ord.status]?.label }}
              </span>
              <span
                class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold"
                :class="
                  ord.paymentMethod === 'QRIS'
                    ? 'bg-emerald-100 text-[#014530]'
                    : 'bg-rose-100 text-[#E51F2C]'
                "
              >
                {{ ord.paymentMethod }}
              </span>
            </div>

            <div class="text-sm font-bold text-slate-900">
              {{ ord.customerName }} (+{{ ord.customerPhone }})
            </div>
            <div class="text-xs text-slate-500">
              {{ ord.fulfillmentLabel }} — {{ ord.destinationDetail }} • {{ formatDateTimeID(ord.createdAt) }}
            </div>
            <div class="text-xs text-slate-700">
              <strong>{{ formatRupiah(ord.totalAmount) }}</strong>
              <span v-if="ord.paymentMethod === 'COD' && ord.cashNominal" class="text-slate-500">
                • Tunai {{ formatRupiah(ord.cashNominal) }} (Kembalian {{ formatRupiah(ord.changeAmount) }})
              </span>
              <span v-if="ord.qrisRefCode" class="text-slate-500 font-mono">
                • RRN: {{ ord.qrisRefCode }}
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="ord.status === 'PENDING'"
              type="button"
              @click="advanceStatus(ord.orderCode, 'PROCESSING')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
            >
              <PackageCheck class="w-4 h-4" />
              Proses Pesanan
            </button>
            <button
              v-if="ord.status === 'PROCESSING'"
              type="button"
              @click="advanceStatus(ord.orderCode, 'READY')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
            >
              Siap Diambil / Diantar
            </button>
            <button
              v-if="ord.status === 'READY'"
              type="button"
              @click="advanceStatus(ord.orderCode, 'COMPLETED')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs font-extrabold cursor-pointer"
            >
              <CheckCircle2 class="w-4 h-4" />
              Tandai Selesai
            </button>
            <button
              v-if="['PENDING', 'PROCESSING'].includes(ord.status)"
              type="button"
              @click="advanceStatus(ord.orderCode, 'CANCELLED')"
              class="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#E51F2C] text-xs font-extrabold cursor-pointer"
            >
              <XCircle class="w-4 h-4" />
              Batalkan
            </button>
            <RouterLink
              :to="`/lacak/${ord.orderCode}`"
              class="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              Detail
              <ExternalLink class="w-3.5 h-3.5" />
            </RouterLink>
          </div>
        </div>
      </div>

      <div v-else class="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-3">
        <div class="text-4xl">📋</div>
        <h2 class="text-lg font-extrabold text-slate-900">Belum Ada Pesanan Masuk</h2>
        <p class="text-sm text-slate-500">
          Lakukan transaksi di Katalog &amp; Checkout QRIS/COD untuk melihat pesanan masuk di sini.
        </p>
      </div>
    </section>

    <!-- ===================================== -->
    <!-- TAB 5: HERO & BANNER CUSTOMIZER       -->
    <!-- ===================================== -->
    <section v-if="activeTab === 'hero'" class="space-y-5">
      <!-- Top Action Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
        <div>
          <h2 class="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <ImageIcon class="w-5 h-5 text-[#014530]" />
            Kustomisasi Hero Banner Beranda
          </h2>
          <p class="text-xs text-slate-500">
            Atur foto, posisi fokus (X/Y), letak teks kiri/kanan, kegelapan overlay, blur, vignette, dan teks setiap slide secara live.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="handleResetHeroBanners"
            :disabled="isSavingHero"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            Reset Default
          </button>
          <button
            type="button"
            @click="submitHeroBanners"
            :disabled="isSavingHero"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 class="w-4 h-4" />
            {{ isSavingHero ? 'Menyimpan...' : 'Simpan Hero Banner' }}
          </button>
        </div>
      </div>

      <!-- Live Interactive Preview -->
      <div v-if="activeHero" class="rounded-3xl overflow-hidden shadow-xl border border-slate-200">
        <div
          class="relative flex flex-col md:flex-row md:items-center text-white overflow-hidden min-h-[300px] md:min-h-[380px] px-6 py-8 md:px-12 md:py-12"
          :class="[
            activeHero.accent === 'red' ? 'bg-[#8f111a]' : 'bg-[#02241c]',
            activeHero.textAlign === 'right' ? 'md:justify-end' : '',
          ]"
        >
          <img
            v-if="activeHero.image"
            :src="activeHero.image"
            :alt="activeHero.badge"
            class="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            :style="activeHeroPreviewImgStyle"
          />
          <div class="absolute inset-0 pointer-events-none" :style="activeHeroPreviewScrimStyle" />
          <div
            v-if="activeHero.showVignette"
            class="absolute inset-0 pointer-events-none"
            style="background: radial-gradient(ellipse at center, transparent 58%, rgba(2, 24, 18, 0.42) 100%)"
          />

          <div
            class="relative z-10 space-y-3 text-left"
            :class="activeHero.textAlign === 'right' ? 'md:w-1/2 md:max-w-[50%]' : 'max-w-xl'"
          >
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[10px] font-bold tracking-[0.05em] uppercase">
              <Sparkles class="w-3 h-3 text-amber-300 shrink-0" />
              {{ activeHero.badge }}
            </span>

            <h3 class="font-display text-2xl sm:text-3xl lg:text-4xl font-bold leading-[1.15] tracking-[-0.02em]">
              <span>{{ activeHero.titlePrefix }}</span>
              <span
                v-if="activeHero.accent === 'green'"
                class="text-amber-300 underline decoration-[#E51F2C]/90 decoration-4 underline-offset-4"
              >{{ activeHero.titleHighlight }}</span>
              <span v-else class="text-amber-200">{{ activeHero.titleHighlight }}</span>
            </h3>

            <p class="text-xs sm:text-sm font-medium text-white/90 leading-relaxed max-w-lg">
              {{ activeHero.subtitle }}
            </p>

            <div class="pt-1 flex flex-wrap items-center gap-2.5">
              <span class="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#014530] text-xs font-extrabold shadow-lg">
                {{ activeHero.ctaLabel }}
                <ArrowRight class="w-3.5 h-3.5" />
              </span>
              <span class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold">
                Lacak Pesanan
              </span>
            </div>
          </div>

          <span class="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-lg bg-black/50 text-[10px] font-bold uppercase tracking-wider text-emerald-200 backdrop-blur-xs">
            Live Preview • Slide {{ selectedHeroIdx + 1 }} / {{ heroDrafts.length }}
          </span>
        </div>
      </div>

      <!-- Slide Selector + Editor Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Left Sidebar: Slide List -->
        <div class="lg:col-span-4 space-y-3">
          <div class="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Daftar Slide ({{ heroDrafts.length }}/6)
              </h3>
              <button
                type="button"
                @click="addHeroSlide"
                :disabled="heroDrafts.length >= 6"
                class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#014530] text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                <Plus class="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>

            <div class="space-y-2">
              <div
                v-for="(slide, idx) in heroDrafts"
                :key="slide.id"
                @click="selectedHeroIdx = idx"
                class="flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer"
                :class="
                  selectedHeroIdx === idx
                    ? 'border-[#014530] bg-emerald-50/60 ring-1 ring-[#014530]/20'
                    : 'border-slate-200 hover:bg-slate-50'
                "
              >
                <img
                  :src="slide.image"
                  :alt="slide.badge"
                  class="w-16 h-11 rounded-lg object-cover shrink-0 bg-slate-200 border border-slate-200"
                />
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-extrabold text-slate-900 truncate">
                    Slide {{ idx + 1 }}: {{ slide.titleHighlight || slide.titlePrefix }}
                  </p>
                  <p class="text-[11px] text-slate-500 truncate">
                    Teks {{ slide.textAlign === 'right' ? 'Kanan' : 'Kiri' }} • {{ slide.accent === 'red' ? 'Merah' : 'Hijau' }}
                  </p>
                </div>
                <div class="flex flex-col gap-0.5 shrink-0" @click.stop>
                  <button
                    type="button"
                    @click="moveHeroSlide(idx, -1)"
                    :disabled="idx === 0"
                    class="p-0.5 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                    title="Geser ke atas"
                  >
                    <ChevronUp class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    @click="moveHeroSlide(idx, 1)"
                    :disabled="idx === heroDrafts.length - 1"
                    class="p-0.5 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                    title="Geser ke bawah"
                  >
                    <ChevronDown class="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  @click.stop="removeHeroSlide(idx)"
                  :disabled="heroDrafts.length <= 1"
                  class="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-[#E51F2C] disabled:opacity-30 cursor-pointer"
                  title="Hapus slide"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Panel: Active Slide Settings -->
        <div v-if="activeHero" class="lg:col-span-8 space-y-4">
          <div class="rounded-2xl bg-white border border-slate-200 p-5 space-y-5 shadow-sm">
            <!-- Section A: Foto & Framing -->
            <div class="space-y-3">
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                1. Foto Background &amp; Posisi Fokus
              </h3>

              <div class="flex flex-wrap items-center gap-2">
                <label class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs font-extrabold cursor-pointer">
                  <Upload class="w-3.5 h-3.5" />
                  Upload Foto Baru
                  <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="handleHeroImageUpload" />
                </label>

                <button
                  v-for="preset in HERO_IMAGE_PRESETS"
                  :key="preset.url"
                  type="button"
                  @click="activeHero.image = preset.url"
                  class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer"
                  :class="
                    activeHero.image === preset.url
                      ? 'border-[#014530] bg-emerald-50 text-[#014530]'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600'
                  "
                >
                  {{ preset.label }}
                </button>
              </div>

              <div>
                <label class="block text-[11px] font-bold text-slate-600 mb-1">Atau URL Foto Langsung</label>
                <input
                  v-model="activeHero.image"
                  type="text"
                  placeholder="/banners/hero-sakpore-front.webp"
                  class="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <div class="flex justify-between text-xs font-bold text-slate-700 mb-1">
                    <span>Posisi Foto Horizontal (X)</span>
                    <span class="font-mono text-[#014530]">{{ activeHero.posX }}%</span>
                  </div>
                  <input v-model.number="activeHero.posX" type="range" min="0" max="100" step="1" class="w-full accent-[#014530]" />
                  <div class="flex justify-between text-[10px] text-slate-400">
                    <span>Kiri (0%)</span><span>Tengah (50%)</span><span>Kanan (100%)</span>
                  </div>
                </div>

                <div>
                  <div class="flex justify-between text-xs font-bold text-slate-700 mb-1">
                    <span>Posisi Foto Vertikal (Y)</span>
                    <span class="font-mono text-[#014530]">{{ activeHero.posY }}%</span>
                  </div>
                  <input v-model.number="activeHero.posY" type="range" min="0" max="100" step="1" class="w-full accent-[#014530]" />
                  <div class="flex justify-between text-[10px] text-slate-400">
                    <span>Atas (0%)</span><span>Tengah (50%)</span><span>Bawah (100%)</span>
                  </div>
                </div>

                <div>
                  <div class="flex justify-between text-xs font-bold text-slate-700 mb-1">
                    <span>Kegelapan Overlay Gradient</span>
                    <span class="font-mono text-[#014530]">{{ activeHero.overlayOpacity }}%</span>
                  </div>
                  <input v-model.number="activeHero.overlayOpacity" type="range" min="0" max="95" step="1" class="w-full accent-[#014530]" />
                </div>

                <div>
                  <div class="flex justify-between text-xs font-bold text-slate-700 mb-1">
                    <span>Blur Foto (Remang)</span>
                    <span class="font-mono text-[#014530]">{{ activeHero.blurPx }} px</span>
                  </div>
                  <input v-model.number="activeHero.blurPx" type="range" min="0" max="4" step="0.5" class="w-full accent-[#014530]" />
                </div>
              </div>
            </div>

            <!-- Section B: Tata Letak & Efek -->
            <div class="space-y-3">
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                2. Tata Letak Teks &amp; Tema Warna
              </h3>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Posisi Blok Teks (Desktop)</label>
                  <div class="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      @click="activeHero.textAlign = 'left'"
                      class="px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer"
                      :class="activeHero.textAlign === 'left' ? 'border-[#014530] bg-[#014530] text-white' : 'border-slate-200 text-slate-600'"
                    >
                      Kiri
                    </button>
                    <button
                      type="button"
                      @click="activeHero.textAlign = 'right'"
                      class="px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer"
                      :class="activeHero.textAlign === 'right' ? 'border-[#014530] bg-[#014530] text-white' : 'border-slate-200 text-slate-600'"
                    >
                      Kanan
                    </button>
                  </div>
                </div>

                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Tema Warna Overlay</label>
                  <div class="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      @click="activeHero.accent = 'green'"
                      class="px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer"
                      :class="activeHero.accent === 'green' ? 'border-[#014530] bg-[#014530] text-white' : 'border-slate-200 text-slate-600'"
                    >
                      Hijau
                    </button>
                    <button
                      type="button"
                      @click="activeHero.accent = 'red'"
                      class="px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer"
                      :class="activeHero.accent === 'red' ? 'border-[#E51F2C] bg-[#E51F2C] text-white' : 'border-slate-200 text-slate-600'"
                    >
                      Merah
                    </button>
                  </div>
                </div>

                <div class="flex flex-col justify-end gap-2">
                  <label class="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input v-model="activeHero.showVignette" type="checkbox" class="rounded accent-[#014530]" />
                    Vignette Tipis di Tepi
                  </label>
                </div>
              </div>
            </div>

            <!-- Section C: Konten Teks & Tombol -->
            <div class="space-y-3">
              <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                3. Teks &amp; Tombol CTA
              </h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="sm:col-span-2">
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Badge Atas</label>
                  <input
                    v-model="activeHero.badge"
                    type="text"
                    maxlength="80"
                    class="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Judul Awal (Putih)</label>
                  <input
                    v-model="activeHero.titlePrefix"
                    type="text"
                    maxlength="80"
                    class="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Judul Sorotan (Kuning)</label>
                  <input
                    v-model="activeHero.titleHighlight"
                    type="text"
                    maxlength="80"
                    class="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                  />
                </div>
                <div class="sm:col-span-2">
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Deskripsi Singkat</label>
                  <textarea
                    v-model="activeHero.subtitle"
                    rows="2"
                    maxlength="260"
                    class="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Label Tombol Utama</label>
                  <input
                    v-model="activeHero.ctaLabel"
                    type="text"
                    maxlength="40"
                    class="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 mb-1">Link Tujuan Tombol</label>
                  <select
                    v-model="activeHero.ctaTo"
                    class="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="/katalog">Semua Katalog (/katalog)</option>
                    <option value="/katalog?flash_sale=true">Flash Sale (/katalog?flash_sale=true)</option>
                    <option value="/katalog?tab=mitra">Produk Mitra &amp; Siswa (/katalog?tab=mitra)</option>
                    <option value="/lacak">Lacak Pesanan (/lacak)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===================================== -->
    <!-- MODAL: ADD / EDIT PRODUCT             -->
    <!-- ===================================== -->
    <div
      v-if="showProductModal"
      class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div class="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-slate-200 p-5 sm:p-7 shadow-2xl space-y-5">
        <div class="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 class="text-lg font-extrabold text-slate-900">
            {{ editingProductId ? 'Edit Barang & Harga' : 'Tambah Barang Baru' }}
          </h2>
          <button
            type="button"
            @click="showProductModal = false"
            class="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <form @submit.prevent="submitProductForm" class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="sm:col-span-2">
              <label class="block text-xs font-bold text-slate-700 mb-1">Nama Produk *</label>
              <input
                v-model="productForm.name"
                type="text"
                maxlength="100"
                placeholder="Contoh: Nasi Megono Bento Sakpore"
                class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
              />
              <p v-if="productFormErrors.name" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ productFormErrors.name }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">SKU Produk *</label>
              <input
                v-model="productForm.sku"
                type="text"
                maxlength="30"
                class="w-full px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-slate-200 bg-slate-50"
              />
              <p v-if="productFormErrors.sku" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ productFormErrors.sku }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Kategori *</label>
              <select
                v-model="productForm.category"
                class="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              >
                <option v-for="c in CATEGORIES.filter((x) => x.id !== 'all')" :key="c.id" :value="c.id">
                  {{ c.name }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Harga Normal (Rp) *</label>
              <input
                v-model.number="productForm.price"
                type="number"
                min="500"
                step="100"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50"
              />
              <p v-if="productFormErrors.price" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ productFormErrors.price }}
              </p>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Stok Tersedia *</label>
              <input
                v-model.number="productForm.stock"
                type="number"
                min="0"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-slate-50"
              />
              <p v-if="productFormErrors.stock" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ productFormErrors.stock }}
              </p>
            </div>
          </div>

          <!-- Flash Sale Option -->
          <div class="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-200/70 space-y-3">
            <label class="inline-flex items-center gap-2 text-xs font-extrabold text-[#E51F2C] cursor-pointer">
              <input v-model="productForm.isFlashSale" type="checkbox" class="w-4 h-4 accent-[#E51F2C]" />
              Aktifkan Harga Promo / Flash Sale
            </label>
            <div v-if="productForm.isFlashSale">
              <label class="block text-xs font-bold text-slate-700 mb-1">Harga Promo (harus lebih murah dari harga normal)</label>
              <input
                v-model.number="productForm.flashSalePrice"
                type="number"
                min="500"
                step="100"
                class="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-rose-200 bg-white"
              />
              <p v-if="productFormErrors.flashSalePrice" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
                {{ productFormErrors.flashSalePrice }}
              </p>
            </div>
          </div>

          <!-- Flags & Mitra -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label class="inline-flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
              <input v-model="productForm.isFeatured" type="checkbox" class="w-4 h-4 accent-[#014530]" />
              Produk Unggulan
            </label>
            <label class="inline-flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
              <input v-model="productForm.isPreorder" type="checkbox" class="w-4 h-4 accent-[#014530]" />
              Pre-Order
            </label>
            <label class="inline-flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
              <input v-model="productForm.isMitra" type="checkbox" class="w-4 h-4 accent-[#E51F2C]" />
              Produk Mitra / Siswa
            </label>
          </div>

          <div v-if="productForm.isMitra">
            <label class="block text-xs font-bold text-slate-700 mb-1">Nama Mitra / Kelompok Siswa *</label>
            <input
              v-model="productForm.partnerName"
              type="text"
              placeholder="Contoh: Kelompok PKK XI Pemasaran"
              class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
            />
            <p v-if="productFormErrors.partnerName" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ productFormErrors.partnerName }}
            </p>
          </div>

          <!-- Emoji / Foto Produk -->
          <div class="space-y-2">
            <label class="block text-xs font-bold text-slate-700">Ikon Emoji atau Upload Foto Produk</label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="em in EMOJI_PRESETS"
                :key="em"
                type="button"
                @click="productForm.emoji = em"
                class="w-8 h-8 rounded-lg border text-base flex items-center justify-center cursor-pointer"
                :class="productForm.emoji === em ? 'border-[#014530] bg-emerald-50' : 'border-slate-200'"
              >
                {{ em }}
              </button>
            </div>
            <div class="flex flex-wrap items-center gap-3 pt-1">
              <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600 cursor-pointer">
                <Upload class="w-3.5 h-3.5 text-[#014530]" />
                Upload Foto (opsional)
                <input type="file" accept="image/jpeg,image/png,image/webp" class="hidden" @change="handleProductImageUpload" />
              </label>
              <button
                v-if="productForm.imageUrl"
                type="button"
                @click="productForm.imageUrl = null"
                class="text-xs font-bold text-[#E51F2C] cursor-pointer"
              >
                Hapus Foto
              </button>
            </div>
          </div>

          <!-- Description -->
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Deskripsi Produk (min. 10 karakter) *</label>
            <textarea
              v-model="productForm.description"
              rows="2"
              maxlength="500"
              class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
            />
            <p v-if="productFormErrors.description" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ productFormErrors.description }}
            </p>
          </div>

          <!-- Variants Editor -->
          <div class="space-y-2 pt-2 border-t border-slate-100">
            <div class="flex items-center justify-between">
              <label class="text-xs font-extrabold text-slate-800">Varian Produk (Opsional)</label>
              <button
                type="button"
                @click="addVariantRow"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-[#014530] text-xs font-bold cursor-pointer"
              >
                <Plus class="w-3.5 h-3.5" />
                Tambah Varian
              </button>
            </div>
            <div
              v-for="(v, idx) in productForm.variants"
              :key="v.id"
              class="grid grid-cols-12 gap-2 items-center"
            >
              <input
                v-model="v.name"
                type="text"
                placeholder="Nama varian"
                class="col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
              />
              <input
                v-model.number="v.priceDelta"
                type="number"
                min="0"
                placeholder="+Harga"
                class="col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
              />
              <input
                v-model.number="v.stock"
                type="number"
                min="0"
                placeholder="Stok"
                class="col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200"
              />
              <button
                type="button"
                @click="removeVariantRow(idx)"
                class="col-span-1 p-1.5 text-slate-400 hover:text-[#E51F2C] cursor-pointer"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
            <p v-if="productFormErrors.variants" class="text-[11px] font-bold text-[#E51F2C]">
              {{ productFormErrors.variants }}
            </p>
          </div>

          <div class="pt-3 flex justify-end gap-2">
            <button
              type="button"
              @click="showProductModal = false"
              class="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              class="px-5 py-2.5 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              Simpan Barang
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ===================================== -->
    <!-- MODAL: CONFIRM DELETE PRODUCT         -->
    <!-- ===================================== -->
    <div
      v-if="deleteTarget"
      class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div class="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
        <div class="flex items-start gap-3">
          <div class="p-2.5 rounded-2xl bg-rose-100 text-[#E51F2C] shrink-0">
            <Trash2 class="w-5 h-5" />
          </div>
          <div>
            <h2 class="text-base font-extrabold text-slate-900">Hapus Produk Ini?</h2>
            <p class="text-xs text-slate-500 mt-1">
              Produk akan dihapus permanen dari katalog dan database MySQL.
            </p>
          </div>
        </div>

        <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3">
          <span class="text-2xl">{{ deleteTarget.emoji }}</span>
          <div class="min-w-0">
            <div class="text-sm font-extrabold text-slate-900 truncate">{{ deleteTarget.name }}</div>
            <div class="text-[11px] font-mono text-slate-500">
              {{ deleteTarget.sku }} • {{ formatRupiah(getEffectivePrice(deleteTarget)) }}
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-1">
          <button
            type="button"
            :disabled="isDeletingProduct"
            @click="deleteTarget = null"
            class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            :disabled="isDeletingProduct"
            @click="confirmDeleteProduct"
            class="px-4 py-2 rounded-xl bg-[#E51F2C] hover:bg-[#c51722] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {{ isDeletingProduct ? 'Menghapus...' : 'Ya, Hapus Produk' }}
          </button>
        </div>
      </div>
    </div>

    <!-- ===================================== -->
    <!-- MODAL: CHANGE ADMIN PASSWORD          -->
    <!-- ===================================== -->
    <div
      v-if="showPasswordModal"
      class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div class="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 class="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <KeyRound class="w-4 h-4 text-[#014530]" />
            Ganti Password Admin
          </h2>
          <button
            type="button"
            @click="showPasswordModal = false"
            class="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="submitChangePassword" class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Password Saat Ini *</label>
            <input
              v-model="passwordForm.currentPassword"
              type="password"
              class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
            />
            <p v-if="passwordErrors.currentPassword" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ passwordErrors.currentPassword }}
            </p>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">
              Password Baru (min. 8 karakter: huruf besar, kecil, &amp; angka) *
            </label>
            <input
              v-model="passwordForm.newPassword"
              type="password"
              class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
            />
            <p v-if="passwordErrors.newPassword" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ passwordErrors.newPassword }}
            </p>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 mb-1">Konfirmasi Password Baru *</label>
            <input
              v-model="passwordForm.confirmPassword"
              type="password"
              class="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50"
            />
            <p v-if="passwordErrors.confirmPassword" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ passwordErrors.confirmPassword }}
            </p>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button
              type="button"
              @click="showPasswordModal = false"
              class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              class="px-5 py-2 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs font-extrabold cursor-pointer"
            >
              Simpan Password
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

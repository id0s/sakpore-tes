<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Heart,
  Minus,
  Plus,
  ShoppingCart,
  Store,
  Zap,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-vue-next'
import { useCatalogStore } from '@/stores/catalog'
import { useCartStore } from '@/stores/cart'
import { useToastStore } from '@/stores/toast'
import { formatRupiah, getDiscountPercent, getEffectivePrice } from '@/utils/formatters'
import ProductCard from '@/components/ProductCard.vue'

const route = useRoute()
const router = useRouter()
const catalogStore = useCatalogStore()
const cart = useCartStore()
const toast = useToastStore()

const product = computed(() => catalogStore.products.find((p) => p.slug === route.params.slug) || null)
const selectedVariant = ref(null)
const quantity = ref(1)
const variantError = ref('')

watch(
  product,
  (p) => {
    quantity.value = 1
    variantError.value = ''
    selectedVariant.value = p?.variants?.length ? p.variants[0] : null
  },
  { immediate: true }
)

const availableStock = computed(() => {
  if (!product.value) return 0
  return selectedVariant.value ? selectedVariant.value.stock : product.value.stock
})

const unitPrice = computed(() => getEffectivePrice(product.value, selectedVariant.value))
const discountPercent = computed(() => getDiscountPercent(product.value))
const isFavorite = computed(() => (product.value ? cart.isWishlisted(product.value.id) : false))

const relatedProducts = computed(() => {
  if (!product.value) return []
  return catalogStore.products
    .filter((p) => p.id !== product.value.id && p.category === product.value.category)
    .slice(0, 4)
})

function decreaseQty() {
  if (quantity.value > 1) quantity.value -= 1
}

function increaseQty() {
  if (quantity.value < availableStock.value) {
    quantity.value += 1
  } else {
    toast.warning(`Maksimal stok tersedia: ${availableStock.value}`)
  }
}

function handleAddToCart(goToCheckout = false) {
  if (!product.value) return
  if (product.value.variants?.length && !selectedVariant.value) {
    variantError.value = 'Silakan pilih varian produk terlebih dahulu.'
    toast.error(variantError.value)
    return
  }
  if (availableStock.value <= 0) {
    toast.error('Maaf, stok varian/produk ini sedang habis.')
    return
  }
  const res = cart.addItem(product.value, selectedVariant.value, quantity.value)
  if (!res.ok) {
    toast.error(res.message)
    return
  }
  toast.success(res.message)
  if (goToCheckout) {
    router.push('/checkout')
  }
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
    <div v-if="product" class="space-y-8">
      <!-- Back Link -->
      <RouterLink
        to="/katalog"
        class="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-[#014530]"
      >
        <ArrowLeft class="w-4 h-4" />
        Kembali ke Katalog
      </RouterLink>

      <!-- Main Detail Card -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 shadow-sm">
        <!-- Artwork / Preview -->
        <div
          class="lg:col-span-5 rounded-2xl min-h-[280px] sm:min-h-[360px] flex flex-col items-center justify-center relative overflow-hidden border border-slate-100"
          :class="
            product.badgeColor === '#E51F2C'
              ? 'bg-gradient-to-br from-rose-50 via-white to-amber-50'
              : 'bg-gradient-to-br from-emerald-50 via-white to-teal-50'
          "
        >
          <img
            v-if="product.imageUrl"
            :src="product.imageUrl"
            :alt="product.name"
            class="w-full max-h-[300px] object-contain rounded-xl"
          />
          <span v-else class="text-8xl sm:text-9xl select-none">{{ product.emoji }}</span>
          <span class="mt-4 px-3 py-1 rounded-full bg-white/90 border border-slate-200 text-xs font-mono font-bold text-slate-500">
            SKU: {{ product.sku }}
          </span>

          <div
            v-if="availableStock <= 0"
            class="absolute inset-0 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center"
          >
            <span class="px-4 py-1.5 rounded-full bg-white text-slate-900 text-sm font-extrabold uppercase">
              Stok Habis
            </span>
          </div>
        </div>

        <!-- Product Info -->
        <div class="lg:col-span-7 flex flex-col justify-between gap-6">
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#014530] text-xs font-extrabold uppercase">
                {{ product.categoryLabel }}
              </span>
              <span
                v-if="discountPercent > 0"
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E51F2C] text-white text-xs font-extrabold"
              >
                <Zap class="w-3.5 h-3.5 fill-white" />
                Flash Sale -{{ discountPercent }}%
              </span>
              <span
                v-if="product.isPreorder"
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold"
              >
                <Clock class="w-3.5 h-3.5" />
                Pre-Order
              </span>
              <span
                v-if="product.isMitra"
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#E51F2C] text-xs font-bold"
              >
                <Store class="w-3.5 h-3.5" />
                {{ product.partnerName }}
              </span>
            </div>

            <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
              {{ product.name }}
            </h1>

            <div class="flex items-baseline gap-3">
              <span class="text-3xl font-extrabold text-[#014530]">
                {{ formatRupiah(unitPrice) }}
              </span>
              <span v-if="discountPercent > 0" class="text-base text-slate-400 line-through">
                {{ formatRupiah(product.price) }}
              </span>
            </div>

            <p class="text-sm text-slate-600 leading-relaxed">
              {{ product.description }}
            </p>

            <!-- Variant Selector -->
            <div v-if="product.variants?.length" class="space-y-2 pt-2">
              <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Pilih Varian <span class="text-[#E51F2C]">*</span>
              </label>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="v in product.variants"
                  :key="v.id"
                  type="button"
                  :disabled="v.stock <= 0"
                  @click="
                    selectedVariant = v;
                    quantity = 1;
                    variantError = '';
                  "
                  class="px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  :class="
                    selectedVariant?.id === v.id
                      ? 'border-[#014530] bg-emerald-50 text-[#014530] ring-2 ring-[#014530]/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  "
                >
                  {{ v.name }}
                  <span v-if="v.priceDelta > 0" class="text-[#E51F2C]">
                    (+{{ formatRupiah(v.priceDelta) }})
                  </span>
                  <span class="text-[10px] text-slate-400 ml-1">({{ v.stock }})</span>
                </button>
              </div>
              <p v-if="variantError" class="text-xs font-semibold text-[#E51F2C] flex items-center gap-1">
                <AlertCircle class="w-3.5 h-3.5" />
                {{ variantError }}
              </p>
            </div>

            <!-- Quantity & Stock -->
            <div class="flex flex-wrap items-center gap-4 pt-2">
              <div class="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  @click="decreaseQty"
                  :disabled="quantity <= 1 || availableStock <= 0"
                  class="p-2.5 text-slate-700 hover:bg-white rounded-l-xl disabled:opacity-40 cursor-pointer"
                  aria-label="Kurangi jumlah"
                >
                  <Minus class="w-4 h-4" />
                </button>
                <span class="w-12 text-center text-sm font-extrabold text-slate-900">
                  {{ availableStock <= 0 ? 0 : quantity }}
                </span>
                <button
                  type="button"
                  @click="increaseQty"
                  :disabled="quantity >= availableStock || availableStock <= 0"
                  class="p-2.5 text-slate-700 hover:bg-white rounded-r-xl disabled:opacity-40 cursor-pointer"
                  aria-label="Tambah jumlah"
                >
                  <Plus class="w-4 h-4" />
                </button>
              </div>

              <div class="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <CheckCircle2 v-if="availableStock > 0" class="w-4 h-4 text-[#014530]" />
                <AlertCircle v-else class="w-4 h-4 text-[#E51F2C]" />
                <span v-if="availableStock > 0">
                  Stok tersedia: <strong class="text-slate-900">{{ availableStock }} unit</strong>
                </span>
                <span v-else class="text-[#E51F2C] font-bold">Stok habis</span>
              </div>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              :disabled="availableStock <= 0"
              @click="handleAddToCart(false)"
              class="flex-1 min-w-[170px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#014530] hover:bg-[#012e20] text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <ShoppingCart class="w-4 h-4" />
              Tambah ke Keranjang
            </button>
            <button
              type="button"
              :disabled="availableStock <= 0"
              @click="handleAddToCart(true)"
              class="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#E51F2C] hover:bg-[#c51722] text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Beli Langsung (QRIS/COD)
            </button>
            <button
              type="button"
              @click="cart.toggleWishlist(product.id)"
              class="p-3.5 rounded-2xl border border-slate-200 hover:border-[#E51F2C] transition-colors cursor-pointer"
              aria-label="Wishlist"
            >
              <Heart
                class="w-5 h-5"
                :class="isFavorite ? 'text-[#E51F2C] fill-[#E51F2C]' : 'text-slate-400'"
              />
            </button>
          </div>
        </div>
      </div>

      <!-- Related Products -->
      <div v-if="relatedProducts.length" class="space-y-4">
        <h2 class="text-xl font-extrabold text-slate-900">Produk Serupa Lainnya</h2>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ProductCard v-for="p in relatedProducts" :key="p.id" :product="p" />
        </div>
      </div>
    </div>

    <!-- Not Found -->
    <div v-else class="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-3">
      <div class="text-4xl">😕</div>
      <h1 class="text-xl font-extrabold text-slate-900">Produk Tidak Ditemukan</h1>
      <RouterLink
        to="/katalog"
        class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#014530] text-white text-xs font-bold"
      >
        Kembali ke Katalog
      </RouterLink>
    </div>
  </div>
</template>

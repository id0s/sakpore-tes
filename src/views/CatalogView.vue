<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, SlidersHorizontal, X, Flame, Store } from 'lucide-vue-next'
import { CATEGORIES } from '@/data/catalog'
import { useCatalogStore } from '@/stores/catalog'
import ProductCard from '@/components/ProductCard.vue'
import { getDiscountPercent, getEffectivePrice } from '@/utils/formatters'

const route = useRoute()
const router = useRouter()
const catalogStore = useCatalogStore()

const search = ref(String(route.query.search || ''))
const activeCategory = ref(String(route.query.category || 'all'))
const activeTab = ref(String(route.query.tab || (route.query.flash_sale === 'true' ? 'flash' : 'all')))
const sortBy = ref('featured')
const onlyAvailable = ref(false)

watch(
  () => route.query,
  (q) => {
    if (q.search !== undefined) search.value = String(q.search || '')
    if (q.category !== undefined) activeCategory.value = String(q.category || 'all')
    if (q.flash_sale === 'true') activeTab.value = 'flash'
    else if (q.tab !== undefined) activeTab.value = String(q.tab || 'all')
  }
)

const filteredProducts = computed(() => {
  const q = search.value.trim().toLowerCase()
  let list = catalogStore.products.filter((p) => {
    if (activeCategory.value !== 'all' && p.category !== activeCategory.value) return false
    if (activeTab.value === 'utama' && p.isMitra) return false
    if (activeTab.value === 'mitra' && !p.isMitra) return false
    if (activeTab.value === 'flash' && !p.isFlashSale) return false
    if (onlyAvailable.value && p.stock <= 0) return false
    if (q) {
      const hay = `${p.name} ${p.description} ${p.sku} ${p.categoryLabel} ${p.partnerName || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  if (sortBy.value === 'price_asc') {
    list = [...list].sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b))
  } else if (sortBy.value === 'price_desc') {
    list = [...list].sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a))
  } else if (sortBy.value === 'discount') {
    list = [...list].sort((a, b) => getDiscountPercent(b) - getDiscountPercent(a))
  } else {
    list = [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
  }

  return list
})

function resetFilters() {
  search.value = ''
  activeCategory.value = 'all'
  activeTab.value = 'all'
  sortBy.value = 'featured'
  onlyAvailable.value = false
  router.replace({ path: '/katalog' })
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <span class="text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">
          Swalayan &amp; Teaching Factory
        </span>
        <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Katalog Produk SAKPORE</h1>
        <p class="text-sm text-slate-500 mt-1">
          Temukan kebutuhan harian, jajanan sekolah, dan produk UMKM/karya siswa SMKN 2 Pekalongan.
        </p>
      </div>
      <div class="text-xs font-bold text-slate-500">
        Menampilkan <strong class="text-[#014530]">{{ filteredProducts.length }}</strong> dari {{ catalogStore.products.length }} produk
      </div>
    </div>

    <!-- Filter Toolbar -->
    <div class="rounded-2xl bg-white border border-slate-200 p-4 space-y-4 shadow-sm">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
        <!-- Search -->
        <div class="md:col-span-5 relative">
          <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            v-model="search"
            type="search"
            maxlength="80"
            placeholder="Cari nama produk, SKU, atau mitra..."
            class="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
          />
        </div>

        <!-- Tabs -->
        <div class="md:col-span-4 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            @click="activeTab = 'all'"
            class="px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            :class="activeTab === 'all' ? 'bg-[#014530] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          >
            Semua
          </button>
          <button
            type="button"
            @click="activeTab = 'utama'"
            class="px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            :class="activeTab === 'utama' ? 'bg-[#014530] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          >
            Swalayan
          </button>
          <button
            type="button"
            @click="activeTab = 'mitra'"
            class="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            :class="activeTab === 'mitra' ? 'bg-[#014530] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'"
          >
            <Store class="w-3.5 h-3.5" />
            Mitra
          </button>
          <button
            type="button"
            @click="activeTab = 'flash'"
            class="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            :class="activeTab === 'flash' ? 'bg-[#E51F2C] text-white' : 'bg-rose-50 text-[#E51F2C] hover:bg-rose-100'"
          >
            <Flame class="w-3.5 h-3.5" />
            Promo
          </button>
        </div>

        <!-- Sort -->
        <div class="md:col-span-3 flex items-center gap-2">
          <SlidersHorizontal class="w-4 h-4 text-slate-400 shrink-0" />
          <select
            v-model="sortBy"
            class="w-full px-3 py-2.5 text-xs font-bold rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#014530]"
          >
            <option value="featured">Urutkan: Unggulan</option>
            <option value="price_asc">Harga Termurah</option>
            <option value="price_desc">Harga Termahal</option>
            <option value="discount">Diskon Terbesar</option>
          </select>
        </div>
      </div>

      <!-- Categories & Stock Filter -->
      <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="cat in CATEGORIES"
            :key="cat.id"
            type="button"
            @click="activeCategory = cat.id"
            class="px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer"
            :class="
              activeCategory === cat.id
                ? 'border-[#014530] bg-emerald-50 text-[#014530]'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            "
          >
            {{ cat.name }}
          </button>
        </div>

        <label class="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
          <input
            v-model="onlyAvailable"
            type="checkbox"
            class="w-4 h-4 accent-[#014530] rounded"
          />
          Hanya stok tersedia
        </label>
      </div>
    </div>

    <!-- Product Grid -->
    <div v-if="filteredProducts.length > 0" class="grid grid-cols-1 min-[390px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
      <ProductCard v-for="p in filteredProducts" :key="p.id" :product="p" />
    </div>

    <!-- Empty State -->
    <div
      v-else
      class="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-3"
    >
      <div class="text-4xl">🔍</div>
      <h2 class="text-lg font-extrabold text-slate-900">Produk tidak ditemukan</h2>
      <p class="text-sm text-slate-500 max-w-md mx-auto">
        Coba ubah kata kunci pencarian atau reset filter kategori untuk melihat produk Sakpore lainnya.
      </p>
      <button
        type="button"
        @click="resetFilters"
        class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#014530] text-white text-xs font-bold cursor-pointer"
      >
        <X class="w-4 h-4" />
        Reset Filter
      </button>
    </div>
  </div>
</template>

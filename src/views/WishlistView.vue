<script setup>
import { computed } from 'vue'
import { Heart, ArrowRight } from 'lucide-vue-next'
import { useCatalogStore } from '@/stores/catalog'
import { useCartStore } from '@/stores/cart'
import ProductCard from '@/components/ProductCard.vue'

const catalogStore = useCatalogStore()
const cart = useCartStore()
const wishlistedProducts = computed(() =>
  catalogStore.products.filter((p) => cart.wishlistIds.includes(p.id))
)
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div>
      <span class="text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">Simpanan Saya</span>
      <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Wishlist Produk</h1>
    </div>

    <div v-if="wishlistedProducts.length > 0" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      <ProductCard v-for="p in wishlistedProducts" :key="p.id" :product="p" />
    </div>

    <div v-else class="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-4">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-rose-50 text-[#E51F2C] flex items-center justify-center">
        <Heart class="w-8 h-8" />
      </div>
      <h2 class="text-xl font-extrabold text-slate-900">Belum Ada Produk di Wishlist</h2>
      <p class="text-sm text-slate-500 max-w-md mx-auto">
        Tekan ikon hati pada produk yang Anda sukai untuk menyimpannya di daftar ini.
      </p>
      <RouterLink
        to="/katalog"
        class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#014530] text-white text-sm font-extrabold"
      >
        Jelajahi Produk
        <ArrowRight class="w-4 h-4" />
      </RouterLink>
    </div>
  </div>
</template>

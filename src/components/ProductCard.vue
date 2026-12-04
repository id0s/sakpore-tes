<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Heart, ShoppingCart, Store, Clock, Zap } from 'lucide-vue-next'
import { useCartStore } from '@/stores/cart'
import { useToastStore } from '@/stores/toast'
import { useUiThemeStore } from '@/stores/uiTheme'
import { formatRupiah, getDiscountPercent, getEffectivePrice } from '@/utils/formatters'

const props = defineProps({
  product: {
    type: Object,
    required: true,
  },
})

const router = useRouter()
const cart = useCartStore()
const toast = useToastStore()
const uiTheme = useUiThemeStore()

const effectivePrice = computed(() => getEffectivePrice(props.product))
const discountPercent = computed(() => getDiscountPercent(props.product))
const isOutOfStock = computed(() => props.product.stock <= 0)
const isFavorite = computed(() => cart.isWishlisted(props.product.id))

function handleQuickAdd(e) {
  e.preventDefault()
  e.stopPropagation()
  if (isOutOfStock.value) {
    toast.error('Maaf, stok produk ini sedang habis.')
    return
  }
  if (props.product.variants?.length > 0) {
    router.push(`/produk/${props.product.slug}`)
    return
  }
  const res = cart.addItem(props.product, null, 1)
  if (res.ok) {
    toast.success(res.message)
  } else {
    toast.error(res.message)
  }
}

function handleToggleWishlist(e) {
  e.preventDefault()
  e.stopPropagation()
  const added = cart.toggleWishlist(props.product.id)
  toast.info(added ? 'Disimpan ke Wishlist' : 'Dihapus dari Wishlist')
}
</script>

<template>
  <RouterLink
    :to="`/produk/${product.slug}`"
    class="group min-w-0 flex flex-col bg-white border transition-all overflow-hidden relative"
    :class="
      uiTheme.isShadcn
        ? 'rounded-lg border-zinc-200 hover:border-zinc-400'
        : uiTheme.isBaseUi
          ? 'rounded-2xl border-stone-200 hover:border-stone-400'
          : 'rounded-2xl border-slate-200/90 hover:border-[#014530]/40 hover:shadow-lg'
    "
  >
    <!-- Visual Preview Header -->
    <div
      class="relative h-32 sm:h-40 flex items-center justify-center overflow-hidden"
      :class="
        uiTheme.isShadcn
          ? 'bg-zinc-50 border-b border-zinc-100'
          : uiTheme.isBaseUi
            ? 'bg-stone-100/70'
            : product.badgeColor === '#E51F2C'
              ? 'bg-gradient-to-br from-rose-50 via-white to-amber-50'
              : 'bg-gradient-to-br from-emerald-50 via-white to-teal-50'
      "
    >
      <img
        v-if="product.imageUrl"
        :src="product.imageUrl"
        :alt="product.name"
        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
      <span
        v-else
        class="text-5xl sm:text-6xl select-none group-hover:scale-110 transition-transform duration-300"
        role="img"
        :aria-label="product.name"
      >
        {{ product.emoji }}
      </span>

      <!-- Top Left Badges -->
      <div class="absolute top-2.5 left-2.5 flex flex-col gap-1">
        <span
          v-if="discountPercent > 0"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E51F2C] text-white text-[10px] font-extrabold shadow-sm"
        >
          <Zap class="w-3 h-3 fill-white" />
          -{{ discountPercent }}%
        </span>
        <span
          v-if="product.isPreorder"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold shadow-sm"
        >
          <Clock class="w-3 h-3" />
          Pre-Order
        </span>
      </div>

      <!-- Wishlist Button -->
      <button
        type="button"
        @click="handleToggleWishlist"
        class="absolute top-2.5 right-2.5 p-2 rounded-full bg-white/90 hover:bg-white border border-slate-200/70 shadow-sm transition-transform active:scale-90 cursor-pointer"
        :aria-label="isFavorite ? 'Hapus dari wishlist' : 'Tambah ke wishlist'"
      >
        <Heart
          class="w-4 h-4 transition-colors"
          :class="isFavorite ? 'text-[#E51F2C] fill-[#E51F2C]' : 'text-slate-400'"
        />
      </button>

      <!-- Out of Stock Overlay -->
      <div
        v-if="isOutOfStock"
        class="absolute inset-0 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center"
      >
        <span class="px-3 py-1 rounded-full bg-white text-slate-900 text-xs font-extrabold tracking-wide uppercase shadow">
          Habis / Sold Out
        </span>
      </div>
    </div>

    <!-- Content -->
    <div class="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3">
      <div class="space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
          <span class="text-[#014530]">{{ product.categoryLabel }}</span>
          <span
            v-if="product.isMitra"
            class="inline-flex items-center gap-1 text-[#E51F2C] truncate max-w-[130px]"
            :title="product.partnerName"
          >
            <Store class="w-3 h-3 shrink-0" />
            Mitra
          </span>
        </div>

        <h3 class="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-[#014530] transition-colors leading-snug">
          {{ product.name }}
        </h3>

        <p v-if="product.variants?.length" class="text-[11px] text-slate-500">
          {{ product.variants.length }} pilihan varian
        </p>
      </div>

      <div class="pt-2.5 border-t border-slate-100 flex flex-col xl:flex-row xl:items-end justify-between gap-2.5">
        <div class="min-w-0">
          <div v-if="discountPercent > 0" class="text-[11px] text-slate-400 line-through truncate">
            {{ formatRupiah(product.price) }}
          </div>
          <div class="text-sm sm:text-base font-extrabold text-[#014530] truncate">
            {{ formatRupiah(effectivePrice) }}
          </div>
          <div class="text-[10px] text-slate-500">
            Stok: <strong :class="product.stock <= 5 ? 'text-[#E51F2C]' : 'text-slate-700'">{{ product.stock }}</strong>
          </div>
        </div>

        <button
          type="button"
          :disabled="isOutOfStock"
          @click="handleQuickAdd"
          class="w-full xl:w-auto shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          :class="
            isOutOfStock
              ? 'rounded-lg bg-slate-200 text-slate-500'
              : uiTheme.isShadcn
                ? 'rounded-md bg-zinc-950 hover:bg-zinc-800 text-white'
                : uiTheme.isBaseUi
                  ? 'rounded-full bg-stone-900 hover:bg-[#014530] text-white px-4'
                  : 'rounded-xl bg-[#014530] hover:bg-[#E51F2C] text-white shadow-sm'
          "
        >
          <ShoppingCart class="w-3.5 h-3.5 shrink-0" />
          <span>{{ product.variants?.length ? 'Pilih Varian' : '+ Keranjang' }}</span>
        </button>
      </div>
    </div>
  </RouterLink>
</template>

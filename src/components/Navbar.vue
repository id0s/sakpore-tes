<script setup>
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  Search,
  ShoppingCart,
  Heart,
  PackageSearch,
  ShieldCheck,
  Menu,
  X,
} from 'lucide-vue-next'
import { useCartStore } from '@/stores/cart'
import { useOrdersStore } from '@/stores/orders'
import { useAuthStore } from '@/stores/auth'
import { useUiThemeStore } from '@/stores/uiTheme'

const router = useRouter()
const route = useRoute()
const cart = useCartStore()
const orders = useOrdersStore()
const auth = useAuthStore()
const uiTheme = useUiThemeStore()

const searchQuery = ref('')
const mobileMenuOpen = ref(false)

function handleSearch() {
  const q = searchQuery.value.trim()
  mobileMenuOpen.value = false
  router.push({ path: '/katalog', query: q ? { search: q } : {} })
}

const navLinks = [
  { label: 'Beranda', to: '/' },
  { label: 'Katalog', to: '/katalog' },
  { label: 'Lacak Pesanan', to: '/lacak' },
  { label: 'Panel Admin', to: '/admin' },
]
</script>

<template>
  <header
    class="no-print sticky top-0 z-40 border-b backdrop-blur-md"
    :class="
      uiTheme.isShadcn
        ? 'border-zinc-200 bg-white/95'
        : uiTheme.isBaseUi
          ? 'border-stone-200 bg-white/85'
          : 'border-slate-200/80 bg-white/95'
    "
  >
    <!-- Top Info Strip -->
    <div
      class="text-white text-[10px] sm:text-[11px] font-medium py-1.5 px-3 sm:px-4"
      :class="
        uiTheme.isShadcn
          ? 'bg-zinc-950'
          : uiTheme.isBaseUi
            ? 'bg-stone-900'
            : 'bg-[#014530]'
      "
    >
      <div class="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="inline-block w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#E51F2C] animate-pulse shrink-0"></span>
          <span class="truncate">Business Center Resmi <strong>SMK Negeri 2 Pekalongan</strong></span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <span
            v-if="!uiTheme.isClassic"
            class="px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold tracking-wide"
          >
            {{ uiTheme.meta.label }}
          </span>
          <span class="hidden sm:inline text-emerald-100">
            Pembayaran: <strong class="text-white">QRIS &amp; COD</strong>
          </span>
        </div>
      </div>
    </div>

    <!-- Main Header -->
    <div class="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
      <!-- Brand -->
      <RouterLink to="/" class="flex items-center gap-2 sm:gap-2.5 shrink-0 group">
        <img
          src="/logo-sakpore.png"
          alt="Logo Sakpore SMKN 2 Pekalongan"
          class="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover ring-2 ring-[#014530]/15 group-hover:scale-105 transition-transform"
        />
        <div class="leading-none space-y-0.5">
          <div class="font-display text-lg sm:text-[22px] font-bold tracking-[-0.015em] text-[#014530]">
            Sakpore<span class="text-[#E51F2C]">.</span>
          </div>
          <div class="text-[8.5px] sm:text-[9.5px] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.14em] text-slate-500">
            SMKN 2 Pekalongan
          </div>
        </div>
      </RouterLink>

      <!-- Desktop Search -->
      <form
        @submit.prevent="handleSearch"
        class="hidden md:flex flex-1 max-w-md relative"
      >
        <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          v-model="searchQuery"
          type="search"
          maxlength="80"
          placeholder="Cari makanan, minuman, batik siswa, alat tulis..."
          class="w-full pl-10 pr-20 py-2 text-sm rounded-full border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530] focus:ring-2 focus:ring-[#014530]/15 transition-all"
        />
        <button
          type="submit"
          class="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1 rounded-full bg-[#014530] hover:bg-[#012e20] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          Cari
        </button>
      </form>

      <!-- Desktop Navigation -->
      <nav class="hidden lg:flex items-center gap-1">
        <RouterLink
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          class="px-3 py-2 rounded-xl text-sm font-semibold transition-colors"
          :class="
            route.path === link.to
              ? 'bg-emerald-50 text-[#014530]'
              : 'text-slate-600 hover:text-[#014530] hover:bg-slate-50'
          "
        >
          {{ link.label }}
          <span
            v-if="link.to === '/admin' && auth.isAuthenticated"
            class="ml-1 inline-block w-2 h-2 rounded-full bg-[#014530]"
            title="Sesi Admin Aktif"
          ></span>
        </RouterLink>
      </nav>

      <!-- Action Buttons -->
      <div class="flex items-center gap-2">
        <RouterLink
          to="/lacak"
          class="hidden sm:inline-flex lg:hidden items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 relative"
          title="Lacak Pesanan"
        >
          <PackageSearch class="w-4 h-4 text-[#014530]" />
          <span
            v-if="orders.activeOrders.length > 0"
            class="px-1.5 py-0.5 text-[10px] rounded-full bg-[#E51F2C] text-white font-bold"
          >
            {{ orders.activeOrders.length }}
          </span>
        </RouterLink>

        <RouterLink
          to="/wishlist"
          class="relative p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:border-[#E51F2C]/40 hover:bg-rose-50/40 text-slate-700 transition-colors"
          aria-label="Wishlist"
          title="Produk Favorit"
        >
          <Heart class="w-4 h-4 sm:w-5 sm:h-5" :class="cart.wishlistIds.length ? 'text-[#E51F2C] fill-[#E51F2C]' : ''" />
          <span
            v-if="cart.wishlistIds.length > 0"
            class="absolute -top-1.5 -right-1.5 min-w-[18px] sm:min-w-[20px] h-[18px] sm:h-5 px-1 rounded-full bg-[#E51F2C] text-white text-[10px] font-extrabold flex items-center justify-center shadow"
          >
            {{ cart.wishlistIds.length }}
          </span>
        </RouterLink>

        <RouterLink
          to="/keranjang"
          class="relative inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
          :class="
            uiTheme.isShadcn
              ? 'rounded-md bg-zinc-950 hover:bg-zinc-800'
              : uiTheme.isBaseUi
                ? 'rounded-full bg-[#014530] hover:bg-[#012e20] px-4'
                : 'rounded-xl bg-[#014530] hover:bg-[#012e20]'
          "
          aria-label="Keranjang Belanja"
        >
          <ShoppingCart class="w-4 h-4" />
          <span class="hidden sm:inline">Keranjang</span>
          <span
            v-if="cart.totalCount > 0"
            class="px-1.5 py-0.5 rounded-full bg-[#E51F2C] text-white text-[10px] sm:text-[11px] font-extrabold leading-none"
          >
            {{ cart.totalCount }}
          </span>
        </RouterLink>

        <button
          type="button"
          @click="mobileMenuOpen = !mobileMenuOpen"
          class="lg:hidden p-2 sm:p-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          aria-label="Buka Menu"
        >
          <X v-if="mobileMenuOpen" class="w-4 h-4 sm:w-5 sm:h-5" />
          <Menu v-else class="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>
    </div>

    <!-- Mobile Menu & Search -->
    <div v-if="mobileMenuOpen" class="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
      <form @submit.prevent="handleSearch" class="relative">
        <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Cari produk Sakpore..."
          class="w-full pl-10 pr-20 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
        />
        <button
          type="submit"
          class="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-[#014530] text-white text-xs font-bold"
        >
          Cari
        </button>
      </form>
      <div class="grid grid-cols-2 gap-2">
        <RouterLink
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          @click="mobileMenuOpen = false"
          class="px-3 py-2.5 rounded-xl text-sm font-semibold border transition-colors flex items-center gap-2"
          :class="
            route.path === link.to
              ? 'border-[#014530] bg-emerald-50 text-[#014530]'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          "
        >
          <ShieldCheck v-if="link.to === '/admin'" class="w-4 h-4 text-[#E51F2C]" />
          {{ link.label }}
          <span
            v-if="link.to === '/admin' && auth.isAuthenticated"
            class="ml-1 inline-block w-2 h-2 rounded-full bg-[#014530]"
            title="Sesi Admin Aktif"
          ></span>
        </RouterLink>
      </div>
    </div>
  </header>
</template>

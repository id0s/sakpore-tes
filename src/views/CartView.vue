<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  ShoppingBag,
  Trash2,
  Minus,
  Plus,
  ArrowRight,
  ShieldCheck,
  Tag,
} from 'lucide-vue-next'
import { useCartStore } from '@/stores/cart'
import { useToastStore } from '@/stores/toast'
import { formatRupiah } from '@/utils/formatters'

const router = useRouter()
const cart = useCartStore()
const toast = useToastStore()

const allSelected = computed(
  () => cart.items.length > 0 && cart.items.every((i) => i.selected !== false)
)

function handleQtyChange(item, nextQty) {
  const res = cart.updateQuantity(item.productId, item.variantId, nextQty)
  if (!res.ok && res.message) {
    toast.warning(res.message)
  }
}

function proceedToCheckout() {
  if (cart.selectedItems.length === 0) {
    toast.error('Pilih minimal 1 produk untuk melanjutkan ke checkout.')
    return
  }
  router.push('/checkout')
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div class="flex items-center justify-between gap-4">
      <div>
        <span class="text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">Belanja Anda</span>
        <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">Keranjang Belanja</h1>
      </div>
      <RouterLink to="/katalog" class="text-sm font-bold text-[#014530] hover:underline">
        + Tambah Produk Lain
      </RouterLink>
    </div>

    <div v-if="cart.items.length > 0" class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- Cart Items -->
      <div class="lg:col-span-8 space-y-3">
        <!-- Select All Header -->
        <div class="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between">
          <label class="inline-flex items-center gap-2.5 text-sm font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              :checked="allSelected"
              @change="cart.toggleSelectAll($event.target.checked)"
              class="w-4 h-4 accent-[#014530] rounded"
            />
            Pilih Semua ({{ cart.items.length }} produk)
          </label>
          <button
            type="button"
            @click="
              cart.clearCart();
              toast.info('Keranjang dikosongkan.');
            "
            class="text-xs font-bold text-[#E51F2C] hover:underline cursor-pointer"
          >
            Kosongkan Keranjang
          </button>
        </div>

        <!-- Item Cards -->
        <div
          v-for="item in cart.items"
          :key="`${item.productId}-${item.variantId || 'base'}`"
          class="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div class="flex items-start gap-3.5">
            <input
              type="checkbox"
              :checked="item.selected !== false"
              @change="cart.toggleSelect(item.productId, item.variantId)"
              class="mt-2 w-4 h-4 accent-[#014530] rounded cursor-pointer"
              :aria-label="`Pilih ${item.name}`"
            />

            <RouterLink
              :to="`/produk/${item.slug}`"
              class="w-16 h-16 rounded-2xl bg-emerald-50 border border-slate-100 flex items-center justify-center text-3xl shrink-0"
            >
              {{ item.emoji }}
            </RouterLink>

            <div class="space-y-1">
              <RouterLink
                :to="`/produk/${item.slug}`"
                class="text-sm sm:text-base font-extrabold text-slate-900 hover:text-[#014530]"
              >
                {{ item.name }}
              </RouterLink>
              <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span class="font-semibold text-[#014530]">{{ item.categoryLabel }}</span>
                <span v-if="item.variantName" class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                  Varian: {{ item.variantName }}
                </span>
              </div>
              <div class="text-sm font-extrabold text-[#014530]">
                {{ formatRupiah(item.unitPrice) }}
                <span class="text-[11px] font-normal text-slate-400">/ pcs (maks. {{ item.maxStock }})</span>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-4 pl-7 sm:pl-0">
            <div class="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
              <button
                type="button"
                @click="handleQtyChange(item, item.quantity - 1)"
                class="p-2 text-slate-700 hover:bg-white rounded-l-xl cursor-pointer"
                aria-label="Kurangi"
              >
                <Minus class="w-3.5 h-3.5" />
              </button>
              <span class="w-10 text-center text-xs font-extrabold">{{ item.quantity }}</span>
              <button
                type="button"
                @click="handleQtyChange(item, item.quantity + 1)"
                :disabled="item.quantity >= item.maxStock"
                class="p-2 text-slate-700 hover:bg-white rounded-r-xl disabled:opacity-40 cursor-pointer"
                aria-label="Tambah"
              >
                <Plus class="w-3.5 h-3.5" />
              </button>
            </div>

            <div class="text-right min-w-[90px]">
              <div class="text-xs text-slate-400">Subtotal</div>
              <div class="text-sm font-extrabold text-slate-900">
                {{ formatRupiah(item.unitPrice * item.quantity) }}
              </div>
            </div>

            <button
              type="button"
              @click="
                cart.removeItem(item.productId, item.variantId);
                toast.info('Produk dihapus dari keranjang.');
              "
              class="p-2 rounded-xl text-slate-400 hover:text-[#E51F2C] hover:bg-rose-50 cursor-pointer"
              aria-label="Hapus item"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- Summary Card -->
      <div class="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm sticky top-28">
        <h2 class="text-lg font-extrabold text-slate-900">Ringkasan Belanja</h2>

        <div class="space-y-2.5 text-sm">
          <div class="flex justify-between text-slate-600">
            <span>Produk Terpilih ({{ cart.selectedItems.length }} jenis)</span>
            <span class="font-bold text-slate-900">{{ formatRupiah(cart.selectedSubtotal) }}</span>
          </div>
          <div v-if="cart.discountAmount > 0" class="flex justify-between text-[#014530]">
            <span class="inline-flex items-center gap-1">
              <Tag class="w-3.5 h-3.5" />
              Kupon ({{ cart.appliedCoupon?.code }})
            </span>
            <span class="font-bold">-{{ formatRupiah(cart.discountAmount) }}</span>
          </div>
          <div class="pt-3 border-t border-slate-100 flex justify-between items-baseline">
            <span class="font-extrabold text-slate-900">Estimasi Total</span>
            <span class="text-2xl font-extrabold text-[#014530]">
              {{ formatRupiah(cart.selectedTotalAfterDiscount) }}
            </span>
          </div>
        </div>

        <button
          type="button"
          :disabled="cart.selectedItems.length === 0"
          @click="proceedToCheckout"
          class="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-[#E51F2C] hover:bg-[#c51722] text-white text-sm font-extrabold shadow-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          Lanjut ke Checkout (QRIS / COD)
          <ArrowRight class="w-4 h-4" />
        </button>

        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[11px] text-[#014530] flex items-start gap-2">
          <ShieldCheck class="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Dilindungi integritas data keranjang SHA-256. Kupon promo seperti <strong>SAKPORE10</strong> dapat dimasukkan di halaman Checkout.
          </span>
        </div>
      </div>
    </div>

    <!-- Empty Cart -->
    <div v-else class="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-4">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-[#014530] flex items-center justify-center">
        <ShoppingBag class="w-8 h-8" />
      </div>
      <h2 class="text-xl font-extrabold text-slate-900">Keranjang Belanja Masih Kosong</h2>
      <p class="text-sm text-slate-500 max-w-md mx-auto">
        Yuk pilih produk favorit dari Swalayan &amp; Business Center SAKPORE SMK Negeri 2 Pekalongan.
      </p>
      <RouterLink
        to="/katalog"
        class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#014530] text-white text-sm font-extrabold"
      >
        Mulai Belanja Sekarang
        <ArrowRight class="w-4 h-4" />
      </RouterLink>
    </div>
  </div>
</template>

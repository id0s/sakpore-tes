<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Search,
  PackageCheck,
  Printer,
  MessageCircle,
  XCircle,
  CheckCircle2,
  Clock,
  Truck,
  Banknote,
  QrCode,
  AlertCircle,
} from 'lucide-vue-next'
import { useCatalogStore } from '@/stores/catalog'
import { ORDER_STATUS_META, useOrdersStore } from '@/stores/orders'
import { useToastStore } from '@/stores/toast'
import { buildOrderWhatsAppUrl, formatDateTimeID, formatRupiah } from '@/utils/formatters'
import QrisPaymentCard from '@/components/QrisPaymentCard.vue'

const route = useRoute()
const router = useRouter()
const catalogStore = useCatalogStore()
const ordersStore = useOrdersStore()
const toast = useToastStore()

const searchCode = ref(String(route.params.code || ''))
const showCancelBox = ref(false)
const cancelReason = ref('')
const cancelError = ref('')

watch(
  () => route.params.code,
  async (code) => {
    searchCode.value = String(code || '')
    showCancelBox.value = false
    cancelReason.value = ''
    cancelError.value = ''
    if (code) {
      await ordersStore.fetchOrderByCode(String(code))
    }
  },
  { immediate: true }
)

onMounted(() => {
  ordersStore.syncDeviceOrders()
})

const activeOrder = computed(() => {
  if (!route.params.code) return null
  return ordersStore.findByCode(String(route.params.code))
})

const statusMeta = computed(() =>
  activeOrder.value ? ORDER_STATUS_META[activeOrder.value.status] : null
)

const isCancelled = computed(() =>
  activeOrder.value
    ? ['CANCELLED', 'CANCELLED_BY_CUSTOMER'].includes(activeOrder.value.status)
    : false
)

const steps = [
  { key: 'PENDING', label: 'Menunggu Konfirmasi', icon: Clock },
  { key: 'PROCESSING', label: 'Sedang Disiapkan', icon: PackageCheck },
  { key: 'READY', label: 'Siap Diambil / Diantar', icon: Truck },
  { key: 'COMPLETED', label: 'Selesai', icon: CheckCircle2 },
]

function handleLookup() {
  const clean = searchCode.value.trim().toUpperCase()
  if (!clean) {
    toast.error('Masukkan kode pesanan terlebih dahulu.')
    return
  }
  router.push(`/lacak/${clean}`)
}

async function handleCancelOrder() {
  cancelError.value = ''
  if (!activeOrder.value) return
  const res = await ordersStore.cancelOrderByCustomer(activeOrder.value.orderCode, cancelReason.value)
  if (!res.ok) {
    cancelError.value = res.message
    toast.error(res.message)
    return
  }
  showCancelBox.value = false
  toast.info(`Pesanan #${activeOrder.value.orderCode} telah dibatalkan.`)
}

function printInvoice() {
  window.print()
}
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <!-- Lookup Bar -->
    <div class="no-print rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
      <div>
        <span class="text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">
          Pelacakan &amp; Struk Digital
        </span>
        <h1 class="text-2xl font-extrabold text-slate-900">Lacak Pesanan SAKPORE</h1>
      </div>

      <form @submit.prevent="handleLookup" class="flex flex-col sm:flex-row gap-2.5">
        <div class="relative flex-1">
          <Search class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            v-model="searchCode"
            type="text"
            placeholder="Masukkan kode pesanan, contoh: SKP-20261204-ABCD"
            class="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
          />
        </div>
        <button
          type="submit"
          class="px-5 py-2.5 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-sm font-extrabold cursor-pointer"
        >
          Lacak Pesanan
        </button>
      </form>
    </div>

    <!-- Active Order Detail / Printable Invoice -->
    <div v-if="activeOrder" class="space-y-6">
      <div class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 shadow-sm space-y-6">
        <!-- Header -->
        <div class="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div class="flex items-center gap-3">
            <img src="/logo-sakpore.png" alt="Logo Sakpore" class="w-11 h-11 rounded-full" />
            <div>
              <div class="text-xs font-bold uppercase tracking-wider text-slate-400">
                Kode Pesanan
              </div>
              <div class="text-xl sm:text-2xl font-extrabold font-mono text-[#014530]">
                #{{ activeOrder.orderCode }}
              </div>
              <div class="text-xs text-slate-500">
                Dibuat: {{ formatDateTimeID(activeOrder.createdAt) }}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span
              class="px-3.5 py-1.5 rounded-full border text-xs font-extrabold"
              :class="statusMeta?.badgeClass"
            >
              {{ statusMeta?.label }}
            </span>
          </div>
        </div>

        <!-- Progress Stepper or Cancelled Banner -->
        <div v-if="!isCancelled" class="py-2">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              v-for="(st, idx) in steps"
              :key="st.key"
              class="p-3 rounded-2xl border text-center space-y-1.5 transition-all"
              :class="
                idx <= (statusMeta?.stepIndex ?? 0)
                  ? 'border-[#014530] bg-emerald-50/70 text-[#014530]'
                  : 'border-slate-200 bg-slate-50 text-slate-400'
              "
            >
              <component :is="st.icon" class="w-5 h-5 mx-auto" />
              <div class="text-[11px] font-extrabold leading-tight">{{ st.label }}</div>
            </div>
          </div>
        </div>

        <div
          v-else
          class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-[#E51F2C] flex items-start gap-2.5"
        >
          <XCircle class="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div class="font-extrabold">
              {{
                activeOrder.status === 'CANCELLED_BY_CUSTOMER'
                  ? 'Pesanan ini telah dibatalkan oleh Pelanggan.'
                  : 'Pesanan ini dibatalkan oleh Business Center Sakpore.'
              }}
            </div>
            <div v-if="activeOrder.cancelReason" class="mt-0.5 text-rose-700">
              Alasan: {{ activeOrder.cancelReason }}
            </div>
          </div>
        </div>

        <!-- Customer & Payment Metadata -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Data Pemesan &amp; Pengiriman
            </div>
            <div><strong>Nama:</strong> {{ activeOrder.customerName }}</div>
            <div><strong>WhatsApp:</strong> +{{ activeOrder.customerPhone }}</div>
            <div><strong>Metode:</strong> {{ activeOrder.fulfillmentLabel }}</div>
            <div><strong>Tujuan:</strong> {{ activeOrder.destinationDetail }}</div>
            <div v-if="activeOrder.customerNotes">
              <strong>Catatan:</strong> {{ activeOrder.customerNotes }}
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Detail Pembayaran
            </div>
            <div class="flex items-center gap-2 font-extrabold text-slate-900">
              <QrCode v-if="activeOrder.paymentMethod === 'QRIS'" class="w-4 h-4 text-[#014530]" />
              <Banknote v-else class="w-4 h-4 text-[#E51F2C]" />
              {{ activeOrder.paymentMethodLabel }}
            </div>
            <div>
              <strong>Status Bayar:</strong>
              <span
                class="ml-1 font-bold"
                :class="activeOrder.paymentStatus === 'PAID' ? 'text-[#014530]' : 'text-amber-700'"
              >
                {{
                  activeOrder.paymentStatus === 'PAID'
                    ? 'Lunas / Terverifikasi'
                    : activeOrder.paymentStatus === 'WAITING_VERIFICATION'
                      ? 'Menunggu Verifikasi Kasir'
                      : 'Bayar Saat Pengantaran (COD)'
                }}
              </span>
            </div>
            <div v-if="activeOrder.paymentMethod === 'COD' && activeOrder.cashNominal">
              <div><strong>Uang Tunai Disiapkan:</strong> {{ formatRupiah(activeOrder.cashNominal) }}</div>
              <div><strong>Estimasi Kembalian:</strong> {{ formatRupiah(activeOrder.changeAmount) }}</div>
            </div>
            <div v-if="activeOrder.paymentMethod === 'QRIS' && activeOrder.qrisRefCode">
              <strong>Kode Referensi / RRN:</strong>
              <span class="font-mono ml-1">{{ activeOrder.qrisRefCode }}</span>
            </div>
          </div>
        </div>

        <!-- QRIS Readonly Card if QRIS and still pending -->
        <div
          v-if="activeOrder.paymentMethod === 'QRIS' && !isCancelled && activeOrder.paymentStatus !== 'PAID'"
          class="no-print"
        >
          <QrisPaymentCard
            :total-amount="activeOrder.totalAmount"
            :order-code="activeOrder.orderCode"
            :readonly="true"
          />
        </div>

        <!-- Items Table -->
        <div class="space-y-3">
          <h3 class="text-sm font-extrabold text-slate-900">Rincian Item Pesanan</h3>
          <div class="rounded-2xl border border-slate-200 overflow-hidden">
            <table class="w-full text-xs sm:text-sm">
              <thead class="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th class="py-2.5 px-4 font-bold">Produk</th>
                  <th class="py-2.5 px-4 font-bold text-center">Qty</th>
                  <th class="py-2.5 px-4 font-bold text-right">Harga</th>
                  <th class="py-2.5 px-4 font-bold text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-for="item in activeOrder.items" :key="`${item.productId}-${item.variantId}`">
                  <td class="py-3 px-4">
                    <div class="font-bold text-slate-900">{{ item.emoji }} {{ item.name }}</div>
                    <div v-if="item.variantName" class="text-[11px] text-slate-500">
                      Varian: {{ item.variantName }}
                    </div>
                  </td>
                  <td class="py-3 px-4 text-center font-bold">{{ item.quantity }}</td>
                  <td class="py-3 px-4 text-right">{{ formatRupiah(item.unitPrice) }}</td>
                  <td class="py-3 px-4 text-right font-extrabold text-slate-900">
                    {{ formatRupiah(item.unitPrice * item.quantity) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="flex flex-col items-end space-y-1 text-xs sm:text-sm pt-2">
            <div>Subtotal: <strong>{{ formatRupiah(activeOrder.subtotal) }}</strong></div>
            <div v-if="activeOrder.discountAmount > 0" class="text-[#014530]">
              Diskon ({{ activeOrder.couponCode }}): <strong>-{{ formatRupiah(activeOrder.discountAmount) }}</strong>
            </div>
            <div v-if="activeOrder.shippingFee > 0">
              Ongkir Kurir: <strong>{{ formatRupiah(activeOrder.shippingFee) }}</strong>
            </div>
            <div class="text-lg font-extrabold text-[#014530] pt-1">
              Total Bayar: {{ formatRupiah(activeOrder.totalAmount) }}
            </div>
          </div>
        </div>

        <!-- Actions -->
        <div class="no-print pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <a
              :href="buildOrderWhatsAppUrl(activeOrder, catalogStore.settings.waAdmin)"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs sm:text-sm font-extrabold"
            >
              <MessageCircle class="w-4 h-4" />
              Kirim Konfirmasi ke WhatsApp Admin
            </a>

            <button
              type="button"
              @click="printInvoice"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Printer class="w-4 h-4" />
              Cetak Struk
            </button>
          </div>

          <button
            v-if="activeOrder.status === 'PENDING'"
            type="button"
            @click="showCancelBox = !showCancelBox"
            class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#E51F2C] text-xs font-extrabold cursor-pointer"
          >
            <XCircle class="w-4 h-4" />
            Batalkan Pesanan
          </button>
        </div>

        <!-- Cancel Reason Box -->
        <div v-if="showCancelBox && activeOrder.status === 'PENDING'" class="no-print p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-3">
          <div class="text-xs font-extrabold text-[#E51F2C]">Konfirmasi Pembatalan Pesanan</div>
          <input
            v-model="cancelReason"
            type="text"
            maxlength="200"
            placeholder="Tuliskan alasan pembatalan (min. 5 karakter)..."
            class="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-rose-200 bg-white focus:outline-none focus:border-[#E51F2C]"
          />
          <p v-if="cancelError" class="text-xs font-bold text-[#E51F2C] flex items-center gap-1">
            <AlertCircle class="w-3.5 h-3.5" />
            {{ cancelError }}
          </p>
          <div class="flex gap-2">
            <button
              type="button"
              @click="handleCancelOrder"
              class="px-4 py-2 rounded-xl bg-[#E51F2C] text-white text-xs font-extrabold cursor-pointer"
            >
              Ya, Batalkan
            </button>
            <button
              type="button"
              @click="showCancelBox = false"
              class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Not Found when code entered -->
    <div
      v-else-if="route.params.code"
      class="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3"
    >
      <div class="text-4xl">🔎</div>
      <h2 class="text-lg font-extrabold text-slate-900">
        Pesanan #{{ route.params.code }} Tidak Ditemukan
      </h2>
      <p class="text-sm text-slate-500">
        Pastikan kode pesanan benar atau periksa riwayat pesanan yang tersimpan di perangkat ini di bawah.
      </p>
    </div>

    <!-- Saved Orders History on This Device -->
    <section class="no-print space-y-4">
      <h2 class="text-lg font-extrabold text-slate-900">
        Riwayat Pesanan di Perangkat Ini ({{ ordersStore.orders.length }})
      </h2>

      <div v-if="ordersStore.orders.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <RouterLink
          v-for="ord in ordersStore.orders"
          :key="ord.orderCode"
          :to="`/lacak/${ord.orderCode}`"
          class="p-4 rounded-2xl bg-white border border-slate-200 hover:border-[#014530] transition-all flex items-center justify-between gap-3"
        >
          <div class="space-y-1 min-w-0">
            <div class="font-mono text-sm font-extrabold text-[#014530]">
              #{{ ord.orderCode }}
            </div>
            <div class="text-xs text-slate-600 truncate">
              {{ ord.customerName }} • {{ ord.paymentMethod }}
            </div>
            <div class="text-[11px] text-slate-400">
              {{ formatDateTimeID(ord.createdAt) }}
            </div>
          </div>
          <div class="text-right space-y-1 shrink-0">
            <div class="text-sm font-extrabold text-slate-900">
              {{ formatRupiah(ord.totalAmount) }}
            </div>
            <span
              class="inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold"
              :class="ORDER_STATUS_META[ord.status]?.badgeClass"
            >
              {{ ORDER_STATUS_META[ord.status]?.label }}
            </span>
          </div>
        </RouterLink>
      </div>

      <div v-else class="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
        Belum ada riwayat pesanan di perangkat ini.
      </div>
    </section>
  </div>
</template>

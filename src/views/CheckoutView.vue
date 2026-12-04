<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  User,
  Phone,
  MapPin,
  Building2,
  Store,
  Truck,
  QrCode,
  Banknote,
  Tag,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Lock,
  Sparkles,
} from 'lucide-vue-next'
import { SCHOOL_ROOMS } from '@/data/catalog'
import { useCatalogStore } from '@/stores/catalog'
import { useCartStore } from '@/stores/cart'
import { useOrdersStore, generateOrderCode } from '@/stores/orders'
import { useToastStore } from '@/stores/toast'
import { formatRupiah } from '@/utils/formatters'
import {
  createCheckoutSchema,
  normalizeIndonesianPhone,
  parseRupiahInput,
} from '@/utils/validation'
import QrisPaymentCard from '@/components/QrisPaymentCard.vue'
import HumanVerifyWidget from '@/components/HumanVerifyWidget.vue'

const router = useRouter()
const catalogStore = useCatalogStore()
const cart = useCartStore()
const ordersStore = useOrdersStore()
const toast = useToastStore()

const qrisEnabled = computed(() => catalogStore.settings.qris?.enabled !== false)
const codEnabled = computed(() => catalogStore.settings.cod?.enabled !== false)

const previewOrderCode = ref(generateOrderCode())
const latestQrisPayload = ref('')
const isSubmitting = ref(false)
const hasTriedSubmit = ref(false)

const form = reactive({
  customerName: '',
  customerPhone: '',
  fulfillmentType: 'DELIVER_CLASS',
  roomOrLocation: '',
  deliveryAddress: '',
  customerNotes: '',
  paymentMethod: qrisEnabled.value ? 'QRIS' : 'COD',
  codMode: 'EXACT',
  cashNominalInput: '',
  qrisRefCode: '',
  qrisProofDataUrl: null,
  qrisConfirmedPaid: false,
  humanVerified: false,
})

watch(
  [qrisEnabled, codEnabled],
  ([qOn, cOn]) => {
    if (form.paymentMethod === 'QRIS' && !qOn && cOn) form.paymentMethod = 'COD'
    if (form.paymentMethod === 'COD' && !cOn && qOn) form.paymentMethod = 'QRIS'
  },
  { immediate: true }
)

const touched = reactive({})
const fieldErrors = ref({})

const couponInput = ref('')
const couponError = ref('')

const shippingFee = computed(() =>
  form.fulfillmentType === 'DELIVER_COURIER'
    ? catalogStore.settings.cod?.courierFeePekalongan ?? 5000
    : 0
)

const totalAmount = computed(() =>
  Math.max(0, cart.selectedTotalAfterDiscount + shippingFee.value)
)

const parsedCashNominal = computed(() => {
  if (form.paymentMethod !== 'COD') return null
  if (form.codMode === 'EXACT') return totalAmount.value
  const val = parseRupiahInput(form.cashNominalInput)
  return val > 0 ? val : null
})

const codChangeAmount = computed(() => {
  if (form.paymentMethod !== 'COD' || !parsedCashNominal.value) return 0
  return Math.max(0, parsedCashNominal.value - totalAmount.value)
})

const codShortfall = computed(() => {
  if (form.paymentMethod !== 'COD' || form.codMode !== 'CUSTOM') return 0
  const val = parsedCashNominal.value || 0
  return val < totalAmount.value ? totalAmount.value - val : 0
})

const normalizedPhonePreview = computed(() =>
  normalizeIndonesianPhone(form.customerPhone)
)

function buildValidationPayload() {
  return {
    customerName: form.customerName,
    customerPhone: form.customerPhone,
    fulfillmentType: form.fulfillmentType,
    roomOrLocation: form.roomOrLocation,
    deliveryAddress: form.deliveryAddress,
    customerNotes: form.customerNotes,
    paymentMethod: form.paymentMethod,
    codMode: form.codMode,
    cashNominal: parsedCashNominal.value,
    qrisRefCode: form.qrisRefCode,
    qrisProofDataUrl: form.qrisProofDataUrl,
    qrisConfirmedPaid: form.qrisConfirmedPaid,
    humanVerified: form.humanVerified,
  }
}

function runValidation(onlyTouched = true) {
  const schema = createCheckoutSchema(totalAmount.value, {
    codMaxOrderTotal: catalogStore.settings.cod?.maxOrderTotal,
    codMaxCashNominal: catalogStore.settings.cod?.maxCashNominal,
    qrisEnabled: qrisEnabled.value,
    codEnabled: codEnabled.value,
  })
  const result = schema.safeParse(buildValidationPayload())
  const nextErrors = {}

  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] || 'general')
      if (!onlyTouched || hasTriedSubmit.value || touched[key]) {
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message
        }
      }
    }
  }
  fieldErrors.value = nextErrors
  return result
}

watch(
  () => [
    form.customerName,
    form.customerPhone,
    form.fulfillmentType,
    form.roomOrLocation,
    form.deliveryAddress,
    form.customerNotes,
    form.paymentMethod,
    form.codMode,
    form.cashNominalInput,
    form.qrisRefCode,
    form.qrisProofDataUrl,
    form.qrisConfirmedPaid,
    form.humanVerified,
    totalAmount.value,
  ],
  () => {
    runValidation(true)
  }
)

function markTouched(field) {
  touched[field] = true
  runValidation(true)
}

function applyCouponCode(codeOverride = null) {
  couponError.value = ''
  const target = codeOverride !== null ? codeOverride : couponInput.value
  const res = cart.applyCoupon(target)
  if (!res.ok) {
    couponError.value = res.message
    toast.error(res.message)
    return
  }
  couponInput.value = res.coupon.code
  toast.success(res.message)
}

function selectQuickCash(nominal) {
  form.codMode = 'CUSTOM'
  form.cashNominalInput = String(nominal)
  markTouched('cashNominal')
}

const errorSummaryList = computed(() =>
  Object.entries(fieldErrors.value).map(([field, message]) => ({ field, message }))
)

async function handleSubmit() {
  if (isSubmitting.value) return
  hasTriedSubmit.value = true

  if (cart.selectedItems.length === 0) {
    toast.error('Tidak ada produk terpilih di keranjang.')
    router.push('/keranjang')
    return
  }

  const result = runValidation(false)
  if (!result.success) {
    toast.error(result.error.issues[0]?.message || 'Periksa kembali data checkout Anda.')
    const firstKey = String(result.error.issues[0]?.path[0] || '')
    const el = firstKey ? document.getElementById(`field-${firstKey}`) : null
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    return
  }

  isSubmitting.value = true
  try {
    // Integrity seal check
    const sealValid = await cart.verifyIntegrity(cart.integritySeal)
    if (!sealValid) {
      toast.error('Integritas data keranjang berubah. Harap periksa kembali.')
      return
    }

    const cleanData = result.data
    const normalizedPhone = normalizeIndonesianPhone(cleanData.customerPhone) || cleanData.customerPhone

    let fulfillmentLabel = 'Antar ke Ruangan / Kelas'
    let destinationDetail = cleanData.roomOrLocation
    if (cleanData.fulfillmentType === 'PICKUP_STORE') {
      fulfillmentLabel = 'Ambil di Swalayan Sakpore'
      destinationDetail = 'Swalayan / Business Center SMKN 2 Pekalongan'
    } else if (cleanData.fulfillmentType === 'DELIVER_COURIER') {
      fulfillmentLabel = 'Kurir Area Kota Pekalongan'
      destinationDetail = cleanData.deliveryAddress
    }

    const newOrder = await ordersStore.createOrder({
      orderCode: previewOrderCode.value,
      customerName: cleanData.customerName,
      customerPhone: normalizedPhone,
      fulfillmentType: cleanData.fulfillmentType,
      fulfillmentLabel,
      destinationDetail,
      customerNotes: cleanData.customerNotes,
      paymentMethod: cleanData.paymentMethod,
      cashNominal: cleanData.paymentMethod === 'COD' ? parsedCashNominal.value : null,
      changeAmount: cleanData.paymentMethod === 'COD' ? codChangeAmount.value : 0,
      qrisPayload: cleanData.paymentMethod === 'QRIS' ? latestQrisPayload.value : null,
      qrisRefCode: cleanData.paymentMethod === 'QRIS' ? cleanData.qrisRefCode : '',
      qrisProofDataUrl: cleanData.paymentMethod === 'QRIS' ? cleanData.qrisProofDataUrl : null,
      qrisConfirmedPaid: cleanData.qrisConfirmedPaid,
      couponCode: cart.appliedCoupon?.code || null,
      subtotal: cart.selectedSubtotal,
      discountAmount: cart.discountAmount,
      shippingFee: shippingFee.value,
      totalAmount: totalAmount.value,
      items: cart.selectedItems.map((i) => ({ ...i })),
    })

    cart.clearSelectedItems()
    toast.success(`Pesanan #${newOrder.orderCode} berhasil dibuat!`)
    router.push(`/lacak/${newOrder.orderCode}`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan pesanan ke database.')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div class="flex items-center justify-between gap-4">
      <div>
        <RouterLink
          to="/keranjang"
          class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#014530] mb-1"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          Kembali ke Keranjang
        </RouterLink>
        <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Checkout Pesanan SAKPORE
        </h1>
      </div>
      <div class="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#014530]">
        <Lock class="w-3.5 h-3.5" />
        Validasi Terenkripsi &amp; QRIS/COD
      </div>
    </div>

    <!-- Empty Guard -->
    <div v-if="cart.selectedItems.length === 0" class="rounded-3xl bg-white border border-slate-200 p-12 text-center space-y-4">
      <div class="text-4xl">🛒</div>
      <h2 class="text-xl font-extrabold text-slate-900">Belum Ada Produk Siap Checkout</h2>
      <p class="text-sm text-slate-500">Pilih produk di katalog atau centang item di keranjang belanja Anda.</p>
      <RouterLink
        to="/katalog"
        class="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#014530] text-white text-sm font-extrabold"
      >
        Lihat Katalog Sakpore
      </RouterLink>
    </div>

    <!-- Main Checkout Grid -->
    <form v-else @submit.prevent="handleSubmit" novalidate class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- Left Column: Forms & Payment -->
      <div class="lg:col-span-8 space-y-6">
        <!-- Validation Summary Alert -->
        <div
          v-if="hasTriedSubmit && errorSummaryList.length > 0"
          role="alert"
          class="rounded-2xl border-2 border-[#E51F2C]/40 bg-rose-50 p-4 space-y-2"
        >
          <div class="flex items-center gap-2 text-sm font-extrabold text-[#E51F2C]">
            <AlertCircle class="w-5 h-5 shrink-0" />
            Mohon perbaiki {{ errorSummaryList.length }} data berikut sebelum melanjutkan:
          </div>
          <ul class="list-disc list-inside text-xs text-rose-800 space-y-1">
            <li v-for="err in errorSummaryList" :key="err.field">{{ err.message }}</li>
          </ul>
        </div>

        <!-- 1. Data Pemesan -->
        <section class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <div class="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <span class="w-7 h-7 rounded-full bg-[#014530] text-white text-xs font-extrabold flex items-center justify-center">
              1
            </span>
            <h2 class="text-base sm:text-lg font-extrabold text-slate-900">Identitas Pemesan</h2>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <!-- Name -->
            <div id="field-customerName">
              <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Nama Lengkap Penerima <span class="text-[#E51F2C]">*</span>
              </label>
              <div class="relative">
                <User class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  v-model="form.customerName"
                  @blur="markTouched('customerName')"
                  type="text"
                  maxlength="80"
                  autocomplete="name"
                  placeholder="Contoh: Siti Nurhaliza / XII PM 1"
                  class="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 transition-all"
                  :class="
                    fieldErrors.customerName
                      ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                      : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
                  "
                />
              </div>
              <p v-if="fieldErrors.customerName" class="mt-1 text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
                <AlertCircle class="w-3.5 h-3.5 shrink-0" />
                {{ fieldErrors.customerName }}
              </p>
            </div>

            <!-- WhatsApp -->
            <div id="field-customerPhone">
              <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Nomor WhatsApp / HP Aktif <span class="text-[#E51F2C]">*</span>
              </label>
              <div class="relative">
                <Phone class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  v-model="form.customerPhone"
                  @blur="markTouched('customerPhone')"
                  type="tel"
                  inputmode="tel"
                  maxlength="18"
                  autocomplete="tel"
                  placeholder="081234567890"
                  class="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 transition-all font-mono"
                  :class="
                    fieldErrors.customerPhone
                      ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                      : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
                  "
                />
              </div>
              <p v-if="fieldErrors.customerPhone" class="mt-1 text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
                <AlertCircle class="w-3.5 h-3.5 shrink-0" />
                {{ fieldErrors.customerPhone }}
              </p>
              <p v-else-if="normalizedPhonePreview" class="mt-1 text-[11px] font-semibold text-[#014530] flex items-center gap-1">
                <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
                Nomor tervalidasi: +{{ normalizedPhonePreview }}
              </p>
            </div>
          </div>
        </section>

        <!-- 2. Pengiriman / Pengambilan -->
        <section class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <div class="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <span class="w-7 h-7 rounded-full bg-[#014530] text-white text-xs font-extrabold flex items-center justify-center">
              2
            </span>
            <h2 class="text-base sm:text-lg font-extrabold text-slate-900">Pengiriman &amp; Pengambilan</h2>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              @click="form.fulfillmentType = 'DELIVER_CLASS'"
              class="p-3.5 rounded-2xl border text-left transition-all cursor-pointer"
              :class="
                form.fulfillmentType === 'DELIVER_CLASS'
                  ? 'border-[#014530] bg-emerald-50/80 ring-2 ring-[#014530]/20'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              "
            >
              <Building2 class="w-5 h-5 text-[#014530] mb-1.5" />
              <div class="text-xs font-extrabold text-slate-900">Antar ke Kelas / Ruang</div>
              <div class="text-[11px] text-[#014530] font-bold mt-0.5">Gratis (Lingkungan Sekolah)</div>
            </button>

            <button
              type="button"
              @click="form.fulfillmentType = 'PICKUP_STORE'"
              class="p-3.5 rounded-2xl border text-left transition-all cursor-pointer"
              :class="
                form.fulfillmentType === 'PICKUP_STORE'
                  ? 'border-[#014530] bg-emerald-50/80 ring-2 ring-[#014530]/20'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              "
            >
              <Store class="w-5 h-5 text-[#014530] mb-1.5" />
              <div class="text-xs font-extrabold text-slate-900">Ambil di Swalayan</div>
              <div class="text-[11px] text-[#014530] font-bold mt-0.5">Gratis (Kasir Sakpore)</div>
            </button>

            <button
              type="button"
              @click="form.fulfillmentType = 'DELIVER_COURIER'"
              class="p-3.5 rounded-2xl border text-left transition-all cursor-pointer"
              :class="
                form.fulfillmentType === 'DELIVER_COURIER'
                  ? 'border-[#014530] bg-emerald-50/80 ring-2 ring-[#014530]/20'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              "
            >
              <Truck class="w-5 h-5 text-[#E51F2C] mb-1.5" />
              <div class="text-xs font-extrabold text-slate-900">Kurir Kota Pekalongan</div>
              <div class="text-[11px] text-[#E51F2C] font-bold mt-0.5">
                Ongkir {{ formatRupiah(catalogStore.settings.cod?.courierFeePekalongan ?? 5000) }}
              </div>
            </button>
          </div>

          <!-- Conditional Room Input -->
          <div v-if="form.fulfillmentType === 'DELIVER_CLASS'" id="field-roomOrLocation" class="space-y-2">
            <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Ruangan / Kelas Tujuan di SMKN 2 Pekalongan <span class="text-[#E51F2C]">*</span>
            </label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="room in SCHOOL_ROOMS.slice(0, 8)"
                :key="room"
                type="button"
                @click="
                  form.roomOrLocation = room;
                  markTouched('roomOrLocation');
                "
                class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer"
                :class="
                  form.roomOrLocation === room
                    ? 'border-[#014530] bg-[#014530] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                "
              >
                {{ room }}
              </button>
            </div>
            <div class="relative">
              <MapPin class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="form.roomOrLocation"
                @blur="markTouched('roomOrLocation')"
                type="text"
                maxlength="80"
                placeholder="Atau ketik ruangan/kelas tujuan secara lengkap..."
                class="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2"
                :class="
                  fieldErrors.roomOrLocation
                    ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                    : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
                "
              />
            </div>
            <p v-if="fieldErrors.roomOrLocation" class="text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
              <AlertCircle class="w-3.5 h-3.5 shrink-0" />
              {{ fieldErrors.roomOrLocation }}
            </p>
          </div>

          <!-- Pickup Info -->
          <div
            v-else-if="form.fulfillmentType === 'PICKUP_STORE'"
            class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#014530]"
          >
            <strong>Lokasi Pengambilan:</strong> Swalayan / Business Center SAKPORE, {{ catalogStore.settings.address }}.
            Tunjukkan kode pesanan Anda ke kasir setelah status menjadi <strong>Siap Diambil</strong>.
          </div>

          <!-- Conditional Courier Address -->
          <div v-else id="field-deliveryAddress" class="space-y-1.5">
            <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Alamat Lengkap Pengantaran (Kota Pekalongan) <span class="text-[#E51F2C]">*</span>
            </label>
            <textarea
              v-model="form.deliveryAddress"
              @blur="markTouched('deliveryAddress')"
              rows="2"
              maxlength="250"
              placeholder="Contoh: Jl. Kurinci No. 14, Podosugih, Pekalongan Barat (sebelah selatan masjid)"
              class="w-full px-3.5 py-2.5 text-sm rounded-xl border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2"
              :class="
                fieldErrors.deliveryAddress
                  ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                  : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
              "
            />
            <p v-if="fieldErrors.deliveryAddress" class="text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
              <AlertCircle class="w-3.5 h-3.5 shrink-0" />
              {{ fieldErrors.deliveryAddress }}
            </p>
          </div>

          <!-- Notes -->
          <div id="field-customerNotes">
            <div class="flex items-center justify-between mb-1">
              <label class="text-xs font-bold text-slate-700">Catatan Pesanan (Opsional)</label>
              <span class="text-[10px] text-slate-400">{{ form.customerNotes.length }}/250</span>
            </div>
            <input
              v-model="form.customerNotes"
              @blur="markTouched('customerNotes')"
              type="text"
              maxlength="250"
              placeholder="Contoh: Es sedikit, sambal dipisah, antar saat istirahat ke-1"
              class="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
            />
            <p v-if="fieldErrors.customerNotes" class="mt-1 text-[11px] font-semibold text-[#E51F2C]">
              {{ fieldErrors.customerNotes }}
            </p>
          </div>
        </section>

        <!-- 3. Metode Pembayaran: QRIS & COD -->
        <section id="field-paymentMethod" class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <div class="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <span class="w-7 h-7 rounded-full bg-[#014530] text-white text-xs font-extrabold flex items-center justify-center">
              3
            </span>
            <h2 class="text-base sm:text-lg font-extrabold text-slate-900">Metode Pembayaran (QRIS / COD)</h2>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              v-if="qrisEnabled"
              type="button"
              @click="form.paymentMethod = 'QRIS'"
              class="p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3"
              :class="
                form.paymentMethod === 'QRIS'
                  ? 'border-[#014530] bg-emerald-50/70 ring-2 ring-[#014530]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              "
            >
              <div class="p-2.5 rounded-xl bg-[#014530] text-white shrink-0">
                <QrCode class="w-5 h-5" />
              </div>
              <div>
                <div class="text-sm font-extrabold text-slate-900">QRIS / Non-Tunai</div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  Scan QRIS resmi Sakpore via e-wallet atau M-Banking apa saja.
                </div>
              </div>
            </button>

            <button
              v-if="codEnabled"
              type="button"
              @click="form.paymentMethod = 'COD'"
              class="p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3"
              :class="
                form.paymentMethod === 'COD'
                  ? 'border-[#E51F2C] bg-rose-50/70 ring-2 ring-[#E51F2C]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              "
            >
              <div class="p-2.5 rounded-xl bg-[#E51F2C] text-white shrink-0">
                <Banknote class="w-5 h-5" />
              </div>
              <div>
                <div class="text-sm font-extrabold text-slate-900">COD (Bayar di Tempat)</div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  Bayar tunai saat pesanan tiba di ruangan Anda atau saat ambil di kasir.
                </div>
              </div>
            </button>
          </div>

          <p v-if="fieldErrors.paymentMethod" class="text-xs font-semibold text-[#E51F2C] flex items-center gap-1">
            <AlertCircle class="w-4 h-4 shrink-0" />
            {{ fieldErrors.paymentMethod }}
          </p>

          <!-- QRIS Panel -->
          <div v-if="form.paymentMethod === 'QRIS'" id="field-qrisConfirmedPaid" class="pt-1">
            <QrisPaymentCard
              :total-amount="totalAmount"
              :order-code="previewOrderCode"
              v-model:qris-ref-code="form.qrisRefCode"
              v-model:qris-proof-data-url="form.qrisProofDataUrl"
              v-model:qris-confirmed-paid="form.qrisConfirmedPaid"
              :errors="fieldErrors"
              @payload-ready="(p) => (latestQrisPayload = p)"
            />
          </div>

          <!-- COD Panel -->
          <div
            v-else
            id="field-cashNominal"
            class="rounded-2xl border-2 border-rose-200/80 bg-rose-50/35 p-4 sm:p-5 space-y-4"
          >
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="text-sm font-extrabold text-slate-900">Pengaturan Pembayaran Tunai (COD)</div>
                <div class="text-[11px] text-slate-500">
                  Bantu kurir siswa menyiapkan kembalian yang tepat saat mengantar pesanan Anda.
                </div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                @click="
                  form.codMode = 'EXACT';
                  markTouched('cashNominal');
                "
                class="p-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer"
                :class="
                  form.codMode === 'EXACT'
                    ? 'border-[#014530] bg-[#014530] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                "
              >
                Uang Pas ({{ formatRupiah(totalAmount) }})
              </button>
              <button
                type="button"
                @click="
                  form.codMode = 'CUSTOM';
                  markTouched('cashNominal');
                "
                class="p-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer"
                :class="
                  form.codMode === 'CUSTOM'
                    ? 'border-[#E51F2C] bg-[#E51F2C] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                "
              >
                Butuh Kembalian / Nominal Lain
              </button>
            </div>

            <div v-if="form.codMode === 'CUSTOM'" class="space-y-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">
                  Nominal Uang Tunai yang Disiapkan <span class="text-[#E51F2C]">*</span>
                </label>
                <div class="relative">
                  <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-500">
                    Rp
                  </span>
                  <input
                    v-model="form.cashNominalInput"
                    @blur="markTouched('cashNominal')"
                    type="text"
                    inputmode="numeric"
                    placeholder="Contoh: 50000"
                    class="w-full pl-10 pr-4 py-2.5 text-sm font-extrabold rounded-xl border bg-white focus:outline-none focus:ring-2 font-mono"
                    :class="
                      fieldErrors.cashNominal || codShortfall > 0
                        ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                        : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
                    "
                  />
                </div>
              </div>

              <!-- Quick Denominations -->
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="nom in [10000, 20000, 50000, 100000]"
                  :key="nom"
                  type="button"
                  @click="selectQuickCash(nom)"
                  class="px-3 py-1 rounded-full border border-slate-200 bg-white hover:border-[#014530] text-xs font-bold text-slate-700 cursor-pointer"
                >
                  {{ formatRupiah(nom) }}
                </button>
              </div>

              <!-- Live Change / Shortfall Indicator -->
              <div
                v-if="fieldErrors.cashNominal"
                class="p-3 rounded-xl bg-rose-100/80 border border-rose-200 text-xs font-bold text-[#E51F2C] flex items-center gap-2"
              >
                <AlertCircle class="w-4 h-4 shrink-0" />
                {{ fieldErrors.cashNominal }}
              </div>
              <div
                v-else-if="parsedCashNominal && parsedCashNominal >= totalAmount"
                class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#014530] flex items-center justify-between"
              >
                <span>Estimasi Kembalian Kurir:</span>
                <span class="text-sm font-extrabold">{{ formatRupiah(codChangeAmount) }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 4. Verifikasi Keamanan -->
        <section id="field-humanVerified">
          <HumanVerifyWidget
            v-model="form.humanVerified"
            :error="fieldErrors.humanVerified"
          />
        </section>
      </div>

      <!-- Right Column: Order Summary & Coupon -->
      <aside class="lg:col-span-4 space-y-4 sticky top-24">
        <!-- Coupon Card -->
        <div class="rounded-3xl bg-white border border-slate-200 p-5 space-y-3 shadow-sm">
          <h3 class="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Tag class="w-4 h-4 text-[#E51F2C]" />
            Kupon Promo Sakpore
          </h3>

          <div class="flex gap-2">
            <input
              v-model="couponInput"
              type="text"
              maxlength="24"
              placeholder="Masukkan kode kupon"
              class="flex-1 px-3 py-2 text-xs font-bold uppercase rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#014530]"
            />
            <button
              type="button"
              @click="applyCouponCode()"
              class="px-4 py-2 rounded-xl bg-[#014530] hover:bg-[#012e20] text-white text-xs font-extrabold cursor-pointer"
            >
              Pakai
            </button>
          </div>

          <p v-if="couponError" class="text-[11px] font-semibold text-[#E51F2C]">
            {{ couponError }}
          </p>

          <div
            v-if="cart.appliedCoupon"
            class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs"
          >
            <div class="text-[#014530] font-bold">
              {{ cart.appliedCoupon.code }} (-{{ formatRupiah(cart.discountAmount) }})
            </div>
            <button
              type="button"
              @click="
                cart.removeCoupon();
                couponInput = '';
              "
              class="text-[#E51F2C] font-bold hover:underline cursor-pointer"
            >
              Hapus
            </button>
          </div>

          <!-- Quick Coupon Suggestions -->
          <div class="space-y-1 pt-1">
            <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Kupon Tersedia (Klik untuk pakai):
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="c in catalogStore.activeCoupons"
                :key="c.code"
                type="button"
                @click="applyCouponCode(c.code)"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[11px] font-mono font-bold text-slate-700 hover:text-[#014530] cursor-pointer"
                :title="c.label"
              >
                <Sparkles class="w-3 h-3 text-[#E51F2C]" />
                {{ c.code }}
              </button>
            </div>
          </div>
        </div>

        <!-- Summary & Submit -->
        <div class="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <h3 class="text-base font-extrabold text-slate-900">Ringkasan Pesanan</h3>

          <div class="max-h-52 overflow-y-auto space-y-2.5 pr-1">
            <div
              v-for="item in cart.selectedItems"
              :key="`${item.productId}-${item.variantId || 'base'}`"
              class="flex items-center justify-between gap-2 text-xs"
            >
              <div class="min-w-0">
                <div class="font-bold text-slate-800 truncate">
                  {{ item.emoji }} {{ item.name }}
                </div>
                <div class="text-[11px] text-slate-500">
                  {{ item.quantity }} × {{ formatRupiah(item.unitPrice) }}
                  <span v-if="item.variantName">• {{ item.variantName }}</span>
                </div>
              </div>
              <div class="font-extrabold text-slate-900 shrink-0">
                {{ formatRupiah(item.unitPrice * item.quantity) }}
              </div>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100 space-y-2 text-xs sm:text-sm">
            <div class="flex justify-between text-slate-600">
              <span>Subtotal Produk</span>
              <span class="font-bold text-slate-900">{{ formatRupiah(cart.selectedSubtotal) }}</span>
            </div>
            <div v-if="cart.discountAmount > 0" class="flex justify-between text-[#014530]">
              <span>Diskon Kupon</span>
              <span class="font-bold">-{{ formatRupiah(cart.discountAmount) }}</span>
            </div>
            <div class="flex justify-between text-slate-600">
              <span>Biaya Pengiriman</span>
              <span class="font-bold" :class="shippingFee === 0 ? 'text-[#014530]' : 'text-slate-900'">
                {{ shippingFee === 0 ? 'Gratis' : formatRupiah(shippingFee) }}
              </span>
            </div>
            <div class="pt-3 border-t border-slate-100 flex justify-between items-baseline">
              <span class="font-extrabold text-slate-900">Total Tagihan</span>
              <span class="text-2xl font-extrabold text-[#014530]">
                {{ formatRupiah(totalAmount) }}
              </span>
            </div>
          </div>

          <button
            type="submit"
            :disabled="isSubmitting"
            class="w-full py-3.5 px-5 rounded-2xl bg-[#E51F2C] hover:bg-[#c51722] text-white text-sm font-extrabold shadow-lg transition-all cursor-pointer disabled:opacity-50"
          >
            {{ isSubmitting ? 'Memvalidasi & Menyimpan...' : `Buat Pesanan (${form.paymentMethod})` }}
          </button>

          <p class="text-[11px] text-slate-400 leading-relaxed text-center">
            Setelah pesanan dibuat, Anda dapat mencetak struk dan mengirim konfirmasi ke WhatsApp Business Center SMKN 2 Pekalongan.
          </p>
        </div>
      </aside>
    </form>
  </div>
</template>

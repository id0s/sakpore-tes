<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  QrCode,
  Copy,
  Check,
  Download,
  Upload,
  Trash2,
  Clock,
  ShieldCheck,
  AlertCircle,
} from 'lucide-vue-next'
import { useCatalogStore } from '@/stores/catalog'
import { formatRupiah } from '@/utils/formatters'
import { buildDynamicQrisPayload, generateQrisDataUrl } from '@/utils/qris'
import { validateProofImageFile } from '@/utils/validation'
import { useToastStore } from '@/stores/toast'

const props = defineProps({
  totalAmount: {
    type: Number,
    required: true,
  },
  orderCode: {
    type: String,
    default: 'PREVIEW',
  },
  qrisRefCode: {
    type: String,
    default: '',
  },
  qrisProofDataUrl: {
    type: String,
    default: null,
  },
  qrisConfirmedPaid: {
    type: Boolean,
    default: false,
  },
  errors: {
    type: Object,
    default: () => ({}),
  },
  readonly: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits([
  'update:qrisRefCode',
  'update:qrisProofDataUrl',
  'update:qrisConfirmedPaid',
  'payload-ready',
])

const toast = useToastStore()
const catalogStore = useCatalogStore()
const qrisCfg = computed(() => catalogStore.settings.qris)

const qrDataUrl = ref('')
const qrisPayload = ref('')
const copied = ref(false)
const fileError = ref('')
const secondsLeft = ref((qrisCfg.value?.expiryMinutes || 15) * 60)
let timer = null

const formattedCountdown = computed(() => {
  const m = String(Math.floor(secondsLeft.value / 60)).padStart(2, '0')
  const s = String(secondsLeft.value % 60).padStart(2, '0')
  return `${m}:${s}`
})

async function renderQr() {
  if (qrisCfg.value?.mode === 'STATIC_IMAGE' && qrisCfg.value?.staticImageUrl) {
    qrDataUrl.value = qrisCfg.value.staticImageUrl
    qrisPayload.value = 'STATIC_IMAGE_QRIS'
    emit('payload-ready', 'STATIC_IMAGE_QRIS')
    return
  }
  const payload = buildDynamicQrisPayload({
    amount: props.totalAmount,
    orderCode: props.orderCode,
    baseStaticQris: qrisCfg.value?.baseStaticQris,
    merchantName: qrisCfg.value?.merchantName,
    merchantCity: qrisCfg.value?.merchantCity,
    nmid: qrisCfg.value?.nmid,
    postalCode: qrisCfg.value?.postalCode,
  })
  qrisPayload.value = payload
  emit('payload-ready', payload)
  try {
    qrDataUrl.value = await generateQrisDataUrl(payload)
  } catch {
    qrDataUrl.value = ''
  }
}

watch(
  () => [props.totalAmount, props.orderCode, qrisCfg.value],
  () => {
    renderQr()
  },
  { immediate: true, deep: true }
)

onMounted(() => {
  timer = setInterval(() => {
    if (secondsLeft.value > 0) secondsLeft.value -= 1
  }, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

async function copyNominal() {
  try {
    await navigator.clipboard.writeText(String(props.totalAmount))
    copied.value = true
    toast.success('Nominal transfer QRIS berhasil disalin!')
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    toast.error('Tidak dapat menyalin ke clipboard.')
  }
}

function downloadQr() {
  if (!qrDataUrl.value) return
  const link = document.createElement('a')
  link.href = qrDataUrl.value
  link.download = `QRIS-SAKPORE-${props.orderCode}.png`
  link.click()
  toast.success('Gambar QRIS berhasil diunduh.')
}

function handleFileChange(event) {
  const file = event.target.files?.[0]
  fileError.value = ''
  if (!file) return

  const check = validateProofImageFile(file)
  if (!check.valid) {
    fileError.value = check.error
    toast.error(check.error)
    event.target.value = ''
    return
  }

  const reader = new FileReader()
  reader.onload = () => {
    emit('update:qrisProofDataUrl', String(reader.result || ''))
    emit('update:qrisConfirmedPaid', true)
    toast.success('Bukti pembayaran QRIS berhasil dilampirkan.')
  }
  reader.readAsDataURL(file)
}

function removeProof() {
  fileError.value = ''
  emit('update:qrisProofDataUrl', null)
}
</script>

<template>
  <div class="rounded-2xl border-2 border-[#014530]/20 bg-gradient-to-br from-emerald-50/60 via-white to-rose-50/40 p-4 sm:p-5 space-y-4">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
      <div class="flex items-center gap-2.5">
        <div class="p-2 rounded-xl bg-[#014530] text-white">
          <QrCode class="w-5 h-5" />
        </div>
        <div>
          <div class="text-sm font-extrabold text-[#014530]">
            {{ qrisCfg.mode === 'STATIC_IMAGE' ? 'QRIS Resmi SAKPORE' : 'QRIS Dinamis SAKPORE' }}
          </div>
          <div class="text-[11px] text-slate-500 font-medium">
            {{ qrisCfg.merchantName }} • NMID {{ qrisCfg.nmid }}
          </div>
        </div>
      </div>

      <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#E51F2C] text-xs font-bold">
        <Clock class="w-3.5 h-3.5" />
        <span>Batas {{ formattedCountdown }}</span>
      </div>
    </div>

    <!-- QR & Nominal Section -->
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
      <div class="sm:col-span-5 flex flex-col items-center">
        <div class="p-3 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <img
            v-if="qrDataUrl"
            :src="qrDataUrl"
            alt="QRIS Sakpore SMKN 2 Pekalongan"
            class="w-44 h-44 object-contain"
          />
          <div v-else class="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
            Memuat QRIS...
          </div>
        </div>
        <button
          type="button"
          @click="downloadQr"
          class="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
        >
          <Download class="w-3.5 h-3.5 text-[#014530]" />
          Unduh Foto QRIS
        </button>
      </div>

      <div class="sm:col-span-7 space-y-3">
        <div class="p-3.5 rounded-xl bg-white border border-slate-200">
          <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total yang Harus Dibayar
          </div>
          <div class="mt-1 flex items-center justify-between gap-2">
            <span class="text-2xl font-extrabold text-[#014530]">
              {{ formatRupiah(totalAmount) }}
            </span>
            <button
              type="button"
              @click="copyNominal"
              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#014530] text-xs font-bold cursor-pointer"
            >
              <Check v-if="copied" class="w-3.5 h-3.5" />
              <Copy v-else class="w-3.5 h-3.5" />
              {{ copied ? 'Disalin' : 'Salin Nominal' }}
            </button>
          </div>
        </div>

        <ol class="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
          <li>Buka aplikasi e-wallet (DANA, GoPay, OVO, ShopeePay) atau M-Banking.</li>
          <li>Pilih menu <strong>Scan QRIS</strong> lalu arahkan kamera atau unggah foto QRIS dari galeri HP Anda.</li>
          <li>Pastikan nama merchant tertera <strong>{{ qrisCfg.merchantName }}</strong> dan nominal tepat.</li>
        </ol>
      </div>
    </div>

    <!-- Validation & Proof Inputs (hidden in readonly mode) -->
    <div v-if="!readonly" class="pt-3 border-t border-slate-200/80 space-y-3">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <!-- RRN / Reference Input -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">
            Kode Referensi / RRN QRIS <span class="font-normal text-slate-400">(opsional jika unggah bukti)</span>
          </label>
          <input
            :value="qrisRefCode"
            @input="emit('update:qrisRefCode', $event.target.value.toUpperCase())"
            type="text"
            maxlength="32"
            placeholder="Contoh: RRN88291038"
            class="w-full px-3 py-2 text-xs rounded-xl border bg-white focus:outline-none focus:ring-2 transition-all font-mono"
            :class="
              errors.qrisRefCode
                ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
            "
          />
          <p v-if="errors.qrisRefCode" class="mt-1 text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
            <AlertCircle class="w-3.5 h-3.5 shrink-0" />
            {{ errors.qrisRefCode }}
          </p>
        </div>

        <!-- Upload Proof -->
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">
            Unggah Screenshot Bukti Bayar <span class="font-normal text-slate-400">(JPG/PNG/WEBP, maks 2MB)</span>
          </label>
          <div v-if="!qrisProofDataUrl" class="relative">
            <label
              class="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-[#014530] bg-white text-xs font-semibold text-slate-600 cursor-pointer transition-colors"
            >
              <Upload class="w-4 h-4 text-[#014530]" />
              <span>Pilih File Bukti Transfer</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="hidden"
                @change="handleFileChange"
              />
            </label>
          </div>
          <div v-else class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50">
            <div class="flex items-center gap-2 min-w-0">
              <img :src="qrisProofDataUrl" alt="Preview bukti" class="w-7 h-7 rounded object-cover border border-white" />
              <span class="text-xs font-bold text-[#014530] truncate">Bukti siap dikirim</span>
            </div>
            <button
              type="button"
              @click="removeProof"
              class="p-1 rounded-lg hover:bg-rose-100 text-[#E51F2C] cursor-pointer"
              title="Hapus bukti"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
          <p v-if="fileError" class="mt-1 text-[11px] font-semibold text-[#E51F2C]">
            {{ fileError }}
          </p>
        </div>
      </div>

      <!-- Confirmation Checkbox -->
      <label
        class="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors"
        :class="
          errors.qrisConfirmedPaid
            ? 'border-[#E51F2C] bg-rose-50/60'
            : qrisConfirmedPaid
              ? 'border-[#014530] bg-emerald-50/70'
              : 'border-slate-200 bg-white hover:bg-slate-50'
        "
      >
        <input
          type="checkbox"
          :checked="qrisConfirmedPaid"
          @change="emit('update:qrisConfirmedPaid', $event.target.checked)"
          class="mt-0.5 w-4 h-4 accent-[#014530] rounded cursor-pointer"
        />
        <div class="text-xs leading-relaxed">
          <span class="font-bold text-slate-900 flex items-center gap-1">
            <ShieldCheck class="w-3.5 h-3.5 text-[#014530]" />
            Saya telah melakukan scan &amp; pembayaran QRIS sesuai nominal tagihan
          </span>
          <span class="text-[11px] text-slate-500">
            Kasir Business Center akan memverifikasi dana masuk sebelum pesanan disiapkan.
          </span>
        </div>
      </label>
      <p v-if="errors.qrisConfirmedPaid" class="text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
        <AlertCircle class="w-3.5 h-3.5 shrink-0" />
        {{ errors.qrisConfirmedPaid }}
      </p>
    </div>
  </div>
</template>

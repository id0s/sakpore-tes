<script setup>
import { ref, computed } from 'vue'
import { ShieldCheck, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-vue-next'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  error: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['update:modelValue'])

const numA = ref(0)
const numB = ref(0)
const userAnswer = ref('')
const attempted = ref(false)

function generateChallenge() {
  numA.value = Math.floor(Math.random() * 8) + 2
  numB.value = Math.floor(Math.random() * 8) + 1
  userAnswer.value = ''
  attempted.value = false
  emit('update:modelValue', false)
}

generateChallenge()

const expected = computed(() => numA.value + numB.value)

function handleInput(val) {
  userAnswer.value = String(val).replace(/[^0-9]/g, '')
  attempted.value = userAnswer.value.length > 0
  const isMatch = Number(userAnswer.value) === expected.value
  emit('update:modelValue', isMatch)
}
</script>

<template>
  <div
    class="rounded-2xl border p-4 transition-colors"
    :class="
      modelValue
        ? 'border-[#014530] bg-emerald-50/70'
        : error
          ? 'border-[#E51F2C] bg-rose-50/60'
          : 'border-slate-200 bg-slate-50'
    "
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5">
        <div
          class="p-2 rounded-xl"
          :class="modelValue ? 'bg-[#014530] text-white' : 'bg-white border border-slate-200 text-slate-600'"
        >
          <CheckCircle2 v-if="modelValue" class="w-5 h-5" />
          <ShieldCheck v-else class="w-5 h-5" />
        </div>
        <div>
          <div class="text-xs font-extrabold text-slate-900">
            Verifikasi Keamanan Sakpore
          </div>
          <div class="text-[11px] text-slate-500">
            {{
              modelValue
                ? 'Verifikasi berhasil! Anda terkonfirmasi bukan bot.'
                : `Jawab hitungan sederhana: Berapa hasil dari ${numA} + ${numB}?`
            }}
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <input
          v-if="!modelValue"
          :value="userAnswer"
          @input="handleInput($event.target.value)"
          type="text"
          inputmode="numeric"
          maxlength="3"
          placeholder="?"
          aria-label="Jawaban verifikasi keamanan"
          class="w-16 px-3 py-2 text-center text-sm font-extrabold rounded-xl border bg-white focus:outline-none focus:ring-2"
          :class="
            attempted && !modelValue
              ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
              : 'border-slate-300 focus:border-[#014530] focus:ring-[#014530]/20'
          "
        />
        <span
          v-else
          class="px-3 py-1.5 rounded-xl bg-[#014530] text-white text-xs font-extrabold"
        >
          Terverifikasi
        </span>
        <button
          type="button"
          @click="generateChallenge"
          class="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 cursor-pointer"
          title="Ganti soal verifikasi"
          aria-label="Ganti soal verifikasi"
        >
          <RefreshCw class="w-4 h-4" />
        </button>
      </div>
    </div>

    <p v-if="error && !modelValue" class="mt-2 text-[11px] font-semibold text-[#E51F2C] flex items-center gap-1">
      <AlertCircle class="w-3.5 h-3.5 shrink-0" />
      {{ error }}
    </p>
  </div>
</template>

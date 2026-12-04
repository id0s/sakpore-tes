<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { Flame } from 'lucide-vue-next'

const props = defineProps({
  durationSeconds: {
    type: Number,
    default: 5 * 3600 + 24 * 60 + 40,
  },
})

const remaining = ref(props.durationSeconds)
let timer = null

function pad(n) {
  return String(n).padStart(2, '0')
}

onMounted(() => {
  timer = setInterval(() => {
    if (remaining.value > 0) {
      remaining.value -= 1
    } else {
      remaining.value = props.durationSeconds
    }
  }, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-[#E51F2C]">
    <Flame class="w-4 h-4 fill-[#E51F2C]" />
    <span class="text-xs font-extrabold uppercase tracking-wider">Berakhir dalam</span>
    <div class="flex items-center gap-1 font-mono text-xs font-extrabold">
      <span class="px-1.5 py-0.5 rounded bg-[#E51F2C] text-white">
        {{ pad(Math.floor(remaining / 3600)) }}
      </span>
      <span>:</span>
      <span class="px-1.5 py-0.5 rounded bg-[#E51F2C] text-white">
        {{ pad(Math.floor((remaining % 3600) / 60)) }}
      </span>
      <span>:</span>
      <span class="px-1.5 py-0.5 rounded bg-[#E51F2C] text-white">
        {{ pad(remaining % 60) }}
      </span>
    </div>
  </div>
</template>

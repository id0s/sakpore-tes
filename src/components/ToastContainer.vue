<script setup>
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-vue-next'
import { useToastStore } from '@/stores/toast'

const toastStore = useToastStore()

const styles = {
  success: 'bg-[#014530] text-white border-emerald-700',
  error: 'bg-[#E51F2C] text-white border-rose-700',
  warning: 'bg-amber-500 text-white border-amber-600',
  info: 'bg-slate-900 text-white border-slate-700',
}

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
}
</script>

<template>
  <div
    class="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
    aria-live="polite"
  >
    <TransitionGroup name="toast">
      <div
        v-for="t in toastStore.toasts"
        :key="t.id"
        class="pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-xl text-xs sm:text-sm font-semibold"
        :class="styles[t.type] || styles.info"
      >
        <component :is="icons[t.type] || Info" class="w-4 h-4 shrink-0 mt-0.5" />
        <span class="flex-1 leading-snug">{{ t.message }}</span>
        <button
          type="button"
          @click="toastStore.remove(t.id)"
          class="opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
          aria-label="Tutup notifikasi"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
}
</style>

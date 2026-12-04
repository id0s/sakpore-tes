import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useToastStore = defineStore('toast', () => {
  const toasts = ref([])
  let nextId = 1

  function push(message, type = 'info', duration = 3500) {
    const id = nextId++
    toasts.value.push({ id, message, type })
    if (duration > 0) {
      setTimeout(() => remove(id), duration)
    }
    return id
  }

  function remove(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return {
    toasts,
    remove,
    success: (msg, duration = 3200) => push(msg, 'success', duration),
    error: (msg, duration = 4500) => push(msg, 'error', duration),
    info: (msg, duration = 3200) => push(msg, 'info', duration),
    warning: (msg, duration = 4000) => push(msg, 'warning', duration),
  }
})

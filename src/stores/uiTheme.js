import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export const UI_THEMES = {
  classic: {
    id: 'classic',
    label: 'Sakpore Classic',
    port: '8080',
  },
  shadcn: {
    id: 'shadcn',
    label: 'shadcn-vue (New York)',
    port: '8082',
  },
  baseui: {
    id: 'baseui',
    label: 'Base UI (Editorial)',
    port: '8083',
  },
}

export function detectThemeFromEnvironment() {
  if (typeof window === 'undefined') return 'classic'
  try {
    const params = new URLSearchParams(window.location.search)
    const qp = params.get('ui')
    if (qp && UI_THEMES[qp]) return qp
  } catch {
    // Ignore
  }
  const port = String(window.location?.port || '')
  if (port === '8082') return 'shadcn'
  if (port === '8083') return 'baseui'
  return 'classic'
}

export const useUiThemeStore = defineStore('uiTheme', () => {
  const theme = ref(detectThemeFromEnvironment())

  const isShadcn = computed(() => theme.value === 'shadcn')
  const isBaseUi = computed(() => theme.value === 'baseui')
  const isClassic = computed(() => theme.value === 'classic')
  const meta = computed(() => UI_THEMES[theme.value] || UI_THEMES.classic)

  function applyThemeToDom(nextTheme = theme.value) {
    if (typeof document === 'undefined') return
    document.documentElement.setAttribute('data-ui-theme', nextTheme)
  }

  function setTheme(next) {
    if (!UI_THEMES[next]) return
    theme.value = next
    applyThemeToDom(next)
  }

  return {
    theme,
    meta,
    isShadcn,
    isBaseUi,
    isClassic,
    setTheme,
    applyThemeToDom,
  }
})

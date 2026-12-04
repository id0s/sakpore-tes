<script setup>
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Lock,
  UserCheck,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldAlert,
  ArrowLeft,
  Info,
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import HumanVerifyWidget from '@/components/HumanVerifyWidget.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toast = useToastStore()

const form = reactive({
  username: '',
  password: '',
  humanVerified: false,
})

const showPassword = ref(false)
const isSubmitting = ref(false)
const errors = ref({})
const generalError = ref('')
const lockoutSeconds = ref(authStore.lockoutRemainingSeconds)
const showDemoHint = ref(false)
let lockTimer = null

onMounted(() => {
  lockTimer = setInterval(() => {
    const rem = authStore.lockoutRemainingSeconds
    lockoutSeconds.value = rem
  }, 1000)
})

onUnmounted(() => {
  if (lockTimer) clearInterval(lockTimer)
})

function fillDemo(user, pass) {
  form.username = user
  form.password = pass
  errors.value = {}
  generalError.value = ''
}

async function handleLogin() {
  if (isSubmitting.value) return
  errors.value = {}
  generalError.value = ''
  isSubmitting.value = true

  try {
    const res = await authStore.login({
      username: form.username,
      password: form.password,
      humanVerified: form.humanVerified,
    })

    lockoutSeconds.value = authStore.lockoutRemainingSeconds

    if (!res.ok) {
      errors.value = res.errors || {}
      generalError.value = res.message
      toast.error(res.message)
      return
    }

    toast.success(res.message)
    const redirectTarget =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/admin')
        ? route.query.redirect
        : '/admin'
    router.replace(redirectTarget)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="min-h-[75vh] flex items-center justify-center px-4 py-10">
    <div class="w-full max-w-md space-y-5">
      <RouterLink
        to="/"
        class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#014530]"
      >
        <ArrowLeft class="w-3.5 h-3.5" />
        Kembali ke Beranda Toko
      </RouterLink>

      <div class="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xl space-y-6">
        <!-- Brand Header -->
        <div class="text-center space-y-2">
          <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#014530] text-white shadow-md mx-auto">
            <Lock class="w-7 h-7" />
          </div>
          <h1 class="text-xl sm:text-2xl font-extrabold text-slate-900">
            Login Panel Admin SAKPORE
          </h1>
          <p class="text-xs text-slate-500">
            Akses khusus pengelola Business Center &amp; Swalayan SMK Negeri 2 Pekalongan.
          </p>
        </div>

        <!-- Lockout Warning -->
        <div
          v-if="lockoutSeconds > 0"
          role="alert"
          class="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-[#E51F2C] flex items-center gap-2.5"
        >
          <ShieldAlert class="w-5 h-5 shrink-0" />
          <span>
            Login dikunci sementara karena percobaan gagal berulang. Tunggu
            <strong class="font-mono">{{ lockoutSeconds }} detik</strong>.
          </span>
        </div>

        <!-- General Error -->
        <div
          v-else-if="generalError"
          role="alert"
          class="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-[#E51F2C] flex items-start gap-2"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <span>{{ generalError }}</span>
        </div>

        <form @submit.prevent="handleLogin" novalidate class="space-y-4">
          <!-- Username / Email -->
          <div>
            <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
              Email / Username Admin
            </label>
            <div class="relative">
              <UserCheck class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="form.username"
                type="text"
                autocomplete="username"
                maxlength="80"
                placeholder="admin@sakpore.sch.id"
                class="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2"
                :class="
                  errors.username
                    ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                    : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
                "
              />
            </div>
            <p v-if="errors.username" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ errors.username }}
            </p>
          </div>

          <!-- Password -->
          <div>
            <label class="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
              Password
            </label>
            <div class="relative">
              <Lock class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                maxlength="100"
                placeholder="Masukkan password admin"
                class="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border bg-slate-50 focus:bg-white focus:outline-none focus:ring-2"
                :class="
                  errors.password
                    ? 'border-[#E51F2C] focus:ring-[#E51F2C]/20'
                    : 'border-slate-200 focus:border-[#014530] focus:ring-[#014530]/15'
                "
              />
              <button
                type="button"
                @click="showPassword = !showPassword"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                :aria-label="showPassword ? 'Sembunyikan password' : 'Lihat password'"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
            <p v-if="errors.password" class="mt-1 text-[11px] font-bold text-[#E51F2C]">
              {{ errors.password }}
            </p>
          </div>

          <!-- Security Verification -->
          <HumanVerifyWidget
            v-model="form.humanVerified"
            :error="errors.humanVerified"
          />

          <button
            type="submit"
            :disabled="isSubmitting || lockoutSeconds > 0"
            class="w-full py-3.5 rounded-2xl bg-[#014530] hover:bg-[#012e20] text-white text-sm font-extrabold shadow-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {{ isSubmitting ? 'Memverifikasi...' : 'Masuk ke Panel Admin' }}
          </button>
        </form>

        <!-- Collapsible Credentials Info for Local Demo/Owner -->
        <div class="pt-3 border-t border-slate-100 space-y-2">
          <button
            type="button"
            @click="showDemoHint = !showDemoHint"
            class="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-[#014530] cursor-pointer"
          >
            <Info class="w-3.5 h-3.5" />
            {{ showDemoHint ? 'Sembunyikan kredensial default' : 'Lihat kredensial admin default' }}
          </button>

          <div v-if="showDemoHint" class="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="font-bold text-slate-800">Super Admin</div>
                <div class="font-mono text-slate-500">admin@sakpore.sch.id / Sakpore@2026</div>
              </div>
              <button
                type="button"
                @click="fillDemo('admin@sakpore.sch.id', 'Sakpore@2026')"
                class="px-2.5 py-1 rounded-lg bg-[#014530] text-white font-bold cursor-pointer"
              >
                Isi
              </button>
            </div>
            <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
              <div>
                <div class="font-bold text-slate-800">Kasir Swalayan</div>
                <div class="font-mono text-slate-500">kasir@sakpore.sch.id / KasirSmk2#26</div>
              </div>
              <button
                type="button"
                @click="fillDemo('kasir@sakpore.sch.id', 'KasirSmk2#26')"
                class="px-2.5 py-1 rounded-lg bg-[#E51F2C] text-white font-bold cursor-pointer"
              >
                Isi
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

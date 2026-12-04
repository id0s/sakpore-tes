<script setup>
import { MapPin, Phone, Mail, Clock, ExternalLink, QrCode, Banknote } from 'lucide-vue-next'
import { useCatalogStore } from '@/stores/catalog'
import { useUiThemeStore } from '@/stores/uiTheme'

const catalogStore = useCatalogStore()
const uiTheme = useUiThemeStore()
const STORE_CONFIG = catalogStore.settings
</script>

<template>
  <footer
    class="no-print text-slate-200 mt-16 border-t-4"
    :class="
      uiTheme.isShadcn
        ? 'bg-zinc-950 border-zinc-800'
        : uiTheme.isBaseUi
          ? 'bg-stone-900 border-stone-800'
          : 'bg-[#012e20] border-[#E51F2C]'
    "
  >
    <div class="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
      <!-- Brand Summary -->
      <div class="space-y-4">
        <div class="flex items-center gap-3">
          <img
            src="/logo-sakpore.png"
            alt="Logo Sakpore"
            class="w-11 h-11 rounded-full bg-white p-0.5 object-cover"
          />
          <div class="leading-none space-y-1">
            <div class="font-display text-[22px] font-bold text-white tracking-[-0.015em]">
              Sakpore<span class="text-[#E51F2C]">.</span>
            </div>
            <div class="text-[10px] font-semibold text-emerald-200 uppercase tracking-[0.14em]">
              {{ STORE_CONFIG.schoolName }}
            </div>
          </div>
        </div>
        <p class="text-xs leading-relaxed text-emerald-100/85">
          {{ STORE_CONFIG.tagline }}
        </p>
        <div class="p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-emerald-100 leading-relaxed">
          <strong class="text-white block mb-0.5">Nilai Karakter SAKPORE:</strong>
          {{ STORE_CONFIG.acronymMeaning }}
        </div>
      </div>

      <!-- Navigation -->
      <div>
        <h3 class="text-sm font-bold text-white uppercase tracking-wider mb-4">Navigasi Cepat</h3>
        <ul class="space-y-2.5 text-sm">
          <li>
            <RouterLink to="/" class="hover:text-white text-emerald-100/80 transition-colors">
              Beranda Toko
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/katalog" class="hover:text-white text-emerald-100/80 transition-colors">
              Katalog Lengkap
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/katalog?flash_sale=true" class="hover:text-white text-emerald-100/80 transition-colors">
              Promo &amp; Flash Sale
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/katalog?tab=mitra" class="hover:text-white text-emerald-100/80 transition-colors">
              Produk Karya Siswa &amp; UMKM
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/lacak" class="hover:text-white text-emerald-100/80 transition-colors">
              Lacak Pesanan &amp; Struk
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/admin" class="hover:text-white text-emerald-100/80 transition-colors">
              Simulasi Panel Admin
            </RouterLink>
          </li>
        </ul>
      </div>

      <!-- Contact & School Info -->
      <div>
        <h3 class="text-sm font-bold text-white uppercase tracking-wider mb-4">Kontak &amp; Lokasi</h3>
        <ul class="space-y-3 text-xs text-emerald-100/85">
          <li class="flex items-start gap-2.5">
            <MapPin class="w-4 h-4 text-[#E51F2C] shrink-0 mt-0.5" />
            <span>{{ STORE_CONFIG.address }}</span>
          </li>
          <li class="flex items-center gap-2.5">
            <Phone class="w-4 h-4 text-[#E51F2C] shrink-0" />
            <span>{{ STORE_CONFIG.phone }}</span>
          </li>
          <li class="flex items-center gap-2.5">
            <Mail class="w-4 h-4 text-[#E51F2C] shrink-0" />
            <span>{{ STORE_CONFIG.email }}</span>
          </li>
          <li class="flex items-start gap-2.5">
            <Clock class="w-4 h-4 text-[#E51F2C] shrink-0 mt-0.5" />
            <span>{{ STORE_CONFIG.operatingHours }}</span>
          </li>
          <li>
            <a
              :href="STORE_CONFIG.website"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 text-white font-semibold hover:underline mt-1"
            >
              Website SMKN 2 Pekalongan
              <ExternalLink class="w-3.5 h-3.5" />
            </a>
          </li>
        </ul>
      </div>

      <!-- Supported Payments -->
      <div>
        <h3 class="text-sm font-bold text-white uppercase tracking-wider mb-4">Metode Pembayaran</h3>
        <div class="space-y-2.5">
          <div class="flex items-center gap-3 p-3 rounded-xl bg-white/10 border border-white/10">
            <div class="p-2 rounded-lg bg-[#E51F2C] text-white">
              <QrCode class="w-5 h-5" />
            </div>
            <div>
              <div class="text-xs font-bold text-white">QRIS Dinamis Resmi</div>
              <div class="text-[11px] text-emerald-100/80">DANA, GoPay, OVO, ShopeePay, M-Banking</div>
            </div>
          </div>
          <div class="flex items-center gap-3 p-3 rounded-xl bg-white/10 border border-white/10">
            <div class="p-2 rounded-lg bg-emerald-600 text-white">
              <Banknote class="w-5 h-5" />
            </div>
            <div>
              <div class="text-xs font-bold text-white">COD / Bayar di Tempat</div>
              <div class="text-[11px] text-emerald-100/80">Tunai saat diantar ke kelas atau ambil di kasir</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="border-t border-white/10 py-4 px-4 sm:px-6 text-center text-xs text-emerald-200/75">
      © {{ new Date().getFullYear() }} SAKPORE — Business Center &amp; Teaching Factory SMK Negeri 2 Pekalongan. Dibangun ulang dengan Vue.js 3.
    </div>
  </footer>
</template>

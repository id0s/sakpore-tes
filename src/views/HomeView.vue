<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  ArrowRight,
  Flame,
  ShieldCheck,
  QrCode,
  Banknote,
  Store,
  MapPin,
  Phone,
  MessageCircle,
  Sparkles,
} from 'lucide-vue-next'
import { CATEGORIES, HERO_BANNERS } from '@/data/catalog'
import { useCatalogStore } from '@/stores/catalog'
import ProductCard from '@/components/ProductCard.vue'
import FlashSaleTimer from '@/components/FlashSaleTimer.vue'

const catalogStore = useCatalogStore()
const currentSlide = ref(0)
const isPaused = ref(false)
const isDragging = ref(false)
const dragStartX = ref(0)
const dragDeltaX = ref(0)
let slideTimer = null

const AUTO_SLIDE_MS = 4500

function startAutoSlide() {
  stopAutoSlide()
  slideTimer = setInterval(() => {
    if (!isPaused.value && !isDragging.value) {
      currentSlide.value = (currentSlide.value + 1) % HERO_BANNERS.length
    }
  }, AUTO_SLIDE_MS)
}

function stopAutoSlide() {
  if (slideTimer) {
    clearInterval(slideTimer)
    slideTimer = null
  }
}

function goToSlide(idx) {
  const total = HERO_BANNERS.length
  currentSlide.value = ((idx % total) + total) % total
  startAutoSlide()
}

function nextSlide() {
  goToSlide(currentSlide.value + 1)
}

function prevSlide() {
  goToSlide(currentSlide.value - 1)
}

function handlePointerDown(e) {
  if (e.target.closest('a, button')) return
  isDragging.value = true
  dragStartX.value = e.clientX
  dragDeltaX.value = 0
}

function handlePointerMove(e) {
  if (!isDragging.value) return
  dragDeltaX.value = e.clientX - dragStartX.value
}

function handlePointerUp() {
  if (!isDragging.value) return
  const threshold = 50
  if (dragDeltaX.value <= -threshold) {
    nextSlide()
  } else if (dragDeltaX.value >= threshold) {
    prevSlide()
  }
  isDragging.value = false
  dragDeltaX.value = 0
}

onMounted(() => {
  startAutoSlide()
})

onUnmounted(() => {
  stopAutoSlide()
})

const flashSaleProducts = computed(() => catalogStore.products.filter((p) => p.isFlashSale).slice(0, 4))
const featuredProducts = computed(() => catalogStore.products.filter((p) => p.isFeatured).slice(0, 4))
const mitraProducts = computed(() => catalogStore.products.filter((p) => p.isMitra).slice(0, 4))
const mainStoreProducts = computed(() => catalogStore.products.filter((p) => !p.isMitra).slice(0, 4))

const adminWaUrl = computed(
  () =>
    `https://wa.me/${catalogStore.settings.waAdmin}?text=${encodeURIComponent(
      'Halo Admin Business Center SAKPORE SMKN 2 Pekalongan, saya ingin bertanya tentang produk.'
    )}`
)
</script>

<template>
  <div class="space-y-8 sm:space-y-12">
    <!-- Hero Carousel -->
    <section class="max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6">
      <div
        class="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-slate-200/70 select-none touch-pan-y cursor-grab active:cursor-grabbing"
        @mouseenter="isPaused = true"
        @mouseleave="
          isPaused = false;
          handlePointerUp();
        "
        @pointerdown="handlePointerDown"
        @pointermove="handlePointerMove"
        @pointerup="handlePointerUp"
        @pointercancel="handlePointerUp"
      >
        <!-- Sliding Track -->
        <div
          class="flex"
          :class="isDragging ? '' : 'transition-transform duration-500 ease-out'"
          :style="{
            transform: `translateX(calc(-${currentSlide * 100}% + ${dragDeltaX}px))`,
          }"
        >
          <div
            v-for="banner in HERO_BANNERS"
            :key="banner.id"
            class="w-full shrink-0 relative flex flex-col md:flex-row md:items-center text-white overflow-hidden md:min-h-[380px] md:px-12 md:py-14 lg:py-16"
            :class="
              banner.accent === 'red'
                ? 'bg-[#8f111a]'
                : 'bg-[#012e20]'
            "
          >
            <!-- Mobile Top Visual Banner (Clean separation, never clashes behind text) -->
            <div v-if="banner.image" class="relative h-44 sm:h-52 w-full md:hidden overflow-hidden">
              <img
                :src="banner.image"
                :alt="banner.badge"
                draggable="false"
                class="w-full h-full object-cover object-right pointer-events-none select-none"
              />
              <div
                class="absolute inset-0 pointer-events-none"
                :class="
                  banner.accent === 'red'
                    ? 'bg-gradient-to-t from-[#8f111a] via-[#8f111a]/25 to-transparent'
                    : 'bg-gradient-to-t from-[#012e20] via-[#012e20]/25 to-transparent'
                "
              />
            </div>

            <!-- Desktop Full-Bleed Background Illustration -->
            <img
              v-if="banner.image"
              :src="banner.image"
              :alt="banner.badge"
              draggable="false"
              class="hidden md:block absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none"
            />

            <!-- Desktop Editorial Scrim -->
            <div
              class="hidden md:block absolute inset-0 pointer-events-none"
              :class="
                banner.accent === 'red'
                  ? 'bg-gradient-to-r from-[#7f0f17]/95 via-[#b91520]/70 to-[#014530]/20'
                  : 'bg-gradient-to-r from-[#01281c]/95 via-[#014530]/72 to-[#014530]/15'
              "
            />

            <div class="relative z-10 max-w-xl px-5 pt-2 pb-12 sm:px-8 md:p-0 space-y-3 sm:space-y-4">
              <span class="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[10px] sm:text-[11px] font-bold tracking-[0.05em] uppercase shadow-xs">
                <Sparkles class="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />
                {{ banner.badge }}
              </span>

              <h1 class="font-display text-2xl sm:text-4xl lg:text-[46px] font-bold leading-[1.15] tracking-[-0.02em] text-balance drop-shadow-sm">
                <span>{{ banner.titlePrefix }}</span>
                <span
                  class="text-amber-300 underline decoration-[#E51F2C]/90 decoration-4 underline-offset-4"
                  v-if="banner.accent === 'green'"
                >{{ banner.titleHighlight }}</span>
                <span v-else class="text-amber-200">{{ banner.titleHighlight }}</span>
              </h1>

              <p class="text-xs sm:text-[15px] font-medium text-white/90 leading-relaxed max-w-lg drop-shadow-xs">
                {{ banner.subtitle }}
              </p>

              <!-- Micro Highlight Pills (Desktop/Tablet) -->
              <div v-if="banner.highlights?.length" class="hidden sm:flex flex-wrap gap-2">
                <span
                  v-for="tag in banner.highlights"
                  :key="tag"
                  class="px-2.5 py-1 rounded-lg bg-black/25 backdrop-blur-xs border border-white/15 text-[11px] font-semibold text-emerald-50"
                >
                  ✓ {{ tag }}
                </span>
              </div>

              <div class="pt-1 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <RouterLink
                  :to="banner.ctaTo"
                  class="inline-flex items-center gap-2 px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl sm:rounded-2xl bg-white text-[#014530] hover:bg-amber-50 text-xs sm:text-sm font-extrabold shadow-lg transition-transform active:scale-95"
                >
                  {{ banner.ctaLabel }}
                  <ArrowRight class="w-4 h-4" />
                </RouterLink>
                <RouterLink
                  to="/lacak"
                  class="inline-flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl sm:rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/25 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  Lacak Pesanan
                </RouterLink>
              </div>
            </div>
          </div>
        </div>

        <!-- Dots + Slide Indicator -->
        <div class="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 z-20 px-3 py-1.5 rounded-full bg-black/25 backdrop-blur-xs">
          <button
            v-for="(banner, idx) in HERO_BANNERS"
            :key="banner.id"
            type="button"
            @click.stop="goToSlide(idx)"
            class="h-2 rounded-full transition-all cursor-pointer"
            :class="currentSlide === idx ? 'w-7 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'"
            :aria-label="`Pilih slide ${idx + 1}`"
          />
        </div>
      </div>

      <!-- Quick Category Strip -->
      <div class="mt-4 sm:mt-6 flex items-center gap-2 sm:gap-2.5 overflow-x-auto pb-2">
        <RouterLink
          v-for="cat in CATEGORIES"
          :key="cat.id"
          :to="cat.id === 'all' ? '/katalog' : `/katalog?category=${cat.id}`"
          class="shrink-0 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full border border-slate-200 bg-white hover:border-[#014530] hover:bg-emerald-50/70 text-xs sm:text-sm font-bold text-slate-700 hover:text-[#014530] transition-colors"
        >
          {{ cat.name }}
        </RouterLink>
        <RouterLink
          to="/katalog?flash_sale=true"
          class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full border border-rose-200 bg-rose-50 hover:bg-[#E51F2C] text-[#E51F2C] hover:text-white text-xs sm:text-sm font-extrabold transition-colors"
        >
          <Flame class="w-3.5 h-3.5" />
          Flash Sale
        </RouterLink>
        <RouterLink
          to="/katalog?tab=mitra"
          class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full border border-emerald-200 bg-emerald-50 hover:bg-[#014530] text-[#014530] hover:text-white text-xs sm:text-sm font-extrabold transition-colors"
        >
          <Store class="w-3.5 h-3.5" />
          Karya Siswa &amp; Mitra
        </RouterLink>
      </div>
    </section>

    <!-- Flash Sale Section -->
    <section class="max-w-7xl mx-auto px-3 sm:px-6">
      <div class="rounded-2xl sm:rounded-3xl bg-white border border-rose-200/80 p-3.5 sm:p-7 shadow-sm space-y-4 sm:space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h2 class="text-lg sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <span class="p-1.5 sm:p-2 rounded-xl bg-[#E51F2C] text-white">
                <Flame class="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
              </span>
              Flash Sale Sakpore
            </h2>
            <FlashSaleTimer />
          </div>
          <RouterLink
            to="/katalog?flash_sale=true"
            class="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#E51F2C] hover:underline"
          >
            Lihat Semua Promo
            <ArrowRight class="w-4 h-4" />
          </RouterLink>
        </div>

        <div class="grid grid-cols-1 min-[390px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <ProductCard v-for="p in flashSaleProducts" :key="p.id" :product="p" />
        </div>
      </div>
    </section>

    <!-- Featured Products -->
    <section class="max-w-7xl mx-auto px-3 sm:px-6 space-y-4 sm:space-y-5">
      <div class="flex items-end justify-between gap-3">
        <div>
          <span class="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#E51F2C]">Pilihan Khusus</span>
          <h2 class="text-lg sm:text-2xl font-extrabold text-slate-900">Produk Unggulan Hari Ini</h2>
        </div>
        <RouterLink
          to="/katalog"
          class="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#014530] hover:underline shrink-0"
        >
          Lihat Katalog
          <ArrowRight class="w-4 h-4" />
        </RouterLink>
      </div>

      <div class="grid grid-cols-1 min-[390px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <ProductCard v-for="p in featuredProducts" :key="p.id" :product="p" />
      </div>
    </section>

    <!-- Main Store vs Mitra Showcase -->
    <section class="max-w-7xl mx-auto px-3 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
      <!-- Swalayan Utama -->
      <div class="space-y-3.5 sm:space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#014530]">Swalayan Sakpore</span>
            <h2 class="text-lg sm:text-xl font-extrabold text-slate-900">Produk Utama Toko</h2>
          </div>
          <RouterLink
            to="/katalog?tab=utama"
            class="text-xs font-bold text-[#014530] hover:underline inline-flex items-center gap-1"
          >
            Selengkapnya <ArrowRight class="w-3.5 h-3.5" />
          </RouterLink>
        </div>
        <div class="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3 sm:gap-4">
          <ProductCard v-for="p in mainStoreProducts" :key="p.id" :product="p" />
        </div>
      </div>

      <!-- Mitra & Karya Siswa -->
      <div class="space-y-3.5 sm:space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#E51F2C]">Teaching Factory &amp; UMKM</span>
            <h2 class="text-lg sm:text-xl font-extrabold text-slate-900">Karya Siswa &amp; Mitra Lokal</h2>
          </div>
          <RouterLink
            to="/katalog?tab=mitra"
            class="text-xs font-bold text-[#E51F2C] hover:underline inline-flex items-center gap-1"
          >
            Selengkapnya <ArrowRight class="w-3.5 h-3.5" />
          </RouterLink>
        </div>
        <div class="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3 sm:gap-4">
          <ProductCard v-for="p in mitraProducts" :key="p.id" :product="p" />
        </div>
      </div>
    </section>

    <!-- Trust Pillars & Service Center -->
    <section class="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
          <div class="p-3 rounded-xl bg-emerald-50 text-[#014530]">
            <QrCode class="w-6 h-6" />
          </div>
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">QRIS Dinamis Instan</h3>
            <p class="mt-1 text-xs text-slate-600 leading-relaxed">
              QRIS langsung menyesuaikan total nominal belanja Anda sehingga bebas salah ketik jumlah transfer.
            </p>
          </div>
        </div>

        <div class="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
          <div class="p-3 rounded-xl bg-rose-50 text-[#E51F2C]">
            <Banknote class="w-6 h-6" />
          </div>
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">COD &amp; Kalkulator Kembalian</h3>
            <p class="mt-1 text-xs text-slate-600 leading-relaxed">
              Bayar tunai saat diantar ke ruang kelas atau diambil di Swalayan Sakpore lengkap dengan estimasi kembalian.
            </p>
          </div>
        </div>

        <div class="p-5 rounded-2xl bg-white border border-slate-200 flex items-start gap-3.5">
          <div class="p-3 rounded-xl bg-emerald-50 text-[#014530]">
            <ShieldCheck class="w-6 h-6" />
          </div>
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">Kualitas Terverifikasi</h3>
            <p class="mt-1 text-xs text-slate-600 leading-relaxed">
              Dikelola unit Business Center Pemasaran SMKN 2 Pekalongan dengan standar pelayanan prima dan harga terjangkau.
            </p>
          </div>
        </div>
      </div>

      <!-- Contact Card -->
      <div class="rounded-3xl bg-gradient-to-r from-[#014530] to-[#012e20] text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div class="space-y-2 max-w-2xl">
          <span class="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
            Pusat Layanan Business Center
          </span>
          <h2 class="text-xl sm:text-2xl font-extrabold">Ada Pertanyaan atau Pesanan Partai Besar?</h2>
          <div class="flex flex-wrap gap-x-6 gap-y-2 text-xs sm:text-sm text-emerald-100 pt-1">
            <span class="inline-flex items-center gap-1.5">
              <MapPin class="w-4 h-4 text-[#E51F2C]" />
              {{ catalogStore.settings.address }}
            </span>
            <span class="inline-flex items-center gap-1.5">
              <Phone class="w-4 h-4 text-[#E51F2C]" />
              {{ catalogStore.settings.phone }}
            </span>
          </div>
        </div>

        <a
          :href="adminWaUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#E51F2C] hover:bg-[#c51722] text-white text-sm font-extrabold shadow-lg transition-colors"
        >
          <MessageCircle class="w-4 h-4" />
          Chat WhatsApp Admin Sakpore
        </a>
      </div>
    </section>
  </div>
</template>

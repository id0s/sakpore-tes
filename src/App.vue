<script setup>
import { onMounted } from 'vue'
import Navbar from '@/components/Navbar.vue'
import Footer from '@/components/Footer.vue'
import ToastContainer from '@/components/ToastContainer.vue'
import { useCatalogStore } from '@/stores/catalog'
import { useOrdersStore } from '@/stores/orders'
import { useUiThemeStore } from '@/stores/uiTheme'

const uiTheme = useUiThemeStore()
uiTheme.applyThemeToDom()

const catalogStore = useCatalogStore()
const ordersStore = useOrdersStore()

onMounted(async () => {
  await catalogStore.initFromServer()
  ordersStore.syncDeviceOrders()
})
</script>

<template>
  <div
    class="min-h-screen flex flex-col"
    :class="
      uiTheme.isShadcn
        ? 'bg-white text-zinc-950'
        : uiTheme.isBaseUi
          ? 'bg-[#fafaf9] text-stone-900'
          : 'bg-slate-50 text-slate-900'
    "
  >
    <Navbar />
    <main class="flex-1">
      <RouterView />
    </main>
    <Footer />
    <ToastContainer />
  </div>
</template>

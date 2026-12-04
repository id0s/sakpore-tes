<script setup>
import { onMounted } from 'vue'
import Navbar from '@/components/Navbar.vue'
import Footer from '@/components/Footer.vue'
import ToastContainer from '@/components/ToastContainer.vue'
import { useCatalogStore } from '@/stores/catalog'
import { useOrdersStore } from '@/stores/orders'

const catalogStore = useCatalogStore()
const ordersStore = useOrdersStore()

onMounted(async () => {
  await catalogStore.initFromServer()
  ordersStore.syncDeviceOrders()
})
</script>

<template>
  <div class="min-h-screen flex flex-col bg-slate-50 text-slate-900">
    <Navbar />
    <main class="flex-1">
      <RouterView />
    </main>
    <Footer />
    <ToastContainer />
  </div>
</template>

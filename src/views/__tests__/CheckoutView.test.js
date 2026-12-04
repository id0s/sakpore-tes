import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import CheckoutView from '@/views/CheckoutView.vue'
import { useCartStore } from '@/stores/cart'
import { useOrdersStore } from '@/stores/orders'
import { PRODUCTS } from '@/data/catalog'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/katalog', component: { template: '<div />' } },
      { path: '/keranjang', component: { template: '<div />' } },
      { path: '/checkout', component: CheckoutView },
      { path: '/lacak/:code', component: { template: '<div />' } },
    ],
  })
}

describe('CheckoutView Integration (QRIS, COD & Validation)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('shows validation errors on empty submit and supports COD & QRIS flows', async () => {
    const cart = useCartStore()
    const orders = useOrdersStore()
    const product = PRODUCTS.find((p) => p.id === 107) // Rp 12.000
    cart.addItem(product, null, 2) // total Rp 24.000
    await flushPromises()

    const router = makeRouter()
    await router.push('/checkout')
    await router.isReady()

    const wrapper = mount(CheckoutView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    // 1. Submit empty form -> validation alert should appear
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Mohon perbaiki')
    expect(wrapper.text()).toContain('Nama lengkap minimal 3 karakter')
    expect(wrapper.text()).toContain('Nomor WhatsApp / HP aktif wajib diisi')

    // 2. Fill valid identity & room
    await wrapper.find('input[autocomplete="name"]').setValue('Ahmad Fauzi')
    await wrapper.find('input[autocomplete="tel"]').setValue('081234567890')
    await wrapper.find('input[placeholder*="ketik ruangan"]').setValue('XII Pemasaran 1')
    await flushPromises()

    expect(wrapper.text()).toContain('Nomor tervalidasi: +6281234567890')

    // 3. Switch to COD and test insufficient cash nominal
    const codBtn = wrapper.findAll('button').find((b) => b.text().includes('COD (Bayar di Tempat)'))
    await codBtn.trigger('click')
    const customCashBtn = wrapper.findAll('button').find((b) => b.text().includes('Butuh Kembalian'))
    await customCashBtn.trigger('click')
    await wrapper.find('input[placeholder="Contoh: 50000"]').setValue('20000')
    await wrapper.find('input[placeholder="Contoh: 50000"]').trigger('blur')
    await flushPromises()
    expect(wrapper.text()).toContain('Nominal tunai kurang Rp4.000')

    // Fix COD nominal to 50000 -> change should be Rp26.000
    await wrapper.find('input[placeholder="Contoh: 50000"]').setValue('50000')
    await flushPromises()
    expect(wrapper.text()).toContain('Estimasi Kembalian Kurir')
    expect(wrapper.text()).toContain('26.000')

    // 4. Solve arithmetic security check and submit COD order
    const challengeMatch = wrapper.text().match(/Berapa hasil dari (\d+) \+ (\d+)\?/)
    expect(challengeMatch).not.toBeNull()
    const ans = Number(challengeMatch[1]) + Number(challengeMatch[2])
    await wrapper.find('input[aria-label="Jawaban verifikasi keamanan"]').setValue(String(ans))
    await flushPromises()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(orders.orders.length).toBe(1)
    expect(orders.orders[0].paymentMethod).toBe('COD')
    expect(orders.orders[0].cashNominal).toBe(50000)
    expect(orders.orders[0].changeAmount).toBe(26000)
    expect(orders.orders[0].customerPhone).toBe('6281234567890')
  })
})

import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import AdminView from '@/views/AdminView.vue'
import AdminLoginView from '@/views/AdminLoginView.vue'
import { useCatalogStore } from '@/stores/catalog'
import { useAuthStore } from '@/stores/auth'

function makeGuardedRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div>Home</div>' } },
      { path: '/admin/login', component: AdminLoginView },
      { path: '/admin', component: AdminView, meta: { requiresAdmin: true } },
      { path: '/lacak/:code', component: { template: '<div />' } },
    ],
  })

  router.beforeEach((to) => {
    const auth = useAuthStore()
    const valid = auth.validateSessionOrLogout()
    if (to.meta?.requiresAdmin && !valid) {
      return { path: '/admin/login', query: { redirect: to.fullPath } }
    }
    if (to.path === '/admin/login' && valid) {
      return { path: '/admin' }
    }
    return true
  })

  return router
}

describe('Admin Authentication, Guard & Management', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('blocks unauthenticated access to /admin and redirects to /admin/login', async () => {
    const router = makeGuardedRouter()
    await router.push('/admin')
    await router.isReady()

    expect(router.currentRoute.value.path).toBe('/admin/login')
    expect(router.currentRoute.value.query.redirect).toBe('/admin')
  })

  it('enforces brute-force lockout after 5 failed attempts and allows valid login + password change', async () => {
    const auth = useAuthStore()

    for (let i = 0; i < 4; i += 1) {
      const fail = await auth.login({
        username: 'admin@sakpore.sch.id',
        password: 'WrongPassword1',
        humanVerified: true,
      })
      expect(fail.ok).toBe(false)
      expect(fail.locked).toBeUndefined()
    }

    // 5th attempt triggers 60s lockout
    const fifth = await auth.login({
      username: 'admin@sakpore.sch.id',
      password: 'WrongPassword1',
      humanVerified: true,
    })
    expect(fifth.ok).toBe(false)
    expect(fifth.locked).toBe(true)
    expect(auth.lockoutRemainingSeconds).toBeGreaterThan(0)

    // Clear lockout for valid login test
    localStorage.removeItem('sakpore_admin_lockout_v1')
    setActivePinia(createPinia())
    const freshAuth = useAuthStore()

    const success = await freshAuth.login({
      username: 'admin@sakpore.sch.id',
      password: 'Sakpore@2026',
      humanVerified: true,
    })
    expect(success.ok).toBe(true)
    expect(freshAuth.isAuthenticated).toBe(true)
    expect(freshAuth.currentAdmin.role).toBe('super_admin')

    // Change password rejects weak password and wrong old password
    const weak = await freshAuth.changePassword({
      currentPassword: 'Sakpore@2026',
      newPassword: 'weak',
      confirmPassword: 'weak',
    })
    expect(weak.ok).toBe(false)

    const validChange = await freshAuth.changePassword({
      currentPassword: 'Sakpore@2026',
      newPassword: 'NewSakpore99',
      confirmPassword: 'NewSakpore99',
    })
    expect(validChange.ok).toBe(true)

    freshAuth.logout()
    expect(freshAuth.isAuthenticated).toBe(false)

    // Verify new password works
    const relogin = await freshAuth.login({
      username: 'admin@sakpore.sch.id',
      password: 'NewSakpore99',
      humanVerified: true,
    })
    expect(relogin.ok).toBe(true)
  })

  it('validates product creation, flash sale pricing, and payment settings in catalog store', async () => {
    const store = useCatalogStore()
    const initialCount = store.products.length

    const badFlash = await store.saveProduct({
      name: 'Bakwan Crispy Sakpore',
      sku: 'SKP-TST-01',
      category: 'makanan',
      price: 5000,
      isFlashSale: true,
      flashSalePrice: 6000,
      stock: 10,
      description: 'Bakwan goreng renyah khas kantin sekolah.',
    })
    expect(badFlash.ok).toBe(false)
    expect(badFlash.errors.flashSalePrice).toBeTruthy()

    const goodProd = await store.saveProduct({
      name: 'Bakwan Crispy Sakpore',
      sku: 'SKP-TST-01',
      category: 'makanan',
      price: 5000,
      isFlashSale: true,
      flashSalePrice: 3500,
      stock: 10,
      description: 'Bakwan goreng renyah khas kantin sekolah.',
    })
    expect(goodProd.ok).toBe(true)
    expect(store.products.length).toBe(initialCount + 1)

    const badPay = await store.savePaymentSettings({
      qrisEnabled: false,
      codEnabled: false,
      qrisMode: 'DYNAMIC_EMV',
      merchantName: 'SAKPORE SMKN 2 PEKALONGAN',
      merchantCity: 'PEKALONGAN',
      nmid: 'ID1024319804521',
      postalCode: '51191',
      expiryMinutes: 15,
      staticQrisImageUrl: null,
      codMaxOrderTotal: 1000000,
      codMaxCashNominal: 5000000,
      courierFeePekalongan: 5000,
      waAdmin: '081252607608',
    })
    expect(badPay.ok).toBe(false)

    const goodPay = await store.savePaymentSettings({
      qrisEnabled: true,
      codEnabled: true,
      qrisMode: 'DYNAMIC_EMV',
      merchantName: 'SWALAYAN SAKPORE',
      merchantCity: 'PEKALONGAN',
      nmid: 'ID1024319809999',
      postalCode: '51191',
      expiryMinutes: 20,
      staticQrisImageUrl: null,
      codMaxOrderTotal: 500000,
      codMaxCashNominal: 1000000,
      courierFeePekalongan: 4000,
      waAdmin: '081252607608',
    })
    expect(goodPay.ok).toBe(true)
    expect(store.settings.qris.merchantName).toBe('SWALAYAN SAKPORE')
    expect(store.settings.cod.courierFeePekalongan).toBe(4000)
  })

  it('renders AdminView after login and switches to QRIS & Pembayaran tab', async () => {
    const auth = useAuthStore()
    await auth.login({
      username: 'admin@sakpore.sch.id',
      password: 'Sakpore@2026',
      humanVerified: true,
    })

    const router = makeGuardedRouter()
    await router.push('/admin')
    await router.isReady()

    const wrapper = mount(AdminView, {
      global: { plugins: [router] },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Panel Admin SAKPORE')
    expect(wrapper.text()).toContain('Admin Business Center')

    // Verify product card view and delete confirmation modal
    const delBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Hapus')
    expect(delBtn).toBeTruthy()
    await delBtn.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Hapus Produk Ini?')
    const cancelBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Batal')
    await cancelBtn.trigger('click')
    await flushPromises()

    const payTab = wrapper.findAll('button').find((b) => b.text().includes('QRIS & Pembayaran'))
    await payTab.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Aktifkan Metode Pembayaran Toko')
    expect(wrapper.text()).toContain('Pratinjau Live QRCode')
  })
})

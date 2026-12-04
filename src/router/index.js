import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const HomeView = () => import('@/views/HomeView.vue')
const CatalogView = () => import('@/views/CatalogView.vue')
const ProductDetailView = () => import('@/views/ProductDetailView.vue')
const CartView = () => import('@/views/CartView.vue')
const CheckoutView = () => import('@/views/CheckoutView.vue')
const OrderTrackingView = () => import('@/views/OrderTrackingView.vue')
const WishlistView = () => import('@/views/WishlistView.vue')
const AdminView = () => import('@/views/AdminView.vue')
const AdminLoginView = () => import('@/views/AdminLoginView.vue')

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: 'Beranda' } },
    { path: '/katalog', name: 'catalog', component: CatalogView, meta: { title: 'Katalog Produk' } },
    { path: '/produk/:slug', name: 'product', component: ProductDetailView, meta: { title: 'Detail Produk' } },
    { path: '/keranjang', name: 'cart', component: CartView, meta: { title: 'Keranjang Belanja' } },
    { path: '/checkout', name: 'checkout', component: CheckoutView, meta: { title: 'Checkout QRIS & COD' } },
    { path: '/lacak', name: 'track-list', component: OrderTrackingView, meta: { title: 'Lacak Pesanan' } },
    { path: '/lacak/:code', name: 'track-detail', component: OrderTrackingView, meta: { title: 'Status Pesanan' } },
    { path: '/wishlist', name: 'wishlist', component: WishlistView, meta: { title: 'Wishlist' } },
    { path: '/admin/login', name: 'admin-login', component: AdminLoginView, meta: { title: 'Login Admin' } },
    {
      path: '/admin',
      name: 'admin',
      component: AdminView,
      meta: { title: 'Panel Admin', requiresAdmin: true },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  const valid = auth.validateSessionOrLogout()

  if (to.meta?.requiresAdmin && !valid) {
    return {
      path: '/admin/login',
      query: { redirect: to.fullPath },
    }
  }

  if (to.path === '/admin/login' && valid) {
    return { path: '/admin' }
  }

  return true
})

router.afterEach((to) => {
  const base = 'SAKPORE — SMK Negeri 2 Pekalongan'
  document.title = to.meta?.title ? `${to.meta.title} | ${base}` : base
})

export default router

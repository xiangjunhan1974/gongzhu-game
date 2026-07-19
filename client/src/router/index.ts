import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '../stores/user'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'Home',
      component: () => import('../views/Home.vue')
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('../views/Login.vue')
    },
    {
      path: '/lobby',
      name: 'Lobby',
      component: () => import('../views/Lobby.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/room/:id',
      name: 'Room',
      component: () => import('../views/Room.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/game/:id',
      name: 'Game',
      component: () => import('../views/Game.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/rank',
      name: 'Rank',
      component: () => import('../views/Rank.vue')
    },
    {
      path: '/rules',
      name: 'Rules',
      component: () => import('../views/Rules.vue')
    }
  ]
})

router.beforeEach((to, from, next) => {
  const userStore = useUserStore()
  
  if (to.meta.requiresAuth && !userStore.token) {
    next('/login')
  } else {
    next()
  }
})

export default router

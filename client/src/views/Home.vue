<template>
  <div class="min-h-screen flex flex-col items-center justify-center p-4">
    <!-- Logo区域 -->
    <div class="text-center mb-12 animate-float">
      <h1 class="text-6xl font-bold text-gold mb-4 drop-shadow-lg">哲别拱猪</h1>
      <p class="text-xl text-white/80">四人搭档 · 经典纸牌 · 策略对战</p>
    </div>

    <!-- 按钮区域 -->
    <div class="flex flex-col gap-4 w-full max-w-xs">
      <template v-if="userStore.isLoggedIn">
        <button @click="$router.push('/lobby')" class="btn-gold text-lg">
          进入游戏
        </button>
        <button @click="$router.push('/rank')" class="glass text-white py-3 px-6 rounded-lg hover:bg-white/20 transition-all">
          排行榜
        </button>
        <button @click="$router.push('/rules')" class="glass text-white py-3 px-6 rounded-lg hover:bg-white/20 transition-all">
          游戏规则
        </button>
        <div class="glass p-4 mt-4">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-full bg-gold flex items-center justify-center text-black font-bold text-xl">
              {{ userStore.user?.nickname?.[0] || '?' }}
            </div>
            <div>
              <p class="font-bold">{{ userStore.user?.nickname }}</p>
              <p class="text-sm text-white/70">积分: {{ userStore.user?.score || 0 }}</p>
            </div>
          </div>
          <button @click="logout" class="w-full mt-3 text-red-400 hover:text-red-300 text-sm">
            退出登录
          </button>
        </div>
      </template>
      
      <template v-else>
        <button @click="$router.push('/login')" class="btn-gold text-lg">
          登录 / 注册
        </button>
        <button @click="$router.push('/rank')" class="glass text-white py-3 px-6 rounded-lg hover:bg-white/20 transition-all">
          排行榜
        </button>
        <button @click="$router.push('/rules')" class="glass text-white py-3 px-6 rounded-lg hover:bg-white/20 transition-all">
          游戏规则
        </button>
      </template>
    </div>

    <!-- 底部信息 -->
    <div class="fixed bottom-4 text-white/50 text-sm">
      哲别拱猪 v1.0 · 熟人社交纸牌游戏
    </div>
  </div>
</template>

<script setup lang="ts">
import { useUserStore } from '../stores/user'
import { useRouter } from 'vue-router'

const userStore = useUserStore()
const router = useRouter()

const logout = () => {
  userStore.logout()
  router.push('/')
}
</script>

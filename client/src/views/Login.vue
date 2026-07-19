<template>
  <div class="min-h-screen flex items-center justify-center p-4">
    <div class="glass w-full max-w-md p-8">
      <h2 class="text-3xl font-bold text-gold text-center mb-8">
        {{ isRegister ? '注册账号' : '欢迎回来' }}
      </h2>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-white/80 mb-2">用户名</label>
          <input
            v-model="form.username"
            type="text"
            required
            minlength="3"
            maxlength="20"
            class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-gold"
            placeholder="请输入用户名"
          />
        </div>

        <div v-if="isRegister">
          <label class="block text-white/80 mb-2">昵称</label>
          <input
            v-model="form.nickname"
            type="text"
            required
            maxlength="20"
            class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-gold"
            placeholder="请输入昵称"
          />
        </div>

        <div>
          <label class="block text-white/80 mb-2">密码</label>
          <input
            v-model="form.password"
            type="password"
            required
            minlength="6"
            class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-gold"
            placeholder="请输入密码"
          />
        </div>

        <div v-if="userStore.error" class="text-red-400 text-sm text-center">
          {{ userStore.error }}
        </div>

        <button
          type="submit"
          :disabled="userStore.loading"
          class="w-full btn-gold mt-6 disabled:opacity-50"
        >
          {{ userStore.loading ? '请稍候...' : (isRegister ? '注册' : '登录') }}
        </button>
      </form>

      <div class="mt-6 text-center">
        <button
          @click="isRegister = !isRegister"
          class="text-white/70 hover:text-gold transition-colors"
        >
          {{ isRegister ? '已有账号？去登录' : '没有账号？去注册' }}
        </button>
      </div>

      <div class="mt-6 text-center">
        <button @click="$router.push('/')" class="text-white/50 hover:text-white text-sm">
          ← 返回首页
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'

const router = useRouter()
const userStore = useUserStore()

const isRegister = ref(false)
const form = reactive({
  username: '',
  password: '',
  nickname: ''
})

const handleSubmit = async () => {
  let success
  
  if (isRegister.value) {
    success = await userStore.register(form.username, form.password, form.nickname)
  } else {
    success = await userStore.login(form.username, form.password)
  }

  if (success) {
    router.push('/lobby')
  }
}
</script>

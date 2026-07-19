import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || ''

export interface Admin {
  id: number
  username: string
  role: string
  permissions?: string[]
}

export const useAdminStore = defineStore('admin', () => {
  // State
  const token = ref<string | null>(localStorage.getItem('admin_token'))
  const admin = ref<Admin | null>(null)
  const loading = ref(false)
  const error = ref('')

  // Getters
  const isLoggedIn = computed(() => !!token.value)
  const isSuperAdmin = computed(() => admin.value?.role === 'super')

  // Actions
  const setToken = (newToken: string | null) => {
    token.value = newToken
    if (newToken) {
      localStorage.setItem('admin_token', newToken)
      axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`
    } else {
      localStorage.removeItem('admin_token')
      delete axios.defaults.headers.common['Authorization']
    }
  }

  const login = async (username: string, password: string) => {
    loading.value = true
    error.value = ''
    
    try {
      const response = await axios.post(`${API_URL}/api/admin/login`, {
        username,
        password
      })
      
      if (response.data.success) {
        setToken(response.data.data.token)
        admin.value = response.data.data.admin
        return true
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || '登录失败'
      return false
    } finally {
      loading.value = false
    }
  }

  const logout = () => {
    setToken(null)
    admin.value = null
  }

  // 初始化
  if (token.value) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token.value}`
  }

  return {
    token,
    admin,
    loading,
    error,
    isLoggedIn,
    isSuperAdmin,
    login,
    logout,
    setToken
  }
})

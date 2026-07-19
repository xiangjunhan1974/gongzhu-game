import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || ''

export interface User {
  id: number
  username: string
  nickname: string
  avatar?: string
  score: number
  wins: number
  losses: number
  gamesPlayed: number
  roomId?: string | null  // 当前所在房间ID
}

export const useUserStore = defineStore('user', () => {
  // State
  const token = ref<string | null>(localStorage.getItem('token'))
  const user = ref<User | null>(null)
  const loading = ref(false)
  const error = ref('')
  const roomId = ref<string | null>(localStorage.getItem('roomId'))

  // Getters
  const isLoggedIn = computed(() => !!token.value)
  const myRoomId = computed(() => roomId.value)
  const winRate = computed(() => {
    if (!user.value || user.value.gamesPlayed === 0) return 0
    return Math.round((user.value.wins / user.value.gamesPlayed) * 100)
  })

  // Actions
  const setToken = (newToken: string | null) => {
    token.value = newToken
    if (newToken) {
      localStorage.setItem('token', newToken)
      axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`
    } else {
      localStorage.removeItem('token')
      delete axios.defaults.headers.common['Authorization']
    }
  }

  const login = async (username: string, password: string) => {
    loading.value = true
    error.value = ''
    
    try {
      const response = await axios.post(`${API_URL}/api/auth/login`, {
        username,
        password
      })
      
      if (response.data.success) {
        setToken(response.data.data.token)
        user.value = response.data.data.user
        return true
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || '登录失败'
      return false
    } finally {
      loading.value = false
    }
  }

  const register = async (username: string, password: string, nickname: string) => {
    loading.value = true
    error.value = ''
    
    try {
      const response = await axios.post(`${API_URL}/api/auth/register`, {
        username,
        password,
        nickname
      })
      
      if (response.data.success) {
        setToken(response.data.data.token)
        user.value = response.data.data.user
        return true
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || '注册失败'
      return false
    } finally {
      loading.value = false
    }
  }

  const fetchUserInfo = async () => {
    if (!token.value) return
    
    try {
      const response = await axios.get(`${API_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token.value}` }
      })
      
      if (response.data.success) {
        user.value = response.data.data.user
      }
    } catch (err) {
      console.error('获取用户信息失败:', err)
    }
  }

  const logout = () => {
    setToken(null)
    user.value = null
  }

  const setRoomId = (id: string | null) => {
    roomId.value = id
    if (id) {
      localStorage.setItem('roomId', id)
    } else {
      localStorage.removeItem('roomId')
    }
  }

  const updateProfile = async (data: { nickname?: string; avatar?: string }) => {
    try {
      const response = await axios.put(`${API_URL}/api/users/profile`, data, {
        headers: { Authorization: `Bearer ${token.value}` }
      })
      
      if (response.data.success) {
        user.value = response.data.data.user
        return true
      }
    } catch (err: any) {
      error.value = err.response?.data?.message || '更新失败'
      return false
    }
  }

  // 初始化
  if (token.value) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token.value}`
    fetchUserInfo()
  }

  return {
    token,
    user,
    roomId,
    loading,
    error,
    isLoggedIn,
    myRoomId,
    winRate,
    login,
    register,
    logout,
    fetchUserInfo,
    updateProfile,
    setToken,
    setRoomId
  }
})

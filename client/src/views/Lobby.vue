<template>
  <div class="min-h-screen p-4">
    <!-- 顶部栏 -->
    <div class="flex justify-between items-center mb-6">
      <button @click="$router.push('/')" class="text-white/70 hover:text-white">
        <ArrowLeft class="w-6 h-6" />
      </button>
      <h1 class="text-2xl font-bold text-gold">游戏大厅</h1>
      <div class="w-6"></div>
    </div>

    <!-- 用户信息 -->
    <div class="glass p-4 mb-6 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-full bg-gold flex items-center justify-center text-black font-bold text-xl">
          {{ userStore.user?.nickname?.[0] || '?' }}
        </div>
        <div>
          <p class="font-bold">{{ userStore.user?.nickname }}</p>
          <p class="text-sm text-white/70">
            积分: {{ userStore.user?.score || 0 }} | 
            胜率: {{ userStore.winRate }}%
          </p>
        </div>
      </div>
      <button @click="showCreateModal = true" class="btn-gold text-sm">
        创建房间
      </button>
    </div>

    <!-- 房间列表 -->
    <div class="space-y-3">
      <h2 class="text-lg font-bold text-white/80 mb-3">房间列表</h2>
      
      <div v-if="loading" class="text-center py-8 text-white/50">
        加载中...
      </div>
      
      <div v-else-if="rooms.length === 0" class="text-center py-8 text-white/50">
        暂无房间，创建一个吧！
      </div>
      
      <div
        v-for="room in rooms"
        :key="room.id"
        @click="joinRoom(room)"
        :class="[
          'glass p-4 cursor-pointer hover:bg-white/15 transition-all',
          myRoomId === room.id ? 'border-2 border-gold' : ''
        ]"
      >
        <div class="flex justify-between items-center">
          <div>
            <p class="font-bold text-lg">
              房间 {{ room.id }}
              <span v-if="myRoomId === room.id" class="ml-2 text-xs bg-gold/30 text-gold px-2 py-0.5 rounded">
                你的房间
              </span>
            </p>
            <p class="text-sm text-white/60">
              {{ room.playerCount }}/4 人 · 
              {{ room.status === 'waiting' ? '等待中' : '游戏中' }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="canDestroyRoom(room)"
              @click.stop="confirmDestroyRoom(room)"
              class="px-3 py-1 bg-red-500/30 border border-red-500 text-red-400 rounded text-sm hover:bg-red-500/50"
            >
              退房
            </button>
            <!-- 围观按钮 -->
            <button
              v-if="room.status !== 'waiting' && room.allowSpectator && room.hostId !== userStore.user?.id"
              @click.stop="openWatchModal(room)"
              class="px-3 py-1 bg-purple-500/30 border border-purple-500 text-purple-400 rounded text-sm hover:bg-purple-500/50 flex items-center gap-1"
            >
              <Eye class="w-4 h-4" />
              围观
            </button>
            <!-- 围观人数 -->
            <span v-if="room.spectatorCount > 0" class="text-purple-400 text-xs flex items-center gap-1">
              <Eye class="w-4 h-4" />
              {{ room.spectatorCount }}
            </span>
            <Lock v-if="room.hasPassword" class="w-5 h-5 text-white/50" />
            <span
              :class="room.status === 'waiting' ? 'text-green-400' : 'text-yellow-400'"
              class="text-sm"
            >
              {{ room.status === 'waiting' ? '可加入' : '进行中' }}
            </span>
            <ChevronRight class="w-5 h-5 text-white/50" />
          </div>
        </div>
      </div>
    </div>

    <!-- 创建房间弹窗 -->
    <div v-if="showCreateModal" class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div class="glass w-full max-w-sm p-6">
        <h3 class="text-xl font-bold text-gold mb-4">创建房间</h3>
        
        <div class="space-y-4">
          <div>
            <label class="block text-white/80 mb-2">房间密码（可选）</label>
            <input
              v-model="createPassword"
              type="text"
              maxlength="10"
              class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-gold"
              placeholder="不设置则为公开房间"
            />
          </div>

          <div>
            <label class="block text-white/80 mb-2">游戏模式</label>
            <div class="grid grid-cols-3 gap-2">
              <button
                @click="createGameMode = 'normal'"
                :class="[
                  'py-3 rounded-lg border transition-all text-sm',
                  createGameMode === 'normal' 
                    ? 'bg-gold/30 border-gold text-gold' 
                    : 'bg-white/10 border-white/20 text-white/70 hover:bg-white/15'
                ]"
              >
                普通
              </button>
              <button
                @click="createGameMode = 'bloodBattle'"
                :class="[
                  'py-3 rounded-lg border transition-all text-sm',
                  createGameMode === 'bloodBattle' 
                    ? 'bg-red-500/30 border-red-500 text-red-400' 
                    : 'bg-white/10 border-white/20 text-white/70 hover:bg-white/15'
                ]"
              >
                血战到底
              </button>
              <button
                @click="createGameMode = 'solo'"
                :class="[
                  'py-3 rounded-lg border transition-all text-sm',
                  createGameMode === 'solo' 
                    ? 'bg-green-500/30 border-green-500 text-green-400' 
                    : 'bg-white/10 border-white/20 text-white/70 hover:bg-white/15'
                ]"
              >
                单打独斗
              </button>
            </div>
            <p class="text-xs text-white/50 mt-1">
              {{ createGameMode === 'bloodBattle' ? '打到+1000分或-1000分结束' : 
                 createGameMode === 'solo' ? '各自为战，一局结算' : '一局结束' }}
            </p>
          </div>

          <!-- 允许围观选项 -->
          <div class="flex items-center gap-3">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                v-model="createAllowSpectator"
                class="w-5 h-5 rounded bg-white/10 border-white/20 text-purple-500 focus:ring-purple-500"
              />
              <span class="text-white/80">允许围观</span>
            </label>
            <span class="text-xs text-white/50">（其他人可以观看比赛）</span>
          </div>

          <div v-if="createError" class="text-red-400 text-sm">
            {{ createError }}
          </div>

          <div class="flex gap-3">
            <button
              @click="showCreateModal = false"
              class="flex-1 py-3 rounded-lg border border-white/20 text-white hover:bg-white/10"
            >
              取消
            </button>
            <button
              @click="createRoom"
              :disabled="creating"
              class="flex-1 btn-gold disabled:opacity-50"
            >
              {{ creating ? '创建中...' : '创建' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 退房确认弹窗 -->
    <div v-if="showDestroyModal" class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div class="glass w-full max-w-sm p-6">
        <h3 class="text-xl font-bold text-red-400 mb-4">确认退房</h3>
        
        <p class="text-white/80 mb-4">
          确定要退出房间 <span class="text-gold font-bold">{{ selectedRoom?.id }}</span> 吗？
        </p>
        
        <p v-if="destroyError" class="text-red-400 text-sm mb-4">
          {{ destroyError }}
        </p>

        <div class="flex gap-3">
          <button
            @click="showDestroyModal = false"
            class="flex-1 py-3 rounded-lg border border-white/20 text-white hover:bg-white/10"
          >
            取消
          </button>
          <button
            @click="destroyRoom"
            :disabled="destroying"
            class="flex-1 py-3 rounded-lg bg-red-500/30 border border-red-500 text-red-400 hover:bg-red-500/50 disabled:opacity-50"
          >
            {{ destroying ? '退房中...' : '确认退房' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 加入房间弹窗 -->
    <div v-if="showJoinModal" class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div class="glass w-full max-w-sm p-6">
        <h3 class="text-xl font-bold text-gold mb-4">加入房间 {{ selectedRoom?.id }}</h3>
        
        <div class="space-y-4">
          <div v-if="selectedRoom?.hasPassword">
            <label class="block text-white/80 mb-2">房间密码</label>
            <input
              v-model="joinPassword"
              type="text"
              required
              class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-gold"
              placeholder="请输入密码"
            />
          </div>

          <div v-if="joinError" class="text-red-400 text-sm">
            {{ joinError }}
          </div>

          <div class="flex gap-3">
            <button
              @click="showJoinModal = false"
              class="flex-1 py-3 rounded-lg border border-white/20 text-white hover:bg-white/10"
            >
              取消
            </button>
            <button
              @click="confirmJoinRoom"
              :disabled="joining"
              class="flex-1 btn-gold disabled:opacity-50"
            >
              {{ joining ? '加入中...' : '加入' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 围观选择弹窗 -->
    <div v-if="showWatchModal" class="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div class="glass w-full max-w-sm p-6">
        <h3 class="text-xl font-bold text-purple-400 mb-4">围观房间 {{ selectedRoom?.id }}</h3>
        
        <div class="space-y-4">
          <!-- 密码输入 -->
          <div v-if="selectedRoom?.hasPassword">
            <label class="block text-white/80 mb-2">房间密码</label>
            <input
              v-model="watchPassword"
              type="text"
              required
              class="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-purple-400"
              placeholder="请输入密码"
            />
          </div>

          <!-- 选择观战的座位 -->
          <div>
            <label class="block text-white/80 mb-2">选择观战视角</label>
            <div class="grid grid-cols-2 gap-2">
              <template v-for="player in selectedRoom?.players" :key="player?.seat">
                <button
                  v-if="player"
                  @click="selectedWatchSeat = player.seat"
                  :class="[
                    'py-3 rounded-lg border transition-all',
                    selectedWatchSeat === player.seat
                      ? 'bg-purple-500/30 border-purple-400 text-purple-300'
                      : 'bg-white/10 border-white/20 text-white/70 hover:bg-white/15'
                  ]"
                >
                  <div class="font-bold">{{ player.nickname }}</div>
                  <div class="text-xs opacity-70">
                    {{ player.isAI ? 'AI' : '玩家' }}
                  </div>
                </button>
              </template>
            </div>
            <p class="text-xs text-white/50 mt-2">选择后将跟随该玩家的视角观战</p>
          </div>

          <div v-if="watchError" class="text-red-400 text-sm">
            {{ watchError }}
          </div>

          <div class="flex gap-3">
            <button
              @click="showWatchModal = false"
              class="flex-1 py-3 rounded-lg border border-white/20 text-white hover:bg-white/10"
            >
              取消
            </button>
            <button
              @click="confirmWatch"
              :disabled="watching || selectedWatchSeat === null"
              class="flex-1 py-3 rounded-lg bg-purple-500/30 border border-purple-500 text-purple-300 hover:bg-purple-500/50 disabled:opacity-50"
            >
              {{ watching ? '进入中...' : '进入观战' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'

// 调试：检查 localStorage
console.log('Lobby mounted, roomId from localStorage:', localStorage.getItem('roomId'))
import { useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'
import { socketService } from '../socket'
import { ArrowLeft, Lock, ChevronRight, Eye } from 'lucide-vue-next'
import axios from 'axios'

const router = useRouter()
const userStore = useUserStore()

const rooms = ref<any[]>([])
const loading = ref(false)
const showCreateModal = ref(false)
const showJoinModal = ref(false)
const createPassword = ref('')
const createGameMode = ref<'normal' | 'bloodBattle' | 'solo'>('normal')
const createAllowSpectator = ref(true)
const joinPassword = ref('')
const createError = ref('')
const joinError = ref('')
const creating = ref(false)
const joining = ref(false)
const selectedRoom = ref<any>(null)
const showDestroyModal = ref(false)
const destroyError = ref('')
const destroying = ref(false)

// 围观相关
const showWatchModal = ref(false)
const watchPassword = ref('')
const selectedWatchSeat = ref<number | null>(null)
const watchError = ref('')
const watching = ref(false)

// 获取当前用户所在的房间ID（如果有的话）
const myRoomId = computed(() => userStore.myRoomId)

// 获取房间列表
const fetchRooms = async () => {
  loading.value = true
  try {
    const response = await axios.get('/api/rooms/list')
    if (response.data.success) {
      rooms.value = response.data.data.rooms
    }
  } catch (err) {
    console.error('获取房间列表失败:', err)
  } finally {
    loading.value = false
  }
}

// 创建房间
const createRoom = async () => {
  creating.value = true
  createError.value = ''
  
  try {
    await socketService.connect(userStore.token!)
    const data: any = await socketService.createRoom(
      createPassword.value || undefined,
      createGameMode.value,
      createAllowSpectator.value
    )
    
    showCreateModal.value = false
    userStore.setRoomId(data.room.id)
    router.push(`/room/${data.room.id}`)
  } catch (err: any) {
    createError.value = err.message || '创建失败'
  } finally {
    creating.value = false
  }
}

// 选择加入房间
const joinRoom = (room: any) => {
  console.log('点击房间:', room.id, 'myRoomId:', myRoomId.value, 'status:', room.status)
  
  // 允许加入等待中的房间，或者自己所在的进行中房间（断线重连）
  const isMyRoom = myRoomId.value === room.id
  console.log('isMyRoom:', isMyRoom)
  
  if (room.status !== 'waiting' && !isMyRoom) {
    console.log('不允许加入')
    return
  }
  
  selectedRoom.value = room
  joinPassword.value = ''
  joinError.value = ''
  showJoinModal.value = true
}

// 确认加入房间
// 判断是否可退房（自己是房主且房间可退）
const canDestroyRoom = (room: any) => {
  if (!userStore.user) return false
  if (room.hostId !== userStore.user.id) return false
  if (room.status !== 'waiting') return false
  // 检查所有座位是否都是AI
  for (const player of room.players || []) {
    if (player && !player.isAI) return false
  }
  return true
}

// 确认退房
const confirmDestroyRoom = (room: any) => {
  selectedRoom.value = room
  destroyError.value = ''
  showDestroyModal.value = true
}

// 执行退房
const destroyRoom = async () => {
  destroying.value = true
  destroyError.value = ''
  
  try {
    const response = await axios.delete(`/api/rooms/${selectedRoom.value.id}`, {
      headers: {
        Authorization: `Bearer ${userStore.token}`
      }
    })
    
    if (response.data.success) {
      showDestroyModal.value = false
      fetchRooms() // 刷新房间列表
    } else {
      destroyError.value = response.data.message || '退房失败'
    }
  } catch (err: any) {
    destroyError.value = err.response?.data?.message || err.message || '退房失败'
  } finally {
    destroying.value = false
  }
}

// 确认加入房间
const confirmJoinRoom = async () => {
  joining.value = true
  joinError.value = ''
  
  try {
    await socketService.connect(userStore.token!)
    const data: any = await socketService.joinRoom(
      selectedRoom.value.id,
      selectedRoom.value.hasPassword ? joinPassword.value : undefined
    )
    
    showJoinModal.value = false
    userStore.setRoomId(selectedRoom.value.id)
    router.push(`/room/${selectedRoom.value.id}`)
  } catch (err: any) {
    joinError.value = err.message || '加入失败'
  } finally {
    joining.value = false
  }
}

// 打开围观弹窗
const openWatchModal = (room: any) => {
  selectedRoom.value = room
  watchPassword.value = ''
  watchError.value = ''
  // 自动选中第一个有玩家的座位
  const firstPlayer = room.players?.find((p: any) => p !== null)
  selectedWatchSeat.value = firstPlayer?.seat ?? null
  showWatchModal.value = true
}

// 确认围观
const confirmWatch = async () => {
  watching.value = true
  watchError.value = ''
  
  try {
    await socketService.connect(userStore.token!)
    const data: any = await socketService.watchRoom(
      selectedRoom.value.id,
      selectedRoom.value.hasPassword ? watchPassword.value : undefined,
      selectedWatchSeat.value ?? undefined
    )
    
    showWatchModal.value = false
    userStore.setRoomId(selectedRoom.value.id)
    router.push(`/game/${selectedRoom.value.id}?watch=true&targetSeat=${selectedWatchSeat.value}`)
  } catch (err: any) {
    watchError.value = err.message || '进入观战失败'
  } finally {
    watching.value = false
  }
}

let refreshInterval: number

onMounted(async () => {
  // 刷新用户信息（游戏结束后返回大厅时需要更新积分和胜率）
  await userStore.fetchUserInfo()
  fetchRooms()
  // 每5秒刷新房间列表
  refreshInterval = window.setInterval(fetchRooms, 5000)
})

onUnmounted(() => {
  if (refreshInterval) {
    clearInterval(refreshInterval)
  }
})
</script>

<template>
  <div class="min-h-screen p-4">
    <!-- 顶部栏 -->
    <div class="flex justify-between items-center mb-6">
      <button @click="leaveRoom" class="text-white/70 hover:text-white">
        <ArrowLeft class="w-6 h-6" />
      </button>
      <div class="text-center">
        <h1 class="text-xl font-bold text-gold">房间 {{ roomId }}</h1>
        <p class="text-sm text-white/60">{{ roomInfo?.status === 'waiting' ? '等待中' : '游戏中' }}</p>
        <!-- 游戏模式标签 -->
        <div class="flex justify-center gap-2 mt-1">
          <span 
            v-if="roomInfo?.gameMode === 'bloodBattle'"
            class="text-xs px-2 py-0.5 rounded bg-red-500/30 text-red-400"
          >
            血战到底
          </span>
          <span 
            v-if="roomInfo?.gameMode === 'solo'"
            class="text-xs px-2 py-0.5 rounded bg-green-500/30 text-green-400"
          >
            单打独斗
          </span>
          <span 
            v-if="roomInfo?.gameMode === 'normal'"
            class="text-xs px-2 py-0.5 rounded bg-gold/30 text-gold"
          >
            普通模式
          </span>
          <!-- 累计分数显示（血战到底模式） -->
          <span 
            v-if="roomInfo?.gameMode === 'bloodBattle' && roomInfo?.totalScores"
            class="text-xs px-2 py-0.5 rounded bg-white/10 text-white/70"
          >
            第{{ roomInfo?.currentRound || 1 }}局
          </span>
          <!-- 单打独斗模式显示 -->
          <span 
            v-if="roomInfo?.gameMode === 'solo' && roomInfo?.playerTotalScores"
            class="text-xs px-2 py-0.5 rounded bg-white/10 text-white/70"
          >
            第{{ roomInfo?.currentRound || 1 }}局
          </span>
          <!-- 围观人数 -->
          <span 
            v-if="roomInfo?.spectatorCount > 0"
            class="text-xs px-2 py-0.5 rounded bg-purple-500/30 text-purple-400 flex items-center gap-1"
          >
            <Eye class="w-3 h-3" />
            {{ roomInfo?.spectatorCount }}
          </span>
        </div>
      </div>
      <div class="w-6"></div>
    </div>

    <!-- 座位区域 -->
    <div class="relative w-full max-w-md mx-auto aspect-square mb-6">
      <!-- 桌子 -->
      <div class="absolute inset-8 rounded-full bg-table-dark border-4 border-gold/30"></div>
      
      <!-- 4个座位 -->
      <div
        v-for="seat in 4"
        :key="seat"
        :class="getSeatPosition(seat - 1)"
        class="absolute w-20 h-20"
      >
        <div
          :class="[
            'w-full h-full rounded-full flex flex-col items-center justify-center border-2 transition-all',
            getSeatClass(seat - 1)
          ]"
        >
          <template v-if="getPlayer(seat - 1)">
            <div class="text-3xl">
              {{ getPlayer(seat - 1)?.isAI ? getPlayer(seat - 1)?.emoji : '👤' }}
            </div>
            <p class="text-xs text-center px-1 truncate w-full">
              {{ getPlayer(seat - 1)?.nickname }}
            </p>
            <p v-if="getPlayer(seat - 1)?.isAI" class="text-[10px] text-white/60">
              {{ getPlayer(seat - 1)?.aiLevel === 'novice' ? '新手' : 
                 getPlayer(seat - 1)?.aiLevel === 'expert' ? '高手' : '普通' }}
            </p>
          </template>
          <template v-else>
            <button
              v-if="isHost && roomInfo?.status === 'waiting'"
              @click="openAISelector(seat - 1)"
              class="text-white/50 hover:text-gold transition-colors"
            >
              <Plus class="w-8 h-8" />
            </button>
            <p v-else class="text-white/30 text-xs">空位</p>
          </template>
        </div>

        <!-- 移除AI按钮 -->
        <button
          v-if="isHost && getPlayer(seat - 1)?.isAI && roomInfo?.status === 'waiting'"
          @click="removeAI(seat - 1)"
          class="absolute -top-2 -right-2 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center text-white text-xs hover:bg-red-600"
        >
          <X class="w-4 h-4" />
        </button>

        <!-- 队伍标识（非单打独斗模式显示） -->
        <div
          v-if="roomInfo?.gameMode !== 'solo'"
          :class="[
            'absolute -bottom-1 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold',
            (seat - 1) % 2 === 0 ? 'bg-blue-500 text-white' : 'bg-red-500 text-white'
          ]"
        >
          {{ (seat - 1) % 2 === 0 ? 'A' : 'B' }}
        </div>
      </div>

      <!-- 中间信息 -->
      <div class="absolute inset-0 flex items-center justify-center">
        <div class="text-center">
          <p class="text-white/60 text-sm">{{ playersCount }}/4 人</p>
        </div>
      </div>
    </div>

    <!-- 累计分数显示（血战到底模式） -->
    <div 
      v-if="roomInfo?.gameMode === 'bloodBattle' && roomInfo?.totalScores"
      class="glass p-4 max-w-md mx-auto mb-4"
    >
      <div class="flex justify-between items-center">
        <div class="text-center flex-1">
          <p class="text-blue-400 font-bold text-lg">
            {{ roomInfo.totalScores[0] > 0 ? '+' : '' }}{{ roomInfo.totalScores[0] }}
          </p>
          <p class="text-xs text-white/60">A队</p>
        </div>
        <div class="text-center px-4">
          <p class="text-gold text-sm">累计</p>
          <p class="text-xs text-white/40">{{ roomInfo?.currentRound || 1 }}局</p>
        </div>
        <div class="text-center flex-1">
          <p class="text-red-400 font-bold text-lg">
            {{ roomInfo.totalScores[1] > 0 ? '+' : '' }}{{ roomInfo.totalScores[1] }}
          </p>
          <p class="text-xs text-white/60">B队</p>
        </div>
      </div>
      <p class="text-xs text-white/40 text-center mt-2">
        目标: +1000 或对手 -1000
      </p>
    </div>

    <!-- 累计分数显示（单打独斗模式） -->
    <div 
      v-if="roomInfo?.gameMode === 'solo' && roomInfo?.playerTotalScores"
      class="glass p-4 max-w-md mx-auto mb-4"
    >
      <div class="flex justify-between items-center mb-2">
        <div class="text-center flex-1">
          <p class="text-xs text-white/60">{{ roomInfo.players?.[0]?.nickname?.[0] || '0' }}号</p>
          <p class="font-bold" :class="roomInfo.playerTotalScores[0] >= 0 ? 'text-green-400' : 'text-red-400'">
            {{ roomInfo.playerTotalScores[0] > 0 ? '+' : '' }}{{ roomInfo.playerTotalScores[0] }}
          </p>
        </div>
        <div class="text-center px-4">
          <p class="text-gold text-sm">单打</p>
          <p class="text-xs text-white/40">第{{ roomInfo?.currentRound || 1 }}局</p>
        </div>
        <div class="text-center flex-1">
          <p class="text-xs text-white/60">{{ roomInfo.players?.[2]?.nickname?.[0] || '2' }}号</p>
          <p class="font-bold" :class="roomInfo.playerTotalScores[2] >= 0 ? 'text-green-400' : 'text-red-400'">
            {{ roomInfo.playerTotalScores[2] > 0 ? '+' : '' }}{{ roomInfo.playerTotalScores[2] }}
          </p>
        </div>
      </div>
      <div class="flex justify-between items-center text-xs">
        <div class="flex-1 text-center">
          <p class="text-xs text-white/60">{{ roomInfo.players?.[1]?.nickname?.[0] || '1' }}号</p>
          <p :class="roomInfo.playerTotalScores[1] >= 0 ? 'text-green-400' : 'text-red-400'">
            {{ roomInfo.playerTotalScores[1] > 0 ? '+' : '' }}{{ roomInfo.playerTotalScores[1] }}
          </p>
        </div>
        <div class="flex-1 text-center">
          <p class="text-xs text-white/60">{{ roomInfo.players?.[3]?.nickname?.[0] || '3' }}号</p>
          <p :class="roomInfo.playerTotalScores[3] >= 0 ? 'text-green-400' : 'text-red-400'">
            {{ roomInfo.playerTotalScores[3] > 0 ? '+' : '' }}{{ roomInfo.playerTotalScores[3] }}
          </p>
        </div>
      </div>
    </div>

    <!-- 操作按钮 -->
    <div class="space-y-3 max-w-md mx-auto">
      <button
        v-if="isHost && roomInfo?.status === 'waiting' && playersCount === 4"
        @click="startGame"
        :disabled="starting"
        class="w-full btn-gold disabled:opacity-50"
      >
        {{ starting ? '启动中...' : '开始游戏' }}
      </button>

      <button
        v-if="isHost && roomInfo?.status === 'waiting' && playersCount < 4"
        @click="openAISelector()"
        :disabled="addingAI"
        class="w-full glass py-3 text-white hover:bg-white/20 disabled:opacity-50"
      >
        {{ addingAI ? '添加中...' : '添加AI玩家' }}
      </button>

      <div v-if="error" class="text-red-400 text-sm text-center">
        {{ error }}
      </div>
    </div>

    <!-- AI角色选择弹窗 -->
    <div v-if="showAISelector" class="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <div class="glass w-full max-w-sm p-6">
        <h3 class="text-xl font-bold text-gold text-center mb-4">选择AI角色</h3>
        
        <div class="grid grid-cols-3 gap-3 mb-6">
          <button
            v-for="char in availableCharacters"
            :key="char.key"
            @click="selectCharacter(char.key)"
            class="flex flex-col items-center p-3 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          >
            <span class="text-3xl mb-1">{{ char.emoji }}</span>
            <span class="text-sm text-white">{{ char.name }}</span>
            <span class="text-[10px] text-white/50">{{ char.description }}</span>
          </button>
        </div>
        
        <div class="flex gap-3 mb-4">
          <select v-model="aiLevel" class="flex-1 bg-white/20 text-white rounded px-3 py-2">
            <option value="novice">新手难度</option>
            <option value="normal">普通难度</option>
            <option value="expert">高手难度</option>
          </select>
        </div>
        
        <div class="flex gap-3">
          <button
            @click="showAISelector = false"
            class="flex-1 py-2 rounded-lg border border-white/20 text-white hover:bg-white/10"
          >
            取消
          </button>
          <button
            @click="confirmAddAI"
            :disabled="!selectedCharacter"
            class="flex-1 btn-gold disabled:opacity-50"
          >
            添加
          </button>
        </div>
      </div>
    </div>

    <!-- 队伍分配（非单打独斗模式显示） -->
    <div v-if="roomInfo?.gameMode !== 'solo'" class="mt-6 glass p-4 max-w-md mx-auto">
      <h3 class="font-bold text-gold mb-3 text-center">队伍分配</h3>
      <div class="grid grid-cols-2 gap-4">
        <div class="bg-blue-500/20 rounded-lg p-3 text-center">
          <div class="text-blue-400 font-bold mb-2">A队</div>
          <div class="flex flex-col gap-1 text-sm">
            <span class="text-white/90">
              {{ getPlayer(0)?.nickname || '空位' }}
              <span v-if="getPlayer(0)?.isAI" class="text-blue-300 text-xs">({{ getPlayer(0)?.emoji }})</span>
            </span>
            <span class="text-white/40">+</span>
            <span class="text-white/90">
              {{ getPlayer(2)?.nickname || '空位' }}
              <span v-if="getPlayer(2)?.isAI" class="text-blue-300 text-xs">({{ getPlayer(2)?.emoji }})</span>
            </span>
          </div>
        </div>
        <div class="bg-red-500/20 rounded-lg p-3 text-center">
          <div class="text-red-400 font-bold mb-2">B队</div>
          <div class="flex flex-col gap-1 text-sm">
            <span class="text-white/90">
              {{ getPlayer(1)?.nickname || '空位' }}
              <span v-if="getPlayer(1)?.isAI" class="text-red-300 text-xs">({{ getPlayer(1)?.emoji }})</span>
            </span>
            <span class="text-white/40">+</span>
            <span class="text-white/90">
              {{ getPlayer(3)?.nickname || '空位' }}
              <span v-if="getPlayer(3)?.isAI" class="text-red-300 text-xs">({{ getPlayer(3)?.emoji }})</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'
import { useGameStore } from '../stores/game'
import { socketService } from '../socket'
import { ArrowLeft, Plus, X, Eye, Mic, MicOff } from 'lucide-vue-next'
import axios from 'axios'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const gameStore = useGameStore()

const roomId = route.params.id as string
const roomInfo = ref<any>(null)
const loading = ref(true)
const error = ref('')
const starting = ref(false)
const addingAI = ref(false)

// AI角色选择
const showAISelector = ref(false)
const selectedCharacter = ref<string | null>(null)
const aiLevel = ref('normal')
const targetSeat = ref<number | null>(null)

// 可用的AI角色列表（排除已在房间中的）
const availableCharacters = computed(() => {
  const usedCharacters = new Set<string>()
  if (roomInfo.value?.players) {
    for (const player of roomInfo.value.players) {
      if (player?.isAI && player.character) {
        usedCharacters.add(player.character)
      }
    }
  }
  
  return AI_CHARACTERS.filter(c => !usedCharacters.has(c.key))
})

// AI角色配置（与后端保持一致）
const AI_CHARACTERS = [
  { key: 'ZHEBIE', name: '哲别', emoji: '🏹', description: '神射手' },
  { key: 'GUOJING', name: '郭靖', emoji: '🗡️', description: '大侠' },
  { key: 'TUOLEI', name: '托雷', emoji: '👑', description: '蒙古王子' },
  { key: 'HUAZHENG', name: '华筝', emoji: '🎀', description: '草原公主' },
  { key: 'YANGKANG', name: '杨康', emoji: '🌀', description: '机智多谋' }
]

// 语音相关
const isInVoice = ref(false)
const isMuted = ref(false)
const voiceParticipants = ref<any[]>([])
const peerConnections = ref<Map<string, RTCPeerConnection>>(new Map())
const localStream = ref<MediaStream | null>(null)

// 检测是否为移动端
const isMobile = computed(() => {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
})

const isHost = computed(() => {
  return roomInfo.value?.hostId === userStore.user?.id
})

const playersCount = computed(() => {
  return roomInfo.value?.players?.filter((p: any) => p !== null).length || 0
})

const getPlayer = (seat: number) => {
  return roomInfo.value?.players?.[seat] || null
}

const getSeatPosition = (seat: number) => {
  const positions = [
    'bottom-0 left-1/2 -translate-x-1/2',  // 下方（自己）
    'left-0 top-1/2 -translate-y-1/2',     // 左方
    'top-0 left-1/2 -translate-x-1/2',     // 上方
    'right-0 top-1/2 -translate-y-1/2'     // 右方
  ]
  return positions[seat]
}

const getSeatClass = (seat: number) => {
  const player = getPlayer(seat)
  if (!player) return 'bg-white/5 border-white/20'
  if (player.isAI) return 'bg-purple-500/30 border-purple-400'
  if (player.id === userStore.user?.id) return 'bg-gold/30 border-gold'
  return 'bg-blue-500/30 border-blue-400'
}

const fetchRoomInfo = async () => {
  try {
    const response = await axios.get(`/api/rooms/${roomId}`)
    if (response.data.success) {
      roomInfo.value = response.data.data.room
      gameStore.setRoom(response.data.data.room)
      
      // 如果游戏已开始，跳转到游戏页面
      if (roomInfo.value.status === 'playing') {
        router.push(`/game/${roomId}`)
      }
      // 如果游戏已结束，等待房主开始新游戏
    }
  } catch (err: any) {
    error.value = '获取房间信息失败'
    console.error(err)
  } finally {
    loading.value = false
  }
}

const openAISelector = (seat?: number) => {
  targetSeat.value = seat ?? null
  selectedCharacter.value = null
  aiLevel.value = 'normal'
  showAISelector.value = true
}

const selectCharacter = (character: string) => {
  selectedCharacter.value = character
}

const confirmAddAI = async () => {
  if (!selectedCharacter.value) return
  
  addingAI.value = true
  error.value = ''
  showAISelector.value = false
  
  try {
    await socketService.addAI(roomId, aiLevel.value, selectedCharacter.value)
    await fetchRoomInfo()
  } catch (err: any) {
    error.value = err.message || '添加AI失败'
  } finally {
    addingAI.value = false
    selectedCharacter.value = null
  }
}

const removeAI = async (seat: number) => {
  try {
    await socketService.removeAI(roomId, seat)
    await fetchRoomInfo()
  } catch (err: any) {
    error.value = err.message || '移除AI失败'
  }
}

const startGame = async () => {
  starting.value = true
  error.value = ''
  
  try {
    await socketService.startGame(roomId)
    router.push(`/game/${roomId}`)
  } catch (err: any) {
    error.value = err.message || '启动游戏失败'
  } finally {
    starting.value = false
  }
}

const leaveRoom = async () => {
  // 退出语音
  if (isInVoice.value) {
    leaveVoiceRoom()
  }
  try {
    await socketService.leaveRoom(roomId)
    userStore.setRoomId(null)
    router.push('/lobby')
  } catch (err) {
    console.error('离开房间失败:', err)
    router.push('/lobby')
  }
}

// ===== 语音功能 =====

// 获取本地麦克风
const getLocalStream = async () => {
  try {
    localStream.value = await navigator.mediaDevices.getUserMedia({ audio: true })
    return localStream.value
  } catch (err: any) {
    console.error('[Voice] 获取麦克风失败:', err)
    
    // 针对不同浏览器给出友好提示
    const isWechat = /MicroMessenger/i.test(navigator.userAgent)
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    
    if (isWechat) {
      alert('微信浏览器暂不支持语音功能，请点击右上角「...」选择在浏览器中打开')
    } else if (isMobile) {
      alert('手机浏览器无法获取麦克风权限\n\n解决方法：\n1. 允许浏览器使用麦克风\n2. 或使用电脑端浏览器体验完整功能')
    } else {
      alert('无法获取麦克风权限，请检查浏览器设置并允许麦克风访问')
    }
    return null
  }
}

// 创建PeerConnection
const createPeerConnection = (targetSocketId: string): RTCPeerConnection => {
  const pc = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  })

  if (localStream.value) {
    localStream.value.getTracks().forEach(track => {
      pc.addTrack(track, localStream.value!)
    })
  }

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socketService.voiceSendIceCandidate(roomId, targetSocketId, event.candidate)
    }
  }

  pc.ontrack = (event) => {
    console.log('[Voice] 收到远程音轨 from', targetSocketId)
    const audio = new Audio()
    audio.srcObject = event.streams[0]
    audio.autoplay = true
  }

  peerConnections.value.set(targetSocketId, pc)
  return pc
}

// 加入语音
const joinVoice = async () => {
  try {
    const stream = await getLocalStream()
    if (!stream) return

    const data = await socketService.voiceJoin(roomId)
    isInVoice.value = true
    voiceParticipants.value = data.participants || []

    for (const participant of voiceParticipants.value) {
      if (participant.socketId) {
        await createAndSendOffer(participant.socketId)
      }
    }

    socketService.onVoiceUserJoined((data: any) => {
      voiceParticipants.value = data.participants || []
    })

    socketService.onVoiceUserLeft((data: any) => {
      voiceParticipants.value = voiceParticipants.value.filter(p => p.userId !== data.userId)
      const pc = peerConnections.value.get(data.userId)
      if (pc) {
        pc.close()
        peerConnections.value.delete(data.userId)
      }
    })

    socketService.onVoiceOffer(handleIncomingOffer)
    socketService.onVoiceAnswer(handleIncomingAnswer)
    socketService.onVoiceIceCandidate(handleIncomingIceCandidate)

  } catch (err) {
    console.error('[Voice] 加入语音失败:', err)
    alert('加入语音失败')
  }
}

const createAndSendOffer = async (targetSocketId: string) => {
  const pc = createPeerConnection(targetSocketId)
  try {
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    socketService.voiceSendOffer(roomId, targetSocketId, offer)
  } catch (err) {
    console.error('[Voice] 创建offer失败:', err)
  }
}

const handleIncomingOffer = async (data: any) => {
  console.log('[Voice] 收到offer from', data.fromUsername)
  const pc = createPeerConnection(data.fromSocketId)
  try {
    await pc.setRemoteDescription(new RTCSessionDescription(data.offer))
    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)
    socketService.voiceSendAnswer(roomId, data.fromSocketId, answer)
  } catch (err) {
    console.error('[Voice] 处理offer失败:', err)
  }
}

const handleIncomingAnswer = async (data: any) => {
  console.log('[Voice] 收到answer from', data.fromUsername)
  const pc = peerConnections.value.get(data.fromSocketId)
  if (pc) {
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer))
    } catch (err) {
      console.error('[Voice] 处理answer失败:', err)
    }
  }
}

const handleIncomingIceCandidate = async (data: any) => {
  const pc = peerConnections.value.get(data.fromSocketId)
  if (pc) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate))
    } catch (err) {
      console.error('[Voice] 添加ICE候选失败:', err)
    }
  }
}

const toggleVoice = () => {
  if (localStream.value) {
    const audioTrack = localStream.value.getAudioTracks()[0]
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled
      isMuted.value = !audioTrack.enabled
      socketService.voiceSetMute(roomId, isMuted.value)
    }
  }
}

const leaveVoiceRoom = () => {
  peerConnections.value.forEach(pc => pc.close())
  peerConnections.value.clear()

  if (localStream.value) {
    localStream.value.getTracks().forEach(track => track.stop())
    localStream.value = null
  }

  socketService.voiceLeave(roomId)

  isInVoice.value = false
  isMuted.value = false
  voiceParticipants.value = []
}

// Socket事件监听
const setupSocketListeners = () => {
  // 监听座位变空事件
  socketService.onSeatEmpty((data: any) => {
    console.log('[Room.vue] 座位变空:', data)
    // 刷新房间信息以更新UI
    fetchRoomInfo()
  })
  
  // 监听玩家离开（断开连接）
  socketService.onPlayerLeave((data: any) => {
    console.log('[Room.vue] 玩家离开:', data)
    fetchRoomInfo()
  })
}

let refreshInterval: number
let hostHeartbeatInterval: number

// 房主心跳超时处理
const handleHostTimeout = (data: any) => {
  alert(data.message || '房主长时间未响应，房间即将解散')
  router.push('/lobby')
}

onMounted(async () => {
  await fetchRoomInfo()
  await socketService.connect(userStore.token!)
  
  // 只有非房主才需要重新加入房间（房主创建房间时已经加入）
  if (!isHost.value) {
    if (roomInfo.value?.hasPassword) {
      const password = prompt('请输入房间密码：')
      if (password === null) {
        router.push('/lobby')
        return
      }
      try {
        await socketService.joinRoom(roomId, password)
      } catch (err: any) {
        console.error('加入房间失败:', err)
        alert(err.message || '加入房间失败')
        router.push('/lobby')
        return
      }
    } else {
      try {
        await socketService.joinRoom(roomId)
      } catch (err: any) {
        if (!err.message?.includes('已在房间')) {
          console.error('加入房间失败:', err)
        }
      }
    }
  } else {
    console.log('房主已自动加入房间')
  }
  
  // 再次获取房间信息
  await fetchRoomInfo()
  
  // 如果是房主且有4人，自动开始游戏
  if (isHost.value && roomInfo.value?.status === 'waiting' && playersCount.value === 4) {
    console.log('自动开始游戏...')
    await startGame()
  }
  
  // 注册房主超时回调
  socketService.onHostTimeout(handleHostTimeout)
  
  // 如果是房主，启动心跳
  if (isHost.value) {
    // 立即发送一次心跳
    socketService.sendHostHeartbeat(roomId)
    // 从配置获取心跳间隔，默认30秒
    const config = await socketService.fetchConfig()
    const heartbeatInterval = config.room?.hostHeartbeat?.clientInterval || 30000
    console.log(`[Room] 房主心跳间隔: ${heartbeatInterval}ms`)
    // 定期发送心跳
    hostHeartbeatInterval = window.setInterval(() => {
      socketService.sendHostHeartbeat(roomId)
    }, heartbeatInterval)
  }
  
  setupSocketListeners()
  
  // 每3秒刷新房间信息
  refreshInterval = window.setInterval(fetchRoomInfo, 3000)
})

onUnmounted(() => {
  if (refreshInterval) {
    clearInterval(refreshInterval)
  }
  if (hostHeartbeatInterval) {
    clearInterval(hostHeartbeatInterval)
  }
  socketService.leaveRoom(roomId)
})
</script>

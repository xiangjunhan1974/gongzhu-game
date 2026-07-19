import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useUserStore } from './user'

export interface Card {
  suit: string
  rank: string
  symbol: string
  key: string
  name: string
  baseScore: number
  type: string
  color: string
}

export interface Player {
  seat: number
  id: string
  nickname: string
  team: number
  isAI?: boolean
  aiLevel?: string
  cardCount: number
}

export interface GameState {
  roomId: string
  state: string
  players: (Player | null)[]
  currentPlayer: number
  leadPlayer: number
  leadSuit: string | null
  roundNumber?: number
  currentRound: { player: number; card: Card }[]
  lastRoundCards?: { player: number; card: Card | null; skipped?: boolean }[]  // 轮次结算时显示
  exposedCards: {
    pig: { player: number | null; exposed: boolean }
    sheep: { player: number | null; exposed: boolean }
    transformer: { player: number | null; exposed: boolean }
    heart: { player: number | null; exposed: boolean }
  }
  forcedExpose: {
    type: string
    player: number
    playerName: string
  } | null
  // 扩展属性（部分游戏模式有）
  gameMode?: 'normal' | 'bloodBattle' | 'solo'
  totalScores?: { 0: number; 1: number }
  playerTotalScores?: Record<number, number>
  scorePreview?: {
    playerScores: Record<number, {
      currentScore: number
      estimatedChange: number
      pig?: boolean
      sheep?: boolean
      transformer?: boolean
      heartCards?: string[]
    }>
  }
  activatedSuits?: string[]
}

export const useGameStore = defineStore('game', () => {
  // State
  const currentRoom = ref<any>(null)
  const gameState = ref<GameState | null>(null)
  const myHand = ref<Card[]>([])
  const selectedCard = ref<Card | null>(null)
  const messages = ref<{ playerId: string; username: string; message: string; timestamp: number }[]>([])
  const gameResult = ref<any>(null)
  const gameStarted = ref(false)  // 是否已收到 game:start 事件

  // Getters
  const mySeat = computed(() => {
    if (!gameState.value) {
      console.log('[gameStore.mySeat] gameState is null')
      return -1
    }
    // 从 userStore 获取 userId
    const userStore = useUserStore()
    const userId = userStore.user?.id
    if (!userId) {
      console.log('[gameStore.mySeat] userId is null')
      return -1
    }
    
    const userIdStr = String(userId)
    console.log('[gameStore.mySeat] looking for userId:', userIdStr, 'type:', typeof userId)
    
    for (let i = 0; i < gameState.value.players.length; i++) {
      const player = gameState.value.players[i]
      if (player) {
        const playerIdStr = String(player.id)
        console.log(`[gameStore.mySeat] checking player ${i}: id=${playerIdStr}(${typeof player.id}) nickname=${player.nickname}`)
        if (playerIdStr === userIdStr) {
          console.log('[gameStore.mySeat] MATCH FOUND at seat:', i)
          return i
        }
      }
    }
    
    console.log('[gameStore.mySeat] no match found')
    return -1
  })

  const myTeam = computed(() => {
    if (!gameState.value) return -1
    const player = gameState.value.players[mySeat.value]
    return player?.team ?? -1
  })

  const isMyTurn = computed(() => {
    if (!gameState.value) return false
    const result = gameState.value.currentPlayer === mySeat.value
    console.log('[store.isMyTurn]', result, 'currentPlayer:', gameState.value.currentPlayer, 'mySeat:', mySeat.value, 'state:', gameState.value.state)
    return result
  })

  const canPlay = computed(() => {
    if (!gameState.value) return false
    return gameState.value.state === 'playing' && isMyTurn.value
  })

  const canExpose = computed(() => {
    if (!gameState.value) return false
    const result = gameState.value.state === 'bidding'
    console.log('[gameStore.canExpose]', result, 'state:', gameState.value.state)
    return result
  })

  // 检查某张牌是否可以打出（简化版，主要验证逻辑在服务端）
  const canPlayCard = (cardKey: string) => {
    if (!gameState.value || gameState.value.state !== 'playing') return false
    if (!isMyTurn.value) return false
    
    const card = myHand.value.find(c => c.key === cardKey)
    if (!card) return false
    
    return true
  }

  // Actions
  const setRoom = (room: any) => {
    currentRoom.value = room
  }

  const setGameState = (state: GameState) => {
    gameState.value = state
    // 收到游戏状态时设置标志（可能是 game:start 或 game:state:update）
    if (state && state.state) {
      gameStarted.value = true
    }
  }

  const setMyHand = (hand: Card[]) => {
    myHand.value = hand
  }

  const selectCard = (card: Card | null) => {
    selectedCard.value = card
  }

  const removeCardFromHand = (cardKey: string) => {
    myHand.value = myHand.value.filter(c => c.key !== cardKey)
  }

  const addMessage = (msg: { playerId: string; username: string; message: string; timestamp: number }) => {
    messages.value.push(msg)
    // 只保留最近100条
    if (messages.value.length > 100) {
      messages.value.shift()
    }
  }

  const setGameResult = (result: any) => {
    gameResult.value = result
  }

  const updateExposedCards = (exposedCards: any) => {
    if (gameState.value) {
      gameState.value.exposedCards = exposedCards
    }
  }

  const setForcedExpose = (data: any) => {
    if (gameState.value) {
      gameState.value.forcedExpose = data
    }
  }

  // 重置手牌（用于血战到底新一局开始）
  const resetHand = () => {
    myHand.value = []
    selectedCard.value = null
  }

  const reset = () => {
    currentRoom.value = null
    gameState.value = null
    myHand.value = []
    selectedCard.value = null
    messages.value = []
    gameResult.value = null
    gameStarted.value = false
  }

  return {
    currentRoom,
    gameState,
    myHand,
    selectedCard,
    messages,
    gameResult,
    gameStarted,
    mySeat,
    myTeam,
    isMyTurn,
    canPlay,
    canExpose,
    canPlayCard,
    setRoom,
    setGameState,
    setMyHand,
    selectCard,
    removeCardFromHand,
    addMessage,
    setGameResult,
    updateExposedCards,
    setForcedExpose,
    resetHand,
    reset
  }
})

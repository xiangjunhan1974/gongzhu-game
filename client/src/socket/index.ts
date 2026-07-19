import { io, Socket } from 'socket.io-client'
import { useGameStore } from '../stores/game'

// 使用相对路径通过 Vite 代理连接
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || ''

class SocketService {
  private socket: Socket | null = null
  private token: string | null = null

  connect(token: string) {
    this.token = token
    
    // 如果 socket 已存在且已连接，确保监听器已设置
    if (this.socket?.connected) {
      console.log('Socket already connected, ensuring listeners are set')
      this.setupListeners()  // 每次都重新设置监听器
      return Promise.resolve()
    }
    
    // 如果 socket 正在连接中，返回等待
    if (this.socket && !this.socket.connected) {
      console.log('Socket connecting...')
      return new Promise<void>((resolve, reject) => {
        this.socket?.once('connect', () => {
          this.setupListeners()
          resolve()
        })
        this.socket?.once('connect_error', reject)
      })
    }
    
    // 断开旧的 socket
    if (this.socket) {
      this.socket.disconnect()
    }
    
    // 使用空字符串或相对路径，通过 Vite 代理连接
    this.socket = io(SOCKET_URL || window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling']
    })
    
    console.log('Socket connecting to:', SOCKET_URL || window.location.origin)

    this.setupListeners()
    
    return new Promise<void>((resolve, reject) => {
      this.socket?.on('connect', () => {
        console.log('Socket connected')
        this.setupListeners()  // 连接成功后也设置监听器
        resolve()
      })
      
      this.socket?.on('connect_error', (err) => {
        console.error('Socket connection error:', err)
        reject(err)
      })
    })
  }

  disconnect() {
    this.socket?.disconnect()
    this.socket = null
  }
  
  // 检查 socket 是否已连接
  isConnected(): boolean {
    return this.socket?.connected ?? false
  }
  
  // 发送心跳
  sendHeartbeat(roomId: string) {
    this.socket?.emit('room:heartbeat', { roomId })
  }

  // 发送房主心跳
  sendHostHeartbeat(roomId: string) {
    this.socket?.emit('room:host:heartbeat', { roomId })
  }
  
  // 获取服务端配置
  async fetchConfig(): Promise<{ heartbeat: { timeout: number, clientInterval: number } }> {
    const response = await fetch('/api/config')
    const data = await response.json()
    return data.data
  }

  private setupListeners() {
    if (!this.socket) return

    const gameStore = useGameStore()

    // 游戏开始
    this.socket.on('game:start', (data) => {
      console.log('=== game:start received ===')
      console.log('[game:start] currentPlayer:', data.gameState?.currentPlayer)
      console.log('[game:start] players:', data.gameState?.players?.map((p: any, i: number) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '))
      
      // 验证 players 数据
      const expectedPlayers = ['zhebie', '哲别', '托雷', '杨康'];
      const actualPlayers = data.gameState?.players?.map((p: any) => p?.nickname) || [];
      const isCorrect = JSON.stringify(expectedPlayers) === JSON.stringify(actualPlayers);
      console.log('[game:start] data validation:', isCorrect ? 'PASS ✓' : 'FAIL ✗');
      if (!isCorrect) {
        console.error('[game:start] MISMATCH! Expected:', expectedPlayers, 'Actual:', actualPlayers);
      }
      
      gameStore.setGameState(data.gameState)
      if (data.message) {
        console.log(data.message)
      }
    })

    // 收到手牌
    this.socket.on('game:hand', (data) => {
      console.log('Received hand:', data)
      gameStore.setMyHand(data.hand)
      // 清空之前的手牌
      gameStore.resetHand?.()
    })

    // 游戏状态更新
    this.socket.on('game:state:update', (data) => {
      console.log('=== game:state:update ===')
      console.log('[game:state:update] currentPlayer:', data.gameState?.currentPlayer)
      console.log('[game:state:update] players:', data.gameState?.players?.map((p: any, i: number) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '))
      gameStore.setGameState(data.gameState)
    })

    // 玩家出牌
    this.socket.on('game:played', (data) => {
      gameStore.setGameState(data.gameState)
    })

    // 亮牌
    this.socket.on('game:exposed', (data) => {
      console.log('Card exposed:', data)
      // 触发游戏状态更新
      if (data.exposedCards) {
        gameStore.updateExposedCards(data.exposedCards)
      }
    })

    // 亮牌选择更新
    this.socket.on('game:expose-choice', (data) => {
      console.log('Expose choice updated:', data)
    })
    
    // 逼亮通知
    this.socket.on('game:forced-expose', (data) => {
      console.log('Forced expose:', data)
      gameStore.setForcedExpose(data)
    })

    // 游戏结束
    this.socket.on('game:end', (data) => {
      console.log('[game:end] received:', JSON.stringify(data))
      console.log('[game:end] scores:', JSON.stringify(data?.scores))
      console.log('[game:end] soloScores:', JSON.stringify(data?.soloScores))
      console.log('[game:end] gameMode:', data?.gameMode)
      console.log('[game:end] players:', JSON.stringify(data?.players?.map((p: any, i: number) => `${i}:${p?.nickname}`)))
      // 服务端发送的是扁平结构：{ ...result, gameMode, totalScores, ... }
      gameStore.setGameResult(data)
      // 通知是否计入排行榜（多人游戏才计入）
      if (!data.isMultiplayer) {
        console.log('本局游戏不计入排行榜（单人与AI对战）')
      }
    })

    // 聊天消息
    this.socket.on('chat:message', (data) => {
      gameStore.addMessage(data)
    })

    // 玩家加入
    this.socket.on('room:player:join', (data) => {
      console.log('Player joined:', data)
    })

    // 玩家离开
    this.socket.on('room:player:leave', (data) => {
      console.log('Player left:', data)
      if (this.onPlayerLeaveCallback) {
        this.onPlayerLeaveCallback(data)
      }
    })
    
    // 座位变空（玩家主动离开座位）
    this.socket.on('room:seat:empty', (data) => {
      console.log('Seat empty:', data)
      if (this.onSeatEmptyCallback) {
        this.onSeatEmptyCallback(data)
      }
    })

    // 房主超时（房间即将解散）
    this.socket.on('room:host:timeout', (data) => {
      console.log('Host timeout:', data)
      if (this.onHostTimeoutCallback) {
        this.onHostTimeoutCallback(data)
      }
    })

    // 围观者加入
    this.socket.on('room:spectator:join', (data) => {
      console.log('Spectator joined:', data)
    })

    // 围观者离开
    this.socket.on('room:spectator:leave', (data) => {
      console.log('Spectator left:', data)
    })

    // 被踢出观战（游戏结束时自动踢出）
    this.socket.on('room:spectator:kick', (data: any) => {
      console.log('Kicked from spectating:', data)
      // 触发回调（如果有）
      if (this.onSpectatorKickCallback) {
        this.onSpectatorKickCallback(data)
      }
    })

    // ===== 语音相关事件 =====
    
    // 用户加入语音
    this.socket.on('voice:user-joined', (data: any) => {
      console.log('[voice] User joined:', data)
      if (this.onVoiceUserJoinedCallback) {
        this.onVoiceUserJoinedCallback(data)
      }
    })

    // 用户离开语音
    this.socket.on('voice:user-left', (data: any) => {
      console.log('[voice] User left:', data)
      if (this.onVoiceUserLeftCallback) {
        this.onVoiceUserLeftCallback(data)
      }
    })

    // 静音状态变化
    this.socket.on('voice:mute-changed', (data: any) => {
      console.log('[voice] Mute changed:', data)
      if (this.onVoiceMuteChangedCallback) {
        this.onVoiceMuteChangedCallback(data)
      }
    })

    // WebRTC 信令
    this.socket.on('voice:offer', (data: any) => {
      console.log('[voice] Received offer from:', data.fromUsername)
      if (this.onVoiceOfferCallback) {
        this.onVoiceOfferCallback(data)
      }
    })

    this.socket.on('voice:answer', (data: any) => {
      console.log('[voice] Received answer from:', data.fromUsername)
      if (this.onVoiceAnswerCallback) {
        this.onVoiceAnswerCallback(data)
      }
    })

    this.socket.on('voice:ice-candidate', (data: any) => {
      console.log('[voice] Received ICE candidate from:', data.fromSocketId)
      if (this.onVoiceIceCandidateCallback) {
        this.onVoiceIceCandidateCallback(data)
      }
    })
  }

  // 围观者踢出回调
  private onSpectatorKickCallback: ((data: any) => void) | null = null
  onSpectatorKick(callback: (data: any) => void) {
    this.onSpectatorKickCallback = callback
  }
  
  // 座位变空回调
  private onSeatEmptyCallback: ((data: any) => void) | null = null
  onSeatEmpty(callback: (data: any) => void) {
    this.onSeatEmptyCallback = callback
  }
  
  // 玩家离开回调（断开连接）
  private onPlayerLeaveCallback: ((data: any) => void) | null = null
  onPlayerLeave(callback: (data: any) => void) {
    this.onPlayerLeaveCallback = callback
  }

  // 房主超时回调
  private onHostTimeoutCallback: ((data: any) => void) | null = null
  onHostTimeout(callback: (data: any) => void) {
    this.onHostTimeoutCallback = callback
  }

  // ===== 语音回调 =====
  private onVoiceUserJoinedCallback: ((data: any) => void) | null = null
  private onVoiceUserLeftCallback: ((data: any) => void) | null = null
  private onVoiceMuteChangedCallback: ((data: any) => void) | null = null
  private onVoiceOfferCallback: ((data: any) => void) | null = null
  private onVoiceAnswerCallback: ((data: any) => void) | null = null
  private onVoiceIceCandidateCallback: ((data: any) => void) | null = null

  onVoiceUserJoined(callback: (data: any) => void) { this.onVoiceUserJoinedCallback = callback }
  onVoiceUserLeft(callback: (data: any) => void) { this.onVoiceUserLeftCallback = callback }
  onVoiceMuteChanged(callback: (data: any) => void) { this.onVoiceMuteChangedCallback = callback }
  onVoiceOffer(callback: (data: any) => void) { this.onVoiceOfferCallback = callback }
  onVoiceAnswer(callback: (data: any) => void) { this.onVoiceAnswerCallback = callback }
  onVoiceIceCandidate(callback: (data: any) => void) { this.onVoiceIceCandidateCallback = callback }

  // 语音方法
  voiceJoin(roomId: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('voice:join', { roomId }, (response: any) => {
        if (response.success) {
          resolve(response.data)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  voiceLeave(roomId: string) {
    return new Promise((resolve) => {
      this.socket?.emit('voice:leave', { roomId }, (response: any) => {
        resolve(response)
      })
    })
  }

  voiceSetMute(roomId: string, muted: boolean) {
    this.socket?.emit('voice:mute', { roomId, muted })
  }

  voiceSendOffer(roomId: string, targetSocketId: string, offer: RTCSessionDescriptionInit) {
    this.socket?.emit('voice:offer', { roomId, targetSocketId, offer })
  }

  voiceSendAnswer(roomId: string, targetSocketId: string, answer: RTCSessionDescriptionInit) {
    this.socket?.emit('voice:answer', { roomId, targetSocketId, answer })
  }

  voiceSendIceCandidate(roomId: string, targetSocketId: string, candidate: RTCIceCandidate) {
    this.socket?.emit('voice:ice-candidate', { roomId, targetSocketId, candidate })
  }

  // 创建房间
  createRoom(password?: string, gameMode?: 'normal' | 'bloodBattle' | 'solo', allowSpectator?: boolean) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('room:create', { password, gameMode, allowSpectator }, (response: any) => {
        if (response.success) {
          resolve(response.data)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 加入房间
  joinRoom(roomId: string, password?: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('room:join', { roomId, password }, (response: any) => {
        if (response.success) {
          resolve(response.data)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 离开房间
  leaveRoom(roomId: string) {
    return new Promise((resolve) => {
      this.socket?.emit('room:leave', { roomId }, (response: any) => {
        resolve(response)
      })
    })
  }
  
  // 离开座位（游戏中退出）
  leaveSeat(roomId: string) {
    return new Promise((resolve, reject) => {
      if (!this.socket?.connected) {
        console.error('[leaveSeat] socket not connected')
        return reject(new Error('Socket未连接'))
      }
      
      console.log('[leaveSeat] emitting room:leave-seat, roomId:', roomId)
      
      this.socket.emit('room:leave-seat', { roomId }, (response: any) => {
        console.log('[leaveSeat] response received:', response)
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message))
        }
      })
      
      // 超时处理（5秒）
      setTimeout(() => {
        console.log('[leaveSeat] timeout, assuming success')
        resolve({ success: true })  // 超时也认为成功，让用户可以退出
      }, 5000)
    })
  }

  // 围观房间
  watchRoom(roomId: string, password?: string, targetSeat?: number) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('room:watch', { roomId, password, targetSeat }, (response: any) => {
        if (response.success) {
          resolve(response.data)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 退出围观
  leaveWatch(roomId: string) {
    return new Promise((resolve) => {
      this.socket?.emit('room:leave-watch', { roomId }, (response: any) => {
        resolve(response)
      })
    })
  }

  // 添加AI
  addAI(roomId: string, level: string = 'normal', character?: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('room:add-ai', { roomId, level, character }, (response: any) => {
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message || response.reason || '添加AI失败'))
        }
      })
    })
  }

  // 移除AI
  removeAI(roomId: string, seat: number) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('room:remove-ai', { roomId, seat }, (response: any) => {
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 开始游戏
  startGame(roomId: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('room:start', { roomId }, (response: any) => {
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 出牌
  playCard(roomId: string, card: any) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('game:play', { roomId, card }, (response: any) => {
        if (response.valid) {
          resolve(response)
        } else {
          reject(new Error(response.reason))
        }
      })
    })
  }

  // 亮牌（选择/切换）
  exposeCard(roomId: string, cardType: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('game:expose', { roomId, cardType }, (response: any) => {
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 确认亮牌选择
  confirmExpose(roomId: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('game:confirm-expose', { roomId }, (response: any) => {
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 跳过亮牌
  skipExpose(roomId: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('game:skip-expose', { roomId }, (response: any) => {
        if (response.success) {
          resolve(response)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }

  // 发送消息
  sendMessage(roomId: string, message: string) {
    this.socket?.emit('chat:message', { roomId, message })
  }

  // 获取游戏状态
  getGameState(roomId: string) {
    return new Promise((resolve, reject) => {
      this.socket?.emit('game:state', { roomId }, (response: any) => {
        if (response.success) {
          resolve(response.data)
        } else {
          reject(new Error(response.message))
        }
      })
    })
  }
}

export const socketService = new SocketService()

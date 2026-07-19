const { GameEngine, GAME_STATES } = require('./GameEngine');
const { AIPlayer, AI_LEVELS, AI_CHARACTERS } = require('./AIPlayer');
const { v4: uuidv4 } = require('uuid');
const db = require('../models/db');
const config = require('../config/gameConfig');

// 房间管理器单例
class RoomManager {
  constructor() {
    this.rooms = new Map();  // roomId -> GameRoom
  }

  // 创建房间
  createRoom(hostPlayer, options = {}) {
    const roomId = this.generateRoomId();
    const room = new GameRoom(roomId, hostPlayer, options);
    this.rooms.set(roomId, room);
    return room;
  }

  // 获取房间
  getRoom(roomId) {
    return this.rooms.get(roomId);
  }

  // 移除房间
  removeRoom(roomId) {
    this.rooms.delete(roomId);
  }

  // 生成房间ID（6位数字）
  generateRoomId() {
    let roomId;
    do {
      roomId = Math.floor(100000 + Math.random() * 900000).toString();
    } while (this.rooms.has(roomId));
    return roomId;
  }

  // 获取所有房间列表
  getRoomList() {
    const list = [];
    for (const [id, room] of this.rooms) {
      // 对于已结束且只有AI的房间，自动重置为等待中状态
      if (room.status === 'ended') {
        const hasHumanPlayer = room.seats.some(p => p && !p.isAI);
        if (!hasHumanPlayer) {
          room.resetForNewGame();
        }
      }
      
      list.push({
        id: id,
        status: room.getStatus(),
        playerCount: room.getPlayerCount(),
        hasPassword: !!room.password,
        hostId: room.hostId,
        gameMode: room.gameMode,
        allowSpectator: room.allowSpectator,
        spectatorCount: room.getSpectatorCount(),
        players: room.seats.map((p, i) => p ? {
          seat: i,
          id: p.id,
          nickname: p.nickname,
          isAI: p.isAI || false
        } : null)
      });
    }
    return list;
  }
}

// 游戏模式
const GAME_MODES = {
  NORMAL: 'normal',           // 普通模式：一局结束
  BLOOD_BATTLE: 'bloodBattle', // 血战到底：打到1000分或-1000分
  SOLO: 'solo'                // 单打独斗：各自为战，不保存积分
};

// 血战到底模式获胜条件
const BLOOD_BATTLE_WIN_SCORE = 1000;
const BLOOD_BATTLE_LOSE_SCORE = -1000;

// 游戏房间
class GameRoom {
  constructor(id, hostPlayer, options = {}) {
    this.id = id;
    this.hostId = hostPlayer.id;
    this.password = options.password || null;
    this.maxPlayers = 4;
    this.players = new Map();  // playerId -> player
    this.seats = [null, null, null, null];  // 4个座位
    this.gameEngine = new GameEngine(id);
    this.createdAt = Date.now();
    this.status = 'waiting';  // waiting, playing, ended
    this.aiCount = 0;
    this.exposeCheckInterval = null;  // 防止重复创建检查interval
    this.biddingFinished = false;     // 防止重复调用 finishBidding
    this.exposeSkipped = null;        // 已跳过亮牌的玩家
    this.playerExposeChoices = {};     // 玩家选择的亮牌类型 { seatId: ['pig', 'heart', ...] }
    
    // 游戏模式
    this.gameMode = options.gameMode || GAME_MODES.NORMAL;
    // 累计分数（用于血战到底模式：队伍分数；单打独斗模式：每个玩家单独的分数）
    this.totalScores = { 0: 0, 1: 0 };
    this.playerTotalScores = { 0: 0, 1: 0, 2: 0, 3: 0 }; // 单打独斗模式使用
    // 当前局数
    this.currentRound = 1;
    
    // 围观功能
    this.spectators = new Map();  // spectatorId -> { id, nickname, socketId }
    this.maxSpectators = 50;
    this.allowSpectator = options.allowSpectator !== false;  // 默认允许围观
    
    // 座位离开标记：记录哪些座位的人类玩家已主动离开（离开座位但可能还在围观）
    // key: seat index, value: { playerId, nickname, leftAt }
    this.leftSeats = new Map();
    
    // 语音功能
    this.voiceEnabled = true;  // 房间是否启用语音
    this.voiceParticipants = new Map();  // userId -> { id, nickname, socketId, muted }
    
    // 房主心跳检测
    this.hostHeartbeatInterval = null;
    this.hostLastHeartbeat = Date.now();
    
    // 添加房主
    this.addPlayer(hostPlayer);
    
    // 启动房主心跳检测
    this.startHostHeartbeatCheck();
  }

  // 添加玩家
  addPlayer(player, seat = -1) {
    if (this.players.has(player.id)) {
      return { success: false, reason: '您已在房间中' };
    }

    const gameSeat = this.gameEngine.addPlayer(player, seat);
    if (gameSeat === -1) {
      return { success: false, reason: '房间已满' };
    }

    player.roomId = this.id;
    player.seat = gameSeat;
    this.players.set(player.id, player);
    this.seats[gameSeat] = player;

    return { success: true, seat: gameSeat };
  }

  // 移除玩家
  removePlayer(playerId) {
    const player = this.players.get(playerId);
    if (!player) return false;

    const seat = player.seat;
    this.gameEngine.removePlayer(seat);
    this.seats[seat] = null;
    this.players.delete(playerId);
    player.roomId = null;
    player.seat = -1;

    return true;
  }
  
  // 玩家主动离开座位（与断开连接不同，这是一种正常退出）
  // 会将座位标记为空，可被其他玩家加入
  leaveSeat(playerId) {
    const player = this.players.get(playerId);
    if (!player) return { success: false, reason: '玩家不在房间中' };
    
    const seat = player.seat;
    
    // 记录离开的座位信息
    this.leftSeats.set(seat, {
      playerId: player.id,
      nickname: player.nickname,
      leftAt: Date.now()
    });
    
    // 从座位上移除
    this.seats[seat] = null;
    this.players.delete(playerId);
    
    // 从gameEngine移除玩家（但保留游戏状态，用于继续）
    this.gameEngine.leaveSeat(seat);
    
    // 如果游戏正在进行中且轮到该玩家，自动跳过他的回合
    if (this.status === 'playing' && this.gameEngine.currentPlayer === seat) {
      console.log(`[leaveSeat] 轮到离开玩家 ${player.nickname}，自动跳过回合`);
      this.gameEngine.skipTurnForPlayer(seat);
      
      // 广播状态更新
      this.broadcastStateUpdate();
      
      // 如果游戏还在进行中，继续处理AI回合
      if (this.gameEngine.state !== GAME_STATES.GAME_END) {
        setTimeout(() => this.processAITurn(), 500);
      } else {
        this.endGame();
      }
    }
    
    console.log(`[leaveSeat] 玩家 ${player.nickname} 离开座位 ${seat}`);
    
    return { 
      success: true, 
      seat: seat,
      nickname: player.nickname
    };
  }
  
  // 检查玩家是否可以围观该房间
  // 如果玩家是当前房间的玩家（即使已离开座位），不能围观
  canWatchAsSpectator(playerId) {
    // 检查是否是当前玩家
    if (this.players.has(playerId)) {
      return { can: false, reason: '您已是房间内的玩家' };
    }
    return { can: true };
  }
  
  // 获取所有座位状态（包括已离开玩家的空位）
  getSeatsStatus() {
    return this.seats.map((player, seatIndex) => {
      // 如果座位为空，检查是否有标记的离开记录
      const leftInfo = this.leftSeats.get(seatIndex);
      return {
        seat: seatIndex,
        player: player ? {
          id: player.id,
          nickname: player.nickname,
          isAI: player.isAI || false
        } : null,
        leftBy: leftInfo ? leftInfo.nickname : null  // 标记是谁离开了这个座位
      };
    });
  }

  // 添加AI玩家
  addAI(level = AI_LEVELS.NOVICE, character = null) {
    if (this.getPlayerCount() >= 4) {
      return { success: false, reason: '房间已满' };
    }

    this.aiCount++;
    const aiId = `ai_${this.aiCount}_${Date.now()}`;
    
    // 随机选择角色（排除已在房间中的角色）
    if (!character) {
      const usedCharacters = new Set();
      for (const player of this.seats) {
        if (player && player.isAI) {
          usedCharacters.add(player.character);
        }
      }
      
      const availableCharacters = Object.keys(AI_CHARACTERS).filter(
        c => !usedCharacters.has(c)
      );
      
      if (availableCharacters.length === 0) {
        return { success: false, reason: '所有角色已使用' };
      }
      
      character = availableCharacters[Math.floor(Math.random() * availableCharacters.length)];
    } else {
      // 检查指定角色是否已被使用
      const usedCharacters = new Set();
      for (const player of this.seats) {
        if (player && player.isAI) {
          usedCharacters.add(player.character);
        }
      }
      if (usedCharacters.has(character)) {
        return { success: false, reason: '该角色已在房间中' };
      }
    }

    const aiPlayer = new AIPlayer(aiId, character, level);
    
    const result = this.addPlayer(aiPlayer);
    if (result.success) {
      aiPlayer.setSeat(result.seat);
      return { success: true, ai: aiPlayer, seat: result.seat, character };
    }

    return result;
  }

  // 移除AI玩家
  removeAI(seat) {
    const player = this.seats[seat];
    if (player && player.isAI) {
      return this.removePlayer(player.id);
    }
    return false;
  }

  // 开始游戏
  startGame() {
    // 检查是否至少有一个真人玩家
    const hasHumanPlayer = this.seats.some(seat => seat && !seat.isAI);
    if (!hasHumanPlayer) {
      return { success: false, reason: '至少需要一个真人玩家才能开始游戏' };
    }

    // 自动填充AI
    while (this.getPlayerCount() < 4) {
      const result = this.addAI(AI_LEVELS.NORMAL);
      if (!result.success) break;
    }

    if (this.getPlayerCount() !== 4) {
      return { success: false, reason: '玩家数量不足' };
    }

    // 清理旧游戏状态
    this.gameEngine.resetGame();
    
    // 设置游戏模式
    this.gameEngine.setGameMode(this.gameMode);
    
    // 重置房间游戏相关状态
    this.status = 'waiting';
    this.biddingFinished = false;
    if (this.exposeCheckInterval) {
      clearInterval(this.exposeCheckInterval);
      this.exposeCheckInterval = null;
    }
    this.exposeSkipped = null;
    
    // 同步 gameEngine.players 和 room.seats 的引用，确保一致
    console.log('[resetGame] syncing seats before:')
    for (let i = 0; i < 4; i++) {
      if (this.seats[i]) {
        console.log(`  seat ${i}: ${this.seats[i].nickname} (id: ${this.seats[i].id})`)
        this.gameEngine.players[i] = this.seats[i];
        this.seats[i].seat = i;
        this.seats[i].team = i % 2;
        this.seats[i].hand = [];  // 清空旧手牌
      } else {
        this.gameEngine.players[i] = null;
        console.log(`  seat ${i}: empty`)
      }
    }
    console.log('[resetGame] gameEngine.players after sync:', this.gameEngine.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '))
    console.log('[resetGame] this.seats after sync:', this.seats.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '))

    const success = this.gameEngine.start();
    if (success) {
      this.status = 'playing';
      
      // AI亮牌决策
      setTimeout(() => this.processAIExpose(), 1000);
      
      return { success: true };
    }

    return { success: false, reason: '游戏启动失败' };
  }

  // 处理AI亮牌
  processAIExpose() {
    console.log('[processAIExpose] starting, currentPlayer:', this.gameEngine.currentPlayer);
    console.log('[processAIExpose] seats:', this.seats.map((p, i) => p ? `${i}:${p.nickname}(${p.isAI ? 'AI' : 'human'})` : `${i}:empty`).join(', '));
    
    for (let i = 0; i < 4; i++) {
      const player = this.seats[i];
      if (player && player.isAI) {
        console.log('[processAIExpose] processing AI at seat', i, ':', player.nickname);
        
        // AI决定亮哪些牌（返回数组）
        const exposeTypes = player.decideExposeMultiple ? player.decideExposeMultiple() : [];
        
        // 执行所有选择的亮牌
        for (const exposeType of exposeTypes) {
          this.gameEngine.exposeCard(i, exposeType);
        }
        
        // 检查逼亮条件
        const forcedInfo = this.gameEngine.getForcedExposeInfo();
        if (forcedInfo.forced && forcedInfo.forcedPlayer === i) {
          // AI被逼亮
          this.gameEngine.exposeCard(i, forcedInfo.forcedType);
        }
        
        // AI直接确认（跳过）
        this.playerSkipExpose(player.id);
      }
    }
    
    // 检查是否所有玩家都准备好了，等待真实玩家操作
    this.checkAllPlayersReady();
  }

  // 检查所有玩家是否都准备好（亮牌或跳过）
  checkAllPlayersReady() {
    // 如果已经在检查中，不再创建新的 interval
    if (this.exposeCheckInterval) {
      return;
    }
    
    // AI玩家已自动决定，只需等待人类玩家
    const humanPlayers = this.seats.filter(p => p && !p.isAI);
    
    // 如果有真实玩家，等待他们操作
    if (humanPlayers.length > 0) {
      // 每秒检查一次是否所有玩家都准备好了
      this.exposeCheckInterval = setInterval(() => {
        // 如果 bidding 已经结束，清理 interval
        if (this.biddingFinished) {
          clearInterval(this.exposeCheckInterval);
          this.exposeCheckInterval = null;
          return;
        }
        
        const allReady = this.seats.every(p => !p || p.isAI || (this.exposeSkipped && this.exposeSkipped.has(p.seat)));
        
        if (allReady) {
          clearInterval(this.exposeCheckInterval);
          this.exposeCheckInterval = null;
          this.finishBidding();
        }
      }, 1000);
    } else {
      // 没有真实玩家，立即开始
      this.finishBidding();
    }
  }

  // 结束亮牌阶段，开始出牌
  finishBidding() {
    // 防止重复调用
    if (this.biddingFinished) {
      console.log('=== finishBidding skipped (already finished) ===');
      return;
    }
    this.biddingFinished = true;
    
    // 清理 interval
    if (this.exposeCheckInterval) {
      clearInterval(this.exposeCheckInterval);
      this.exposeCheckInterval = null;
    }
    
    this.gameEngine.finishBidding();
    this.exposeSkipped = null; // 清空记录
    
    // 通知所有客户端游戏状态更新（先广播初始状态，确保显示正确）
    const { getIO } = require('../socket');
    const io = getIO();
    const gameState = this.gameEngine.getGameState();
    console.log('=== finishBidding ===');
    console.log('[finishBidding] currentPlayer:', gameState.currentPlayer, 'nickname:', gameState.players[gameState.currentPlayer]?.nickname);
    console.log('[finishBidding] players:', gameState.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
    console.log('[finishBidding] state:', gameState.state);
    console.log('[finishBidding] exposedCards:', JSON.stringify(gameState.exposedCards));
    
    if (io) {
      io.to(this.id).emit('game:state:update', { gameState });
      console.log('[finishBidding] emit game:state:update to room:', this.id);
    }
    
    // 开始AI回合（在广播之后，让客户端先显示正确的当前玩家）
    this.processAITurn();
  }

  // 处理AI回合
  processAITurn() {
    const currentPlayer = this.gameEngine.currentPlayer;
    const player = this.seats[currentPlayer];
    
    if (!player) {
      // 玩家已离开座位，自动跳过他的回合
      console.log(`[processAITurn] 座位 ${currentPlayer} 玩家已离开，自动跳过回合`);
      
      this.gameEngine.skipTurnForPlayer(currentPlayer);
      this.broadcastStateUpdate();
      
      // 检查游戏状态
      if (this.gameEngine.state === GAME_STATES.GAME_END) {
        this.endGame();
        return;
      }
      
      // 继续处理下一个玩家
      setTimeout(() => this.processAITurn(), 500);
      return;
    }
    
    if (!player.isAI) {
      // 人类玩家回合，发送通知让客户端显示
      console.log(`轮到玩家 ${player.nickname} (座位${currentPlayer})`);
      return;
    }
    
    console.log('[processAITurn] AI player:', player.nickname, 'seat:', currentPlayer, 'hand length:', player.hand?.length);
    
    // AI决策
    const gameState = this.gameEngine.getGameState();
    const card = player.decidePlay(gameState);
    
    console.log('[processAITurn] AI decided card:', card?.key || 'null');
    
    if (!card) {
      console.error('[processAITurn] AI returned null card, hand:', player.hand);
      return;
    }
    
    setTimeout(() => {
      console.log('[processAITurn] BEFORE playCard - currentPlayer:', this.gameEngine.currentPlayer, 'nickname:', player.nickname);
      
      // 先广播出牌前的状态（让客户端显示当前玩家的回合）
      this.broadcastStateUpdate();
      
      // 然后执行出牌
      console.log('[processAITurn] executing playCard for:', card.key);
      const result = this.gameEngine.playCard(currentPlayer, card);
      console.log('[processAITurn] playCard result:', result, 'currentPlayer now:', this.gameEngine.currentPlayer);
      
      if (result.valid) {
        // 更新AI记忆
        player.updateMemory(this.gameEngine.currentRound);
        
        // 出牌后再次广播状态（显示出牌后的状态）
        this.broadcastStateUpdate();
        
        // 检查是否需要继续AI回合
        if (this.gameEngine.state === GAME_STATES.PLAYING) {
          this.processAITurn();
        } else if (this.gameEngine.state === GAME_STATES.ROUND_END) {
          // 轮次结束，1.5秒后继续（让玩家看清最后出的牌）
          setTimeout(() => {
            this.broadcastStateUpdate();
            if (this.gameEngine.state === GAME_STATES.PLAYING) {
              this.processAITurn();
            }
          }, 1500);
        } else if (this.gameEngine.state === GAME_STATES.GAME_END) {
          this.endGame();
        }
      } else {
        console.error('[processAITurn] playCard failed:', result);
      }
    }, 1000);
  }

  // 玩家出牌
  playerPlayCard(playerId, card) {
    const player = this.players.get(playerId);
    console.log('[playerPlayCard] playerId:', playerId, 'player:', !!player, 'hand:', player?.hand?.length);
    if (!player) {
      return { valid: false, reason: '玩家不在房间中' };
    }

    if (!player.hand || player.hand.length === 0) {
      // 尝试从 gameEngine 获取手牌
      console.log('[playerPlayCard] player has no hand, trying to restore from gameEngine');
      const seat = player.seat;
      if (this.gameEngine.hands && this.gameEngine.hands[seat]) {
        player.hand = [...this.gameEngine.hands[seat]];
        console.log('[playerPlayCard] restored hand:', player.hand.length, 'cards');
      }
    }

    const result = this.gameEngine.playCard(player.seat, card);
    console.log('[playerPlayCard] result:', result);
    
    // 发送状态更新给客户端
    this.broadcastStateUpdate();
    
    if (result.valid) {
      // 更新所有AI的记忆
      for (let i = 0; i < 4; i++) {
        const p = this.seats[i];
        if (p && p.isAI) {
          p.updateMemory(this.gameEngine.currentRound);
        }
      }
      
      // 检查是否需要AI出牌
      if (this.gameEngine.state === GAME_STATES.PLAYING) {
        setTimeout(() => this.processAITurn(), 500);
      } else if (this.gameEngine.state === GAME_STATES.ROUND_END) {
        // 轮次结束，1.5秒后发送状态更新（让玩家看清最后出的牌）
        setTimeout(() => {
          this.broadcastStateUpdate();
          if (this.gameEngine.state === GAME_STATES.PLAYING) {
            this.processAITurn();
          }
        }, 1500);
      } else if (this.gameEngine.state === GAME_STATES.GAME_END) {
        // 游戏结束
        this.broadcastStateUpdate();
        this.endGame();
      }
    }

    return result;
  }
  
  // 广播游戏状态更新
  broadcastStateUpdate() {
    const { getIO } = require('../socket');
    const io = getIO();
    if (io) {
      const gameState = this.gameEngine.getGameState();
      console.log('[broadcastStateUpdate] BEFORE - currentPlayer:', gameState.currentPlayer, 'nickname:', gameState.players[gameState.currentPlayer]?.nickname);
      console.log('[broadcastStateUpdate] BEFORE - players:', gameState.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
      console.log('[broadcastStateUpdate] BEFORE - exposedCards:', JSON.stringify(gameState.exposedCards));
      io.to(this.id).emit('game:state:update', { gameState });
      console.log('[broadcastStateUpdate] AFTER - gameEngine.currentPlayer:', this.gameEngine.currentPlayer);
    }
  }

  // 玩家选择亮牌（仅记录选择，不立即执行）
  playerExposeCard(playerId, cardType) {
    const player = this.players.get(playerId);
    if (!player) {
      return { success: false, reason: '玩家不在房间中' };
    }

    // 初始化玩家的选择数组
    if (!this.playerExposeChoices[player.seat]) {
      this.playerExposeChoices[player.seat] = [];
    }
    
    // 添加或移除选择（切换）
    const choices = this.playerExposeChoices[player.seat];
    const index = choices.indexOf(cardType);
    if (index === -1) {
      choices.push(cardType);
    } else {
      choices.splice(index, 1);
    }
    
    return { success: true, choices: this.playerExposeChoices[player.seat] };
  }

  // 玩家确认亮牌选择
  playerConfirmExpose(playerId) {
    const player = this.players.get(playerId);
    if (!player) {
      return { success: false, reason: '玩家不在房间中' };
    }

    const choices = this.playerExposeChoices[player.seat] || [];
    console.log(`[playerConfirmExpose] player: ${player.nickname} (id: ${player.id}), seat: ${player.seat}, choices: ${JSON.stringify(choices)}`)
    
    // 执行所有选择的亮牌
    for (const cardType of choices) {
      console.log(`[playerConfirmExpose] calling exposeCard with seat=${player.seat}, cardType=${cardType}`)
      this.gameEngine.exposeCard(player.seat, cardType);
    }
    
    // 初始化
    if (!this.exposeSkipped) {
      this.exposeSkipped = new Set();
    }
    
    // 清除选择记录
    delete this.playerExposeChoices[player.seat];
    
    // 先检查逼亮条件（在被加入跳过列表之前）
    const forcedInfo = this.gameEngine.getForcedExposeInfo();
    let forcedExposeResult = null;
    
    console.log(`[playerConfirmExpose] player: ${player.nickname} confirmed expose, forcedInfo:`, forcedInfo);
    
    if (forcedInfo.forced) {
      console.log(`[playerConfirmExpose] FORCING expose! player: ${forcedInfo.forcedPlayerName}, card: ${forcedInfo.forcedType}`);
      // 找到被逼亮牌的玩家
      const forcedPlayer = this.seats[forcedInfo.forcedPlayer];
      if (forcedPlayer && !this.exposeSkipped.has(forcedInfo.forcedPlayer)) {
        // 强制执行逼亮
        const exposeResult = this.gameEngine.exposeCard(forcedInfo.forcedPlayer, forcedInfo.forcedType);
        console.log(`[playerConfirmExpose] exposeCard result for forced expose: ${exposeResult}`);
        
        // 如果是AI玩家，也标记为已决定
        if (forcedPlayer.isAI) {
          this.exposeSkipped.add(forcedInfo.forcedPlayer);
        }
        
        forcedExposeResult = {
          type: forcedInfo.forcedType,
          player: forcedInfo.forcedPlayer,
          playerName: forcedInfo.forcedPlayerName
        };
        
        // 逼亮后再次检查是否还有人需要亮牌
        const nextForcedInfo = this.gameEngine.getForcedExposeInfo();
        if (nextForcedInfo.forced && !this.exposeSkipped.has(nextForcedInfo.forcedPlayer)) {
          const nextForcedPlayer = this.seats[nextForcedInfo.forcedPlayer];
          if (nextForcedPlayer) {
            this.gameEngine.exposeCard(nextForcedInfo.forcedPlayer, nextForcedInfo.forcedType);
            if (nextForcedPlayer.isAI) {
              this.exposeSkipped.add(nextForcedInfo.forcedPlayer);
            }
          }
        }
      }
    }
    
    // 记录玩家已决定
    this.exposeSkipped.add(player.seat);
    
    // 检查是否所有玩家都准备好了
    const allReady = this.seats.every(p => !p || p.isAI || this.exposeSkipped.has(p.seat));
    if (allReady) {
      this.finishBidding();
    }
    
    return { 
      success: true,
      forcedExpose: forcedExposeResult
    };
  }

  // 玩家跳过亮牌
  playerSkipExpose(playerId) {
    const player = this.players.get(playerId);
    if (!player) {
      return { success: false, reason: '玩家不在房间中' };
    }

    // 初始化
    if (!this.exposeSkipped) {
      this.exposeSkipped = new Set();
    }
    
    // 清除该玩家的选择记录
    delete this.playerExposeChoices[player.seat];
    
    // 先检查逼亮条件（在被加入跳过列表之前）
    const forcedInfo = this.gameEngine.getForcedExposeInfo();
    let forcedExposeResult = null;
    
    if (forcedInfo.forced) {
      // 找到被逼亮牌的玩家
      const forcedPlayer = this.seats[forcedInfo.forcedPlayer];
      if (forcedPlayer && !this.exposeSkipped.has(forcedInfo.forcedPlayer)) {
        // 强制执行逼亮
        this.gameEngine.exposeCard(forcedInfo.forcedPlayer, forcedInfo.forcedType);
        
        // 如果是AI玩家，标记为已决定
        if (forcedPlayer.isAI) {
          this.exposeSkipped.add(forcedInfo.forcedPlayer);
        }
        
        forcedExposeResult = {
          type: forcedInfo.forcedType,
          player: forcedInfo.forcedPlayer,
          playerName: forcedInfo.forcedPlayerName
        };
        
        // 逼亮后再次检查是否还有人需要亮牌
        const nextForcedInfo = this.gameEngine.getForcedExposeInfo();
        if (nextForcedInfo.forced && !this.exposeSkipped.has(nextForcedInfo.forcedPlayer)) {
          const nextForcedPlayer = this.seats[nextForcedInfo.forcedPlayer];
          if (nextForcedPlayer) {
            this.gameEngine.exposeCard(nextForcedInfo.forcedPlayer, nextForcedInfo.forcedType);
            if (nextForcedPlayer.isAI) {
              this.exposeSkipped.add(nextForcedInfo.forcedPlayer);
            }
          }
        }
      }
    }
    
    // 记录玩家已决定跳过
    this.exposeSkipped.add(player.seat);

    // 检查是否所有玩家都准备好了
    const skipStatus = this.seats.map((p, i) => {
      if (!p) return `seat ${i}: empty`;
      if (p.isAI) return `seat ${i}: ${p.nickname} (AI) - ready`;
      return `seat ${i}: ${p.nickname} (human) - skipped: ${this.exposeSkipped.has(i)}`;
    });
    console.log(`[playerSkipExpose] player: ${player.nickname} (seat ${player.seat}), exposeSkipped:`, [...this.exposeSkipped]);
    console.log(`[playerSkipExpose] skip status:`, skipStatus);
    console.log(`[playerSkipExpose] forcedExpose:`, forcedExposeResult);
    
    const allReady = this.seats.every(p => !p || p.isAI || this.exposeSkipped.has(p.seat));
    console.log(`[playerSkipExpose] allReady: ${allReady}`);
    
    if (allReady) {
      console.log(`[playerSkipExpose] calling finishBidding`);
      this.finishBidding();
    }

    return { success: true, forcedExpose: forcedExposeResult };
  }

  // 获取玩家的亮牌选择
  getPlayerExposeChoices(playerId) {
    const player = this.players.get(playerId);
    if (!player) return [];
    return this.playerExposeChoices[player.seat] || [];
  }

  // 结束游戏
  endGame() {
    this.status = 'ended';
    // 先调用 gameEngine.endGame() 计算游戏结果
    const result = this.gameEngine.endGame();
    
    // 统计房间内有多少真实人类玩家
    const humanPlayers = [];
    for (const [id, player] of this.players) {
      if (!player.isAI) {
        humanPlayers.push(player);
      }
    }
    
    // 只有多人游戏（>=2个人类玩家）才更新数据库和排行榜
    // 单打独斗和血战到底模式不保存积分
    const isMultiplayer = humanPlayers.length >= 2 && 
      this.gameMode !== GAME_MODES.SOLO && this.gameMode !== GAME_MODES.BLOOD_BATTLE;
    const shouldSaveStats = isMultiplayer;
    
    // 更新累计分数
    if (this.gameMode === GAME_MODES.SOLO) {
      // 单打独斗模式：使用玩家个人得分
      for (let seat = 0; seat < 4; seat++) {
        // 使用 soloScores 中对应玩家的得分
        let playerScore = result.soloScores?.[seat]?.total || 0;
        this.playerTotalScores[seat] += playerScore;
      }
    } else {
      // 血战到底和普通模式：队伍累计分数
      const team0RoundScore = result.scores[0]?.total || 0;
      const team1RoundScore = result.scores[1]?.total || 0;
      this.totalScores[0] += team0RoundScore;
      this.totalScores[1] += team1RoundScore;
    }
    
    // 检查获胜条件
    let bloodBattleWinner = null;
    let soloWinner = null;
    let continueGame = false;
    
    if (this.gameMode === GAME_MODES.BLOOD_BATTLE) {
      // 检查是否达到获胜条件
      if (this.totalScores[0] >= BLOOD_BATTLE_WIN_SCORE) {
        bloodBattleWinner = 0;
      } else if (this.totalScores[1] >= BLOOD_BATTLE_WIN_SCORE) {
        bloodBattleWinner = 1;
      } else if (this.totalScores[0] <= BLOOD_BATTLE_LOSE_SCORE) {
        // A队达到-1000，B队获胜
        bloodBattleWinner = 1;
      } else if (this.totalScores[1] <= BLOOD_BATTLE_LOSE_SCORE) {
        // B队达到-1000，A队获胜
        bloodBattleWinner = 0;
      } else {
        // 未达到获胜条件，继续下一局
        continueGame = true;
      }
    } else if (this.gameMode === GAME_MODES.SOLO) {
      // 单打独斗模式：找到最高分玩家
      let maxScore = -Infinity;
      let maxSeat = -1;
      for (let seat = 0; seat < 4; seat++) {
        if (this.playerTotalScores[seat] > maxScore) {
          maxScore = this.playerTotalScores[seat];
          maxSeat = seat;
        }
      }
      if (maxSeat !== -1) {
        soloWinner = maxSeat;
      }
    }
    
    // 更新玩家积分（内存）- 只在需要保存时更新
    if (shouldSaveStats) {
      for (const [id, player] of this.players) {
        if (!player.isAI) {
          const isWin = result.winner === player.team;
          
          // 更新内存中的统计
          player.games_played = (player.games_played || 0) + 1;
          if (isWin) {
            player.wins = (player.wins || 0) + 1;
            player.score = (player.score || 0) + 10;  // 获胜+10分
          } else {
            player.losses = (player.losses || 0) + 1;
            player.score = (player.score || 0) - 5;   // 失败-5分
          }
          
          // 持久化到数据库
          this.updatePlayerStatsToDB(player.id, player.games_played, player.wins, player.losses, player.score);
        }
      }
    }
    
    // 广播游戏结果给所有客户端
    const { getIO } = require('../socket');
    const io = getIO();
    if (io) {
      const gameState = this.gameEngine.getGameState();
      io.to(this.id).emit('game:state:update', { gameState });
      const endPayload = { 
        ...result,  // 包含 scores, soloScores, playerDetails, fullCircle 等
        isMultiplayer: shouldSaveStats,
        // 血战到底模式信息
        gameMode: this.gameMode,
        totalScores: this.totalScores,
        playerTotalScores: this.playerTotalScores,
        continueGame,
        bloodBattleWinner,
        soloWinner,
        bloodBattleTarget: BLOOD_BATTLE_WIN_SCORE,
        // 亮牌状态
        exposedCards: this.gameEngine.exposedCards,
        // 玩家信息（用于显示昵称）
        players: gameState.players,
        winner: result.winner
      };
      console.log('[endGame] players data:', JSON.stringify(endPayload.players?.map((p, i) => `${i}:${p?.nickname}`)));
      io.to(this.id).emit('game:end', endPayload);
      console.log('[endGame] broadcasting game result to room:', this.id);
      console.log('[endGame] winner:', result.winner);
      console.log('[endGame] scores:', JSON.stringify(result.scores));
      console.log('[endGame] playerDetails:', JSON.stringify(result.playerDetails));
      console.log('[endGame] fullCircle:', result.fullCircle, 'fullCircleHolder:', result.fullCircleHolder);
      console.log('[endGame] exposedCards:', JSON.stringify(this.gameEngine.exposedCards));
      console.log('[endGame] soloScores:', JSON.stringify(result.soloScores));
      console.log('[endGame] shouldSaveStats:', shouldSaveStats, 'human players:', humanPlayers.length);
      console.log('[endGame] gameMode:', this.gameMode, 'totalScores:', this.totalScores, 'playerTotalScores:', this.playerTotalScores);
      
      // 如果是血战到底模式且需要继续，自动开始下一局
      if (continueGame) {
        console.log('[endGame] blood battle continues, auto starting next round...');
        setTimeout(() => {
          this.startNextRound();
        }, 3000); // 3秒后自动开始
      } else {
        // 游戏彻底结束（非血战继续），踢出所有围观者
        this.kickAllSpectators();
      }
    }
    
    return result;
  }
  
  // 开始下一局（血战到底模式）
  startNextRound() {
    this.currentRound++;
    
    // 重置房间游戏相关状态
    this.status = 'waiting';
    this.biddingFinished = false;
    if (this.exposeCheckInterval) {
      clearInterval(this.exposeCheckInterval);
      this.exposeCheckInterval = null;
    }
    this.exposeSkipped = null;
    
    // 重置游戏引擎
    this.gameEngine.resetGame();
    this.gameEngine.setGameMode(this.gameMode);
    
    // 保留座位上的玩家（人类和AI），但清空手牌
    console.log('[startNextRound] syncing seats:')
    for (let i = 0; i < 4; i++) {
      if (this.seats[i]) {
        console.log(`  seat ${i}: ${this.seats[i].nickname}`)
        this.gameEngine.players[i] = this.seats[i];
        this.seats[i].seat = i;
        this.seats[i].team = i % 2;
        this.seats[i].hand = [];
      } else {
        this.gameEngine.players[i] = null;
        console.log(`  seat ${i}: empty`)
      }
    }
    console.log('[startNextRound] pigHolder:', this.gameEngine.pigHolder)
    
    const success = this.gameEngine.start();
    if (success) {
      this.status = 'playing';
      
      // 通知客户端开始新一局
      const { getIO } = require('../socket');
      const io = getIO();
      const gameState = this.getGameState();
      console.log('[startNextRound] emitting game:start event');
      console.log('[startNextRound] gameState.currentPlayer:', gameState.currentPlayer);
      console.log('[startNextRound] gameState.players:', gameState.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
      if (io) {
        io.to(this.id).emit('game:start', {
          gameState: gameState,
          message: `第${this.currentRound}局开始！`
        });
        console.log('[startNextRound] game:start event emitted to room:', this.id);
        
        // 发送手牌给每个玩家
        for (let i = 0; i < 4; i++) {
          const player = this.gameEngine.players[i];
          if (player && !player.isAI) {
            const socketId = this.getPlayerSocketId(player.id);
            if (socketId) {
              io.to(socketId).emit('game:hand', {
                hand: this.getPlayerHand(player.id)
              });
            }
          }
        }
      }
      
      // AI亮牌决策
      setTimeout(() => this.processAIExpose(), 1000);
      
      console.log('[startNextRound] round', this.currentRound, 'started');
    }
  }
  
  // 获取玩家的socketId
  getPlayerSocketId(playerId) {
    // 需要从socket模块获取onlineUsers
    const { getIO } = require('../socket');
    const io = getIO();
    if (!io) return null;
    
    for (const [socketId, socket] of io.sockets.sockets) {
      if (socket.userId === playerId) {
        return socketId;
      }
    }
    return null;
  }
  
  // 更新玩家统计数据到数据库
  async updatePlayerStatsToDB(playerId, gamesPlayed, wins, losses, score) {
    try {
      await db.run(
        'UPDATE users SET games_played = ?, wins = ?, losses = ?, score = ? WHERE id = ?',
        [gamesPlayed, wins, losses, score, playerId]
      );
      console.log('[updatePlayerStatsToDB] Updated stats for player', playerId, ':', { gamesPlayed, wins, losses, score });
    } catch (error) {
      console.error('[updatePlayerStatsToDB] Failed to update player stats:', error);
    }
  }

  // ==================== 围观功能 ====================
  
  // 添加围观者
  addSpectator(spectator) {
    if (!this.allowSpectator) {
      return { success: false, reason: '该房间不允许围观' };
    }
    if (this.spectators.has(spectator.id)) {
      return { success: false, reason: '您已在围观列表中' };
    }
    if (this.spectators.size >= this.maxSpectators) {
      return { success: false, reason: '围观人数已满' };
    }
    spectator.roomId = this.id;
    this.spectators.set(spectator.id, spectator);
    console.log(`[addSpectator] ${spectator.nickname} 开始围观房间 ${this.id}`);
    return { success: true };
  }

  // 移除围观者
  removeSpectator(spectatorId) {
    const spectator = this.spectators.get(spectatorId);
    if (!spectator) return false;
    this.spectators.delete(spectatorId);
    spectator.roomId = null;
    console.log(`[removeSpectator] ${spectator.nickname} 退出围观房间 ${this.id}`);
    return true;
  }

  // 获取围观者数量
  getSpectatorCount() {
    return this.spectators.size;
  }

  // 获取围观者列表
  getSpectatorList() {
    const list = [];
    for (const [id, spectator] of this.spectators) {
      list.push({
        id: id,
        nickname: spectator.nickname
      });
    }
    return list;
  }

  // 检查是否是围观者
  isSpectator(playerId) {
    return this.spectators.has(playerId);
  }

  // 检查是否是玩家
  isPlayer(playerId) {
    return this.players.has(playerId);
  }

  // 踢出所有围观者（游戏结束时调用）
  kickAllSpectators() {
    if (this.spectators.size === 0) return;
    
    const { getIO } = require('../socket');
    const io = getIO();
    const kickedSpectators = [];
    
    for (const [id, spectator] of this.spectators) {
      kickedSpectators.push({ id: spectator.id, nickname: spectator.nickname });
      // 通知被踢出的围观者
      if (io && spectator.socketId) {
        io.to(spectator.socketId).emit('room:spectator:kick', {
          reason: '游戏已结束'
        });
      }
    }
    
    // 清空围观者列表
    this.spectators.clear();
    console.log(`[kickAllSpectators] 踢出 ${kickedSpectators.length} 名围观者:`, kickedSpectators.map(s => s.nickname).join(', '));
  }

  // ==================== 围观功能结束 ====================

  // ==================== 语音功能 ====================

  // 加入语音
  joinVoice(userId, nickname, socketId) {
    if (!this.voiceEnabled) {
      return { success: false, reason: '该房间未启用语音' };
    }
    if (this.voiceParticipants.has(userId)) {
      return { success: true };  // 已经在语音中
    }
    
    this.voiceParticipants.set(userId, {
      id: userId,
      nickname: nickname,
      socketId: socketId,
      muted: false
    });
    
    console.log(`[joinVoice] ${nickname} 加入语音`);
    return { success: true };
  }

  // 离开语音
  leaveVoice(userId) {
    if (!this.voiceParticipants.has(userId)) {
      return false;
    }
    this.voiceParticipants.delete(userId);
    console.log(`[leaveVoice] 用户 ${userId} 离开语音`);
    return true;
  }

  // 获取语音参与者列表（排除AI）
  getVoiceParticipants() {
    const participants = [];
    
    // 添加玩家（排除AI）
    for (const [id, player] of this.players) {
      if (!player.isAI && this.voiceParticipants.has(id)) {
        const vp = this.voiceParticipants.get(id);
        participants.push({
          userId: id,
          nickname: player.nickname,
          socketId: vp.socketId,
          muted: vp.muted,
          isPlayer: true,
          seat: player.seat
        });
      }
    }
    
    // 添加围观者
    for (const [id, spectator] of this.spectators) {
      if (this.voiceParticipants.has(id)) {
        const vp = this.voiceParticipants.get(id);
        participants.push({
          userId: id,
          nickname: spectator.nickname,
          socketId: vp.socketId,
          muted: vp.muted,
          isPlayer: false
        });
      }
    }
    
    return participants;
  }

  // 设置静音状态
  setVoiceMute(userId, muted) {
    const participant = this.voiceParticipants.get(userId);
    if (participant) {
      participant.muted = muted;
      return true;
    }
    return false;
  }

  // 获取人类玩家socketId列表（用于WebRTC信令）
  getHumanPlayerSocketIds() {
    const socketIds = [];
    
    // 玩家
    for (const [id, player] of this.players) {
      if (!player.isAI && player.socketId) {
        socketIds.push(player.socketId);
      }
    }
    
    // 围观者
    for (const [id, spectator] of this.spectators) {
      if (spectator.socketId) {
        socketIds.push(spectator.socketId);
      }
    }
    
    return socketIds;
  }

  // 获取房间信息
  getInfo() {
    const { AI_CHARACTERS } = require('./AIPlayer');
    return {
      id: this.id,
      status: this.status,
      hostId: this.hostId,
      hasPassword: !!this.password,
      playerCount: this.getPlayerCount(),
      gameMode: this.gameMode,
      totalScores: this.totalScores,
      currentRound: this.currentRound,
      allowSpectator: this.allowSpectator,
      spectatorCount: this.getSpectatorCount(),
      players: this.seats.map((p, i) => p ? {
        seat: i,
        id: p.id,
        nickname: p.nickname,
        isAI: p.isAI || false,
        aiLevel: p.aiLevel || null,
        isHost: p.id === this.hostId,
        character: p.character || null,
        emoji: p.isAI && p.character ? (AI_CHARACTERS[p.character]?.emoji || '🤖') : null,
        avatar: p.avatar || null
      } : null)
    };
  }

  // 获取游戏状态
  getGameState() {
    const gameState = this.gameEngine.getGameState();
    return {
      ...gameState,
      gameMode: this.gameMode,
      totalScores: this.totalScores,
      playerTotalScores: this.playerTotalScores
    };
  }

  // 获取玩家手牌
  getPlayerHand(playerId) {
    const player = this.players.get(playerId);
    if (!player) return null;
    return this.gameEngine.getPlayerHand(player.seat);
  }

  // ==================== 房主心跳检测 ====================
  
  // 启动房主心跳检测
  startHostHeartbeatCheck() {
    const hostConfig = config.get('room.hostHeartbeat');
    if (!hostConfig?.enabled) {
      console.log(`[Room:${this.id}] 房主心跳检测已禁用`);
      return;
    }
    
    const interval = hostConfig.interval || 30000;
    
    // 清除已存在的 interval
    if (this.hostHeartbeatInterval) {
      clearInterval(this.hostHeartbeatInterval);
    }
    
    this.hostHeartbeatInterval = setInterval(() => {
      this.checkHostHeartbeat();
    }, interval);
    
    console.log(`[Room:${this.id}] 房主心跳检测已启动，间隔 ${interval}ms`);
  }
  
  // 停止房主心跳检测
  stopHostHeartbeatCheck() {
    if (this.hostHeartbeatInterval) {
      clearInterval(this.hostHeartbeatInterval);
      this.hostHeartbeatInterval = null;
      console.log(`[Room:${this.id}] 房主心跳检测已停止`);
    }
  }
  
  // 检查房主心跳
  checkHostHeartbeat() {
    const hostConfig = config.get('room.hostHeartbeat');
    const timeout = hostConfig?.timeout || 300000; // 默认 300 秒
    
    const now = Date.now();
    const elapsed = now - this.hostLastHeartbeat;
    
    console.log(`[Room:${this.id}] 检查房主心跳，已 ${elapsed}ms 无响应 (超时: ${timeout}ms)`);
    
    if (elapsed >= timeout) {
      console.log(`[Room:${this.id}] 房主心跳超时，准备解散房间`);
      this.handleHostTimeout();
    }
  }
  
  // 处理房主超时
  handleHostTimeout() {
    const { getIO } = require('../socket');
    const io = getIO();
    
    // 停止心跳检测
    this.stopHostHeartbeatCheck();
    
    // 通知所有玩家房间即将解散
    io.to(this.id).emit('room:host:timeout', {
      message: '房主长时间未响应，房间即将解散'
    });
    
    // 从房间管理器移除
    const roomManager = require('./GameRoom').getRoomManager();
    roomManager.removeRoom(this.id);
    
    console.log(`[Room:${this.id}] 房主超时，房间已解散`);
  }
  
  // 房主发送心跳
  handleHostHeartbeat() {
    this.hostLastHeartbeat = Date.now();
    console.log(`[Room:${this.id}] 收到房主心跳`);
  }

  // 重置房间以便开始新游戏
  resetForNewGame() {
    this.status = 'waiting';
    this.biddingFinished = false;
    if (this.exposeCheckInterval) {
      clearInterval(this.exposeCheckInterval);
      this.exposeCheckInterval = null;
    }
    this.exposeSkipped = null;
    this.gameEngine.resetGame();
    
    // 清理座位上的人类玩家引用（保留AI），清空他们的手牌
    for (let i = 0; i < 4; i++) {
      if (this.seats[i] && !this.seats[i].isAI) {
        // 人类玩家已被移除，保持座位为空
        this.seats[i] = null;
      } else if (this.seats[i] && this.seats[i].isAI) {
        // AI玩家保留，清空手牌
        this.seats[i].hand = [];
      }
    }
  }

  // 获取玩家数量
  getPlayerCount() {
    return this.players.size;
  }

  // 获取房间状态
  getStatus() {
    return this.status;
  }

  // 判断是否可以退房（房间内没有牌局进行且每个座位都是AI玩家）
  canDestroy() {
    // 房间状态必须是 waiting（等待中）才能退房
    if (this.status !== 'waiting') {
      return { can: false, reason: '游戏正在进行中，无法退房' };
    }
    
    // 检查每个座位，如果不是空的，必须是AI玩家
    for (let i = 0; i < 4; i++) {
      const player = this.seats[i];
      if (player && !player.isAI) {
        return { can: false, reason: '房间内有真实玩家，无法退房' };
      }
    }
    
    return { can: true };
  }

  // 退房（删除房间）
  destroyRoom(hostId) {
    // 只能房主退房
    if (hostId !== this.hostId) {
      return { success: false, reason: '只有房主可以退房' };
    }
    
    const check = this.canDestroy();
    if (!check.can) {
      return { success: false, reason: check.reason };
    }
    
    return { success: true };
  }

  // 获取回放数据
  getReplayData() {
    return this.gameEngine.getReplayData();
  }
}

// 创建单例实例
const roomManager = new RoomManager();

module.exports = {
  RoomManager,
  GameRoom,
  GAME_MODES,
  BLOOD_BATTLE_WIN_SCORE,
  BLOOD_BATTLE_LOSE_SCORE,
  SOLO: GAME_MODES.SOLO,
  getRoomManager: () => roomManager
};


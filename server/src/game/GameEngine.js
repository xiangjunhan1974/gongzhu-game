const { Card, createDeck, shuffleDeck, dealCards, RANKS } = require('./Card');
const { ScoreCalculator } = require('./ScoreCalc');

// 游戏状态
const GAME_STATES = {
  WAITING: 'waiting',      // 等待玩家
  READY: 'ready',          // 准备就绪
  DEALING: 'dealing',      // 发牌中
  BIDDING: 'bidding',      // 亮牌阶段
  PLAYING: 'playing',      // 出牌中
  ROUND_END: 'roundEnd',   // 轮次结束
  GAME_END: 'gameEnd'      // 游戏结束
};

// 游戏引擎
class GameEngine {
  constructor(roomId) {
    this.roomId = roomId;
    this.state = GAME_STATES.WAITING;
    this.players = [null, null, null, null];  // 4个座位
    this.hands = [[], [], [], []];            // 4人手牌
    this.currentRound = [];                   // 当前轮出牌
    this.currentPlayer = 0;                   // 当前出牌玩家
    this.leadPlayer = 0;                      // 领出玩家
    this.leadSuit = null;                     // 领出花色
    this.roundNumber = 0;                     // 当前轮数
    this.totalRounds = 13;                    // 总轮数
    this.collectedCards = [[], [], [], []];   // 每人收进的牌
    this.scoreCalculator = new ScoreCalculator();
    this.gameHistory = [];                    // 游戏历史记录
    this.firstDealer = null;                  // 第一局庄家
    this.pigHolder = null;                    // 上局得猪者（下局先出）
    this.exposedCards = {                     // 亮牌状态
      pig: { player: null, exposed: false },
      sheep: { player: null, exposed: false },
      transformer: { player: null, exposed: false },
      heart: { player: null, exposed: false }
    };
    this.activatedSuits = [];                  // 已激活的花色（出过对应花色的牌后激活）
    this.lastRoundCards = null;               // 最后一轮出牌（用于显示给玩家）
    this.gameResult = null;                   // 游戏结果
    this.gameMode = 'normal';                 // 游戏模式：normal, bloodBattle, solo
  }

  // 重置游戏状态
  resetGame() {
    this.state = GAME_STATES.WAITING;
    this.hands = [[], [], [], []];
    this.currentRound = [];
    this.currentPlayer = 0;
    this.leadPlayer = 0;
    this.leadSuit = null;
    this.roundNumber = 0;
    this.collectedCards = [[], [], [], []];
    this.scoreCalculator.reset();
    this.gameHistory = [];
    this.exposedCards = {
      pig: { player: null, exposed: false },
      sheep: { player: null, exposed: false },
      transformer: { player: null, exposed: false },
      heart: { player: null, exposed: false }
    };
    this.activatedSuits = [];
    this.gameResult = null;
  }

  // 设置游戏模式
  setGameMode(mode) {
    this.gameMode = mode;
  }

  // 添加玩家
  addPlayer(player, seat = -1) {
    // 如果指定了座位
    if (seat >= 0 && seat < 4 && !this.players[seat]) {
      this.players[seat] = player;
      player.seat = seat;
      player.team = seat % 2;  // 0号座位和2号座位一队，1号和3号一队
      return seat;
    }
    
    // 自动寻找空座位
    for (let i = 0; i < 4; i++) {
      if (!this.players[i]) {
        this.players[i] = player;
        player.seat = i;
        player.team = i % 2;
        return i;
      }
    }
    
    return -1;  // 没有空位
  }

  // 移除玩家
  removePlayer(seat) {
    if (seat >= 0 && seat < 4) {
      const player = this.players[seat];
      this.players[seat] = null;
      return player;
    }
    return null;
  }
  
  // 玩家离开座位（保留玩家信息用于游戏继续）
  leaveSeat(seat) {
    if (seat >= 0 && seat < 4) {
      // 只从座位移除，但不删除玩家引用
      this.players[seat] = null;
      console.log(`[GameEngine.leaveSeat] seat ${seat} marked as empty, game continues`);
    }
  }

  // 检查是否可以开始游戏
  canStart() {
    const playerCount = this.players.filter(p => p !== null && !p.isAI).length;
    const aiCount = this.players.filter(p => p !== null && p.isAI).length;
    return playerCount + aiCount === 4;
  }

  // 开始游戏
  start() {
    if (!this.canStart()) return false;
    
    this.state = GAME_STATES.DEALING;
    this.roundNumber = 0;
    this.collectedCards = [[], [], [], []];
    this.currentRound = [];
    this.scoreCalculator.reset();
    this.gameHistory = [];
    
    // 确定第一局先出者
    if (this.pigHolder !== null) {
      this.currentPlayer = this.pigHolder;
    } else {
      this.currentPlayer = Math.floor(Math.random() * 4);
      this.firstDealer = this.currentPlayer;
    }
    
    // 调试日志：确认玩家列表和当前玩家
    console.log('[start] players before dealing:', this.players.map((p, i) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '))
    console.log('[start] currentPlayer set to:', this.currentPlayer, this.players[this.currentPlayer]?.nickname)
    
    this.leadPlayer = this.currentPlayer;
    
    // 发牌
    const deck = shuffleDeck(createDeck());
    this.hands = dealCards(deck);
    
    // 给每个玩家分配手牌
    for (let i = 0; i < 4; i++) {
      if (this.players[i]) {
        this.players[i].hand = [...this.hands[i]];
      }
    }
    
    this.state = GAME_STATES.BIDDING;
    return true;
  }

  // 亮牌
  exposeCard(playerSeat, cardType) {
    if (this.state !== GAME_STATES.BIDDING) return false;
    
    const validTypes = ['pig', 'sheep', 'transformer', 'heart'];
    if (!validTypes.includes(cardType)) return false;
    
    // 检查玩家是否有这张牌
    const player = this.players[playerSeat];
    if (!player) return false;
    
    // 尝试从 hands 中恢复手牌
    if (!player.hand || player.hand.length === 0) {
      if (this.hands && this.hands[playerSeat]) {
        player.hand = [...this.hands[playerSeat]];
        console.log('[exposeCard] restored hand from gameEngine.hands:', player.hand.length, 'cards');
      }
    }
    
    if (!player.hand || player.hand.length === 0) {
      console.error('[exposeCard] no hand available for player seat:', playerSeat);
      return false;
    }
    
    let hasCard = false;
    if (cardType === 'pig') {
      hasCard = player.hand.some(c => c.key === '♠Q');
    } else if (cardType === 'sheep') {
      hasCard = player.hand.some(c => c.key === '♦J');
    } else if (cardType === 'transformer') {
      hasCard = player.hand.some(c => c.key === '♣10');
    } else if (cardType === 'heart') {
      // 亮红桃A：检查是否有红桃A（♥A）
      hasCard = player.hand.some(c => c.suit === 'HEART' && c.rank === 'A');
    }
    
    if (!hasCard) return false;
    
    console.log(`[exposeCard] playerSeat: ${playerSeat}, cardType: ${cardType}, player: ${player?.nickname}`);
    
    this.exposedCards[cardType] = {
      player: playerSeat,
      exposed: true
    };
    
    console.log(`[exposeCard] exposedCards updated:`, JSON.stringify(this.exposedCards));
    
    // 通知计分器
    this.scoreCalculator.setExposed(cardType, true);
    
    // 检查逼亮：如果3张已亮，检测剩余的牌是否有人持有
    this.checkForcedExpose();
    
    return true;
  }
  
  // 检测逼亮条件：如果3张特殊牌已亮，查找持有第4张的玩家
  checkForcedExpose() {
    const exposedCount = Object.values(this.exposedCards).filter(e => e?.exposed).length;
    
    console.log(`[checkForcedExpose] exposedCount: ${exposedCount}, exposedCards:`, JSON.stringify(this.exposedCards));
    
    if (exposedCount < 3) {
      console.log(`[checkForcedExpose] exposedCount < 3, returning false`);
      return { forced: false };
    }
    
    // 找出未亮的牌
    const allTypes = ['pig', 'sheep', 'transformer', 'heart'];
    const notExposedTypes = allTypes.filter(type => !this.exposedCards[type]?.exposed);
    console.log(`[checkForcedExpose] notExposedTypes:`, notExposedTypes);
    
    if (notExposedTypes.length !== 1) {
      console.log(`[checkForcedExpose] notExposedTypes.length !== 1, returning false`);
      return { forced: false };
    }
    
    const forcedType = notExposedTypes[0];
    console.log(`[checkForcedExpose] forcedType: ${forcedType}`);
    
    // 查找持有这张牌的玩家
    for (let seat = 0; seat < 4; seat++) {
      const player = this.players[seat];
      if (!player) continue;
      
      let hasCard = false;
      let cardDesc = '';
      if (forcedType === 'pig') {
        hasCard = player.hand?.some(c => c.key === '♠Q');
        cardDesc = '♠Q';
      } else if (forcedType === 'sheep') {
        hasCard = player.hand?.some(c => c.key === '♦J');
        cardDesc = '♦J';
      } else if (forcedType === 'transformer') {
        hasCard = player.hand?.some(c => c.key === '♣10');
        cardDesc = '♣10';
      } else if (forcedType === 'heart') {
        hasCard = player.hand?.some(c => c.suit === 'HEART' && c.rank === 'A');
        cardDesc = '♥A';
      }
      
      console.log(`[checkForcedExpose] seat ${seat} (${player.nickname}): has ${cardDesc}? ${hasCard}, hand:`, player.hand?.map(c => c.key));
      
      if (hasCard) {
        console.log(`[checkForcedExpose] FOUND player with forced card! seat ${seat}, ${player.nickname}`);
        return {
          forced: true,
          forcedType: forcedType,
          forcedPlayer: seat,
          forcedPlayerName: player.nickname
        };
      }
    }
    
    console.log(`[checkForcedExpose] no player found with forced card`);
    return { forced: false };
  }
  
  // 获取逼亮信息
  getForcedExposeInfo() {
    return this.checkForcedExpose();
  }

  // 结束亮牌阶段，开始出牌
  finishBidding() {
    this.state = GAME_STATES.PLAYING;
    this.leadSuit = null;
  }

  // 验证出牌是否合法
  validatePlay(playerSeat, card) {
    const player = this.players[playerSeat];
    if (!player) return { valid: false, reason: '玩家不存在' };
    
    // 检查是否是当前玩家
    if (playerSeat !== this.currentPlayer) {
      return { valid: false, reason: '不是您的回合' };
    }
    
    // 检查玩家是否有这张牌
    const hasCard = player.hand.some(c => c.key === card.key);
    if (!hasCard) {
      return { valid: false, reason: '手牌中没有这张牌' };
    }
    
    // 检查是否必须跟花色
    if (this.leadSuit && card.suit !== this.leadSuit) {
      const hasLeadSuit = player.hand.some(c => c.suit === this.leadSuit);
      if (hasLeadSuit) {
        return { valid: false, reason: `必须跟${this.getSuitName(this.leadSuit)}` };
      }
    }
    
    // ===== 激活规则 =====
    // 亮的特殊牌必须先被"激活"才能出
    // "激活" = 本局有人出过对应花色的牌（非特殊牌也算）
    const cardType = this.getSpecialCardType(card);
    if (cardType && this.exposedCards[cardType]?.exposed) {
      const suit = this.getSpecialCardSuit(cardType);
      const suitName = this.getSuitName(suit);
      const cardName = this.getSpecialCardName(cardType);
      
      // 检查本局是否已出过该花色的牌（任何牌都行）
      if (!this.activatedSuits || !this.activatedSuits.includes(suit)) {
        return { valid: false, reason: `${cardName}还未被激活，请先出${suitName}的其他牌来激活` };
      }
    }
    
    // ===== 保护亮牌者规则已移除 =====
    // 用户要求：亮牌后可以主动出同花色的牌
    
    return { valid: true };
  }
  
  // 获取特殊牌类型
  getSpecialCardType(card) {
    const key = card.key || `${card.suit}${card.rank}`;
    if (key === '♠Q' || key.match(/SPADE.*Q/)) return 'pig';
    if (key === '♦J' || key.match(/DIAMOND.*J/)) return 'sheep';
    if (key === '♣10' || key.match(/CLUB.*10/)) return 'transformer';
    if (card.suit === 'HEART' && card.rank === 'A') return 'heart';
    return null;
  }
  
  // 获取特殊牌对应的花色
  getSpecialCardSuit(cardType) {
    const suitMap = {
      'pig': 'SPADE',
      'sheep': 'DIAMOND',
      'transformer': 'CLUB',
      'heart': 'HEART'
    };
    return suitMap[cardType] || null;
  }
  
  // 获取特殊牌名称
  getSpecialCardName(cardType) {
    const nameMap = {
      'pig': '猪(♠Q)',
      'sheep': '羊(♦J)',
      'transformer': '变压器(♣10)',
      'heart': '红桃A(♥A)'
    };
    return nameMap[cardType] || '特殊牌';
  }
  
  // 出牌
  playCard(playerSeat, card) {
    const validation = this.validatePlay(playerSeat, card);
    if (!validation.valid) {
      return validation;
    }
    
    const player = this.players[playerSeat];
    
    // 从手牌中移除
    const cardIndex = player.hand.findIndex(c => c.key === card.key);
    if (cardIndex === -1) {
      return { valid: false, reason: '手牌中没有这张牌' };
    }
    
    const playedCard = player.hand.splice(cardIndex, 1)[0];
    
    // 如果是领出，设置领出花色
    if (this.currentRound.length === 0) {
      this.leadSuit = playedCard.suit;
      this.leadPlayer = playerSeat;
    }
    
    // 记录出牌
    this.currentRound.push({
      player: playerSeat,
      card: playedCard,
      timestamp: Date.now()
    });
    
    // 激活对应花色的特殊牌（如果该花色还未被激活）
    const cardSuit = playedCard.suit;
    if (!this.activatedSuits.includes(cardSuit)) {
      this.activatedSuits.push(cardSuit);
    }
    
    // 记录到游戏历史
    this.gameHistory.push({
      round: this.roundNumber,
      player: playerSeat,
      card: playedCard.toJSON(),
      leadSuit: this.leadSuit,
      timestamp: Date.now()
    });
    
    // 检查本轮是否结束
    if (this.currentRound.length === 4) {
      this.endRound();
    } else {
      // 轮到下一位玩家（逆时针方向：座位号递减）
      this.currentPlayer = (this.currentPlayer + 3) % 4;
    }
    
    return { valid: true, card: playedCard };
  }
  
  // 玩家离开座位，自动跳过该玩家的回合
  skipTurnForPlayer(playerSeat) {
    if (this.state !== GAME_STATES.PLAYING) {
      return { success: false, reason: '游戏不在进行中' };
    }
    
    // 添加跳过记录到当前轮次
    this.currentRound.push({
      player: playerSeat,
      card: null,  // null 表示跳过
      skipped: true
    });
    
    // 检查本轮是否结束
    if (this.currentRound.length === 4) {
      this.endRound();
    } else {
      // 轮到下一位玩家（逆时针方向：座位号递减）
      this.currentPlayer = (this.currentPlayer + 3) % 4;
      
      // 如果下一位也是空座位（玩家已离开），递归跳过
      while (this.players[this.currentPlayer] === null) {
        this.currentRound.push({
          player: this.currentPlayer,
          card: null,
          skipped: true
        });
        
        if (this.currentRound.length === 4) {
          this.endRound();
          break;
        }
        this.currentPlayer = (this.currentPlayer + 3) % 4;
      }
    }
    
    console.log(`[skipTurnForPlayer] 玩家座位 ${playerSeat} 跳过，当前轮次:`, this.currentRound.length);
    return { success: true };
  }

  // 结束本轮
  endRound() {
    // 过滤掉跳过的玩家（card 为 null）
    const validPlays = this.currentRound.filter(r => r.card !== null);
    
    if (validPlays.length === 0) {
      // 所有人都在跳过（极端情况），随机选一个玩家
      console.warn('[endRound] 所有玩家都跳过，选择第一个玩家获胜');
      const firstPlay = this.currentRound[0];
      this.currentRound = [];
      this.roundNumber++;
      this.currentPlayer = firstPlay.player;
      this.leadPlayer = firstPlay.player;
      this.leadSuit = null;
      this.state = GAME_STATES.ROUND_END;
      return;
    }
    
    // 找出本轮最大的牌
    let winnerIndex = 0;
    let maxCard = validPlays[0].card;
    
    for (let i = 1; i < validPlays.length; i++) {
      const card = validPlays[i].card;
      // 必须是领出花色才能比较
      if (card.suit === this.leadSuit) {
        const rankDiff = RANKS.indexOf(card.rank) - RANKS.indexOf(maxCard.rank);
        if (rankDiff > 0) {
          maxCard = card;
          winnerIndex = i;
        }
      }
    }
    
    const winner = validPlays[winnerIndex].player;
    
    // 将本轮的牌给获胜者（只收集有效的牌）
    const roundCards = validPlays.map(r => r.card);
    this.collectedCards[winner].push(...roundCards);
    
    // 记录到计分器（统一使用座位号记录）
    this.scoreCalculator.recordCollect(winner, roundCards);
    
    // 记录本轮结果
    this.gameHistory.push({
      type: 'round_end',
      round: this.roundNumber,
      winner: winner,
      cards: roundCards.map(c => c.toJSON()),
      timestamp: Date.now()
    });
    
    // 保存最后一轮的出牌（用于显示给玩家看牌）
    this.lastRoundCards = this.currentRound.map(r => ({
      player: r.player,
      card: r.card ? r.card.toJSON() : null,
      skipped: r.skipped || false
    }));
    
    // 清空本轮
    this.currentRound = [];
    this.roundNumber++;
    
    // 设置下轮领出者
    this.currentPlayer = winner;
    this.leadPlayer = winner;
    this.leadSuit = null;
    
    // 检查游戏是否结束
    if (this.roundNumber >= this.totalRounds) {
      this.endGame();
    } else {
      this.state = GAME_STATES.ROUND_END;
      setTimeout(() => {
        this.lastRoundCards = null;  // 清空显示的牌
        this.state = GAME_STATES.PLAYING;
      }, 1500);  // 1.5秒停顿让玩家看清最后出的牌
    }
  }

  // 结束游戏
  endGame() {
    this.state = GAME_STATES.GAME_END;
    
    // 计算最终得分 - 所有模式都计算 soloScores（用于显示每个玩家的得分）
    const scoreResults = this.scoreCalculator.calculateFinal();
    const soloScores = this.scoreCalculator.calculateSoloFinal();
    
    // 计算胜负（队伍模式）
    const team0Score = scoreResults[0].total;
    const team1Score = scoreResults[1].total;
    
    let winner = null;
    if (team0Score > team1Score) {
      winner = 0;
    } else if (team1Score > team0Score) {
      winner = 1;
    }
    
    // 找出得猪的玩家（下局先出）
    for (let i = 0; i < 4; i++) {
      const hasPig = this.collectedCards[i].some(c => c.key === '♠Q');
      if (hasPig) {
        this.pigHolder = i;
        break;
      }
    }
    
    // 获取每位玩家的详细特殊牌信息
    const { playerDetails, isFullCircle, holders } = this.scoreCalculator.getPlayerDetails();
    
    this.gameResult = {
      winner: winner,
      scores: scoreResults,
      soloScores: soloScores,
      pigHolder: this.pigHolder,
      collectedCards: this.collectedCards.map(cards => cards.map(c => c.toJSON())),
      playerDetails: playerDetails,
      fullCircle: isFullCircle,
      fullCircleHolder: holders.pig >= 0 ? holders.pig : null,
      exposedCards: this.exposedCards,
      gameMode: this.gameMode
    };
    
    return this.gameResult;
  }

  // 获取游戏状态
  getGameState() {
    return {
      roomId: this.roomId,
      state: this.state,
      players: this.players.map((p, i) => p ? {
        seat: i,
        id: p.id,
        nickname: p.nickname,
        team: p.team,
        isAI: p.isAI || false,
        aiLevel: p.aiLevel || null,
        cardCount: p.hand ? p.hand.length : 0
      } : null),
      currentPlayer: this.currentPlayer,
      leadPlayer: this.leadPlayer,
      leadSuit: this.leadSuit,
      roundNumber: this.roundNumber,
      currentRound: this.currentRound.map(r => ({
        player: r.player,
        card: r.card ? r.card.toJSON() : null,
        skipped: r.skipped || false
      })),
      lastRoundCards: this.lastRoundCards,  // 最后一轮出牌（用于轮次结算时显示）
      exposedCards: this.exposedCards,
      activatedSuits: this.activatedSuits,
      scorePreview: this.scoreCalculator.getStatus()
    };
    
    // 调试日志：检查返回的 players 和 exposedCards 对应关系
    console.log('[getGameState] players:', this.players.map((p, i) => p ? `${i}:${p.nickname}(seat=${p.seat})` : `${i}:null`).join(', '))
    console.log('[getGameState] exposedCards:', JSON.stringify(this.exposedCards))
  }

  // 获取玩家手牌（仅用于发给对应玩家）
  getPlayerHand(seat) {
    const player = this.players[seat];
    if (!player) return null;
    // 如果玩家有手牌属性，直接返回
    if (player.hand && player.hand.length > 0) {
      return player.hand.map(c => c.toJSON());
    }
    // 否则从 hands 数组获取（用于断线重连场景）
    if (this.hands && this.hands[seat]) {
      return this.hands[seat].map(c => c.toJSON());
    }
    return [];
  }

  // 获取花色名称
  getSuitName(suit) {
    const names = {
      SPADE: '黑桃',
      HEART: '红桃',
      CLUB: '梅花',
      DIAMOND: '方块'
    };
    return names[suit] || suit;
  }

  // 获取游戏回放数据
  getReplayData() {
    return {
      roomId: this.roomId,
      players: this.players.map(p => p ? {
        id: p.id,
        nickname: p.nickname,
        team: p.team,
        isAI: p.isAI || false
      } : null),
      history: this.gameHistory,
      result: this.gameResult,
      exposedCards: this.exposedCards
    };
  }
}

module.exports = {
  GameEngine,
  GAME_STATES
};

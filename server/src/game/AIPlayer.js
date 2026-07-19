const { RANKS } = require('./Card');

// AI难度级别
const AI_LEVELS = {
  NOVICE: 'novice',    // 新手：随机出牌
  NORMAL: 'normal',    // 普通：记关键牌，规避负分
  EXPERT: 'expert'     // 高手：记全牌，识别搭档意图
};

// AI角色
const AI_CHARACTERS = {
  ZHEBIE: { 
    name: '哲别', 
    avatar: 'zhebie.png',
    emoji: '🏹',
    description: '神射手'
  },
  GUOJING: { 
    name: '郭靖', 
    avatar: 'guojing.png',
    emoji: '🗡️',
    description: '大侠'
  },
  TUOLEI: { 
    name: '托雷', 
    avatar: 'tuolei.png',
    emoji: '👑',
    description: '蒙古王子'
  },
  HUAZHENG: { 
    name: '华筝', 
    avatar: 'huazheng.png',
    emoji: '🎀',
    description: '草原公主'
  },
  YANGKANG: { 
    name: '杨康', 
    avatar: 'yangkang.png',
    emoji: '🌀',
    description: '机智多谋'
  }
};

class AIPlayer {
  constructor(id, character, level = AI_LEVELS.NOVICE) {
    this.id = id;
    this.isAI = true;
    this.character = character;
    this.nickname = AI_CHARACTERS[character]?.name || 'AI';
    this.avatar = AI_CHARACTERS[character]?.avatar || 'ai.png';
    this.aiLevel = level;
    this.seat = -1;
    this.team = -1;
    this.hand = [];
    
    // AI记忆
    this.memory = {
      playedCards: [],           // 已出的牌
      keyCards: {                // 关键牌位置
        pig: null,               // 猪（黑桃Q）
        sheep: null,             // 羊（方块J）
        transformer: null        // 变压器（梅花10）
      },
      heartsPlayed: 0,           // 已出红桃数量
      partnerIntent: null        // 搭档意图
    };
  }

  // 更新记忆
  updateMemory(round) {
    for (const play of round) {
      const { player, card } = play;
      
      // 跳过出牌时 card 为 null
      if (!card) continue;
      
      this.memory.playedCards.push(card);
      
      // 记录关键牌
      if (card.key === '♠Q') {
        this.memory.keyCards.pig = player;
      } else if (card.key === '♦J') {
        this.memory.keyCards.sheep = player;
      } else if (card.key === '♣10') {
        this.memory.keyCards.transformer = player;
      }
      
      // 记录红桃
      if (card.suit === 'HEART') {
        this.memory.heartsPlayed++;
      }
    }
  }

  // 决定出牌
  decidePlay(gameState) {
    const { leadSuit, currentRound, exposedCards } = gameState;
    
    switch (this.aiLevel) {
      case AI_LEVELS.NOVICE:
        return this.novicePlay(leadSuit, exposedCards);
      case AI_LEVELS.NORMAL:
        return this.normalPlay(leadSuit, currentRound, exposedCards);
      case AI_LEVELS.EXPERT:
        return this.expertPlay(leadSuit, currentRound, gameState, exposedCards);
      default:
        return this.novicePlay(leadSuit, exposedCards);
    }
  }

  // 新手模式：随机出牌
  novicePlay(leadSuit, exposedCards) {
    // 如果有领出花色，尽量跟
    if (leadSuit) {
      let followCards = this.hand.filter(c => c.suit === leadSuit);
      // 过滤激活规则不能出的牌
      followCards = this.filterPlayableCards(followCards, exposedCards);
      if (followCards.length > 0) {
        // 随机选择一张跟牌
        return followCards[Math.floor(Math.random() * followCards.length)];
      }
    }
    
    // 随机选择一张可出的牌
    let playableCards = this.filterPlayableCards(this.hand, exposedCards);
    if (playableCards.length > 0) {
      return playableCards[Math.floor(Math.random() * playableCards.length)];
    }
    // 如果没有可出的牌（理论上不应该发生），返回原手牌
    return this.hand[Math.floor(Math.random() * this.hand.length)];
  }

  // 普通模式：记关键牌，规避负分
  normalPlay(leadSuit, currentRound, exposedCards) {
    // 如果有领出花色，必须跟
    if (leadSuit) {
      let followCards = this.hand.filter(c => c.suit === leadSuit);
      // 过滤激活规则不能出的牌
      followCards = this.filterPlayableCards(followCards, exposedCards);
      if (followCards.length > 0) {
        // 策略：尽量出小牌，避免收轮
        followCards.sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank));
        
        // 如果本轮已有牌，判断是否会收轮
        if (currentRound.length > 0) {
          const playedCards = currentRound.filter(r => r.card && r.card.suit === leadSuit);
          if (playedCards.length > 0) {
            const maxRank = Math.max(...playedCards.map(r => RANKS.indexOf(r.card?.rank)));
            
            // 尝试出比当前最大牌小的牌
            const safeCards = followCards.filter(c => RANKS.indexOf(c.rank) < maxRank);
            if (safeCards.length > 0) {
              return safeCards[safeCards.length - 1];  // 出最大的安全牌
            }
            
            // 没有安全牌，出最小的牌
            return followCards[0];
          }
        }
        
        // 第一个出牌，出中等大小的牌
        return followCards[Math.floor(followCards.length / 2)];
      }
    }
    
    // 垫牌策略：优先垫掉危险牌（猪、红桃）
    let dangerousCards = this.hand.filter(c => 
      c.type === 'pig' || c.type === 'heart' || c.suit === 'HEART'
    );
    // 过滤激活规则不能出的牌
    dangerousCards = this.filterPlayableCards(dangerousCards, exposedCards);
    
    if (dangerousCards.length > 0) {
      // 优先垫猪
      const pig = dangerousCards.find(c => c.type === 'pig');
      if (pig) return pig;
      
      // 然后垫红桃
      const heart = dangerousCards.find(c => c.suit === 'HEART');
      if (heart) return heart;
    }
    
    // 保留羊和变压器
    let safeCards = this.hand.filter(c => 
      c.type !== 'sheep' && c.type !== 'transformer'
    );
    safeCards = this.filterPlayableCards(safeCards, exposedCards);
    
    if (safeCards.length > 0) {
      return safeCards[Math.floor(Math.random() * safeCards.length)];
    }
    
    // 只能出羊或变压器时
    let sheep = this.hand.filter(c => c.type === 'sheep');
    sheep = this.filterPlayableCards(sheep, exposedCards);
    if (sheep.length > 0) return sheep[0];
    
    let playableCards = this.filterPlayableCards(this.hand, exposedCards);
    if (playableCards.length > 0) {
      return playableCards[Math.floor(Math.random() * playableCards.length)];
    }
    
    return this.hand[Math.floor(Math.random() * this.hand.length)];
  }

  // 检查是否可以出这张牌（遵守激活规则）
  // 亮的特殊牌必须先被"激活"才能出
  // "激活" = 本局有人出过对应花色的牌
  canPlayCard(card, exposedCards) {
    const cardType = this.getSpecialCardType(card);
    if (!cardType || !exposedCards?.[cardType]?.exposed) return true;
    
    const suit = this.getSpecialCardSuit(cardType);
    
    // 检查本局是否已出过该花色的牌（任何牌都行）
    const hasActivated = this.memory.playedCards.some(c => c.suit === suit);
    
    // 如果未激活，不能出这张特殊牌
    return hasActivated;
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
  
  // 过滤可以出的牌（考虑激活规则）
  filterPlayableCards(cards, exposedCards) {
    return cards.filter(card => this.canPlayCard(card, exposedCards));
  }
  
  // 高手模式：记全牌，识别搭档意图
  expertPlay(leadSuit, currentRound, gameState, exposedCards) {
    const partnerSeat = (this.seat + 2) % 4;  // 对家是搭档
    
    // 如果有领出花色，必须跟
    if (leadSuit) {
      let followCards = this.hand.filter(c => c.suit === leadSuit);
      // 过滤激活规则不能出的牌
      followCards = this.filterPlayableCards(followCards, exposedCards);
      if (followCards.length > 0) {
        // 分析搭档的意图
        const partnerPlay = currentRound.find(r => r.player === partnerSeat);
        
        if (partnerPlay) {
          // 如果搭档垫红桃，说明想让我收牌
          if (partnerPlay.card.suit === 'HEART' && leadSuit !== 'HEART') {
            // 尽量收轮，争取红桃
            followCards.sort((a, b) => RANKS.indexOf(b.rank) - RANKS.indexOf(a.rank));
            return followCards[0];  // 出最大的牌
          }
        }
        
        // 计算当前轮的最大牌
        const playedInSuit = currentRound.filter(r => r.card && r.card.suit === leadSuit);
        let maxRankInRound = -1;
        
        if (playedInSuit.length > 0) {
          maxRankInRound = Math.max(...playedInSuit.map(r => RANKS.indexOf(r.card?.rank)));
        }
        
        // 计算剩余牌中可能的最大值
        const remainingCards = this.getRemainingCards(leadSuit);
        const possibleMax = remainingCards.length > 0 
          ? Math.max(...remainingCards.map(c => RANKS.indexOf(c.rank)))
          : -1;
        
        // 策略判断
        const hasPig = this.hand.some(c => c.type === 'pig');
        const hasTransformer = this.hand.some(c => c.type === 'transformer');
        
        // 如果有猪，避免收轮
        if (hasPig) {
          const safeCards = followCards.filter(c => RANKS.indexOf(c.rank) < maxRankInRound);
          if (safeCards.length > 0) {
            return safeCards[safeCards.length - 1];
          }
          return followCards[0];  // 出最小的
        }
        
        // 如果有变压器，谨慎收轮
        if (hasTransformer) {
          // 只有当能收很多分时才收
          const potentialGain = this.calculatePotentialGain();
          if (potentialGain > 50) {
            followCards.sort((a, b) => RANKS.indexOf(b.rank) - RANKS.indexOf(a.rank));
            return followCards[0];
          }
        }
        
        // 正常情况下，尝试用中等牌控制
        followCards.sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank));
        return followCards[Math.floor(followCards.length / 2)];
      }
    }
    
    // 领出策略
    return this.expertLead();
  }

  // 高手领出策略
  expertLead() {
    // 优先领出短套（只有几张的花色）
    const suitCounts = {};
    for (const card of this.hand) {
      suitCounts[card.suit] = (suitCounts[card.suit] || 0) + 1;
    }
    
    // 找出最短的非危险花色
    const suitOrder = ['SPADE', 'HEART', 'CLUB', 'DIAMOND'];
    let shortestSuit = null;
    let shortestCount = Infinity;
    
    for (const suit of suitOrder) {
      const count = suitCounts[suit] || 0;
      // 避免领出红桃（除非全是红桃）
      if (suit === 'HEART' && count < this.hand.length) continue;
      
      if (count > 0 && count < shortestCount) {
        shortestCount = count;
        shortestSuit = suit;
      }
    }
    
    if (shortestSuit) {
      const cardsInSuit = this.hand.filter(c => c.suit === shortestSuit);
      // 出该花色最大的牌
      cardsInSuit.sort((a, b) => RANKS.indexOf(b.rank) - RANKS.indexOf(a.rank));
      return cardsInSuit[0];
    }
    
    // 默认出最小的非危险牌
    const safeCards = this.hand.filter(c => 
      c.type !== 'pig' && c.type !== 'heart'
    );
    
    if (safeCards.length > 0) {
      safeCards.sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank));
      return safeCards[0];
    }
    
    return this.hand[0];
  }

  // 获取某花色剩余的牌（基于记忆）
  getRemainingCards(suit) {
    const allCardsInSuit = this.hand.filter(c => c.suit === suit);
    const playedInSuit = this.memory.playedCards.filter(c => c.suit === suit);
    
    // 理论上该花色还有13 - playedInSuit.length张
    // 减去自己手中的
    return allCardsInSuit;
  }

  // 计算潜在收益
  calculatePotentialGain() {
    let gain = 0;
    
    // 如果有羊
    if (this.hand.some(c => c.type === 'sheep')) {
      gain += 100;
    }
    
    // 如果有变压器
    if (this.hand.some(c => c.type === 'transformer')) {
      gain *= 2;
    }
    
    return gain;
  }

  // 决定是否亮牌
  decideExpose() {
    if (this.aiLevel === AI_LEVELS.NOVICE) {
      return null;  // 新手不亮牌
    }
    
    const hasPig = this.hand.some(c => c.type === 'pig');
    const hasSheep = this.hand.some(c => c.type === 'sheep');
    const hasTransformer = this.hand.some(c => c.type === 'transformer');
    
    // 普通模式：有羊就亮
    if (this.aiLevel === AI_LEVELS.NORMAL) {
      if (hasSheep) return 'sheep';
      return null;
    }
    
    // 高手模式：根据手牌质量决定
    if (this.aiLevel === AI_LEVELS.EXPERT) {
      const goodCards = this.hand.filter(c => 
        c.type === 'sheep' || c.type === 'transformer'
      ).length;
      const badCards = this.hand.filter(c => 
        c.type === 'pig' || c.suit === 'HEART'
      ).length;
      
      // 好牌多就亮羊，坏牌多就不亮猪
      if (hasSheep && goodCards > badCards) return 'sheep';
      if (hasTransformer && goodCards >= badCards) return 'transformer';
      return null;
    }
    
    return null;
  }

  // 决定亮哪些牌（返回数组）
  decideExposeMultiple() {
    if (this.aiLevel === AI_LEVELS.NOVICE) {
      return [];  // 新手不亮牌
    }
    
    const result = [];
    const hasPig = this.hand.some(c => c.type === 'pig');
    const hasSheep = this.hand.some(c => c.type === 'sheep');
    const hasTransformer = this.hand.some(c => c.type === 'transformer');
    const hasHeartA = this.hand.some(c => c.suit === 'HEART' && c.rank === 'A');
    
    // 普通模式：有羊就亮羊
    if (this.aiLevel === AI_LEVELS.NORMAL) {
      if (hasSheep) result.push('sheep');
      return result;
    }
    
    // 高手模式：根据手牌质量决定
    if (this.aiLevel === AI_LEVELS.EXPERT) {
      const goodCards = this.hand.filter(c => 
        c.type === 'sheep' || c.type === 'transformer'
      ).length;
      const badCards = this.hand.filter(c => 
        c.type === 'pig' || c.suit === 'HEART'
      ).length;
      const heartCount = this.hand.filter(c => c.suit === 'HEART').length;
      
      // 好牌多就多亮
      if (hasSheep && goodCards > badCards) result.push('sheep');
      if (hasTransformer && goodCards >= badCards) result.push('transformer');
      // 红桃少时可以亮红桃A（卖红桃）
      if (hasHeartA && heartCount <= 5) result.push('heart');
      
      return result;
    }
    
    return result;
  }

  // 设置座位
  setSeat(seat) {
    this.seat = seat;
    this.team = seat % 2;
  }
}

module.exports = {
  AIPlayer,
  AI_LEVELS,
  AI_CHARACTERS
};

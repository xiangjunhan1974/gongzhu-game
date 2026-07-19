// 花色定义
const SUITS = {
  SPADE: { symbol: '♠', name: '黑桃', color: 'black' },
  HEART: { symbol: '♥', name: '红桃', color: 'red' },
  CLUB: { symbol: '♣', name: '梅花', color: 'black' },
  DIAMOND: { symbol: '♦', name: '方块', color: 'red' }
};

// 点数定义（拱猪中A最大，2最小）
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

// 特殊牌定义
const SPECIAL_CARDS = {
  '♠Q': { name: '猪', score: -100, type: 'pig' },
  '♦J': { name: '羊', score: 100, type: 'sheep' },
  '♣10': { name: '变压器', score: 0, type: 'transformer', multiplier: 2 }
};

// 红桃各点数分值
// A:-50, K:-40, Q:-30, J:-20, 10~5:-10, 4~2:0
const HEART_SCORES = {
  'A': -50,
  'K': -40,
  'Q': -30,
  'J': -20,
  '10': -10,
  '9': -10,
  '8': -10,
  '7': -10,
  '6': -10,
  '5': -10,
  '4': 0,
  '3': 0,
  '2': 0
};

// 红桃总负分（未收齐时的总和）：-200
const HEART_TOTAL_NEGATIVE = -200;

class Card {
  constructor(suit, rank) {
    this.suit = suit;
    this.rank = rank;
    this.suitSymbol = SUITS[suit].symbol;
    this.suitName = SUITS[suit].name;
    this.color = SUITS[suit].color;
    this.key = `${this.suitSymbol}${rank}`;
    
    // 计算分值
    this.special = SPECIAL_CARDS[this.key];
    if (this.special) {
      this.name = this.special.name;
      this.baseScore = this.special.score;
      this.type = this.special.type;
    } else if (suit === 'HEART') {
      this.name = '红桃';
      this.baseScore = HEART_SCORES[rank] || 0;
      this.type = 'heart';
    } else {
      this.name = '';
      this.baseScore = 0;
      this.type = 'normal';
    }
  }

  // 获取牌的唯一标识
  getId() {
    return this.key;
  }

  // 获取牌的显示文本
  toString() {
    return this.key;
  }

  // 比较两张牌的大小（同花色）
  static compare(card1, card2) {
    const rank1 = RANKS.indexOf(card1.rank);
    const rank2 = RANKS.indexOf(card2.rank);
    return rank1 - rank2;
  }

  // 判断是否为特殊牌
  isSpecial() {
    return this.type !== 'normal';
  }

  // 判断是否为红桃
  isHeart() {
    return this.suit === 'HEART';
  }

  // 判断是否为猪（黑桃Q）
  isPig() {
    return this.type === 'pig';
  }

  // 判断是否为羊（方块J）
  isSheep() {
    return this.type === 'sheep';
  }

  // 判断是否为变压器（梅花10）
  isTransformer() {
    return this.type === 'transformer';
  }

  // 序列化
  toJSON() {
    return {
      suit: this.suit,
      rank: this.rank,
      symbol: this.suitSymbol,
      key: this.key,
      name: this.name,
      baseScore: this.baseScore,
      type: this.type,
      color: this.color
    };
  }

  // 从JSON反序列化
  static fromJSON(json) {
    return new Card(json.suit, json.rank);
  }
}

// 创建一副完整的牌（52张，去掉大小王）
function createDeck() {
  const deck = [];
  const suits = ['SPADE', 'HEART', 'CLUB', 'DIAMOND'];
  
  for (const suit of suits) {
    for (const rank of RANKS) {
      deck.push(new Card(suit, rank));
    }
  }
  
  return deck;
}

// 洗牌（Fisher-Yates算法）
function shuffleDeck(deck) {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// 发牌（4人，每人13张）
function dealCards(deck) {
  const hands = [[], [], [], []];
  
  for (let i = 0; i < deck.length; i++) {
    hands[i % 4].push(deck[i]);
  }
  
  // 对每个玩家的手牌按花色和点数排序
  for (let i = 0; i < 4; i++) {
    hands[i].sort((a, b) => {
      const suitOrder = ['SPADE', 'HEART', 'CLUB', 'DIAMOND'];
      const suitDiff = suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit);
      if (suitDiff !== 0) return suitDiff;
      return RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank);
    });
  }
  
  return hands;
}

module.exports = {
  Card,
  SUITS,
  RANKS,
  SPECIAL_CARDS,
  HEART_SCORES,
  HEART_TOTAL_NEGATIVE,
  createDeck,
  shuffleDeck,
  dealCards
};

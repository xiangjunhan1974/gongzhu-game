const { SPECIAL_CARDS, HEART_SCORES, HEART_TOTAL_NEGATIVE } = require('./Card');

// 计算一局的得分
// 拱猪计分规则：
// - 黑桃Q（猪）: -100，亮牌后 -200
// - 方块J（羊）: +100，亮牌后 +200
// - 梅花10（变压器）: 收到后本队总分 ×2，亮牌后 ×4
// - 红桃: A:-50, K:-40, Q:-30, J:-20, 10~5:-10, 4~2:0
//   未收齐时按各张累加（都是负分或0），收齐全部13张红桃变正分
//   正常收齐: +200，红桃亮牌后收齐: +400
// - 红桃亮牌（卖红桃）: 所有红桃分值 ×2（未收齐仍是负分，收齐则+400）
class ScoreCalculator {
  constructor() {
    this.reset();
  }

  reset() {
    // 每个玩家的计分（所有模式都使用这个）
    this.playerScores = {
      0: { pig: false, sheep: false, transformer: false, heartCards: [] },
      1: { pig: false, sheep: false, transformer: false, heartCards: [] },
      2: { pig: false, sheep: false, transformer: false, heartCards: [] },
      3: { pig: false, sheep: false, transformer: false, heartCards: [] }
    };
    this.exposedCards = {
      pig: false,         // 猪是否亮牌
      sheep: false,       // 羊是否亮牌
      transformer: false, // 变压器是否亮牌
      heart: false       // 红桃是否亮牌（卖红桃）
    };
  }

  // 设置亮牌
  setExposed(cardType, exposed = true) {
    console.log(`[setExposed] cardType: ${cardType}, exposed: ${exposed}`);
    if (this.exposedCards.hasOwnProperty(cardType)) {
      this.exposedCards[cardType] = exposed;
      console.log(`[setExposed] updated, exposedCards now:`, JSON.stringify(this.exposedCards));
    }
  }

  // 记录收牌（所有模式统一使用这个方法，按玩家座位记录）
  recordCollect(seat, cards) {
    console.log(`[recordCollect] seat: ${seat}, cards:`, cards.map(c => c.key));
    for (const card of cards) {
      const key = card.key;
      
      // 猪（黑桃Q）
      if (key === '♠Q') {
        this.playerScores[seat].pig = true;
        console.log(`[recordCollect] seat ${seat} got pig!`);
      }
      // 羊（方块J）
      else if (key === '♦J') {
        this.playerScores[seat].sheep = true;
        console.log(`[recordCollect] seat ${seat} got sheep!`);
      }
      // 变压器（梅花10）
      else if (key === '♣10') {
        this.playerScores[seat].transformer = true;
        console.log(`[recordCollect] seat ${seat} got transformer!`);
      }
      // 红桃（记录具体收到了哪些）
      else if (card.suit === 'HEART') {
        this.playerScores[seat].heartCards.push(card.rank);
        console.log(`[recordCollect] seat ${seat} got heart ${card.rank}`);
      }
    }
    console.log(`[recordCollect] playerScores after:`, JSON.stringify(this.playerScores));
  }

  // 获取玩家详细得分信息（用于显示）
  getPlayerDetails() {
    const holders = {
      pig: -1,
      sheep: -1,
      transformer: -1,
      allHearts: -1
    };
    
    // 收集每个特殊牌的持有者
    for (let seat = 0; seat < 4; seat++) {
      const playerData = this.playerScores[seat];
      if (playerData.pig) holders.pig = seat;
      if (playerData.sheep) holders.sheep = seat;
      if (playerData.transformer) holders.transformer = seat;
      // 红桃全收：正好13张红桃
      if (playerData.heartCards && playerData.heartCards.length === 13) {
        holders.allHearts = seat;
      }
    }
    
    // 满圈定义：猪+羊+变压器+全部13张红桃 都被同一个玩家收齐
    const isFullCircle = holders.pig >= 0 && holders.sheep >= 0 && 
                         holders.transformer >= 0 && holders.allHearts >= 0 &&
                         holders.pig === holders.sheep && 
                         holders.sheep === holders.transformer && 
                         holders.transformer === holders.allHearts;
    
    const playerDetails = {};
    for (let seat = 0; seat < 4; seat++) {
      const data = this.playerScores[seat];
      const hearts = data.heartCards || [];
      // 按顺序排列所有红桃
      const heartOrder = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'];
      const heartsSorted = [...hearts].sort((a, b) => heartOrder.indexOf(a) - heartOrder.indexOf(b));
      // 只保留有分数的红桃（用于显示）
      const heartsWithScore = heartsSorted.filter(r => HEART_SCORES[r] !== 0);
      const heartsStr = heartsSorted.length > 0 ? heartsSorted.join(',') : '';
      const heartsWithScoreStr = heartsWithScore.length > 0 ? heartsWithScore.join(',') : '';
      
      // 该玩家是否满足满圈条件
      const isThisPlayerFullCircle = isFullCircle && holders.pig === seat;
      
      playerDetails[seat] = {
        hasPig: data.pig,
        hasSheep: data.sheep,
        hasTransformer: data.transformer,
        hasAllHearts: hearts.length === 13,
        hasAnyHearts: hearts.length > 0,
        heartCount: hearts.length,
        hearts: heartsSorted,  // 所有红桃
        heartsWithScore: heartsWithScore,  // 有分数的红桃
        heartsStr: heartsStr,  // 所有红桃字符串
        fullCircle: isThisPlayerFullCircle,
        // 满圈时猪才是正分
        pigPositiveIfFullCircle: isThisPlayerFullCircle
      };
    }
    
    return { playerDetails, isFullCircle, holders };
  }

  // 计算单个玩家的得分
  calculatePlayerScore(seat, isFullCircle = false) {
    const playerData = this.playerScores[seat];
    
    // 1. 猪得分
    let pigScore = 0;
    if (playerData.pig) {
      pigScore = isFullCircle ? (this.exposedCards.pig ? 200 : 100) : (this.exposedCards.pig ? -200 : -100);
    }
    
    // 2. 羊得分
    let sheepScore = 0;
    if (playerData.sheep) {
      sheepScore = this.exposedCards.sheep ? 200 : 100;
    }
    
    // 3. 红桃得分
    const heartCards = playerData.heartCards || [];
    let heartScore = 0;
    const hasAllHearts = heartCards.length === 13;
    
    if (heartCards.length > 0) {
      if (hasAllHearts) {
        heartScore = this.exposedCards.heart ? 400 : 200;
      } else {
        for (const rank of heartCards) {
          let cardScore = HEART_SCORES[rank] || 0;
          if (this.exposedCards.heart) {
            cardScore *= 2;
          }
          heartScore += cardScore;
        }
      }
    }
    
    // 4. 变压器翻倍
    const hasAnyScoringCards = playerData.pig || playerData.sheep || hasAllHearts || (heartCards.length > 0);
    const transformerMultiplier = this.exposedCards.transformer ? 4 : 2;
    const baseScore = pigScore + sheepScore + heartScore;
    
    let total;
    if (playerData.transformer) {
      if (hasAnyScoringCards) {
        total = baseScore * transformerMultiplier;
      } else {
        total = this.exposedCards.transformer ? 100 : 50;
      }
    } else {
      total = baseScore;
    }
    
    return total;
  }

  // 计算单打独斗模式得分（直接返回每个玩家的得分）
  calculateSoloFinal() {
    const results = {};
    const { playerDetails, isFullCircle, holders } = this.getPlayerDetails();
    
    console.log('[calculateSoloFinal] playerScores:', JSON.stringify(this.playerScores));
    console.log('[calculateSoloFinal] isFullCircle:', isFullCircle, 'holders:', JSON.stringify(holders));
    
    for (let seat = 0; seat < 4; seat++) {
      const playerData = this.playerScores[seat];
      const total = this.calculatePlayerScore(seat, playerDetails[seat].fullCircle);
      const heartCards = playerData.heartCards || [];
      const hasAllHearts = heartCards.length === 13;
      
      let details = [];
      
      // 猪
      if (playerData.pig) {
        const pigScore = playerDetails[seat].fullCircle ? 
          (this.exposedCards.pig ? 200 : 100) : 
          (this.exposedCards.pig ? -200 : -100);
        details.push({ card: '猪(♠Q)', score: pigScore, exposed: this.exposedCards.pig, fullCircle: playerDetails[seat].fullCircle });
      }
      
      // 羊
      if (playerData.sheep) {
        const sheepScore = this.exposedCards.sheep ? 200 : 100;
        details.push({ card: '羊(♦J)', score: sheepScore, exposed: this.exposedCards.sheep });
      }
      
      // 红桃
      if (heartCards.length > 0) {
        if (hasAllHearts) {
          const heartScore = this.exposedCards.heart ? 400 : 200;
          details.push({ card: '红桃全收', score: heartScore, count: 13, collected: true, exposed: this.exposedCards.heart });
        } else {
          let heartScore = 0;
          for (const rank of heartCards) {
            let cardScore = HEART_SCORES[rank] || 0;
            if (this.exposedCards.heart) cardScore *= 2;
            heartScore += cardScore;
          }
          details.push({ card: '红桃', score: heartScore, count: heartCards.length, exposed: this.exposedCards.heart });
        }
      }
      
      // 变压器
      if (playerData.transformer) {
        const hasAnyScoringCards = playerData.pig || playerData.sheep || hasAllHearts || (heartCards.length > 0);
        const transformerMultiplier = this.exposedCards.transformer ? 4 : 2;
        const baseScore = this.calculatePlayerScore(seat, false) - 
          (playerData.transformer ? (this.exposedCards.transformer ? 100 : 50) : 0) +
          (playerData.transformer && hasAnyScoringCards ? 0 : (this.exposedCards.transformer ? 100 : 50));
        
        if (hasAnyScoringCards) {
          const pigScore = playerData.pig ? (playerDetails[seat].fullCircle ? (this.exposedCards.pig ? 200 : 100) : (this.exposedCards.pig ? -200 : -100)) : 0;
          const sheepScore = playerData.sheep ? (this.exposedCards.sheep ? 200 : 100) : 0;
          let heartScore = 0;
          if (heartCards.length > 0) {
            if (hasAllHearts) {
              heartScore = this.exposedCards.heart ? 400 : 200;
            } else {
              for (const rank of heartCards) {
                let cardScore = HEART_SCORES[rank] || 0;
                if (this.exposedCards.heart) cardScore *= 2;
                heartScore += cardScore;
              }
            }
          }
          const base = pigScore + sheepScore + heartScore;
          details.push({ card: '变压器(♣10)', multiplier: transformerMultiplier, before: base, after: total, exposed: this.exposedCards.transformer });
        } else {
          const transformerScore = this.exposedCards.transformer ? 100 : 50;
          details.push({ card: '变压器(♣10)', score: transformerScore, exposed: this.exposedCards.transformer });
        }
      }
      
      results[seat] = {
        total: total,
        details: details,
        raw: { 
          pig: playerData.pig, 
          sheep: playerData.sheep, 
          transformer: playerData.transformer, 
          heartCount: heartCards.length,
          hasAllHearts: hasAllHearts,
          fullCircle: playerDetails[seat].fullCircle
        }
      };
    }
    
    console.log('[calculateSoloFinal] results:', JSON.stringify(results));
    return results;
  }

  // 计算队伍模式得分（从玩家得分汇总）
  // 队伍总分 = 队伍成员个人得分之和（每个成员的得分已经包含变压器翻倍）
  calculateFinal() {
    const { playerDetails, isFullCircle, holders } = this.getPlayerDetails();
    
    // 计算每个玩家的得分（已包含变压器翻倍）
    const playerScores = {};
    for (let seat = 0; seat < 4; seat++) {
      playerScores[seat] = this.calculatePlayerScore(seat, playerDetails[seat].fullCircle);
    }
    
    console.log('[calculateFinal] playerScores:', JSON.stringify(playerScores));
    
    // 队伍0 = 座位0 + 座位2（上家 + 下家）
    // 队伍1 = 座位1 + 座位3（左家 + 右家）
    const team0Score = playerScores[0] + playerScores[2];
    const team1Score = playerScores[1] + playerScores[3];
    
    console.log('[calculateFinal] team0Score =', playerScores[0], '+', playerScores[2], '=', team0Score);
    console.log('[calculateFinal] team1Score =', playerScores[1], '+', playerScores[3], '=', team1Score);
    
    // 构建队伍结果
    const results = {
      0: { total: team0Score, details: [], raw: { members: [0, 2], memberScores: [playerScores[0], playerScores[2]] } },
      1: { total: team1Score, details: [], raw: { members: [1, 3], memberScores: [playerScores[1], playerScores[3]] } }
    };
    
    return results;
  }

  // 获取状态（用于实时分数显示）
  getStatus() {
    const { playerDetails, isFullCircle, holders } = this.getPlayerDetails();
    
    // 计算每个玩家的当前得分
    const playerScoresWithScore = {};
    for (let seat = 0; seat < 4; seat++) {
      const currentScore = this.calculatePlayerScore(seat, playerDetails[seat].fullCircle);
      playerScoresWithScore[seat] = {
        ...this.playerScores[seat],
        heartCards: [...this.playerScores[seat].heartCards],
        currentScore: currentScore
      };
    }
    
    return {
      playerScores: playerScoresWithScore,
      exposedCards: this.exposedCards
    };
  }

  // 计算玩家积分变化（用于排行榜）
  calculatePlayerPoints(teamResults) {
    const team0Score = teamResults[0].total;
    const team1Score = teamResults[1].total;
    
    let winner = null;
    if (team0Score > team1Score) {
      winner = 0;
    } else if (team1Score > team0Score) {
      winner = 1;
    }

    return {
      winner,
      points: {
        0: { win: winner === 0, score: team0Score },
        1: { win: winner === 1, score: team1Score }
      }
    };
  }
}

module.exports = { ScoreCalculator };

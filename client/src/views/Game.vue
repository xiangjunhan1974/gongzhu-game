<template>
  <div class="min-h-screen flex flex-col">
    <!-- 顶部信息栏 -->
    <div class="glass m-2 p-3 flex justify-between items-center">
      <button v-if="!gameState?.state || gameState?.state === 'waiting'" @click="confirmLeaveSeat" class="text-white/70 hover:text-white">
        <ArrowLeft class="w-5 h-5" />
      </button>
      <div v-else class="w-5"></div>
      <div class="text-center">
        <div class="flex items-center justify-center gap-2">
          <!-- 游戏模式标签 -->
          <span 
            v-if="gameState?.gameMode === 'bloodBattle'"
            class="text-xs px-2 py-0.5 rounded bg-red-500/30 text-red-400"
          >
            血战
          </span>
          <span 
            v-if="gameState?.gameMode === 'solo'"
            class="text-xs px-2 py-0.5 rounded bg-green-500/30 text-green-400"
          >
            单打
          </span>
          <p class="text-gold font-bold">第 {{ (gameState?.roundNumber ?? 0) + 1 }}/13 轮</p>
        </div>
        <p class="text-xs text-white/60">
          {{ gameState?.state === 'bidding' ? '亮牌阶段' : 
             gameState?.state === 'playing' ? '出牌中' :
             gameState?.state === 'roundEnd' ? '轮次结算' : '游戏结束' }}
        </p>
        <!-- 累计分数（血战到底模式） -->
        <div v-if="gameState?.gameMode === 'bloodBattle' && gameState?.totalScores" class="flex justify-center gap-4 mt-1">
          <span class="text-blue-400 text-xs">
            A: {{ gameState.totalScores[0] > 0 ? '+' : '' }}{{ gameState.totalScores[0] }}
          </span>
          <span class="text-red-400 text-xs">
            B: {{ gameState.totalScores[1] > 0 ? '+' : '' }}{{ gameState.totalScores[1] }}
          </span>
        </div>
        <!-- 累计分数（单打独斗模式） -->
        <div v-if="gameState?.gameMode === 'solo' && gameState?.playerTotalScores" class="flex justify-center gap-2 mt-1 text-xs">
          <span 
            v-for="(score, seat) in gameState.playerTotalScores" 
            :key="seat"
            :class="getSoloScoreClass(Number(seat))"
          >
            {{ gameState.players?.[seat]?.nickname?.[0] || seat }}:{{ score > 0 ? '+' : '' }}{{ score }}
          </span>
        </div>
      </div>
      <div class="w-5"></div>
    </div>

    <!-- 已亮特殊牌显示 -->
    <div v-if="gameState?.exposedCards && (gameState.exposedCards.pig?.exposed || gameState.exposedCards.sheep?.exposed || gameState.exposedCards.transformer?.exposed || gameState.exposedCards.heart?.exposed)" class="glass mx-2 px-3 py-1.5 flex justify-center items-center gap-3 text-xs">
      <span class="text-white/50">亮牌：</span>
      <span v-if="gameState.exposedCards.pig?.exposed" :class="isSuitActivated('SPADE') ? 'text-green-400' : 'text-red-400'">
        {{ gameState.exposedCards.pig.player !== null ? (gameState.players?.[gameState.exposedCards.pig.player]?.nickname?.[0] || 'P' + (gameState.exposedCards.pig.player + 1)) : '?' }}亮🐷{{ isSuitActivated('SPADE') ? '✓' : '⏳' }}
      </span>
      <span v-if="gameState.exposedCards.sheep?.exposed" :class="isSuitActivated('DIAMOND') ? 'text-green-400' : 'text-red-400'">
        {{ gameState.exposedCards.sheep.player !== null ? (gameState.players?.[gameState.exposedCards.sheep.player]?.nickname?.[0] || 'P' + (gameState.exposedCards.sheep.player + 1)) : '?' }}亮🐑{{ isSuitActivated('DIAMOND') ? '✓' : '⏳' }}
      </span>
      <span v-if="gameState.exposedCards.transformer?.exposed" :class="isSuitActivated('CLUB') ? 'text-green-400' : 'text-red-400'">
        {{ gameState.exposedCards.transformer.player !== null ? (gameState.players?.[gameState.exposedCards.transformer.player]?.nickname?.[0] || 'P' + (gameState.exposedCards.transformer.player + 1)) : '?' }}亮⚡{{ isSuitActivated('CLUB') ? '✓' : '⏳' }}
      </span>
      <span v-if="gameState.exposedCards.heart?.exposed" :class="isSuitActivated('HEART') ? 'text-green-400' : 'text-red-400'">
        {{ gameState.exposedCards.heart.player !== null ? (gameState.players?.[gameState.exposedCards.heart.player]?.nickname?.[0] || 'P' + (gameState.exposedCards.heart.player + 1)) : '?' }}亮♥A{{ isSuitActivated('HEART') ? '✓' : '⏳' }}
      </span>
    </div>

    <!-- 逼亮提示 -->
    <div v-if="gameState?.forcedExpose" class="glass mx-2 px-3 py-1.5 flex justify-center items-center gap-2 text-xs bg-yellow-500/20 border border-yellow-500/30">
      <span class="text-yellow-300 animate-pulse">⚠️ 逼亮！</span>
      <span class="text-white">{{ gameState.forcedExpose.playerName || '玩家' }}必须亮{{ getForcedExposeName(gameState.forcedExpose.type) }}</span>
    </div>

    <!-- 围观者标识 -->
    <div v-if="isSpectator" class="glass mx-2 px-3 py-2 flex justify-between items-center bg-purple-500/20 border border-purple-500/30">
      <div class="flex items-center gap-2">
        <Eye class="w-4 h-4 text-purple-400" />
        <span class="text-purple-300 text-sm">
          正在围观 <span class="font-bold">{{ watchedPlayerName }}</span>
        </span>
      </div>
      <button
        @click="leaveWatch"
        class="px-3 py-1 bg-purple-500/50 border border-purple-400 text-purple-200 rounded text-xs hover:bg-purple-500"
      >
        退出观战
      </button>
    </div>

    <!-- 玩家已得特殊牌显示 -->
    <div v-if="gameState?.state === 'playing' || gameState?.state === 'roundEnd'" class="glass mx-2 p-2">
      <div class="grid grid-cols-4 gap-1 text-xs">
        <div 
          v-for="seat in [0, 1, 2, 3]"
          :key="seat"
          class="text-center"
        >
          <p class="text-white/60 truncate mb-0.5">
            {{ gameState?.players?.[seat]?.nickname?.[0] || `P${seat + 1}` }}
          </p>
          <div class="flex justify-center gap-0.5 flex-wrap">
            <!-- 猪 -->
            <span v-if="getPlayerSpecialCards(seat).hasPig" class="text-red-400" title="猪 ♠Q">🐷</span>
            <!-- 羊 -->
            <span v-if="getPlayerSpecialCards(seat).hasSheep" class="text-yellow-400" title="羊 ♦J">🐑</span>
            <!-- 变压器 -->
            <span v-if="getPlayerSpecialCards(seat).hasTransformer" class="text-purple-400" title="变压器 ♣10">⚡</span>
            <!-- 红桃数量 -->
            <span v-if="getPlayerSpecialCards(seat).heartCount > 0" class="text-pink-400" :title="`红桃 ${getPlayerSpecialCards(seat).heartCount}张`">
              ♥{{ getPlayerSpecialCards(seat).heartCount }}
            </span>
            <!-- 无特殊牌 -->
            <span v-if="!getPlayerSpecialCards(seat).hasPig && !getPlayerSpecialCards(seat).hasSheep && !getPlayerSpecialCards(seat).hasTransformer && getPlayerSpecialCards(seat).heartCount === 0" class="text-white/30">
              -
            </span>
          </div>
          <!-- 当前得分（普通模式显示队伍得分，血战/单打显示个人得分） -->
          <p class="mt-0.5" :class="getPlayerScoreClass(getPlayerSpecialCards(seat).currentScore)">
            <span v-if="gameState?.scorePreview?.playerScores?.[seat]?.currentScore !== 0 && gameState?.scorePreview?.playerScores?.[seat]?.currentScore !== undefined">
              {{ getPlayerSpecialCards(seat).currentScore > 0 ? '+' : '' }}{{ getPlayerSpecialCards(seat).currentScore }}
            </span>
            <span v-else class="text-white/30">0</span>
          </p>
        </div>
      </div>
    </div>

    <!-- 游戏区域 -->
    <div class="flex-1 relative flex items-center justify-center p-4">
      <!-- 牌桌背景 -->
      <div class="absolute inset-4 rounded-3xl bg-table-dark border-4 border-gold/20"></div>

      <!-- 其他玩家 -->
      <div
        v-for="position in 3"
        :key="position"
        :class="getPlayerPositionClass(position)"
        class="absolute flex flex-col items-center"
      >
        <div
          :class="[
            'w-14 h-14 rounded-full flex items-center justify-center border-2 mb-2',
            getPlayerClass(getPlayerAtPosition(position))
          ]"
        >
          {{ getPlayerAtPosition(position)?.isAI ? '🤖' : '👤' }}
        </div>
        <p class="text-xs text-white/80 truncate max-w-[80px]">
          {{ getPlayerAtPosition(position)?.nickname || '等待中' }}
        </p>
        <p class="text-[10px] text-white/50">
          {{ getPlayerAtPosition(position)?.cardCount || 0 }}张
        </p>
      </div>

      <!-- 出牌区域（中心） -->
      <div class="relative z-10 w-48 h-48">
        <div class="absolute inset-0 rounded-full bg-black/20 flex items-center justify-center">
          <!-- 已出的牌（轮次结算时显示lastRoundCards，否则显示currentRound） -->
          <div
            v-for="play in (gameState?.state === 'roundEnd' ? gameState?.lastRoundCards : gameState?.currentRound) || []"
            :key="'round-' + play.player"
            :class="getPlayedCardPosition(play.player)"
            class="absolute"
          >
            <CardComponent v-if="play.card" :card="play.card" :small="true" />
          </div>
          
          <!-- 领出花色提示（非轮次结算时显示） -->
          <div v-if="gameState?.leadSuit && gameState?.state !== 'roundEnd'" class="absolute top-2 text-gold text-xs">
            领出: {{ getSuitName(gameState.leadSuit) }}
          </div>
        </div>
      </div>

      <!-- 当前玩家指示 -->
      <div
        v-if="currentPlayerInfo"
        :class="getCurrentPlayerIndicatorClass()"
        class="absolute px-3 py-1 bg-gold text-black text-xs font-bold rounded-full animate-pulse"
      >
        {{ currentPlayerInfo.nickname }}的回合
      </div>
    </div>

    <!-- 语音控制按钮（仅出牌阶段可用） -->
    <div v-if="canPlay && !isSpectator && voiceEnabled" class="px-4 py-2">
      <div class="flex flex-col items-center gap-2">
        <button
          @click="startVoiceControl"
          :class="[
            'flex items-center gap-2 px-4 py-2 rounded-lg transition-all',
            isVoiceListening 
              ? 'bg-red-500/80 text-white animate-pulse' 
              : 'bg-purple-500/80 text-white hover:bg-purple-500'
          ]"
        >
          <component :is="isVoiceListening ? MicOff : MicVocal" class="w-4 h-4" />
          {{ isVoiceListening ? '停止' : '语音出牌' }}
        </button>
        <!-- 语音提示消息 -->
        <p v-if="voiceMessage" class="text-xs text-white/70">{{ voiceMessage }}</p>
      </div>
    </div>

    <!-- 语音确认弹窗 -->
    <div v-if="showVoiceConfirm && voicePendingCard" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="glass p-6 rounded-xl max-w-xs text-center">
        <p class="text-white mb-4">确认出牌？</p>
        <CardComponent :card="voicePendingCard" class="mx-auto mb-4 w-20" />
        <div class="flex gap-3 justify-center">
          <button
            @click="cancelVoicePlay"
            class="px-4 py-2 bg-white/20 text-white rounded-lg hover:bg-white/30"
          >
            取消
          </button>
          <button
            @click="confirmVoicePlay"
            class="px-4 py-2 bg-gold text-black rounded-lg font-bold hover:bg-yellow-400"
          >
            确认出牌
          </button>
        </div>
      </div>
    </div>

    <!-- 底部固定栏：亮牌/提示 + 出牌按钮 + 手牌 + 工具栏 -->
    <div class="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/50 to-transparent pt-3 pb-3 px-4">
      <!-- 出牌按钮（放在选中牌弹出后的正上方，宽度与牌相同） -->
      <div v-if="showPlayButton" 
           class="absolute z-30 flex justify-center"
           :style="{ 
             left: playButtonLeft + 'px', 
             bottom: playButtonBottom + 'px',
             width: cardWidth + 'px'
           }">
        <button 
          @click="playCard"
          :disabled="playing"
          class="w-full px-2 py-1.5 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold text-sm shadow-xl whitespace-nowrap disabled:opacity-50"
        >
          {{ playing ? '出牌中...' : '出牌' }}
        </button>
      </div>

      <!-- 亮牌按钮区域 -->
      <div v-if="canExpose && !isSpectator" class="flex flex-col items-center mb-2">
        <div class="flex justify-center gap-2 mb-2">
          <button v-if="canExposeCard('pig')" @click="toggleExposeCard('pig')" :class="['px-4 py-2 rounded-lg text-sm transition-all', selectedExposeCards.includes('pig') ? 'bg-red-500 text-white ring-2 ring-red-300' : 'bg-red-500/80 text-white hover:bg-red-500']">亮猪 ♠Q</button>
          <button v-if="canExposeCard('sheep')" @click="toggleExposeCard('sheep')" :class="['px-4 py-2 rounded-lg text-sm transition-all', selectedExposeCards.includes('sheep') ? 'bg-yellow-500 text-black ring-2 ring-yellow-300' : 'bg-yellow-500/80 text-black hover:bg-yellow-500']">亮羊 ♦J</button>
          <button v-if="canExposeCard('transformer')" @click="toggleExposeCard('transformer')" :class="['px-4 py-2 rounded-lg text-sm transition-all', selectedExposeCards.includes('transformer') ? 'bg-purple-500 text-white ring-2 ring-purple-300' : 'bg-purple-500/80 text-white hover:bg-purple-500']">亮变压器 ♣10</button>
          <button v-if="canExposeCard('heart')" @click="toggleExposeCard('heart')" :class="['px-4 py-2 rounded-lg text-sm transition-all', selectedExposeCards.includes('heart') ? 'bg-pink-500 text-white ring-2 ring-pink-300' : 'bg-pink-500/80 text-white hover:bg-pink-500']">亮红桃A ♥A</button>
        </div>
        <div class="flex justify-center gap-2">
          <button @click="skipExpose" class="px-4 py-2 bg-white/20 text-white rounded-lg text-sm hover:bg-white/30">跳过</button>
          <button @click="confirmExpose" class="px-6 py-2 bg-gold text-black rounded-lg text-sm font-bold hover:bg-yellow-400">开始</button>
        </div>
      </div>

      <!-- 提示区域 -->
      <div v-if="!isSpectator && gameState?.state === 'playing'" class="flex justify-center mb-1">
        <div v-if="canPlay && !selectedCard" class="bg-green-600 px-4 py-0.5 rounded-full">
          <span class="text-white text-xs font-bold">你出牌中...</span>
        </div>
        <div v-else-if="canPlay && selectedCard" class="bg-amber-600 px-4 py-0.5 rounded-full animate-pulse">
          <span class="text-white text-xs font-bold">已选 {{ selectedCard.name }}，点击中间桌面出牌</span>
        </div>
      </div>

      <!-- 手牌区域 -->
      <div>
        <template v-if="!isSpectator">
          <div class="flex justify-center items-end gap-0.5 overflow-x-auto pb-2 scrollbar-hide">
            <CardComponent
              v-for="card in myHand"
              :key="card.key"
              :card="card"
              :selected="selectedCard?.key === card.key"
              :disabled="!canPlay || !canSelectCard(card)"
              :compact="true"
              @click="selectCard(card)"
            />
          </div>
        </template>
        <template v-else>
          <div class="text-center text-white/50 py-4">
            <p>观战中，无法操作</p>
            <p class="text-xs mt-1">您正在围观 {{ watchedPlayerName }} 的视角</p>
          </div>
        </template>
      </div>

      <!-- 底部工具栏：玩家信息（紧凑条形） -->
      <div class="flex items-center justify-between mt-1.5 px-2">
        <div v-if="myPlayerData" class="bg-black/60 backdrop-blur-sm rounded-full px-2 py-0.5 border border-green-500/40 flex items-center gap-1.5">
          <div class="w-5 h-5 rounded-full bg-gradient-to-br from-green-400 to-green-600 flex items-center justify-center text-[8px] border border-green-400 relative flex-shrink-0">
            👤
            <div v-if="canPlay" class="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-green-500 rounded-full border border-white animate-pulse"></div>
          </div>
          <span class="text-white text-[10px] font-bold">{{ myPlayerData.nickname }}</span>
          <span class="text-amber-300 text-[9px]">{{ myPlayerData.cardCount }}张</span>
          <span v-if="getPlayerSpecialCards(mySeat).hasPig" class="text-[9px]" title="猪">🐷</span>
          <span v-if="getPlayerSpecialCards(mySeat).hasSheep" class="text-[9px]" title="羊">🐑</span>
          <span v-if="getPlayerSpecialCards(mySeat).hasTransformer" class="text-[9px]" title="变压器">⚡</span>
          <span v-if="getPlayerSpecialCards(mySeat).heartCount > 0" class="text-pink-400 text-[9px]" :title="`红桃 ${getPlayerSpecialCards(mySeat).heartCount}张`">♥{{ getPlayerSpecialCards(mySeat).heartCount }}</span>
          <span :class="getPlayerScoreClass(getPlayerSpecialCards(mySeat).currentScore)" class="px-1 rounded text-[9px] font-bold">
            {{ getPlayerSpecialCards(mySeat).currentScore > 0 ? '+' : '' }}{{ getPlayerSpecialCards(mySeat).currentScore }}
          </span>
        </div>
        <div></div>
      </div>
    </div>

    <!-- 游戏结束弹窗 -->
    <div v-if="gameResult" class="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <div class="glass w-full max-w-md p-6 max-h-[80vh] overflow-y-auto">
        <h2 class="text-2xl font-bold text-gold text-center mb-4">
          {{ gameResult.bloodBattleWinner !== null && gameResult.bloodBattleWinner !== undefined ? '血战结束！' :
             gameResult.gameMode === 'solo' ? '单打独斗结束！' : '本局结束' }}
        </h2>
        
        <div class="space-y-4">
          <!-- 血战到底模式继续提示 -->
          <div v-if="gameResult.continueGame" class="text-center">
            <p class="text-lg text-gold animate-pulse">
              {{ gameResult.gameMode === 'bloodBattle' ? '继续下一局...' : '' }}
            </p>
            <p class="text-sm text-white/60">3秒后自动开始</p>
          </div>
          
          <div class="text-center" v-else>
            <p class="text-lg">
              {{ gameResult.bloodBattleWinner === myTeam ? '恭喜获胜！' : 
                 gameResult.bloodBattleWinner !== null && gameResult.bloodBattleWinner !== undefined ? '再接再厉！' : 
                 gameResult.gameMode === 'solo' && gameResult.soloWinner === mySeat ? '本局最高分！' :
                 gameResult.gameMode === 'solo' ? '继续加油！' :
                 gameResult.winner === null ? '本局平局' :
                 gameResult.winner === myTeam ? '本局获胜！' : '本局失败' }}
            </p>
          </div>

          <!-- 累计分数（血战到底模式） -->
          <div v-if="gameResult.gameMode === 'bloodBattle' && gameResult.totalScores" class="glass p-3 rounded-lg">
            <p class="text-center text-sm text-white/70 mb-2">累计比分</p>
            <div class="flex justify-between items-center">
              <div class="text-center flex-1">
                <p class="text-blue-400 font-bold text-xl">
                  {{ gameResult.totalScores[0] > 0 ? '+' : '' }}{{ gameResult.totalScores[0] }}
                </p>
                <p class="text-xs text-white/60">A队</p>
              </div>
              <div class="text-center px-4">
                <p class="text-gold text-sm">第{{ gameResult.currentRound }}局</p>
              </div>
              <div class="text-center flex-1">
                <p class="text-red-400 font-bold text-xl">
                  {{ gameResult.totalScores[1] > 0 ? '+' : '' }}{{ gameResult.totalScores[1] }}
                </p>
                <p class="text-xs text-white/60">B队</p>
              </div>
            </div>
            <p class="text-xs text-white/40 text-center mt-2">
              目标: ±1000分
            </p>
          </div>

          <!-- 单打独斗模式分数（四列显示） -->
          <div v-if="gameResult.gameMode === 'solo' && gameResult.playerTotalScores" class="glass p-3 rounded-lg">
            <p class="text-center text-sm text-white/70 mb-2">累计比分</p>
            <div class="grid grid-cols-4 gap-2">
              <div 
                v-for="seat in [0, 1, 2, 3]"
                :key="seat"
                :class="[
                  'p-2 rounded text-center',
                  seat === mySeat ? 'bg-gold/30 border border-gold' : 'bg-white/10'
                ]"
              >
                <p class="text-xs truncate" :class="seat === mySeat ? 'text-gold' : 'text-white/70'">
                  {{ gameState?.players?.[seat]?.nickname?.[0] || `P${seat + 1}` }}
                </p>
                <p class="text-lg font-bold" :class="gameResult.playerTotalScores[seat] >= 0 ? 'text-green-400' : 'text-red-400'">
                  {{ gameResult.playerTotalScores[seat] > 0 ? '+' : '' }}{{ gameResult.playerTotalScores[seat] }}
                </p>
              </div>
            </div>
          </div>

          <!-- 本局得分详情（队伍模式） -->
          <div v-if="gameResult.gameMode !== 'solo'" class="space-y-2">
            <div
              v-for="(score, team) in gameResult.scores"
              :key="team"
              :class="[
                'p-3 rounded-lg',
                String(team) === String(myTeam) ? 'bg-gold/20 border border-gold' : 'bg-white/10'
              ]"
            >
              <p class="font-bold">
                {{ String(team) === '0' ? 'A队' : 'B队' }}
                <span class="text-sm text-white/70">
                  ({{ getResultTeamPlayers(Number(team)) }})
                </span>
              </p>
              <p class="text-2xl" :class="score.total >= 0 ? 'text-green-400' : 'text-red-400'">
                {{ score.total > 0 ? '+' : '' }}{{ score.total }}
              </p>
              
              <!-- 队员详情（分开显示每个玩家的得分） -->
              <div class="mt-2 space-y-2">
                <div v-for="seat in (String(team) === '0' ? [0, 2] : [1, 3])" :key="seat" class="text-xs bg-black/20 rounded p-2">
                  <div class="flex justify-between items-center">
                    <p class="font-bold text-white/80">
                      {{ gameResult.players?.[seat]?.nickname || `P${seat + 1}` }}
                      <span v-if="(gameResult as any).playerDetails?.[seat]?.fullCircle" class="text-purple-400">(满圈)</span>
                    </p>
                    <!-- 显示该玩家个人得分 -->
                    <p class="text-lg font-bold" :class="getPlayerRoundScore(seat) >= 0 ? 'text-green-400' : 'text-red-400'">
                      {{ getPlayerRoundScore(seat) > 0 ? '+' : '' }}{{ getPlayerRoundScore(seat) }}
                    </p>
                  </div>
                  <!-- 该玩家获得的特殊牌 -->
                  <div class="text-white/60 mt-1 space-y-0.5">
                    <template v-if="(gameResult as any).playerDetails?.[seat]?.hasPig">
                      <p class="text-red-300">
                        🐷 猪 ♠Q 
                        <span class="text-white/40">
                          ({{ (gameResult as any).playerDetails?.[seat]?.fullCircle ? (gameResult.exposedCards?.pig?.exposed ? '+200' : '+100') : (gameResult.exposedCards?.pig?.exposed ? '-200' : '-100') }})
                        </span>
                      </p>
                    </template>
                    <template v-if="(gameResult as any).playerDetails?.[seat]?.hasSheep">
                      <p class="text-yellow-300">
                        🐑 羊 ♦J <span class="text-white/40">({{ gameResult.exposedCards?.sheep?.exposed ? '+200' : '+100' }})</span>
                      </p>
                    </template>
                    <template v-if="(gameResult as any).playerDetails?.[seat]?.hasTransformer">
                      <p class="text-purple-300">
                        ⚡ 变压器 ♣10 <span class="text-white/40">(×{{ gameResult.exposedCards?.transformer?.exposed ? 4 : 2 }})</span>
                      </p>
                    </template>
                    <template v-if="(gameResult as any).playerDetails?.[seat]?.hasAllHearts">
                      <p class="text-pink-300">
                        ♥ 红桃全收 13张 <span class="text-white/40">({{ gameResult.exposedCards?.heart?.exposed ? '+400' : '+200' }})</span>
                      </p>
                    </template>
                    <template v-else-if="(gameResult as any).playerDetails?.[seat]?.heartsStr">
                      <p class="text-pink-300">
                        ♥ 红桃 {{ (gameResult as any).playerDetails?.[seat]?.heartsStr }} <span class="text-white/40">({{ (gameResult as any).playerDetails?.[seat]?.heartCount }}张)</span>
                      </p>
                    </template>
                    <template v-if="!(gameResult as any).playerDetails?.[seat]?.hasPig && 
                             !(gameResult as any).playerDetails?.[seat]?.hasSheep && 
                             !(gameResult as any).playerDetails?.[seat]?.hasTransformer && 
                             !(gameResult as any).playerDetails?.[seat]?.hasAllHearts &&
                             !(gameResult as any).playerDetails?.[seat]?.heartsStr">
                      <p class="text-white/40">-</p>
                    </template>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 单打独斗模式本局得分（四列显示） -->
          <div v-if="gameResult.gameMode === 'solo' && gameResult.soloScores" class="space-y-2">
            <!-- 猪羊满圈提示 -->
            <div v-if="(gameResult as any).fullCircle" class="text-center">
              <span class="inline-block px-3 py-1 bg-purple-500/30 border border-purple-500/50 rounded-full text-xs text-purple-300">
                🏆 猪羊满圈！{{ gameResult.players?.[(gameResult as any).fullCircleHolder]?.nickname }}获得猪羊，全正分结算
              </span>
            </div>
            <div class="grid grid-cols-4 gap-2">
              <div
                v-for="seat in [0, 1, 2, 3]"
                :key="seat"
                :class="[
                  'p-2 rounded-lg text-center',
                  seat === mySeat ? 'bg-gold/20 border border-gold' : 'bg-white/10',
                  (gameResult.soloScores as any)?.[seat]?.raw?.fullCircle ? 'border-2 border-purple-400' : ''
                ]"
              >
                <p class="text-xs font-bold mb-1" :class="seat === mySeat ? 'text-gold' : 'text-white/70'">
                  {{ gameResult.players?.[seat]?.nickname || `P${seat + 1}` }}
                </p>
                <p class="text-xl font-bold" :class="(gameResult.soloScores as any)?.[seat]?.total >= 0 ? 'text-green-400' : 'text-red-400'">
                  {{ (gameResult.soloScores as any)?.[seat]?.total > 0 ? '+' : '' }}{{ (gameResult.soloScores as any)?.[seat]?.total || 0 }}
                </p>
                <div class="text-[10px] text-white/60 mt-1 space-y-0.5">
                  <!-- 猪 -->
                  <p v-if="(gameResult as any).playerDetails?.[seat]?.hasPig" :class="(gameResult as any).playerDetails?.[seat]?.fullCircle ? 'text-green-300' : 'text-red-300'">
                    🐷 {{ (gameResult as any).playerDetails?.[seat]?.fullCircle ? '满圈' : '' }}
                  </p>
                  <!-- 羊 -->
                  <p v-if="(gameResult as any).playerDetails?.[seat]?.hasSheep" class="text-yellow-300">
                    🐑
                  </p>
                  <!-- 变压器 -->
                  <p v-if="(gameResult as any).playerDetails?.[seat]?.hasTransformer" class="text-purple-300">
                    ⚡×{{ (gameResult as any).exposedCards?.transformer?.exposed ? 4 : 2 }}
                  </p>
                  <!-- 红桃 -->
                  <p v-if="(gameResult as any).playerDetails?.[seat]?.hasAllHearts" class="text-pink-300">
                    ♥全13张
                  </p>
                  <p v-else-if="(gameResult as any).playerDetails?.[seat]?.heartsStr" class="text-pink-300">
                    ♥{{ (gameResult as any).playerDetails?.[seat]?.heartsStr }}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div class="flex gap-3">
            <button
              @click="backToLobby"
              class="flex-1 py-3 rounded-lg border border-white/20 text-white hover:bg-white/10"
            >
              返回大厅
            </button>
            <!-- 非观战者才能看到再来一局按钮 -->
            <button
              v-if="!isSpectator"
              @click="playAgain"
              class="flex-1 btn-gold"
            >
              {{ gameResult.continueGame ? '查看' : '再来一局' }}
            </button>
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
import { ArrowLeft, Eye, Mic, MicOff, MicVocal } from 'lucide-vue-next'
import CardComponent from '../components/Card.vue'
import axios from 'axios'
import { voiceControl, VoiceCommand, VoiceControlService } from '../services/voiceControl'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const gameStore = useGameStore()

const roomId = route.params.id as string
const loading = ref(true)
const error = ref('')
const playing = ref(false)
const exposed = ref({ pig: false, sheep: false, transformer: false, heart: false })
const selectedExposeCards = ref<string[]>([])

// 围观相关
const isSpectator = ref(false)
const targetSeat = ref<number | null>(null)

// 屏幕自适应：牌尺寸和按钮定位
const screenWidth = ref(window.innerWidth)
const CARD_GAP = 4
const PADDING_H = 16
const CARD_ASPECT_RATIO = 1.35
const CARD_POPUP_OFFSET = 12  // 选中牌弹出的偏移量（与Card.vue中 -translate-y-3 对应）

// 心跳相关
let heartbeatInterval: number | null = null
let heartbeatIntervalMs = 30000  // 默认30秒

// 启动心跳（从服务端获取间隔配置）
const startHeartbeat = async () => {
  if (heartbeatInterval) return
  
  // 从服务端获取心跳配置
  try {
    const config = await socketService.fetchConfig()
    if (config?.heartbeat?.clientInterval) {
      heartbeatIntervalMs = config.heartbeat.clientInterval
      console.log(`[Game.vue] 获取到心跳配置: ${heartbeatIntervalMs}ms`)
    }
  } catch (err) {
    console.error('[Game.vue] 获取心跳配置失败，使用默认值:', err)
  }
  
  console.log(`[Game.vue] 启动心跳检测，间隔: ${heartbeatIntervalMs}ms`)
  heartbeatInterval = window.setInterval(() => {
    socketService.sendHeartbeat(roomId)
  }, heartbeatIntervalMs)
  // 立即发送一次
  socketService.sendHeartbeat(roomId)
}

// 停止心跳
const stopHeartbeat = () => {
  if (heartbeatInterval) {
    console.log('[Game.vue] 停止心跳检测')
    window.clearInterval(heartbeatInterval)
    heartbeatInterval = null
  }
}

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

// 语音控制相关状态
const voiceSupported = ref(false)                            // 语音功能是否可用（浏览器+网络）
const isVoiceListening = ref(false)                           // 是否正在监听
const voiceMessage = ref('')                                 // 语音提示消息
const voicePendingCard = ref<any>(null)                      // 待确认的牌
const showVoiceConfirm = ref(false)                          // 显示语音确认弹窗

// 语音功能是否启用（需要浏览器支持且网络可达）
const voiceEnabled = computed(() => voiceSupported.value)

// 获取被观战的玩家名称
const watchedPlayerName = computed(() => {
  if (targetSeat.value === null || !gameState.value?.players) {
    return '未知玩家'
  }
  const player = gameState.value.players[targetSeat.value]
  return player?.nickname || '未知玩家'
})

const gameState = computed(() => gameStore.gameState)
const myHand = computed(() => gameStore.myHand)
const selectedCard = computed(() => gameStore.selectedCard)
const canPlay = computed(() => {
  const result = gameStore.canPlay
  console.log('[canPlay]', result, 'mySeat:', mySeat.value, 'isMyTurn:', gameStore.isMyTurn, 'state:', gameState.value?.state)
  return result
})
const canExpose = computed(() => {
  const result = gameStore.canExpose
  console.log('=== canExpose ===', result, 'state:', gameState.value?.state)
  return result
})
const myTeam = computed(() => gameStore.myTeam)
const gameResult = computed(() => {
  const result = gameStore.gameResult
  console.log('[gameResult]', JSON.stringify(result))
  console.log('[gameResult] gameMode:', result?.gameMode)
  console.log('[gameResult] scores:', JSON.stringify(result?.scores))
  console.log('[gameResult] scores[0]:', JSON.stringify(result?.scores?.[0]))
  console.log('[gameResult] scores[0].total:', result?.scores?.[0]?.total)
  console.log('[gameResult] scores[1]:', JSON.stringify(result?.scores?.[1]))
  console.log('[gameResult] scores[1].total:', result?.scores?.[1]?.total)
  console.log('[gameResult] soloScores:', JSON.stringify(result?.soloScores))
  console.log('[gameResult] playerDetails:', JSON.stringify(result?.playerDetails))
  return result
})

const mySeat = computed(() => {
  // 直接使用 gameStore 中的 mySeat
  const seat = gameStore.mySeat
  console.log('[Game.vue mySeat]', seat, 'currentPlayer:', gameState.value?.currentPlayer, 'userId:', userStore.user?.id)
  return seat
})

const currentPlayerInfo = computed(() => {
  if (!gameState.value) return null
  return gameState.value.players[gameState.value.currentPlayer]
})

// ★ 牌宽度（自适应屏幕和手牌数量）
const cardWidth = computed(() => {
  const count = myHand.value.length || 1
  const availableWidth = screenWidth.value - PADDING_H * 2
  let w = Math.floor((availableWidth - (count - 1) * CARD_GAP) / count)
  return Math.min(72, Math.max(40, w))
})

// ★ 出牌按钮横向位置（选中牌弹出后的左边缘）
const playButtonLeft = computed(() => {
  if (!selectedCard.value) return 0
  const idx = myHand.value.findIndex((c: any) => c.key === selectedCard.value.key)
  if (idx < 0) return 0
  return PADDING_H + idx * (cardWidth.value + CARD_GAP)
})

// ★ 出牌按钮纵向位置（牌弹出后的上方）
const playButtonBottom = computed(() => {
  return Math.floor(cardWidth.value * CARD_ASPECT_RATIO) + CARD_POPUP_OFFSET + 8
})

// ★ 出牌按钮显示条件：轮到自己 + 已选牌 + 出牌阶段
const showPlayButton = computed(() => {
  return canPlay.value && selectedCard.value !== null && gameState.value?.state === 'playing'
})

// ★ 底部信息条：自己的玩家数据
const myPlayerData = computed(() => gameState.value?.players[mySeat.value])

// 窗口尺寸变化处理
const handleResize = () => {
  screenWidth.value = window.innerWidth
}

// 获取指定位置的玩家（相对于自己的位置）
const getPlayerAtPosition = (position: number) => {
  if (mySeat.value === -1 || !gameState.value) return null
  const seatIndex = (mySeat.value + position) % 4
  const player = gameState.value.players[seatIndex]
  console.log(`[getPlayerAtPosition] position:${position} mySeat:${mySeat.value} seatIndex:${seatIndex} player:${player?.nickname || 'null'}`)
  return player
}

const getPlayerPositionClass = (position: number) => {
  const classes = [
    'left-4 top-1/2 -translate-y-1/2',      // 左方 (position 1 = 左侧玩家)
    'top-4 left-1/2 -translate-x-1/2',      // 上方 (position 2 = 上方玩家)
    'right-4 top-1/2 -translate-y-1/2'      // 右方 (position 3 = 右侧玩家)
  ]
  return classes[position - 1]
}

const getPlayerClass = (player: any) => {
  if (!player) return 'bg-white/10 border-white/20'
  if (gameState.value?.currentPlayer === player.seat) {
    return 'bg-gold/50 border-gold animate-pulse'
  }
  return 'bg-white/20 border-white/30'
}

const getPlayedCardPosition = (playerSeat: number) => {
  const relativeSeat = (playerSeat - mySeat.value + 4) % 4
  const positions = [
    'bottom-0 left-1/2 -translate-x-1/2',   // 自己
    'left-0 top-1/2 -translate-y-1/2',      // 左
    'top-0 left-1/2 -translate-x-1/2',      // 上
    'right-0 top-1/2 -translate-y-1/2'      // 右
  ]
  return positions[relativeSeat]
}

const getCurrentPlayerIndicatorClass = () => {
  if (!gameState.value) return ''
  const relativeSeat = (gameState.value.currentPlayer - mySeat.value + 4) % 4
  console.log(`[getCurrentPlayerIndicatorClass] currentPlayer:${gameState.value.currentPlayer} mySeat:${mySeat.value} relativeSeat:${relativeSeat}`)
  const positions = [
    'bottom-20 left-1/2 -translate-x-1/2',
    'left-20 top-1/2 -translate-y-1/2',
    'top-20 left-1/2 -translate-x-1/2',
    'right-20 top-1/2 -translate-y-1/2'
  ]
  const positionNames = ['自己', '左', '上', '右']
  console.log(`[getCurrentPlayerIndicatorClass] position:${positionNames[relativeSeat]} css:${positions[relativeSeat]}`)
  return positions[relativeSeat]
}

const getSuitName = (suit: string) => {
  const names: Record<string, string> = {
    SPADE: '♠黑桃',
    HEART: '♥红桃',
    CLUB: '♣梅花',
    DIAMOND: '♦方块'
  }
  return names[suit] || suit
}

// 获取队伍的玩家名字（A队: 座位0,2；B队: 座位1,3）
const getTeamPlayers = (team: number) => {
  if (!gameState.value?.players) return ''
  
  const seats = team === 0 ? [0, 2] : [1, 3]
  const names = seats
    .map(seat => gameState.value?.players[seat]?.nickname || '')
    .filter(n => n)
  return names.join(', ')
}

// 获取比赛结果中的队伍玩家名字（用于游戏结束后的结算显示）
const getResultTeamPlayers = (team: number) => {
  console.log('[getResultTeamPlayers] team:', team, 'players:', gameResult.value?.players)
  if (!gameResult.value?.players) return ''
  
  const seats = team === 0 ? [0, 2] : [1, 3]
  console.log('[getResultTeamPlayers] seats:', seats)
  const names = seats
    .map(seat => {
      const name = gameResult.value?.players[seat]?.nickname || ''
      console.log(`[getResultTeamPlayers] seat ${seat}:`, name)
      return name
    })
    .filter(n => n)
  console.log('[getResultTeamPlayers] result:', names.join(', '))
  return names.join(', ')
}

// 获取玩家本局得分（从 soloScores 获取，因为那里有每个玩家的详细得分）
const getPlayerRoundScore = (seat: number) => {
  // soloScores 中存储了每个玩家的个人得分
  const soloScore = gameResult.value?.soloScores?.[seat]
  return soloScore?.total ?? 0
}

// 单打独斗模式得分颜色
const getSoloScoreClass = (seat: number) => {
  if (seat === mySeat.value) {
    return 'text-gold font-bold'
  }
  const team = seat % 2
  return team === 0 ? 'text-blue-400' : 'text-red-400'
}

// 获取玩家已得的特殊牌
const getPlayerSpecialCards = (seat: number) => {
  const playerScores = gameState.value?.scorePreview?.playerScores?.[seat]
  if (!playerScores) {
    return { hasPig: false, hasSheep: false, hasTransformer: false, heartCount: 0, currentScore: 0 }
  }
  return {
    hasPig: !!playerScores.pig,
    hasSheep: !!playerScores.sheep,
    hasTransformer: !!playerScores.transformer,
    heartCount: playerScores.heartCards?.length || 0,
    currentScore: playerScores.currentScore || 0
  }
}

// 获取得分颜色样式
const getPlayerScoreClass = (score: number) => {
  if (score > 0) return 'text-green-400'
  if (score < 0) return 'text-red-400'
  return 'text-white/30'
}

// 获取逼亮牌的名称
const getForcedExposeName = (type: string) => {
  const names: Record<string, string> = {
    'pig': '猪(♠Q)',
    'sheep': '羊(♦J)',
    'transformer': '变压器(♣10)',
    'heart': '红桃A(♥A)'
  }
  return names[type] || type
}

// 检查花色是否已被激活（有人出过该花色的牌）
const isSuitActivated = (suit: string) => {
  return gameState.value?.activatedSuits?.includes(suit) || false
}

const canSelectCard = (card: any) => {
  if (!gameState.value) return false
  
  // 如果是领出，可以出任意牌
  if (!gameState.value.leadSuit) return true
  
  // 如果有领出花色
  const hasLeadSuit = myHand.value.some(c => c.suit === gameState.value!.leadSuit)
  if (hasLeadSuit) {
    return card.suit === gameState.value.leadSuit
  }
  
  // 没有领出花色，可以出任意牌
  return true
}

const canExposeCard = (type: string) => {
  if (!canExpose.value) return false
  
  const cardMap: Record<string, any> = {
    pig: { suit: 'SPADE', rank: 'Q' },
    sheep: { suit: 'DIAMOND', rank: 'J' },
    transformer: { suit: 'CLUB', rank: '10' },
    heart: { suit: 'HEART', rank: 'A' }
  }
  
  const target = cardMap[type]
  if (!target) return false
  
  return myHand.value.some(c => c.suit === target.suit && c.rank === target.rank)
}

const selectCard = (card: any) => {
  if (!canPlay.value || !canSelectCard(card)) return
  gameStore.selectCard(gameStore.selectedCard?.key === card.key ? null : card)
}

const playCard = async () => {
  console.log('[playCard] selectedCard:', selectedCard.value, 'canPlay:', canPlay.value)
  if (!selectedCard.value) {
    console.log('[playCard] no selectedCard, returning')
    return
  }
  
  playing.value = true
  try {
    console.log('[playCard] calling socketService.playCard', roomId, selectedCard.value)
    await socketService.playCard(roomId, selectedCard.value)
    console.log('[playCard] success')
    gameStore.removeCardFromHand(selectedCard.value.key)
    gameStore.selectCard(null)
  } catch (err: any) {
    console.error('[playCard] error:', err)
    error.value = err.message || '出牌失败'
  } finally {
    playing.value = false
  }
}

// 语音控制：开始监听
const startVoiceControl = () => {
  if (!voiceControl.isSupported()) {
    voiceMessage.value = '当前浏览器不支持语音识别'
    return
  }
  
  if (isVoiceListening.value) {
    voiceControl.stop()
    return
  }
  
  voiceMessage.value = '请说：如"出红桃六"'
  voiceControl.start(
    (cmd: VoiceCommand) => {
      if (cmd.isValid && cmd.card) {
        // 检查手牌中是否有这张牌
        const card = VoiceControlService.findCardInHand(myHand.value, cmd.card.suit, cmd.card.rank)
        if (card) {
          // 检查这张牌是否可以打出
          const cardKey = card.key
          const canPlayThis = gameStore.canPlayCard(cardKey)
          if (canPlayThis) {
            voicePendingCard.value = card
            voiceMessage.value = cmd.message + '，是否出这张牌？'
            showVoiceConfirm.value = true
          } else {
            voiceMessage.value = cmd.message + '，这张牌不能出（需要跟牌或需要主牌）'
          }
        } else {
          voiceMessage.value = cmd.message + '，你手里没有这张牌'
        }
      } else {
        voiceMessage.value = cmd.message
      }
    },
    (status: string) => {
      isVoiceListening.value = status === 'listening'
    }
  )
}

// 语音控制：确认出牌
const confirmVoicePlay = async () => {
  if (!voicePendingCard.value) return
  
  showVoiceConfirm.value = false
  playing.value = true
  
  try {
    gameStore.selectCard(voicePendingCard.value)
    await socketService.playCard(roomId, voicePendingCard.value)
    gameStore.removeCardFromHand(voicePendingCard.value.key)
    gameStore.selectCard(null)
    voiceMessage.value = '出牌成功'
  } catch (err: any) {
    error.value = err.message || '出牌失败'
    voiceMessage.value = '出牌失败'
  } finally {
    playing.value = false
    voicePendingCard.value = null
  }
}

// 语音控制：取消出牌
const cancelVoicePlay = () => {
  showVoiceConfirm.value = false
  voicePendingCard.value = null
  voiceMessage.value = '已取消'
}

// 语音控制：停止监听
const stopVoiceControl = () => {
  voiceControl.stop()
  isVoiceListening.value = false
  voiceMessage.value = ''
}

const exposeCard = async (type: string) => {
  try {
    await socketService.exposeCard(roomId, type)
  } catch (err: any) {
    error.value = err.message || '亮牌失败'
  }
}

const toggleExposeCard = async (type: string) => {
  try {
    await socketService.exposeCard(roomId, type)
    // 更新本地选择状态
    const index = selectedExposeCards.value.indexOf(type)
    if (index === -1) {
      selectedExposeCards.value.push(type)
    } else {
      selectedExposeCards.value.splice(index, 1)
    }
  } catch (err: any) {
    error.value = err.message || '选择失败'
  }
}

const confirmExpose = async () => {
  try {
    await socketService.confirmExpose(roomId)
    // 确认后清空选择状态
    selectedExposeCards.value = []
  } catch (err: any) {
    error.value = err.message || '确认失败'
  }
}

const skipExpose = async () => {
  try {
    await socketService.skipExpose(roomId)
  } catch (err: any) {
    error.value = err.message || '操作失败'
  }
}

const fetchGameState = async () => {
  try {
    const response = await axios.get(`/api/rooms/${roomId}/game`, {
      headers: { Authorization: `Bearer ${userStore.token}` }
    })
    if (response.data.success) {
      const gameState = response.data.data.gameState
      console.log('=== fetchGameState ===');
      console.log('[fetchGameState] players:', gameState.players?.map((p: any, i: number) => p ? `${i}:${p.nickname}` : `${i}:null`).join(', '));
      console.log('[fetchGameState] currentPlayer:', gameState.currentPlayer, 'state:', gameState.state);
      // 设置房间信息
      gameStore.setRoom({ id: roomId })
      gameStore.setGameState(gameState)
      if (response.data.data.myHand) {
        gameStore.setMyHand(response.data.data.myHand)
      }
    }
  } catch (err) {
    console.error('获取游戏状态失败:', err)
  } finally {
    loading.value = false
  }
}

const leaveGame = async () => {
  await socketService.leaveRoom(roomId)
  router.push('/lobby')
}

const backToLobby = async () => {
  // 如果是观战者，先退出观战
  if (isSpectator.value) {
    socketService.leaveWatch(roomId)
    isSpectator.value = false
  } else {
    // 离开房间，清理服务端状态
    await socketService.leaveRoom(roomId)
  }
  gameStore.reset()
  router.push('/lobby')
}

// 确认离开座位（游戏中退出）
const confirmLeaveSeat = async () => {
  // 游戏已开始（state === 'playing'），不允许退出
  if (gameState.value?.state === 'playing') {
    alert('牌局正在进行中，无法离开\n\n请等待牌局结束后再离开')
    return
  }
  
  if (!confirm('确定要离开游戏吗？\n\n离开后你的座位将空出来，其他玩家可以加入。')) {
    return
  }
  
  console.log('[confirmLeaveSeat] 开始离开, roomId:', roomId, 'socket connected:', socketService.isConnected?.())
  
  try {
    await socketService.leaveSeat(roomId)
    console.log('[confirmLeaveSeat] 离开座位成功')
  } catch (err) {
    console.error('[confirmLeaveSeat] 离开座位失败:', err)
    alert('离开失败: ' + (err as Error).message)
    return
  }
  
  gameStore.reset()
  router.push('/lobby')
}

const playAgain = async () => {
  // 离开房间，确保清理服务端状态
  await socketService.leaveRoom(roomId)
  gameStore.reset()
  
  // 等待一小段时间让服务端完成重置
  await new Promise(resolve => setTimeout(resolve, 500))
  
  // 跳转到房间页面
  router.push(`/room/${roomId}`)
}

onMounted(async () => {
  // 初始化屏幕宽度并监听窗口变化（用于牌和按钮自适应定位）
  screenWidth.value = window.innerWidth
  window.addEventListener('resize', handleResize)

  // 检查是否是围观模式
  const watchMode = route.query.watch === 'true'
  const watchTargetSeat = route.query.targetSeat ? Number(route.query.targetSeat) : null

  await socketService.connect(userStore.token!)
  
  // 检测语音功能是否可用（浏览器支持 + 网络可达）
  voiceSupported.value = await voiceControl.checkAvailability()
  console.log('[Game.vue] 语音功能可用:', voiceSupported.value)
  
  // 监听被踢出观战事件
  socketService.onSpectatorKick((data: any) => {
    console.log('[Game.vue] 被踢出观战:', data)
    alert(data.reason || '游戏已结束，您已被移出观战')
    isSpectator.value = false
    gameStore.reset()
    router.push('/lobby')
  })
  
  if (watchMode) {
    // 围观模式
    isSpectator.value = true
    targetSeat.value = watchTargetSeat
    console.log('[Game.vue] 进入围观模式，目标座位:', watchTargetSeat)
    
    try {
      const data = await socketService.watchRoom(roomId, undefined, watchTargetSeat ?? undefined)
      console.log('[Game.vue] watchRoom 成功:', data)
      
      // 设置游戏状态
      if (data.gameState) {
        gameStore.setGameState(data.gameState)
      }
      userStore.setRoomId(roomId)
    } catch (e) {
      console.error('[Game.vue] watchRoom 失败:', e)
      error.value = (e as Error).message || '进入观战失败'
    }
  } else {
    // 正常模式：尝试加入房间（可能已在Room.vue中加入过）
    try {
      await socketService.joinRoom(roomId)
    } catch (e) {
      // 可能已加入房间，忽略错误
      console.log('joinRoom result:', (e as Error).message)
    }
    await fetchGameState()
    
    // 游戏已开始，启动心跳检测
    if (!isSpectator.value) {
      startHeartbeat()
    }
  }
})

onUnmounted(() => {
  // 移除窗口大小监听
  window.removeEventListener('resize', handleResize)

  // 停止心跳
  stopHeartbeat()
  
  // 围观者退出时调用 leaveWatch
  if (isSpectator.value) {
    socketService.leaveWatch(roomId)
  }
  // 退出语音
  if (isInVoice.value) {
    leaveVoiceRoom()
  }
  // 不在这里断开socket，因为可能还需要接收游戏结束消息
})

// 退出围观
const leaveWatch = () => {
  if (isSpectator.value) {
    socketService.leaveWatch(roomId)
    isSpectator.value = false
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

  // 添加本地音轨
  if (localStream.value) {
    localStream.value.getTracks().forEach(track => {
      pc.addTrack(track, localStream.value!)
    })
  }

  // 收集ICE候选
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socketService.voiceSendIceCandidate(roomId, targetSocketId, event.candidate)
    }
  }

  // 收到远程音轨
  pc.ontrack = (event) => {
    console.log('[Voice] 收到远程音轨 from', targetSocketId)
    // 播放远程音频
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
    // 获取麦克风权限
    const stream = await getLocalStream()
    if (!stream) return

    // 加入服务端语音
    const data = await socketService.voiceJoin(roomId)
    isInVoice.value = true
    voiceParticipants.value = data.participants || []

    console.log('[Voice] 加入语音成功，当前参与者:', voiceParticipants.value)

    // 与房间内已有的人建立连接
    for (const participant of voiceParticipants.value) {
      if (participant.socketId) {
        await createAndSendOffer(participant.socketId)
      }
    }

    // 监听新人加入
    socketService.onVoiceUserJoined((data) => {
      voiceParticipants.value = data.participants || []
      // 新人加入后，我们向他发送offer
      // 注意：对方会处理这个
    })

    socketService.onVoiceUserLeft((data) => {
      voiceParticipants.value = voiceParticipants.value.filter(p => p.userId !== data.userId)
      // 关闭peer连接
      const pc = peerConnections.value.get(data.userId)
      if (pc) {
        pc.close()
        peerConnections.value.delete(data.userId)
      }
    })

    // 监听offer/answer/ice
    socketService.onVoiceOffer(handleIncomingOffer)
    socketService.onVoiceAnswer(handleIncomingAnswer)
    socketService.onVoiceIceCandidate(handleIncomingIceCandidate)

  } catch (err) {
    console.error('[Voice] 加入语音失败:', err)
    alert('加入语音失败')
  }
}

// 创建并发送offer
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

// 处理收到的offer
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

// 处理收到的answer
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

// 处理收到的ICE候选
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

// 切换静音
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

// 离开语音
const leaveVoiceRoom = () => {
  // 关闭所有peer连接
  peerConnections.value.forEach(pc => pc.close())
  peerConnections.value.clear()

  // 停止本地流
  if (localStream.value) {
    localStream.value.getTracks().forEach(track => track.stop())
    localStream.value = null
  }

  // 通知服务端
  socketService.voiceLeave(roomId)

  isInVoice.value = false
  isMuted.value = false
  voiceParticipants.value = []
}
</script>

<template>
  <div class="min-h-screen p-4">
    <!-- 顶部栏 -->
    <div class="flex justify-between items-center mb-6">
      <button @click="$router.push('/')" class="text-white/70 hover:text-white">
        <ArrowLeft class="w-6 h-6" />
      </button>
      <h1 class="text-2xl font-bold text-gold">游戏规则</h1>
      <div class="w-6"></div>
    </div>

    <div class="space-y-4 max-w-2xl mx-auto">
      <!-- 基本规则 -->
      <div class="glass p-4">
        <h2 class="text-xl font-bold text-gold mb-3">基本规则</h2>
        <ul class="space-y-2 text-white/80 text-sm">
          <li>• 使用一副扑克牌，去掉大小王，共52张</li>
          <li>• 四人游戏，每人发13张牌</li>
          <li>• 座位1（玩家座位）和座位3（玩家对面）为A队，座位2和座位4为B队</li>
          <li>• 每轮由领出者先出牌，其他人按逆时针出牌</li>
          <li>• 有领出花色必须跟，无则可垫任意牌</li>
          <li>• 同花色最大者收本轮所有牌</li>
        </ul>
      </div>

      <!-- 得分规则 -->
      <div class="glass p-4">
        <h2 class="text-xl font-bold text-gold mb-3">得分规则</h2>
        <div class="space-y-3">
          <div class="flex items-center gap-3 p-2 bg-black/20 rounded">
            <span class="text-2xl">♠Q</span>
            <div>
              <p class="font-bold">猪（黑桃Q）</p>
              <p class="text-sm text-white/60">获得则玩家记 -100分</p>
            </div>
          </div>
          
          <div class="flex items-center gap-3 p-2 bg-black/20 rounded">
            <span class="text-2xl">♦J</span>
            <div>
              <p class="font-bold">羊（方块J）</p>
              <p class="text-sm text-white/60">获得则玩家记 +100分</p>
            </div>
          </div>
          
          <div class="flex items-center gap-3 p-2 bg-black/20 rounded">
            <span class="text-2xl">♣10</span>
            <div>
              <p class="font-bold">变压器（梅花10）</p>
              <p class="text-sm text-white/60">玩家得分翻倍</p>
            </div>
          </div>
          
          <div class="flex items-center gap-3 p-2 bg-black/20 rounded">
            <span class="text-2xl">♥</span>
            <div>
              <p class="font-bold">红桃</p>
              <p class="text-sm text-white/60">A:-50分,K:-40分,Q:-30分,J:-20分,5~10:-10分,2~4:不计分，单个玩家收全13张则 +200分</p>
            </div>
          </div>
        </div>
      </div>

      <!-- 特殊规则 -->
      <div class="glass p-4">
        <h2 class="text-xl font-bold text-gold mb-3">特殊规则</h2>
        <ul class="space-y-2 text-white/80 text-sm">
          <li>• <strong>亮牌：</strong>发牌后可选择亮猪/羊/变压器/红桃A，亮后对应得分翻倍</li>
          <li>• <strong>变压器加倍：</strong>获得梅花10的玩家，最终总分翻倍</li>
          <li>• <strong>红桃全收奖励：</strong>单个玩家收齐13张红桃，红桃得分翻正为+200分</li>
          <li>• <strong>胜负判定：</strong>正分越高或负分越低则获胜</li>
        </ul>
      </div>

      <!-- 积分规则 -->
      <div class="glass p-4">
        <h2 class="text-xl font-bold text-gold mb-3">积分规则</h2>
        <ul class="space-y-2 text-white/80 text-sm">
          <li>• 获胜队伍：每人 +10分</li>
          <li>• 失败队伍：每人 -5分</li>
          <li>• 亮牌/变压器翻倍获胜：额外 +5分</li>
          <li>• AI对战：获胜得基础分，失败不扣分</li>
        </ul>
      </div>

      <!-- 技巧提示 -->
      <div class="glass p-4">
        <h2 class="text-xl font-bold text-gold mb-3">新手技巧</h2>
        <ul class="space-y-2 text-white/80 text-sm">
          <li>• 尽量避免收猪（黑桃Q）和红桃</li>
          <li>• 争取收羊（方块J）获得正分</li>
          <li>• 注意变压器（梅花10）的翻倍效果</li>
          <li>• 与搭档配合，互相垫牌</li>
          <li>• 记住已出的关键牌位置</li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
</script>

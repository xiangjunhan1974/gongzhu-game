<template>
  <div class="min-h-screen p-4">
    <!-- 顶部栏 -->
    <div class="flex justify-between items-center mb-6">
      <button @click="$router.push('/')" class="text-white/70 hover:text-white">
        <ArrowLeft class="w-6 h-6" />
      </button>
      <h1 class="text-2xl font-bold text-gold">排行榜</h1>
      <div class="w-6"></div>
    </div>

    <!-- 榜单类型切换 -->
    <div class="flex gap-2 mb-6">
      <button
        v-for="type in rankTypes"
        :key="type.value"
        @click="currentType = type.value"
        :class="[
          'flex-1 py-2 rounded-lg text-sm font-medium transition-all',
          currentType === type.value
            ? 'bg-gold text-black'
            : 'bg-white/10 text-white/70 hover:bg-white/20'
        ]"
      >
        {{ type.label }}
      </button>
    </div>

    <!-- 榜单内容 -->
    <div class="space-y-2">
      <div v-if="loading" class="text-center py-8 text-white/50">
        加载中...
      </div>

      <div
        v-for="(user, index) in rankings"
        :key="user.id"
        :class="[
          'glass p-4 flex items-center gap-4',
          user.id === currentUserId ? 'border-gold border-2' : ''
        ]"
      >
        <!-- 排名 -->
        <div class="w-10 text-center">
          <span
            :class="[
              'text-xl font-bold',
              index === 0 ? 'text-yellow-400' :
              index === 1 ? 'text-gray-300' :
              index === 2 ? 'text-amber-600' :
              'text-white/60'
            ]"
          >
            {{ user.rank }}
          </span>
        </div>

        <!-- 头像 -->
        <div class="w-12 h-12 rounded-full bg-gold flex items-center justify-center text-black font-bold text-lg">
          {{ user.nickname?.[0] || '?' }}
        </div>

        <!-- 信息 -->
        <div class="flex-1">
          <p class="font-bold">{{ user.nickname }}</p>
          <p class="text-xs text-white/60">
            胜率 {{ user.win_rate }}% · {{ user.games_played }}局
          </p>
        </div>

        <!-- 积分 -->
        <div class="text-right">
          <p class="text-xl font-bold text-gold">{{ user.score }}</p>
          <p class="text-xs text-white/50">{{ user.wins }}胜 {{ user.losses }}负</p>
        </div>
      </div>

      <div v-if="!loading && rankings.length === 0" class="text-center py-8 text-white/50">
        暂无数据
      </div>
    </div>

    <!-- 我的排名 -->
    <div v-if="myRank" class="mt-6 glass p-4 border-gold border-2">
      <p class="text-sm text-white/60 mb-2">我的排名</p>
      <div class="flex items-center gap-4">
        <div class="w-10 text-center">
          <span class="text-xl font-bold text-gold">{{ myRank.rank }}</span>
        </div>
        <div class="w-12 h-12 rounded-full bg-gold flex items-center justify-center text-black font-bold text-lg">
          {{ myRank.nickname?.[0] || '?' }}
        </div>
        <div class="flex-1">
          <p class="font-bold">{{ myRank.nickname }}</p>
          <p class="text-xs text-white/60">
            胜率 {{ myRank.win_rate }}% · {{ myRank.games_played }}局
          </p>
        </div>
        <div class="text-right">
          <p class="text-xl font-bold text-gold">{{ myRank.score }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useUserStore } from '../stores/user'
import { ArrowLeft } from 'lucide-vue-next'
import axios from 'axios'

const userStore = useUserStore()

const rankTypes = [
  { label: '总榜', value: 'total' },
  { label: '胜场', value: 'wins' },
  { label: '胜率', value: 'winRate' }
]

const currentType = ref('total')
const rankings = ref<any[]>([])
const loading = ref(false)

const currentUserId = computed(() => userStore.user?.id)

const myRank = computed(() => {
  return rankings.value.find(r => r.id === currentUserId.value)
})

const fetchRankings = async () => {
  loading.value = true
  try {
    const response = await axios.get(`/api/users/ranking?type=${currentType.value}&limit=50`)
    if (response.data.success) {
      rankings.value = response.data.data.users
    }
  } catch (err) {
    console.error('获取排行榜失败:', err)
  } finally {
    loading.value = false
  }
}

watch(currentType, fetchRankings)

onMounted(fetchRankings)
</script>

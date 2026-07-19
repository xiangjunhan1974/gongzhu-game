<template>
  <div class="dashboard">
    <!-- 统计卡片 -->
    <el-row :gutter="20" class="stats-row">
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-icon" style="background: #409EFF;">
            <el-icon><User /></el-icon>
          </div>
          <div class="stat-info">
            <p class="stat-label">总用户数</p>
            <p class="stat-value">{{ stats.totalUsers }}</p>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-icon" style="background: #67C23A;">
            <el-icon><Trophy /></el-icon>
          </div>
          <div class="stat-info">
            <p class="stat-label">总牌局数</p>
            <p class="stat-value">{{ stats.totalGames }}</p>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-icon" style="background: #E6A23C;">
            <el-icon><View /></el-icon>
          </div>
          <div class="stat-info">
            <p class="stat-label">在线人数</p>
            <p class="stat-value">{{ stats.onlineUsers }}</p>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="6">
        <el-card class="stat-card">
          <div class="stat-icon" style="background: #F56C6C;">
            <el-icon><Calendar /></el-icon>
          </div>
          <div class="stat-info">
            <p class="stat-label">今日对局</p>
            <p class="stat-value">{{ stats.todayGames }}</p>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 图表区域 -->
    <el-row :gutter="20" class="chart-row">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>近7天游戏趋势</span>
          </template>
          <v-chart class="chart" :option="trendChartOption" autoresize />
        </el-card>
      </el-col>
      
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>用户增长趋势</span>
          </template>
          <div class="placeholder-chart">
            <p>图表数据加载中...</p>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 最近牌局 -->
    <el-card class="recent-games">
      <template #header>
        <div class="card-header">
          <span>最近牌局</span>
          <el-button text @click="$router.push('/games')">查看全部</el-button>
        </div>
      </template>
      
      <el-table :data="recentGames" style="width: 100%">
        <el-table-column prop="room_id" label="房间号" width="100" />
        <el-table-column label="玩家" min-width="200">
          <template #default="{ row }">
            <span v-for="(player, index) in row.players" :key="index">
              {{ player.nickname }}{{ index < row.players.length - 1 ? '、' : '' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="获胜方" width="100">
          <template #default="{ row }">
            <el-tag :type="row.result.winner === 0 ? 'primary' : 'danger'">
              {{ row.result.winner === 0 ? 'A队' : 'B队' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import axios from 'axios'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent, LegendComponent])

const stats = ref({
  totalUsers: 0,
  totalGames: 0,
  onlineUsers: 0,
  todayGames: 0
})

const weeklyTrend = ref<any[]>([])
const recentGames = ref<any[]>([])

const trendChartOption = computed(() => ({
  tooltip: {
    trigger: 'axis'
  },
  xAxis: {
    type: 'category',
    data: weeklyTrend.value.map(item => item.date)
  },
  yAxis: {
    type: 'value'
  },
  series: [{
    data: weeklyTrend.value.map(item => item.count),
    type: 'line',
    smooth: true,
    areaStyle: {
      color: {
        type: 'linear',
        x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [
          { offset: 0, color: 'rgba(64, 158, 255, 0.3)' },
          { offset: 1, color: 'rgba(64, 158, 255, 0.05)' }
        ]
      }
    },
    itemStyle: {
      color: '#409EFF'
    }
  }]
}))

const formatDate = (date: string) => {
  return new Date(date).toLocaleString('zh-CN')
}

const fetchDashboardData = async () => {
  try {
    const response = await axios.get('/api/admin/dashboard')
    if (response.data.success) {
      stats.value = response.data.data.stats
      weeklyTrend.value = response.data.data.weeklyTrend
    }
  } catch (err) {
    console.error('获取仪表盘数据失败:', err)
  }
}

const fetchRecentGames = async () => {
  try {
    const response = await axios.get('/api/admin/games?limit=5')
    if (response.data.success) {
      recentGames.value = response.data.data.games
    }
  } catch (err) {
    console.error('获取最近牌局失败:', err)
  }
}

onMounted(() => {
  fetchDashboardData()
  fetchRecentGames()
})
</script>

<style scoped>
.dashboard {
  padding: 0;
}

.stats-row {
  margin-bottom: 20px;
}

.stat-card {
  display: flex;
  align-items: center;
  padding: 10px;
}

.stat-icon {
  width: 60px;
  height: 60px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 28px;
  margin-right: 15px;
}

.stat-info {
  flex: 1;
}

.stat-label {
  margin: 0;
  color: #909399;
  font-size: 14px;
}

.stat-value {
  margin: 5px 0 0;
  font-size: 28px;
  font-weight: bold;
  color: #303133;
}

.chart-row {
  margin-bottom: 20px;
}

.chart {
  height: 300px;
}

.placeholder-chart {
  height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #909399;
}

.recent-games {
  margin-top: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>

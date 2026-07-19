<template>
  <div class="games-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>牌局管理</span>
          <div class="header-actions">
            <el-date-picker
              v-model="dateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              style="width: 250px; margin-right: 10px"
              @change="handleDateChange"
            />
            <el-button @click="fetchGames">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="games"
        style="width: 100%"
      >
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="room_id" label="房间号" width="100" />
        <el-table-column label="玩家" min-width="250">
          <template #default="{ row }">
            <div class="players-list">
              <el-tag
                v-for="(player, index) in row.players"
                :key="index"
                size="small"
                :type="player.team === 0 ? 'primary' : 'danger'"
                class="player-tag"
              >
                {{ player.nickname }}{{ player.isAI ? '(AI)' : '' }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="获胜方" width="100">
          <template #default="{ row }">
            <el-tag :type="row.result.winner === 0 ? 'primary' : 'danger'" effect="dark">
              {{ row.result.winner === 0 ? 'A队' : 'B队' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="A队得分" width="100">
          <template #default="{ row }">
            <span :class="row.result.scores[0].total >= 0 ? 'text-success' : 'text-danger'">
              {{ row.result.scores[0].total > 0 ? '+' : '' }}{{ row.result.scores[0].total }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="B队得分" width="100">
          <template #default="{ row }">
            <span :class="row.result.scores[1].total >= 0 ? 'text-success' : 'text-danger'">
              {{ row.result.scores[1].total > 0 ? '+' : '' }}{{ row.result.scores[1].total }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="viewGame(row)">
              详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <!-- 牌局详情弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      title="牌局详情"
      width="700px"
    >
      <div v-if="selectedGame" class="game-detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="房间号">{{ selectedGame.room_id }}</el-descriptions-item>
          <el-descriptions-item label="时间">
            {{ formatDate(selectedGame.created_at) }}
          </el-descriptions-item>
          <el-descriptions-item label="获胜方">
            <el-tag :type="selectedGame.result.winner === 0 ? 'primary' : 'danger'" effect="dark">
              {{ selectedGame.result.winner === 0 ? 'A队' : 'B队' }}
            </el-tag>
          </el-descriptions-item>
        </el-descriptions>

        <h4 class="section-title">玩家信息</h4>
        <el-table :data="selectedGame.players" size="small" border>
          <el-table-column prop="nickname" label="昵称" />
          <el-table-column label="队伍" width="80">
            <template #default="{ row }">
              <el-tag :type="row.team === 0 ? 'primary' : 'danger'" size="small">
                {{ row.team === 0 ? 'A队' : 'B队' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="80">
            <template #default="{ row }">
              {{ row.isAI ? 'AI' : '玩家' }}
            </template>
          </el-table-column>
        </el-table>

        <h4 class="section-title">得分详情</h4>
        <el-row :gutter="20">
          <el-col :span="12">
            <el-card :class="selectedGame.result.winner === 0 ? 'winner-card' : ''">
              <template #header>
                <span>A队得分</span>
              </template>
              <div class="score-display">
                <span class="score-value" :class="selectedGame.result.scores[0].total >= 0 ? 'text-success' : 'text-danger'">
                  {{ selectedGame.result.scores[0].total > 0 ? '+' : '' }}{{ selectedGame.result.scores[0].total }}
                </span>
              </div>
              <div class="score-details">
                <p v-for="detail in selectedGame.result.scores[0].details" :key="detail.card" class="detail-item">
                  {{ detail.card }}: {{ detail.score > 0 ? '+' : '' }}{{ detail.score }}
                  <el-tag v-if="detail.exposed" size="small" type="warning">亮</el-tag>
                </p>
              </div>
            </el-card>
          </el-col>
          <el-col :span="12">
            <el-card :class="selectedGame.result.winner === 1 ? 'winner-card' : ''">
              <template #header>
                <span>B队得分</span>
              </template>
              <div class="score-display">
                <span class="score-value" :class="selectedGame.result.scores[1].total >= 0 ? 'text-success' : 'text-danger'">
                  {{ selectedGame.result.scores[1].total > 0 ? '+' : '' }}{{ selectedGame.result.scores[1].total }}
                </span>
              </div>
              <div class="score-details">
                <p v-for="detail in selectedGame.result.scores[1].details" :key="detail.card" class="detail-item">
                  {{ detail.card }}: {{ detail.score > 0 ? '+' : '' }}{{ detail.score }}
                  <el-tag v-if="detail.exposed" size="small" type="warning">亮</el-tag>
                </p>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import axios from 'axios'

const games = ref<any[]>([])
const loading = ref(false)
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const dateRange = ref<[Date, Date] | null>(null)
const dialogVisible = ref(false)
const selectedGame = ref<any>(null)

const formatDate = (date: string) => {
  return new Date(date).toLocaleString('zh-CN')
}

const fetchGames = async () => {
  loading.value = true
  try {
    const params: any = {
      page: currentPage.value,
      limit: pageSize.value
    }
    
    if (dateRange.value) {
      params.startDate = dateRange.value[0].toISOString().split('T')[0]
      params.endDate = dateRange.value[1].toISOString().split('T')[0]
    }
    
    const response = await axios.get('/api/admin/games', { params })
    if (response.data.success) {
      games.value = response.data.data.games
      total.value = response.data.data.pagination.total
    }
  } catch (err) {
    console.error('获取牌局列表失败:', err)
  } finally {
    loading.value = false
  }
}

const handleDateChange = () => {
  currentPage.value = 1
  fetchGames()
}

const handleSizeChange = (val: number) => {
  pageSize.value = val
  fetchGames()
}

const handleCurrentChange = (val: number) => {
  currentPage.value = val
  fetchGames()
}

const viewGame = (game: any) => {
  selectedGame.value = game
  dialogVisible.value = true
}

onMounted(fetchGames)
</script>

<style scoped>
.games-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-actions {
  display: flex;
  align-items: center;
}

.players-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.player-tag {
  margin-right: 5px;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.text-success {
  color: #67C23A;
}

.text-danger {
  color: #F56C6C;
}

.game-detail {
  padding: 10px;
}

.section-title {
  margin: 20px 0 10px;
  font-size: 16px;
  font-weight: bold;
  color: #303133;
}

.winner-card {
  border: 2px solid #67C23A;
}

.score-display {
  text-align: center;
  padding: 20px 0;
}

.score-value {
  font-size: 36px;
  font-weight: bold;
}

.score-details {
  padding: 10px;
}

.detail-item {
  margin: 5px 0;
  font-size: 14px;
}
</style>

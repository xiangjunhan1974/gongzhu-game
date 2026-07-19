<template>
  <div class="users-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>玩家管理</span>
          <el-input
            v-model="searchQuery"
            placeholder="搜索用户名/昵称"
            style="width: 250px"
            clearable
            @keyup.enter="handleSearch"
          >
            <template #append>
              <el-button @click="handleSearch">
                <el-icon><Search /></el-icon>
              </el-button>
            </template>
          </el-input>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="users"
        style="width: 100%"
      >
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="username" label="用户名" width="150" />
        <el-table-column prop="nickname" label="昵称" width="150" />
        <el-table-column prop="score" label="积分" width="100" sortable />
        <el-table-column label="胜率" width="100">
          <template #default="{ row }">
            {{ row.games_played > 0 ? Math.round((row.wins / row.games_played) * 100) : 0 }}%
          </template>
        </el-table-column>
        <el-table-column prop="wins" label="胜场" width="80" />
        <el-table-column prop="losses" label="负场" width="80" />
        <el-table-column prop="games_played" label="总局数" width="100" />
        <el-table-column prop="created_at" label="注册时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="viewUser(row)">
              查看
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

    <!-- 用户详情弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      title="用户详情"
      width="600px"
    >
      <el-descriptions :column="2" border v-if="selectedUser">
        <el-descriptions-item label="ID">{{ selectedUser.id }}</el-descriptions-item>
        <el-descriptions-item label="用户名">{{ selectedUser.username }}</el-descriptions-item>
        <el-descriptions-item label="昵称">{{ selectedUser.nickname }}</el-descriptions-item>
        <el-descriptions-item label="积分">{{ selectedUser.score }}</el-descriptions-item>
        <el-descriptions-item label="胜场">{{ selectedUser.wins }}</el-descriptions-item>
        <el-descriptions-item label="负场">{{ selectedUser.losses }}</el-descriptions-item>
        <el-descriptions-item label="总局数">{{ selectedUser.games_played }}</el-descriptions-item>
        <el-descriptions-item label="胜率">
          {{ selectedUser.games_played > 0 ? Math.round((selectedUser.wins / selectedUser.games_played) * 100) : 0 }}%
        </el-descriptions-item>
        <el-descriptions-item label="注册时间" :span="2">
          {{ formatDate(selectedUser.created_at) }}
        </el-descriptions-item>
        <el-descriptions-item label="最后登录" :span="2">
          {{ selectedUser.last_login ? formatDate(selectedUser.last_login) : '从未登录' }}
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import axios from 'axios'

const users = ref<any[]>([])
const loading = ref(false)
const searchQuery = ref('')
const currentPage = ref(1)
const pageSize = ref(20)
const total = ref(0)
const dialogVisible = ref(false)
const selectedUser = ref<any>(null)

const formatDate = (date: string) => {
  return new Date(date).toLocaleString('zh-CN')
}

const fetchUsers = async () => {
  loading.value = true
  try {
    const response = await axios.get('/api/admin/users', {
      params: {
        page: currentPage.value,
        limit: pageSize.value,
        search: searchQuery.value
      }
    })
    if (response.data.success) {
      users.value = response.data.data.users
      total.value = response.data.data.pagination.total
    }
  } catch (err) {
    console.error('获取用户列表失败:', err)
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  currentPage.value = 1
  fetchUsers()
}

const handleSizeChange = (val: number) => {
  pageSize.value = val
  fetchUsers()
}

const handleCurrentChange = (val: number) => {
  currentPage.value = val
  fetchUsers()
}

const viewUser = (user: any) => {
  selectedUser.value = user
  dialogVisible.value = true
}

onMounted(fetchUsers)
</script>

<style scoped>
.users-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.pagination {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>

<template>
  <div class="settings-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>系统设置</span>
        </div>
      </template>

      <el-form :model="settings" label-width="150px" class="settings-form">
        <el-divider>游戏参数</el-divider>
        
        <el-form-item label="获胜积分">
          <el-input-number v-model="settings.winPoints" :min="1" :max="100" />
          <span class="form-tip">获胜队伍每人获得的积分</span>
        </el-form-item>

        <el-form-item label="失败扣分">
          <el-input-number v-model="settings.losePoints" :min="1" :max="100" />
          <span class="form-tip">失败队伍每人扣除的积分</span>
        </el-form-item>

        <el-form-item label="亮牌奖励">
          <el-input-number v-model="settings.exposeBonus" :min="0" :max="50" />
          <span class="form-tip">亮牌获胜额外奖励积分</span>
        </el-form-item>

        <el-divider>AI设置</el-divider>

        <el-form-item label="AI默认难度">
          <el-select v-model="settings.aiLevel" style="width: 200px">
            <el-option label="新手" value="novice" />
            <el-option label="普通" value="normal" />
            <el-option label="高手" value="expert" />
          </el-select>
        </el-form-item>

        <el-form-item label="AI思考时间">
          <el-slider v-model="settings.aiThinkTime" :min="1" :max="5" show-stops />
          <span class="form-tip">AI出牌前的等待时间（秒）</span>
        </el-form-item>

        <el-divider>系统设置</el-divider>

        <el-form-item label="开启注册">
          <el-switch v-model="settings.enableRegister" />
        </el-form-item>

        <el-form-item label="维护模式">
          <el-switch v-model="settings.maintenanceMode" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="saveSettings" :loading="saving">
            保存设置
          </el-button>
          <el-button @click="resetSettings">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 系统信息 -->
    <el-card class="system-info">
      <template #header>
        <span>系统信息</span>
      </template>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="系统版本">v1.0.0</el-descriptions-item>
        <el-descriptions-item label="Node.js版本">18.x</el-descriptions-item>
        <el-descriptions-item label="数据库">SQLite</el-descriptions-item>
        <el-descriptions-item label="运行环境">Development</el-descriptions-item>
      </el-descriptions>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'

const saving = ref(false)

const settings = ref({
  winPoints: 10,
  losePoints: 5,
  exposeBonus: 5,
  aiLevel: 'normal',
  aiThinkTime: 2,
  enableRegister: true,
  maintenanceMode: false
})

const defaultSettings = { ...settings.value }

const saveSettings = async () => {
  saving.value = true
  
  // 模拟保存
  setTimeout(() => {
    saving.value = false
    ElMessage.success('设置已保存')
  }, 500)
}

const resetSettings = () => {
  settings.value = { ...defaultSettings }
  ElMessage.info('设置已重置')
}
</script>

<style scoped>
.settings-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.settings-form {
  max-width: 600px;
}

.form-tip {
  margin-left: 10px;
  color: #909399;
  font-size: 12px;
}

.system-info {
  margin-top: 20px;
}
</style>

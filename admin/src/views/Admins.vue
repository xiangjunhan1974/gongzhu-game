<template>
  <div class="admins-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>管理员设置</span>
          <el-button
            v-if="adminStore.isSuperAdmin"
            type="primary"
            @click="showAddDialog = true"
          >
            添加管理员
          </el-button>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="admins"
        style="width: 100%"
      >
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="username" label="用户名" width="150" />
        <el-table-column prop="role" label="角色" width="120">
          <template #default="{ row }">
            <el-tag :type="row.role === 'super' ? 'danger' : 'info'">
              {{ row.role === 'super' ? '超级管理员' : '普通管理员' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" v-if="adminStore.isSuperAdmin">
          <template #default="{ row }">
            <el-button
              v-if="row.role !== 'super'"
              type="danger"
              size="small"
              @click="deleteAdmin(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 添加管理员弹窗 -->
    <el-dialog
      v-model="showAddDialog"
      title="添加管理员"
      width="500px"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="100px"
      >
        <el-form-item label="用户名" prop="username">
          <el-input v-model="form.username" placeholder="请输入用户名" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            show-password
          />
        </el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            placeholder="请再次输入密码"
            show-password
          />
        </el-form-item>
        <el-form-item label="角色" prop="role">
          <el-radio-group v-model="form.role">
            <el-radio label="normal">普通管理员</el-radio>
            <el-radio label="super">超级管理员</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showAddDialog = false">取消</el-button>
        <el-button type="primary" @click="handleAdd" :loading="adding">
          确定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { useAdminStore } from '../stores/admin'
import axios from 'axios'

const adminStore = useAdminStore()

const admins = ref<any[]>([])
const loading = ref(false)
const showAddDialog = ref(false)
const adding = ref(false)
const formRef = ref<FormInstance>()

const form = ref({
  username: '',
  password: '',
  confirmPassword: '',
  role: 'normal'
})

const validateConfirmPassword = (rule: any, value: string, callback: any) => {
  if (value !== form.value.password) {
    callback(new Error('两次输入的密码不一致'))
  } else {
    callback()
  }
}

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 20, message: '长度在 3 到 20 个字符', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码长度至少为6个字符', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请再次输入密码', trigger: 'blur' },
    { validator: validateConfirmPassword, trigger: 'blur' }
  ],
  role: [
    { required: true, message: '请选择角色', trigger: 'change' }
  ]
}

const formatDate = (date: string) => {
  return new Date(date).toLocaleString('zh-CN')
}

const fetchAdmins = async () => {
  loading.value = true
  try {
    const response = await axios.get('/api/admin/admins')
    if (response.data.success) {
      admins.value = response.data.data.admins
    }
  } catch (err) {
    console.error('获取管理员列表失败:', err)
  } finally {
    loading.value = false
  }
}

const handleAdd = async () => {
  if (!formRef.value) return
  
  await formRef.value.validate(async (valid) => {
    if (valid) {
      adding.value = true
      try {
        const response = await axios.post('/api/admin/admins', {
          username: form.value.username,
          password: form.value.password,
          role: form.value.role
        })
        
        if (response.data.success) {
          ElMessage.success('管理员创建成功')
          showAddDialog.value = false
          form.value = { username: '', password: '', confirmPassword: '', role: 'normal' }
          fetchAdmins()
        }
      } catch (err: any) {
        ElMessage.error(err.response?.data?.message || '创建失败')
      } finally {
        adding.value = false
      }
    }
  })
}

const deleteAdmin = async (admin: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除管理员 "${admin.username}" 吗？`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
    
    const response = await axios.delete(`/api/admin/admins/${admin.id}`)
    if (response.data.success) {
      ElMessage.success('删除成功')
      fetchAdmins()
    }
  } catch (err: any) {
    if (err !== 'cancel') {
      ElMessage.error(err.response?.data?.message || '删除失败')
    }
  }
}

onMounted(fetchAdmins)
</script>

<style scoped>
.admins-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>

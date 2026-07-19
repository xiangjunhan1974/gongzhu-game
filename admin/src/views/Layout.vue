<template>
  <el-container class="layout-container">
    <el-aside width="200px" class="aside">
      <div class="logo">
        <h3>哲别拱猪</h3>
        <p>管理后台</p>
      </div>
      
      <el-menu
        :default-active="$route.path"
        router
        class="menu"
        background-color="#0D3328"
        text-color="#fff"
        active-text-color="#FFD700"
      >
        <el-menu-item index="/">
          <el-icon><Odometer /></el-icon>
          <span>数据仪表盘</span>
        </el-menu-item>
        
        <el-menu-item index="/users">
          <el-icon><User /></el-icon>
          <span>玩家管理</span>
        </el-menu-item>
        
        <el-menu-item index="/games">
          <el-icon><Trophy /></el-icon>
          <span>牌局管理</span>
        </el-menu-item>
        
        <el-menu-item index="/admins">
          <el-icon><Setting /></el-icon>
          <span>管理员设置</span>
        </el-menu-item>
        
        <el-menu-item index="/settings">
          <el-icon><Tools /></el-icon>
          <span>系统设置</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    
    <el-container>
      <el-header class="header">
        <div class="header-right">
          <el-dropdown @command="handleCommand">
            <span class="user-info">
              {{ adminStore.admin?.username }}
              <el-icon class="el-icon--right"><arrow-down /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="logout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAdminStore } from '../stores/admin'

const router = useRouter()
const adminStore = useAdminStore()

const handleCommand = (command: string) => {
  if (command === 'logout') {
    adminStore.logout()
    router.push('/login')
  }
}
</script>

<style scoped>
.layout-container {
  height: 100vh;
}

.aside {
  background-color: #0D3328;
  color: #fff;
}

.logo {
  padding: 20px;
  text-align: center;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.logo h3 {
  margin: 0;
  color: #FFD700;
  font-size: 20px;
}

.logo p {
  margin: 5px 0 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.menu {
  border-right: none;
}

.header {
  background-color: #fff;
  border-bottom: 1px solid #e4e7ed;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.header-right {
  display: flex;
  align-items: center;
}

.user-info {
  cursor: pointer;
  color: #606266;
}

.main {
  background-color: #f5f7fa;
  padding: 20px;
}
</style>

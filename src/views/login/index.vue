<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()

// 暂时不做校验，点按钮直接进入后台
function handleLogin() {
  router.push('/')
}
</script>

<template>
  <div class="login">
    <el-card class="login-card">
      <template #header>OA 管理系统</template>
      <el-button type="primary" class="login-btn" @click="handleLogin">
        进入系统
      </el-button>
    </el-card>
  </div>
</template>

<style scoped>
.login {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}

.login-card {
  width: 360px;
}

.login-btn {
  width: 100%;
}
</style>
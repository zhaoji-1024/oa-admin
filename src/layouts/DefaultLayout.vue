<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

// 从路由表里取出后台的所有子路由，用来自动生成菜单
// 好处：以后加页面只需要改路由，菜单会跟着变，不会漏
const menuList = computed(() => {
  const layoutRoute = router.options.routes.find((item) => item.path === '/')
  return (layoutRoute?.children ?? [])
    .filter((child) => !child.meta?.hidden)
    .map((child) => ({
      path: `/${child.path}`,
      title: (child.meta?.title as string) ?? '',
    }))
})

// 当前激活的菜单项，绑定到 el-menu 的 default-active
const activeMenu = computed(() => route.path)

// 顶栏标题，取当前路由的 meta.title
const pageTitle = computed(() => (route.meta.title as string) ?? '')
</script>

<template>
  <el-container class="layout">
    <!-- 左侧菜单 -->
    <el-aside width="220px" class="aside">
      <div class="logo">OA 管理系统</div>
      <el-menu
        :default-active="activeMenu"
        :router="true"
        background-color="#1f2d3d"
        text-color="#bfcbd9"
        active-text-color="#409eff"
        class="menu"
      >
        <el-menu-item v-for="item in menuList" :key="item.path" :index="item.path">
          {{ item.title }}
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <!-- 顶部栏 -->
      <el-header class="header">
        <div class="page-title">{{ pageTitle }}</div>
        <div class="user">admin</div>
      </el-header>

      <!-- 内容区：子页面在这里渲染 -->
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped lang="less">
.layout {
  height: 100%;
}

.aside {
  background-color: #1f2d3d;
}

.logo {
  height: 60px;
  line-height: 60px;
  text-align: center;
  color: #fff;
  font-size: 18px;
  font-weight: 600;
}

.menu {
  border-right: none;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #fff;
  border-bottom: 1px solid #e4e7ed;
}

.page-title {
  font-size: 16px;
  font-weight: 600;
}

.user {
  color: #606266;
}

.main {
  padding: 16px;
}
</style>
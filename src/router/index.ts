import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/login/index.vue'),
      meta: { title: '登录' },
    },
    {
      // 后台主布局：所有业务页面都是它的子路由
      path: '/',
      component: () => import('@/layouts/DefaultLayout.vue'),
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/dashboard/index.vue'),
          meta: { title: '工作台' },
        },
        {
          path: 'employee',
          name: 'employee',
          component: () => import('@/views/employee/index.vue'),
          meta: { title: '员工管理' },
        },
        {
          path: 'attendance',
          name: 'attendance',
          component: () => import('@/views/attendance/index.vue'),
          meta: { title: '考勤管理' },
        },
        {
          path: 'leave',
          name: 'leave',
          component: () => import('@/views/leave/index.vue'),
          meta: { title: '请假审批' },
        },
        {
          path: 'notice',
          name: 'notice',
          component: () => import('@/views/notice/index.vue'),
          meta: { title: '公告管理' },
        },
      ],
    },
  ],
})

export default router
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      less: {
        // 允许在 less 里使用 JS 表达式（较少用，但保留兼容性）
        javascriptEnabled: true,
        // 每个 less 文件编译前自动注入变量，组件里可直接使用 @primary-color
        additionalData: `@import "@/styles/variables.less";`,
      },
    },
  },
})

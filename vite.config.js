import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export const pages = ['index.html', 'pages/library.html', 'pages/detail.html', 'pages/stats.html']

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, process.cwd(), 'API_')
  return {
    base: './',
    plugins: [vue()],
    server: {
      proxy: API_PROXY_TARGET ? { '/api': { target: API_PROXY_TARGET, changeOrigin: true } } : undefined,
    },
    build: { rollupOptions: { input: pages.map(file => resolve(file)) } },
  }
})

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export const pages = ['index.html', 'pages/libraries.html', 'pages/library.html', 'pages/catalog.html', 'pages/detail.html', 'pages/stats.html', 'pages/profile.html']

// 原始 HTML 可直接从磁盘打开。仅由 Vite 提供页面时才加载模块入口，
// 避免 file:// 浏览器提前请求 ES 模块，或同时执行两套入口。
function webEntry() {
  return {
    name: 'gamevault-web-entry',
    enforce: 'pre',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const entry = /<script defer src="\.\.?\/standalone\/gamevault\.js"><\/script>/
        if (!entry.test(html)) return html
        return html.replace(entry, '<script type="module" src="/src/main.js"></script>')
          .replace(/href="\.\.?\/public\/image\//g, 'href="/image/')
          .replaceAll('/public/image/', '/image/')
      },
    },
    transform(code, id) {
      if (/\.css(?:\?|$)/.test(id)) return code.replaceAll("url('../public/image/", "url('/image/")
    },
  }
}

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, process.cwd(), 'API_')
  const target = API_PROXY_TARGET || 'http://127.0.0.1:3000'
  return {
    base: './',
    plugins: [webEntry(), vue()],
    optimizeDeps: { entries: ['src/main.js'] },
    server: {
      proxy: { '/api': { target, changeOrigin: true } },
    },
    preview: {
      proxy: { '/api': { target, changeOrigin: true } },
    },
    build: { rollupOptions: { input: pages.map(file => resolve(file)) } },
  }
})

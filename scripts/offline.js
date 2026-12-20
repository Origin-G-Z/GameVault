// 将同一套 Vue 应用打成经典脚本，支持在没有 HTTP 服务时打开 dist-offline/index.html。
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFile, writeFile, mkdir, cp, readdir } from 'node:fs/promises'
import { pages } from '../vite.config.js'

const outDir = 'dist-offline'
await build({
  configFile: false,
  plugins: [vue()],
  define: { 'import.meta.env.VITE_API_BASE_URL': '""', 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir,
    lib: { entry: 'src/main.js', name: 'GameVault', formats: ['iife'], fileName: () => 'gamevault.js', cssFileName: 'components' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
await cp('fonts', outDir + '/fonts', { recursive: true })
await mkdir(outDir + '/css')
await mkdir(outDir + '/pages')
for (const name of await readdir('css')) {
  const css = await readFile('css/' + name, 'utf8')
  await writeFile(outDir + '/css/' + name, css.replaceAll("url('/image/", "url('../image/"))
}
const styles = (await readdir(outDir)).includes('components.css')
for (const file of pages) {
  const base = file.startsWith('pages/') ? '../' : './'
  const html = await readFile(file, 'utf8')
  await writeFile(outDir + '/' + file, html
    .replace('href="/image/', 'href="' + base + 'image/')
    .replace('</head>', (styles ? '  <link rel="stylesheet" href="' + base + 'components.css">\n' : '') + '</head>')
    .replace('type="module" src="/src/main.js"', 'src="' + base + 'gamevault.js"'))
}

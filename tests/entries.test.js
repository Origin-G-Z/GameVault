import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'
import { build } from 'vite'
import { pages } from '../vite.config.js'

const root = new URL('../', import.meta.url)
const entry = new URL('standalone/gamevault.js', root)

test('从磁盘打开各页面入口不依赖 Vite、磁盘根目录或预先生成的 dist 文件', async () => {
  const script = await readFile(entry, 'utf8')
  const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
  assert.ok(script.startsWith(`/*! GameVault v${version} |`), '请运行 npm run build:offline 同步离线脚本')
  new Script(script, { filename: entry.pathname })

  const styles = new Set()
  for (const name of pages) {
    const file = new URL(name, root)
    const html = await readFile(file, 'utf8')
    assert.doesNotMatch(html, /<script[^>]*type=["']module/)
    const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)]
    assert.deepEqual(scripts.map(match => new URL(match[1], file).href), [entry.href])
    for (const [, path] of html.matchAll(/<link[^>]*href="([^"]+)"/g)) {
      const url = new URL(path, file)
      assert.ok(url.href.startsWith(root.href), `${name} → ${path}`)
      await access(url)
      if (path.endsWith('.css')) styles.add(url.href)
    }
    const icon = html.match(/rel="icon" href="([^"]+)"/)?.[1]
    assert.equal(new URL(icon, file).href, new URL('public/image/vault.svg', root).href)
  }
  for (const href of styles) {
    const css = await readFile(new URL(href), 'utf8')
    for (const [, path] of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
      if (path.startsWith('data:') || path.startsWith('#')) continue
      const asset = new URL(path, href)
      assert.ok(asset.href.startsWith(root.href), path)
      await access(asset)
    }
  }
})

test('Web 构建仅加载打包后的 Vue 模块，图标使用站点路径', async () => {
  const { output } = await build({ logLevel: 'silent', build: { write: false } })
  const license = await readFile(new URL('fonts/OFL.txt', root), 'utf8')
  assert.match(license, /Copyright 2020 The Saira Project Authors/)
  assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/)
  assert.equal(output.find(file => file.fileName === 'fonts/OFL.txt')?.source, license)
  // 更换或新增 Web 字体时，需同步核对来源与随包许可。
  const fonts = output.filter(file => /\.(woff2?|otf|ttf|ttc|eot)$/i.test(file.fileName))
  assert.equal(fonts.length, 1)
  assert.equal(createHash('sha256').update(fonts[0].source).digest('hex'),
    '7eb811eb14b2ee22e3fba942b25c6cd062ff050bde10d29af1a4e16f99712e17')
  for (const name of pages) {
    const html = output.find(asset => asset.fileName === name).source
    assert.doesNotMatch(html, /standalone\/gamevault\.js|public\/image\//)
    const src = html.match(/<script type="module"[^>]*src="([^"]+)"/)?.[1]
    assert.ok(src, name)
    const base = new URL(name, 'https://example.test/games/')
    const bundle = new URL(src, base)
    assert.ok(output.some(asset => bundle.pathname === '/games/' + asset.fileName))
    const icon = html.match(/rel="icon" href="([^"]+)"/)?.[1]
    assert.equal(new URL(icon, base).pathname, '/games/image/vault.svg')
  }
  const scripts = output
    .filter(asset => asset.fileName.endsWith('.js'))
    .map(asset => asset.code ?? asset.source ?? '')
    .join('\n')
  assert.match(scripts, /\/api/, 'Web 构建应请求 HTTP 接口')
  assert.doesNotMatch(scripts, /内核极度保守/, '在线构建不应内联游戏目录和评测正文')
})

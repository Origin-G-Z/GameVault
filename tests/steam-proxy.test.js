import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { resolveSteamProxy } from '../server/steamProxy.js'

const api = 'https://api.steampowered.com'
const community = 'https://steamcommunity.com'

test('Windows 为每个 Steam 站点单独读取系统设置，检测时不传请求路径或密钥', async t => {
  let inspected
  const proxy = await resolveSteamProxy(api + '/path?key=private', {}, 'win32', async origins => {
    inspected = origins
    return { [api]: 'http://127.0.0.1:8080' }
  })
  assert.deepEqual(inspected, [api, community])
  assert.equal(proxy.source, 'Windows 系统代理')
  const agent = proxy.agentFor(api + '/games')
  t.after(() => agent.close())
  assert.ok(agent)
  assert.equal(proxy.agentFor(api + '/profile'), agent)
  assert.equal(proxy.agentFor(community + '/openid/login'), undefined)
})

test('没有代理、主动关闭、检测失败和非 Windows 环境均可启动', async () => {
  assert.equal((await resolveSteamProxy(api, {}, 'win32', async () => ({}))).source, '直连')
  for (const [platform, env] of [
    ['linux', {}], ['win32', { GAMEVAULT_SYSTEM_PROXY: 'false' }],
    ['win32', { HTTPS_PROXY: 'http://localhost:9000', NO_PROXY: '*' }],
  ]) {
    assert.equal((await resolveSteamProxy(api, env, platform, assert.fail)).source, '直连')
  }
  const failed = await resolveSteamProxy(api, {}, 'win32', async () => { throw Error('private') })
  assert.match(failed.source, /检测失败/)
  assert.doesNotMatch(failed.source, /private/)
  assert.equal(failed.agentFor, undefined)
})

test('手动代理优先，真实 HTTP 请求遵守本地直连和 NO_PROXY 例外', async t => {
  const server = createServer((_req, res) => res.end('local'))
  const tunnels = []
  server.on('connect', (req, socket) => {
    tunnels.push(req.url)
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const target = 'http://127.0.0.1:' + server.address().port
  const env = { HTTPS_PROXY: target, HTTP_PROXY: target, NO_PROXY: '127.0.0.2' }
  const proxy = await resolveSteamProxy(api, env, 'win32', assert.fail)
  assert.equal(proxy.source, '环境变量代理')
  const dispatcher = proxy.agentFor(target)
  t.after(() => dispatcher.close())
  const response = await fetch(target, { dispatcher })
  assert.equal(await response.text(), 'local')
  await assert.rejects(fetch('https://example.invalid/', { dispatcher }))
  assert.deepEqual(tunnels, ['example.invalid:443'])
  // 同一端口只监听 127.0.0.1，访问例外地址时不应产生第二次 CONNECT。
  await assert.rejects(fetch(target.replace('127.0.0.1', '127.0.0.2'), {
    dispatcher, signal: AbortSignal.timeout(1500),
  }))
  assert.equal(tunnels.length, 1)
})

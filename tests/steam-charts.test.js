import test from 'node:test'
import assert from 'node:assert/strict'
import { chartsRefreshMs, createChartsCache, fetchSteamCharts } from '../server/steamCharts.js'

const settings = { steamApiBase: 'https://example.test', steamApiKey: 'test-key', steamTimeoutMs: 1000 }

test('Steam 热度只整理官方当前在线榜与全球周热销榜，不携带无关参数', async () => {
  const requests = []
  const charts = await fetchSteamCharts(async (url, options) => {
    const parsed = new URL(url)
    requests.push(parsed)
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Accept, 'application/json')
    if (parsed.pathname === '/ISteamChartsService/GetGamesByConcurrentPlayers/v1/') {
      assert.equal(parsed.searchParams.has('key'), false)
      return Response.json({ response: {
        last_update: 1700000000,
        ranks: [
          { rank: 1, appid: 730, concurrent_in_game: 529525, peak_in_game: 1329991 },
          { rank: 2, appid: 570, concurrent_in_game: 377429, peak_in_game: 880269 },
          { rank: 3, appid: 'bad', concurrent_in_game: 10 },
        ],
      } })
    }
    if (parsed.pathname === '/IStoreTopSellersService/GetWeeklyTopSellers/v1/') {
      assert.equal(parsed.searchParams.get('key'), 'test-key')
      const input = JSON.parse(parsed.searchParams.get('input_json'))
      assert.equal(input.page_start, 0)
      assert.equal(input.page_count, 100)
      assert.equal(input.context.country_code, 'US')
      return Response.json({ response: {
        start_date: 1700000000,
        ranks: [{ rank: 1, appid: 730 }, { rank: 2, appid: 570 }, { rank: 0, appid: 10 }],
      } })
    }
    throw Error('unexpected URL')
  }, settings)

  assert.equal(requests.length, 2)
  assert.equal(charts.currentPlayers.get(730), 529525)
  assert.equal(charts.currentPlayers.get(570), 377429)
  assert.equal(charts.topSellerRanks.get(730), 1)
  assert.equal(charts.topSellerRanks.get(570), 2)
  assert.equal(charts.currentPlayers.has('bad'), false)
  assert.equal(charts.topSellerRanks.has(10), false)
  assert.equal(charts.currentUpdatedAt, 1700000000000)
  assert.equal(charts.topSellerWeek, 1700000000000)
})

test('Steam 热度拒绝缺配置、无效响应与网络错误，错误不回显密钥', async () => {
  await assert.rejects(fetchSteamCharts(null, {}), { status: 503 })
  await assert.rejects(fetchSteamCharts(async () => Response.json({ response: {} }), settings), { status: 502 })
  const leaky = await fetchSteamCharts(async url => { throw Error(url) }, settings).catch(error => error)
  assert.equal(leaky.status, 503)
  assert.equal(leaky.message.includes(settings.steamApiKey), false)
})

test('热度缓存合并并发请求，过期后失败保留旧数据，冷却后可恢复', async () => {
  let calls = 0, clock = 0
  const read = createChartsCache(async () => {
    if (++calls === 2) throw Error('offline')
    return { currentPlayers: new Map([[calls, calls]]), topSellerRanks: new Map() }
  }, () => clock)
  const [a, b] = await Promise.all([read(), read()])
  assert.equal(calls, 1)
  assert.equal(a.currentPlayers, b.currentPlayers)
  clock += chartsRefreshMs
  assert.equal((await read()).currentPlayers.get(1), 1)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal((await read()).stale, true)
  assert.equal(calls, 2)
  clock += 30000
  await read()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal((await read()).currentPlayers.get(3), 3)
  assert.equal((await read()).stale, false)
})

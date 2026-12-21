import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogPage, createCatalogCache, fetchSteamCatalog } from '../server/steamCatalog.js'

const settings = { steamApiBase: 'https://example.test', steamApiKey: 'test', steamTimeoutMs: 1000 }
const batch = response => Response.json({ response })

test('Steam 目录仅请求游戏，读完所有游标，跳过空名并按 AppID 去重', async () => {
  const cursors = []
  const apps = await fetchSteamCatalog(async url => {
    const { pathname, searchParams } = new URL(url)
    assert.equal(pathname, '/IStoreService/GetAppList/v1/')
    assert.equal(searchParams.get('include_games'), 'true')
    for (const kind of ['dlc', 'software', 'videos', 'hardware']) {
      assert.equal(searchParams.get('include_' + kind), 'false')
    }
    cursors.push(searchParams.get('last_appid'))
    return cursors.length === 1
      ? batch({ apps: [{ appid: 10, name: 'One' }, { appid: 20, name: ' ' }], have_more_results: true, last_appid: 30 })
      : batch({ apps: [{ appid: 10, name: 'One' }, { appid: 40, name: 'Two™' }] })
  }, settings)
  assert.deepEqual(cursors, ['0', '30'])
  assert.deepEqual(apps.map(app => app.appId), [10, 40])
  assert.equal(apps[1].search, 'two')
})

test('Steam 目录拒绝缺失配置、无效响应与重复游标，错误不回显请求 URL', async () => {
  await assert.rejects(fetchSteamCatalog(null, {}), { status: 503 })
  await assert.rejects(fetchSteamCatalog(async () => batch({}), settings), { status: 502 })
  await assert.rejects(fetchSteamCatalog(async () => batch({
    apps: [{ appid: 10, name: 'A' }], last_appid: 0, have_more_results: true,
  }), settings), /分页异常/)
  await assert.rejects(fetchSteamCatalog(async url => { throw Error(url) }, settings),
    error => error.status === 503 && !error.message.includes('key='))
})

test('Steam 目录单批网络失败后重试一次', async () => {
  let calls = 0
  const apps = await fetchSteamCatalog(async () => {
    if (++calls === 1) throw Error('flaky network')
    return batch({ apps: [{ appid: 10, name: 'One' }] })
  }, settings)
  assert.equal(calls, 2)
  assert.deepEqual(apps.map(app => app.appId), [10])
})

test('目录缓存合并并发请求，过期后失败保留旧数据，冷却后可恢复', async () => {
  let calls = 0, clock = 0
  const read = createCatalogCache(async () => {
    if (++calls === 2) throw Error('offline')
    return [calls]
  }, () => clock)
  const [a, b] = await Promise.all([read(), read()])
  assert.equal(calls, 1)
  assert.equal(a.apps, b.apps)
  clock += 21600000
  assert.deepEqual((await read()).apps, [1])
  await new Promise(resolve => setImmediate(resolve))
  assert.equal((await read()).stale, true)
  assert.equal(calls, 2)
  clock += 30000
  await read()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual((await read()).apps, [3])
  assert.equal((await read()).stale, false)
})

test('目录搜索支持站内别名与 AppID，筛选按当前用户隔离，翻页不改变原数据', () => {
  const apps = Array.from({ length: 49 }, (_, i) => ({ appId: 100 + i, name: 'Game', search: 'game' }))
  const snapshot = { apps, updatedAt: 123, stale: false }
  const aliases = [{ title: '星空', steam_appid: '100', en: 'Starfield' }]
  assert.equal(catalogPage(snapshot, { q: '星空' }, new Set(), aliases).items[0].appId, 100)
  assert.equal(catalogPage(snapshot, { q: '１４８' }).total, 1)
  assert.equal(catalogPage(snapshot, { q: 'GAME' }).items.length, 24)
  const filters = { outside: '1', order: 'desc', page: '99' }
  const view = catalogPage(snapshot, filters, new Set([100]))
  assert.equal(view.pages, 2)
  assert.equal(view.page, 2)
  assert.equal(view.total, 48)
  assert.equal(view.count, 49)
  assert.deepEqual(view.items.at(-1), { appId: 101, name: 'Game', currentPlayers: null, topSellerRank: null })
  assert.equal(catalogPage(snapshot, filters).items[0].appId, 100)
  assert.equal(catalogPage(snapshot, { page: -1 }).items[0].appId, 100)
})

test('目录按 Steam 当前在线人数与热销榜排名筛选和排序，未上榜保留 null', () => {
  const apps = Array.from({ length: 49 }, (_, i) => ({ appId: 100 + i, name: 'Game', search: 'game' }))
  const snapshot = { apps, updatedAt: 123, stale: false }
  const charts = {
    currentPlayers: new Map([[100, 60000], [101, 12000], [102, 180000]]),
    topSellerRanks: new Map([[100, 4], [102, 1]]),
    updatedAt: 456, stale: false, currentUpdatedAt: 111, topSellerWeek: 222,
  }

  const players = catalogPage(snapshot, { order: 'players' }, new Set(), [], charts)
  assert.deepEqual(players.items.slice(0, 4).map(item => item.appId), [102, 100, 101, 103])
  assert.equal(players.items[0].currentPlayers, 180000)
  assert.equal(players.items[0].topSellerRank, 1)
  assert.equal(players.items.at(-1).currentPlayers, null)
  assert.equal(players.items.at(-1).topSellerRank, null)

  const sellers = catalogPage(snapshot, { order: 'topSeller' }, new Set(), [], charts)
  assert.deepEqual(sellers.items.slice(0, 3).map(item => item.appId), [102, 100, 101])
  assert.equal(sellers.items[2].topSellerRank, null)

  assert.deepEqual(catalogPage(snapshot, { minPlayers: '50000' }, new Set(), [], charts).items.map(item => item.appId), [100, 102])
  assert.deepEqual(catalogPage(snapshot, { topSellerMax: '5' }, new Set(), [], charts).items.map(item => item.appId), [100, 102])
  assert.equal(catalogPage(snapshot, { minPlayers: '50000', order: 'players', page: '2' }, new Set(), [], charts).total, 2)
  assert.deepEqual(players.popularity, {
    available: true, updatedAt: 456, stale: false, currentUpdatedAt: 111, topSellerWeek: 222,
  })

  // 热度数据不可用时忽略热度筛选与排序，目录仍可搜索和翻页。
  const fallback = catalogPage(snapshot, { minPlayers: '50000', order: 'players' }, new Set(), [], null)
  assert.equal(fallback.total, 49)
  assert.equal(fallback.items[0].appId, 100)
  assert.equal(fallback.items[0].currentPlayers, null)
  assert.equal(fallback.popularity.available, false)
})

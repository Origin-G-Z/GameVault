import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSteamLibrary } from '../server/steam.js'
import { compareInventory, createInventorySync, saveInventory } from '../server/steamSync.js'
import { openingInventory } from '../src/services/openingInventory.js'

const game = (appId, minutes) => ({
  appId, name: String(appId), playtimeForeverMinutes: minutes, playtimeTwoWeeksMinutes: 0, iconUrl: '',
})
const row = (app_id, minutes) => ({
  app_id, name: String(app_id), playtime_forever_minutes: minutes, playtime_2weeks_minutes: 0, icon_url: '',
})

test('按 AppID 识别新游戏与正向分钟差，时长修正和移除不抵消增长，跳过未变的行', () => {
  const prior = [row(1, 200), row(2, 5), row(3, 10), row(4, 8), row(5, 9)]
  const games = [game(3, 11), game(4, 2), game(2, 5), game(6, 0), game(7, 42),
    { ...game(5, 9), playtimeTwoWeeksMinutes: 6 }]
  const diff = compareInventory(prior, games)
  assert.deepEqual(diff.changes, [
    { appId: 3, added: false, minutes: 1 },
    { appId: 6, added: true, minutes: 0 },
    { appId: 7, added: true, minutes: 42 },
  ])
  assert.deepEqual(diff.writes.map(g => g.appId), [3, 4, 6, 7, 5])
  assert.deepEqual(diff.removed, [1])
  assert.deepEqual(compareInventory([], games), { changes: [], writes: games, removed: [] })
})

test('请求期间绑定改变或 Steam 响应不完整时不覆盖库存', async () => {
  const db = { execute: async () => [[{ verified_steam: 'other' }]] }
  await assert.rejects(saveInventory(db, { id: 1, steamId: 'original' }, {}), { status: 409 })
  const games = [{ appid: 10, playtime_forever: 1 }]
  assert.equal(normalizeSteamLibrary({ response: { game_count: 2, games } }), null)
  games[0].playtime_forever = 'invalid'
  assert.equal(normalizeSteamLibrary({ response: { game_count: 1, games } }), null)
})

test('只合并同一账号和绑定进行中的同步，失败后仍能再次打开重试', async () => {
  let calls = 0
  const user = { id: 3, steamId: 'one' }
  const sync = createInventorySync(async () => {
    if (++calls === 1) throw Error('offline')
    return calls
  })
  const first = sync(user)
  assert.equal(sync(user), first)
  assert.equal(await sync({ ...user, id: 4 }), 2)
  await assert.rejects(first, /offline/)
  assert.deepEqual(await Promise.all([sync(user), sync({ ...user, steamId: 'two' })]), [3, 4])
  assert.equal(await sync(user), 5)
})

const verified = { user: { steamVerified: true }, steam: { synced: true } }
test('每次打开已验证的在线账号都先同步再读库存，跳过访客、离线和未验证账号', async () => {
  const log = []
  const listGames = async () => { log.push('read'); return [] }
  const repo = { listGames, syncSteamLibrary: async summary => {
    assert.equal(summary, true)
    log.push('sync')
    return { changes: [{ appId: 10, added: true, minutes: 2 }] }
  } }
  await openingInventory(repo, verified)
  assert.equal((await openingInventory(repo, verified)).changes[0].minutes, 2)
  await openingInventory(repo, { user: null })
  await openingInventory(repo, { user: { steamVerified: false } })
  await openingInventory({ listGames }, verified)
  assert.deepEqual(log, ['sync', 'read', 'sync', 'read', 'read', 'read', 'read'])
})

test('同步失败或主动跳过等待时仍显示旧库存', async () => {
  const listGames = async () => [game(3, 11)]
  const failed = await openingInventory({ listGames, syncSteamLibrary: async () => { throw Error('offline') } }, verified)
  assert.match(failed.warning, /offline/)
  const slow = await openingInventory({ listGames, syncSteamLibrary: () => new Promise(() => {}) }, verified, Promise.resolve(null))
  assert.match(slow.warning, /后台/)
  assert.deepEqual(slow.list, await listGames())
  assert.deepEqual(failed.list, slow.list)
})

test('手动同步后的程序刷新复用摘要，仍从服务器读取实际库存', async () => {
  const changes = [{ appId: 3, added: false, minutes: 1 }]
  const repo = { syncSteamLibrary: assert.fail, listGames: async () => [game(3, 11)] }
  const result = await openingInventory(repo, verified, null, { changes })
  assert.deepEqual(result, { list: [game(3, 11)], changes, warning: '' })
})

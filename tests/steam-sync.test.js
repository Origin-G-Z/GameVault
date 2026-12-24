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
test('每次打开均可先读库存，只有已验证在线账号发起后台同步', async () => {
  let calls = 0
  const repo = {
    listGames: async () => [game(3, 11)],
    syncSteamLibrary: async summary => { assert.equal(summary, true); return { count: ++calls } },
  }
  assert.equal((await openingInventory(repo, verified).sync).summary.count, 1)
  assert.equal((await openingInventory(repo, verified).sync).summary.count, 2)
  assert.equal(openingInventory(repo, { user: null }).sync, null)
  assert.equal(openingInventory(repo, { user: { steamVerified: false } }).sync, null)
  assert.equal(openingInventory({ listGames: repo.listGames }, verified).sync, null)
})

test('Steam 长时间无响应或失败不会阻塞站内库存', async () => {
  let fail
  const repo = {
    listGames: async () => [game(3, 11)],
    syncSteamLibrary: () => new Promise((_, reject) => { fail = reject }),
  }
  const { list, sync } = openingInventory(repo, verified)
  assert.deepEqual(await list, [game(3, 11)])
  fail(Error('offline'))
  assert.match((await sync).error.message, /offline/)
})

test('按日记录仅累加已拥有游戏的正增量，未变化也记录同步日', async () => {
  const daily = []
  let previous = []
  const db = {
    query: async () => {},
    execute: async (sql, args) => {
      if (sql.includes('FOR UPDATE')) return [[{ verified_steam: 'one' }]]
      if (sql.includes('FROM user_steam_games')) return [previous]
      if (sql.includes('user_steam_daily')) daily.push(args)
    },
  }
  const save = games => saveInventory(db, { id: 3, steamId: 'one' }, { games })
  assert.equal((await save([game(1, 200)])).changed, true)
  previous = [row(1, 200)]
  assert.equal((await save([game(1, 200)])).changed, false)
  await save([game(1, 212), game(2, 900)])
  assert.equal((await save([])).changed, true)
  assert.deepEqual(daily, [[3, 0], [3, 0], [3, 12], [3, 0]])
})

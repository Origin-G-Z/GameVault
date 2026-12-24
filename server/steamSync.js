import { transaction } from './db.js'
import { fetchOwnedGames, SteamError } from './steam.js'

// 一款游戏减少的时长或移出库存，不抵消其他游戏实际增加的分钟数。
export function compareInventory(previous, games) {
  const prior = new Map(previous.map(row => [Number(row.app_id), row]))
  const first = !previous.length
  const changes = []
  const writes = []
  for (const game of games) {
    const row = prior.get(game.appId)
    prior.delete(game.appId)
    const minutes = Math.max(0, game.playtimeForeverMinutes - Number(row?.playtime_forever_minutes ?? 0))
    if (!first && (!row || minutes)) changes.push({ appId: game.appId, added: !row, minutes })
    if (!row || game.name !== row.name || game.iconUrl !== row.icon_url ||
        game.playtimeForeverMinutes !== Number(row.playtime_forever_minutes) ||
        game.playtimeTwoWeeksMinutes !== Number(row.playtime_2weeks_minutes)) writes.push(game)
  }
  return { changes, writes, removed: [...prior.keys()] }
}

async function sync(user) {
  const library = await fetchOwnedGames(user.steamId)
  return transaction(db => saveInventory(db, user, library))
}

export async function saveInventory(db, user, library) {
  // 网络等待期间不持有数据库锁，写入前重新核对绑定。
  const [[account]] = await db.execute(
    'SELECT verified_steam FROM account_profiles WHERE user_id = ? FOR UPDATE', [user.id])
  if (account?.verified_steam !== user.steamId) throw new SteamError('Steam 绑定已改变，请刷新页面', 409)
  const [previous] = await db.execute(
    'SELECT app_id, name, playtime_forever_minutes, playtime_2weeks_minutes, icon_url FROM user_steam_games WHERE user_id = ?',
    [user.id])
  const { changes, writes, removed } = compareInventory(previous, library.games)
  if (removed.length) {
    await db.query('DELETE FROM user_steam_games WHERE user_id = ? AND app_id IN (?)', [user.id, removed])
  }
  for (let start = 0; start < writes.length; start += 200) {
    const rows = writes.slice(start, start + 200).map(game => [
      user.id, game.appId, game.name, game.playtimeForeverMinutes, game.playtimeTwoWeeksMinutes, game.iconUrl,
    ])
    await db.query(
      `INSERT INTO user_steam_games (user_id, app_id, name, playtime_forever_minutes, playtime_2weeks_minutes, icon_url)
       VALUES ? AS incoming ON DUPLICATE KEY UPDATE name = incoming.name, icon_url = incoming.icon_url,
         playtime_forever_minutes = incoming.playtime_forever_minutes,
         playtime_2weeks_minutes = incoming.playtime_2weeks_minutes`, [rows])
  }
  await db.execute(
    `INSERT INTO user_steam_sync (user_id, steam_id, game_count, total_minutes, synced_at)
     VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3)) AS incoming
     ON DUPLICATE KEY UPDATE steam_id = incoming.steam_id, game_count = incoming.game_count,
       total_minutes = incoming.total_minutes, synced_at = UTC_TIMESTAMP(3)`,
    [user.id, user.steamId, library.gameCount, library.totalMinutes])
  // 以同步日记账。首次导入和新增游戏已有的时间均不属于本次可观测增量。
  const delta = changes.reduce((sum, item) => item.added ? sum : sum + item.minutes, 0)
  await db.execute(
    `INSERT INTO user_steam_daily (user_id, sync_day, minutes)
     VALUES (?, DATE(UTC_TIMESTAMP() + INTERVAL 8 HOUR), ?) AS incoming
     ON DUPLICATE KEY UPDATE minutes = user_steam_daily.minutes + incoming.minutes`,
    [user.id, delta])
  return { changed: Boolean(writes.length || removed.length), changes, gameCount: library.gameCount, totalMinutes: library.totalMinutes }
}

// 只合并进行中的同账号请求。完成后下次打开页面仍会向 Steam 查询。
export function createInventorySync(run = sync) {
  const pending = new Map()
  return user => {
    const key = user.id + ':' + user.steamId
    if (!pending.has(key)) {
      pending.set(key, run(user).finally(() => pending.delete(key)))
    }
    return pending.get(key)
  }
}

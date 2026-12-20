import { Router } from 'express'
import { query, transaction } from '../db.js'
import { requireUser } from '../auth.js'
import { fetchOwnedGames } from '../steam.js'

const router = Router()
router.use(requireUser)

async function readLibrary(user) {
  const [[sync], rows] = await Promise.all([
    query(
      'SELECT steam_id, game_count, total_minutes, synced_at FROM user_steam_sync WHERE user_id = ? LIMIT 1',
      [user.id],
    ),
    query(
      `SELECT app_id, name, playtime_forever_minutes, playtime_2weeks_minutes, icon_url
         FROM user_steam_games WHERE user_id = ?
        ORDER BY playtime_forever_minutes DESC, name ASC`,
      [user.id],
    ),
  ])
  return {
    steamId: sync?.steam_id || user.steamId || '',
    synced: Boolean(sync),
    syncedAt: sync?.synced_at || null,
    gameCount: sync ? Number(sync.game_count) : 0,
    totalMinutes: sync ? Number(sync.total_minutes) : 0,
    games: rows.map(row => ({
      appId: Number(row.app_id),
      name: row.name,
      playtimeForeverMinutes: Number(row.playtime_forever_minutes),
      playtimeTwoWeeksMinutes: Number(row.playtime_2weeks_minutes),
      iconUrl: row.icon_url || '',
    })),
  }
}

router.get('/', async (req, res) => {
  res.json(await readLibrary(req.user))
})

router.post('/sync', async (req, res) => {
  const library = await fetchOwnedGames(req.user.steamId)
  await transaction(async connection => {
    await connection.execute('DELETE FROM user_steam_games WHERE user_id = ?', [req.user.id])
    const columns = '(user_id, app_id, name, playtime_forever_minutes, playtime_2weeks_minutes, icon_url)'
    for (let start = 0; start < library.games.length; start += 200) {
      const rows = library.games.slice(start, start + 200).map(game => [
        req.user.id, game.appId, game.name, game.playtimeForeverMinutes,
        game.playtimeTwoWeeksMinutes, game.iconUrl,
      ])
      await connection.query(`INSERT INTO user_steam_games ${columns} VALUES ?`, [rows])
    }
    await connection.query(
      `INSERT INTO user_steam_sync (user_id, steam_id, game_count, total_minutes, synced_at)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3)) AS new
       ON DUPLICATE KEY UPDATE
         steam_id = new.steam_id, game_count = new.game_count,
         total_minutes = new.total_minutes, synced_at = UTC_TIMESTAMP(3)`,
      [req.user.id, req.user.steamId, library.gameCount, library.totalMinutes],
    )
  })
  res.json(await readLibrary(req.user))
})

export default router

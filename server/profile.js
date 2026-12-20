import { query } from './db.js'
import { getDemoUserId } from './library.js'

export async function getProfile(userId) {
  const [[user], favorites, recent, syncRows] = await Promise.all([
    query('SELECT id, username, email, steam_id AS steamId, display_name AS displayName FROM users WHERE id = ? LIMIT 1', [userId]),
    query('SELECT game_id FROM user_favorites WHERE user_id = ? ORDER BY created_at, game_id', [userId]),
    query('SELECT game_id FROM user_recent WHERE user_id = ? ORDER BY viewed_at DESC, game_id LIMIT 5', [userId]),
    query('SELECT game_count, total_minutes, synced_at FROM user_steam_sync WHERE user_id = ? LIMIT 1', [userId]),
  ])
  if (!user) return null
  const sync = syncRows[0]
  return {
    user: {
      id: Number(user.id),
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      steamId: user.steamId,
    },
    demo: false,
    favorites: favorites.map(row => row.game_id),
    recent: recent.map(row => row.game_id),
    steam: sync
      ? {
          synced: true,
          syncedAt: sync.synced_at,
          gameCount: Number(sync.game_count),
          totalMinutes: Number(sync.total_minutes),
        }
      : { synced: false, syncedAt: null, gameCount: 0, totalMinutes: 0 },
  }
}

// 未登录访客直接使用示例账户的收藏与近日记录，但不返回一个可登录的 user。
export async function getViewerProfile(user) {
  if (user) return getProfile(user.id)
  const demoUserId = await getDemoUserId()
  if (!demoUserId) return { user: null, demo: true, favorites: [], recent: [], steam: null }
  const profile = await getProfile(demoUserId)
  if (!profile) return { user: null, demo: true, favorites: [], recent: [], steam: null }
  return { ...profile, user: null, demo: true, steam: null }
}

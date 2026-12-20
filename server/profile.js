import { query } from './db.js'

export async function getProfile(userId) {
  const [[user], favorites, recent] = await Promise.all([
    query('SELECT id, username, email, steam_id AS steamId, display_name AS displayName FROM users WHERE id = ? LIMIT 1', [userId]),
    query('SELECT game_id FROM user_favorites WHERE user_id = ? ORDER BY created_at, game_id', [userId]),
    query('SELECT game_id FROM user_recent WHERE user_id = ? ORDER BY viewed_at DESC, game_id LIMIT 5', [userId]),
  ])
  if (!user) return null
  return {
    user: {
      id: Number(user.id),
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      steamId: user.steamId,
    },
    favorites: favorites.map(row => row.game_id),
    recent: recent.map(row => row.game_id),
  }
}

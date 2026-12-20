import { query } from './db.js'

export const PENDING_INTRO = '该游戏简介仍在更新，请稍后再来'

const hoursFromMinutes = minutes => Math.round((Number(minutes) || 0) / 6) / 10

function steamCover(appId) {
  return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`
}

export async function getDemoUserId() {
  const rows = await query('SELECT id FROM users WHERE is_demo = 1 LIMIT 1')
  return rows[0]?.id ?? null
}

// games/reviews 是示例账户的 31 款精选内容；游客默认读取这份数据。
export async function readDemoGames() {
  const games = await query(
    `SELECT g.id, g.steam_appid AS steamAppId, g.title, g.en, g.description AS \`desc\`,
            g.cover, g.rating, g.hours, g.two_weeks_minutes AS twoWeeksMinutes
       FROM games g JOIN users u ON u.id = g.owner_user_id AND u.is_demo = 1
      ORDER BY g.sort_order, g.id`,
  )
  const [platformRows, genreRows] = await Promise.all([
    query(`SELECT gp.game_id, p.name
             FROM game_platforms gp
             JOIN platforms p ON p.id = gp.platform_id
             JOIN games g ON g.id = gp.game_id
             JOIN users u ON u.id = g.owner_user_id AND u.is_demo = 1
            ORDER BY gp.game_id, gp.position`),
    query(`SELECT gg.game_id, g.name
             FROM game_genres gg
             JOIN genres g ON g.id = gg.genre_id
             JOIN games g2 ON g2.id = gg.game_id
             JOIN users u ON u.id = g2.owner_user_id AND u.is_demo = 1
            ORDER BY gg.game_id, gg.position`),
  ])
  const byId = new Map(games.map(game => [game.id, {
    ...game,
    steamAppId: game.steamAppId == null ? null : Number(game.steamAppId),
    rating: Number(game.rating),
    hours: Number(game.hours),
    twoWeeksMinutes: Number(game.twoWeeksMinutes) || 0,
    platforms: [],
    genres: [],
    hasIntro: true,
  }]))
  for (const row of platformRows) byId.get(row.game_id)?.platforms.push(row.name)
  for (const row of genreRows) byId.get(row.game_id)?.genres.push(row.name)
  return games.map(game => byId.get(game.id))
}

// 注册用户只看自己的 Steam 库存：时长来自 Steam，有示例简介的复用示例介绍，其余使用占位简介。
export async function readViewerGames(user) {
  if (!user) return readDemoGames()
  const steamGames = await query(
    `SELECT app_id, name, playtime_forever_minutes, playtime_2weeks_minutes
       FROM user_steam_games WHERE user_id = ?
      ORDER BY playtime_forever_minutes DESC, name ASC`,
    [user.id],
  )
  if (!steamGames.length) return []
  return buildViewerGames(await readDemoGames(), steamGames)
}

// 纯映射：把 Steam 缓存行与示例简介按 AppID 对齐；时长始终使用 Steam 分钟。
export function buildViewerGames(demoGames, steamGames) {
  const demoByAppId = new Map(demoGames.filter(game => game.steamAppId != null).map(game => [game.steamAppId, game]))
  return steamGames.map(row => {
    const appId = Number(row.app_id)
    const matched = demoByAppId.get(appId)
    const hours = hoursFromMinutes(row.playtime_forever_minutes)
    if (matched) {
      return {
        ...matched,
        hours,
        twoWeeksMinutes: Number(row.playtime_2weeks_minutes) || 0,
        hasIntro: true,
      }
    }
    return {
      id: `steam-${appId}`,
      steamAppId: appId,
      title: row.name,
      en: row.name,
      desc: PENDING_INTRO,
      cover: steamCover(appId),
      platforms: ['PC'],
      genres: [],
      rating: null,
      hours,
      twoWeeksMinutes: Number(row.playtime_2weeks_minutes) || 0,
      hasIntro: false,
    }
  })
}

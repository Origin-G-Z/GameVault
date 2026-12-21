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
  const aggregates = await readRatingAggregates()
  if (!user) return applyRatingStats(await readDemoGames(), aggregates)
  const steamGames = await query(
    `SELECT app_id, name, playtime_forever_minutes, playtime_2weeks_minutes
       FROM user_steam_games WHERE user_id = ?
      ORDER BY playtime_forever_minutes DESC, name ASC`,
    [user.id],
  )
  if (!steamGames.length) return []
  const [demoGames, myRatings] = await Promise.all([readDemoGames(), readMyRatings(user.id)])
  return applyRatingStats(buildViewerGames(demoGames, steamGames), aggregates, myRatings)
}

// 全站游戏目录：31 款示例游戏；登录用户额外得到「是否在自己的 Steam 库存」与自己的 Steam 时长。
export async function readCatalogGames(user) {
  const [demoGames, aggregates] = await Promise.all([readDemoGames(), readRatingAggregates()])
  if (!user) return applyRatingStats(demoGames.map(game => ({ ...game, inLibrary: false })), aggregates)
  const [ownRows, myRatings] = await Promise.all([
    query(
      `SELECT app_id, playtime_forever_minutes, playtime_2weeks_minutes
         FROM user_steam_games WHERE user_id = ?`,
      [user.id],
    ),
    readMyRatings(user.id),
  ])
  const ownByAppId = new Map(ownRows.map(row => [Number(row.app_id), row]))
  const catalog = demoGames.map(game => {
    const own = game.steamAppId == null ? null : ownByAppId.get(game.steamAppId)
    if (!own) return { ...game, inLibrary: false }
    return {
      ...game,
      inLibrary: true,
      hours: hoursFromMinutes(own.playtime_forever_minutes),
      twoWeeksMinutes: Number(own.playtime_2weeks_minutes) || 0,
    }
  })
  return applyRatingStats(catalog, aggregates, myRatings)
}

// 纯映射：把 Steam 缓存行与示例简介按 AppID 对齐；时长始终使用 Steam 分钟。
export function buildViewerGames(demoGames, steamGames) {
  const demoByAppId = new Map(demoGames.filter(game => game.steamAppId != null).map(game => [game.steamAppId, game]))
  return steamGames.map(row => {
    const appId = Number(row.app_id)
    const matched = demoByAppId.get(appId)
    const playtimeMinutes = Number(row.playtime_forever_minutes)
    const hours = hoursFromMinutes(playtimeMinutes)
    if (matched) {
      return {
        ...matched,
        hours, playtimeMinutes,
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
      hours, playtimeMinutes,
      twoWeeksMinutes: Number(row.playtime_2weeks_minutes) || 0,
      hasIntro: false,
    }
  })
}

async function readRatingAggregates() {
  const rows = await query(
    'SELECT app_id, ROUND(AVG(score), 1) AS rating, COUNT(*) AS ratingCount FROM user_ratings GROUP BY app_id',
  )
  return new Map(rows.map(row => [Number(row.app_id), {
    rating: Number(row.rating),
    ratingCount: Number(row.ratingCount),
  }]))
}

async function readMyRatings(userId) {
  const rows = await query('SELECT app_id, score FROM user_ratings WHERE user_id = ?', [userId])
  return new Map(rows.map(row => [Number(row.app_id), Number(row.score)]))
}

export function applyRatingStats(games, aggregates = new Map(), myRatings = new Map()) {
  return games.map(game => {
    const appId = game.steamAppId == null ? null : Number(game.steamAppId)
    const summary = appId == null ? null : aggregates.get(appId)
    return {
      ...game,
      rating: summary ? summary.rating : null,
      ratingCount: summary ? summary.ratingCount : 0,
      myRating: appId != null && myRatings.has(appId) ? myRatings.get(appId) : null,
    }
  })
}

export async function readRatingForApp(appId, userId = null) {
  const [summaryRows, ownRows] = await Promise.all([
    query('SELECT ROUND(AVG(score), 1) AS rating, COUNT(*) AS ratingCount FROM user_ratings WHERE app_id = ?', [appId]),
    userId == null
      ? Promise.resolve([])
      : query('SELECT score FROM user_ratings WHERE user_id = ? AND app_id = ? LIMIT 1', [userId, appId]),
  ])
  const summary = summaryRows[0]
  return {
    rating: Number(summary.ratingCount) ? Number(summary.rating) : null,
    ratingCount: Number(summary.ratingCount),
    myRating: ownRows.length ? Number(ownRows[0].score) : null,
  }
}

// 当前用户游戏库里的游戏：既接受示例游戏 id，也接受 Steam 库存独有的 steam-<AppID>。
export async function resolveUserGame(userId, gameId) {
  const steamOnly = /^steam-(\d+)$/.exec(String(gameId))
  if (steamOnly) {
    const appId = Number(steamOnly[1])
    const rows = await query(
      'SELECT name FROM user_steam_games WHERE user_id = ? AND app_id = ? LIMIT 1',
      [userId, appId],
    )
    return rows.length ? { id: String(gameId), appId, name: rows[0].name } : null
  }
  const rows = await query(
    `SELECT g.id, g.steam_appid AS appId, g.title AS name
       FROM games g JOIN user_steam_games sg ON sg.app_id = g.steam_appid
      WHERE sg.user_id = ? AND g.id = ? LIMIT 1`,
    [userId, gameId],
  )
  return rows.length ? { ...rows[0], appId: Number(rows[0].appId) } : null
}

// 评论范围比评分更广：登录用户可评论任意示例游戏，也可评论自己 Steam 库存中独有的游戏。
export async function resolveCommentGame(user, gameId) {
  const id = String(gameId)
  const demoRows = await query(
    `SELECT g.id, g.steam_appid AS appId, g.title
       FROM games g JOIN users u ON u.id = g.owner_user_id AND u.is_demo = 1
      WHERE g.id = ? LIMIT 1`,
    [id],
  )
  if (demoRows.length) return { ...demoRows[0], appId: Number(demoRows[0].appId) }
  if (user) {
    const steamOnly = /^steam-(\d+)$/.exec(id)
    if (steamOnly) {
      const appId = Number(steamOnly[1])
      const rows = await query(
        'SELECT name FROM user_steam_games WHERE user_id = ? AND app_id = ? LIMIT 1',
        [user.id, appId],
      )
      if (rows.length) return { id, appId, title: rows[0].name }
    }
  }
  return null
}

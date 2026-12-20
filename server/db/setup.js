// 建立表结构并把 src/data 里的游戏目录与评测写入 MySQL。可重复执行。
import mysql from 'mysql2/promise'
import { readFile, readdir } from 'node:fs/promises'
import { config } from '../config.js'
import { ensureAccounts } from './accounts.js'
import catalog from '../../src/data/games.js'

const connection = await mysql.createConnection({
  ...config.db,
  charset: 'utf8mb4',
  multipleStatements: true,
})

// v8.0.0 的 users 表没有邮箱和 SteamID。保留旧账号可登录，给历史记录填入唯一的占位值，
// 再把两列收紧为 NOT NULL + UNIQUE。新账号在 Steam 授权前使用独立占位值。
async function ensureIdentityColumns() {
  const [before] = await connection.query('SHOW COLUMNS FROM users')
  const columns = new Set(before.map(column => column.Field))
  if (!columns.has('email')) {
    await connection.query('ALTER TABLE users ADD COLUMN email VARCHAR(254) NULL AFTER username')
  }
  if (!columns.has('steam_id')) {
    await connection.query('ALTER TABLE users ADD COLUMN steam_id VARCHAR(32) NULL AFTER email')
  }

  const [current] = await connection.query('SHOW COLUMNS FROM users')
  const nullable = current.some(column =>
    (column.Field === 'email' || column.Field === 'steam_id') && column.Null === 'YES')
  if (nullable) {
    await connection.query("UPDATE users SET email = CONCAT('legacy-', id, '@local.invalid') WHERE email IS NULL OR email = ''")
    await connection.query("UPDATE users SET steam_id = CONCAT('legacy-', id) WHERE steam_id IS NULL OR steam_id = ''")
    await connection.query('ALTER TABLE users MODIFY email VARCHAR(254) NOT NULL, MODIFY steam_id VARCHAR(32) NOT NULL')
  }

  const [indexes] = await connection.query('SHOW INDEX FROM users')
  const names = new Set(indexes.map(index => index.Key_name))
  if (!names.has('uq_users_email')) {
    await connection.query('ALTER TABLE users ADD UNIQUE KEY uq_users_email (email)')
  }
  if (!names.has('uq_users_steam_id')) {
    await connection.query('ALTER TABLE users ADD UNIQUE KEY uq_users_steam_id (steam_id)')
  }
}

// v8.2.0 之前 games 是全局目录，没有示例账户。将它们归到 is_demo=1 的示例账户名下，
// 并加 steam_appid 供 Steam 库存中的同名作品复用示例简介。
async function ensureDemoColumns() {
  const [userColumns] = await connection.query('SHOW COLUMNS FROM users')
  if (!userColumns.some(column => column.Field === 'is_demo')) {
    await connection.query('ALTER TABLE users ADD COLUMN is_demo TINYINT(1) NOT NULL DEFAULT 0 AFTER username')
  }
  const [gameColumns] = await connection.query('SHOW COLUMNS FROM games')
  const columns = new Set(gameColumns.map(column => column.Field))
  if (!columns.has('steam_appid')) {
    await connection.query('ALTER TABLE games ADD COLUMN steam_appid BIGINT UNSIGNED NULL AFTER id')
  }
  if (!columns.has('owner_user_id')) {
    await connection.query('ALTER TABLE games ADD COLUMN owner_user_id BIGINT UNSIGNED NULL AFTER steam_appid')
  }
  if (!columns.has('two_weeks_minutes')) {
    await connection.query('ALTER TABLE games ADD COLUMN two_weeks_minutes INT UNSIGNED NOT NULL DEFAULT 0 AFTER hours')
  }

  const [indexes] = await connection.query('SHOW INDEX FROM games')
  const names = new Set(indexes.map(index => index.Key_name))
  if (!names.has('uq_games_steam_appid')) {
    await connection.query('ALTER TABLE games ADD UNIQUE KEY uq_games_steam_appid (steam_appid)')
  }
  if (!names.has('idx_games_owner')) {
    await connection.query('ALTER TABLE games ADD KEY idx_games_owner (owner_user_id)')
  }
  const [foreignKeys] = await connection.query(
    `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'games' AND CONSTRAINT_NAME = 'fk_games_owner'`,
  )
  if (!foreignKeys.length) {
    await connection.query(
      'ALTER TABLE games ADD CONSTRAINT fk_games_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE SET NULL',
    )
  }
}

async function ensureDemoAccount() {
  const [existing] = await connection.query('SELECT id, is_demo FROM users WHERE is_demo = 1 OR username = ? LIMIT 1', ['__demo__'])
  let id
  if (existing.length) {
    id = existing[0].id
    if (!existing[0].is_demo) await connection.query('UPDATE users SET is_demo = 1 WHERE id = ?', [id])
  } else {
    const [result] = await connection.query(
      `INSERT INTO users (username, is_demo, email, steam_id, display_name, password_hash)
       VALUES ('__demo__', 1, 'demo@gamevault.local', '0', '示例账户', '!demo-account-disabled')`,
    )
    id = result.insertId
  }
  await connection.query('UPDATE games SET owner_user_id = ? WHERE owner_user_id IS NULL', [id])
  return id
}

// 注册用户收藏/浏览的可能是 Steam 库存里独有的 steam-<appid>，不能再外键到示例 games 表。
async function allowSteamGameHistory() {
  const [rows] = await connection.query(
    `SELECT TABLE_NAME, CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY'
        AND ((TABLE_NAME = 'user_favorites' AND CONSTRAINT_NAME = 'fk_user_favorites_game')
          OR (TABLE_NAME = 'user_recent' AND CONSTRAINT_NAME = 'fk_user_recent_game'))`,
  )
  for (const row of rows) {
    await connection.query(`ALTER TABLE ${row.TABLE_NAME} DROP FOREIGN KEY ${row.CONSTRAINT_NAME}`)
  }
}

try {
  await connection.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
  await ensureAccounts(connection)
  await ensureIdentityColumns()
  await ensureDemoColumns()
  await allowSteamGameHistory()
  const demoUserId = await ensureDemoAccount()

  const reviewDir = new URL('../../src/data/reviews/', import.meta.url)
  const reviewFiles = (await readdir(reviewDir)).filter(name => name.endsWith('.js')).sort()
  const reviews = new Map()
  for (const file of reviewFiles) {
    const { default: review } = await import(new URL(file, reviewDir).href)
    if (!review?.id || !Array.isArray(review.blocks) || !review.blocks.length) {
      throw new Error(`评测种子无效：${file}`)
    }
    reviews.set(String(review.id), review)
  }

  await connection.beginTransaction()
  try {
    const [platformRows] = await connection.query('SELECT id, name FROM platforms')
    const [genreRows] = await connection.query('SELECT id, name FROM genres')
    const platformIds = new Map(platformRows.map(row => [row.name, row.id]))
    const genreIds = new Map(genreRows.map(row => [row.name, row.id]))

    async function termId(table, ids, name) {
      if (ids.has(name)) return ids.get(name)
      const [result] = await connection.query(`INSERT INTO ${table} (name) VALUES (?)`, [name])
      ids.set(name, result.insertId)
      return result.insertId
    }

    let reviewCount = 0
    for (const [index, game] of catalog.entries()) {
      const id = String(game.id)
      const platforms = Array.isArray(game.platforms) ? game.platforms : []
      const genres = Array.isArray(game.genres) ? game.genres : []

      await connection.query(
        `INSERT INTO games (id, steam_appid, owner_user_id, title, en, description, cover, rating, hours, two_weeks_minutes, is_favorite, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) AS new
         ON DUPLICATE KEY UPDATE
           steam_appid = new.steam_appid, owner_user_id = new.owner_user_id,
           title = new.title, en = new.en, description = new.description, cover = new.cover,
           rating = new.rating, hours = new.hours, two_weeks_minutes = new.two_weeks_minutes,
           is_favorite = new.is_favorite, sort_order = new.sort_order`,
        [
          id, game.steamAppId || null, demoUserId, game.title, game.en || '', game.desc || '', game.cover,
          Number(game.rating) || 0, Number(game.hours) || 0,
          Math.max(0, Math.round(Number(game.twoWeeksMinutes) || 0)),
          game.isFavorite ? 1 : 0, index + 1,
        ],
      )

      await connection.query('DELETE FROM game_platforms WHERE game_id = ?', [id])
      for (const [position, name] of platforms.entries()) {
        const platformId = await termId('platforms', platformIds, String(name))
        await connection.query(
          'INSERT INTO game_platforms (game_id, platform_id, position) VALUES (?, ?, ?)',
          [id, platformId, position],
        )
      }

      await connection.query('DELETE FROM game_genres WHERE game_id = ?', [id])
      for (const [position, name] of genres.entries()) {
        const genreId = await termId('genres', genreIds, String(name))
        await connection.query(
          'INSERT INTO game_genres (game_id, genre_id, position) VALUES (?, ?, ?)',
          [id, genreId, position],
        )
      }

      const review = reviews.get(id)
      if (!review) throw new Error(`游戏 ${id} 没有对应的评测文件`)
      await connection.query(
        `INSERT INTO reviews (game_id, title, en, tagline, tags, blocks)
         VALUES (?, ?, ?, ?, CAST(? AS JSON), CAST(? AS JSON)) AS new
         ON DUPLICATE KEY UPDATE
           title = new.title, en = new.en, tagline = new.tagline, tags = new.tags, blocks = new.blocks`,
        [
          id, String(review.title || game.title), String(review.en || game.en || ''),
          String(review.tagline || ''), JSON.stringify(review.tags || []), JSON.stringify(review.blocks),
        ],
      )
      reviewCount += 1
    }

    // 示例账户的收藏来自种子里的 isFavorite，游客默认读取这份账户数据。
    await connection.query('DELETE FROM user_favorites WHERE user_id = ?', [demoUserId])
    for (const game of catalog.filter(item => item.isFavorite)) {
      await connection.query('INSERT INTO user_favorites (user_id, game_id) VALUES (?, ?)', [demoUserId, game.id])
    }

    // 示例账户原有的评分算作它的一票；之后页面展示的评分由 user_ratings 实时求平均。
    await connection.query('DELETE FROM user_ratings WHERE user_id = ?', [demoUserId])
    for (const game of catalog) {
      if (game.steamAppId == null) continue
      await connection.query(
        'INSERT INTO user_ratings (user_id, app_id, score) VALUES (?, ?, ?)',
        [demoUserId, game.steamAppId, Number(game.rating) || 0],
      )
    }

    await connection.commit()
    console.log(`GameVault schema ready: demo account #${demoUserId}, ${catalog.length} games, ${catalog.length} reviews, ${catalog.length} demo ratings, ${platformIds.size} platforms, ${genreIds.size} genres.`)
    console.log(`Seeded ${reviewCount} reviews into MySQL database "${config.db.database}".`)
  } catch (error) {
    await connection.rollback()
    throw error
  }
} finally {
  await connection.end()
}

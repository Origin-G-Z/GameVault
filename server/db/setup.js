// 建立表结构并把 src/data 里的游戏目录与评测写入 MySQL。可重复执行。
import mysql from 'mysql2/promise'
import { readFile, readdir } from 'node:fs/promises'
import { config } from '../config.js'
import catalog from '../../src/data/games.js'

const connection = await mysql.createConnection({
  ...config.db,
  charset: 'utf8mb4',
  multipleStatements: true,
})

// v8.0.0 的 users 表没有邮箱和 SteamID。保留旧账号可登录，给历史记录填入唯一的占位值，
// 再把两列收紧为 NOT NULL + UNIQUE；新注册必须填写真实的邮箱与 SteamID。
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

try {
  await connection.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
  await ensureIdentityColumns()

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
        `INSERT INTO games (id, title, en, description, cover, rating, hours, is_favorite, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) AS new
         ON DUPLICATE KEY UPDATE
           title = new.title, en = new.en, description = new.description, cover = new.cover,
           rating = new.rating, hours = new.hours, is_favorite = new.is_favorite, sort_order = new.sort_order`,
        [
          id, game.title, game.en || '', game.desc || '', game.cover,
          Number(game.rating) || 0, Number(game.hours) || 0, game.isFavorite ? 1 : 0, index + 1,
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

    await connection.commit()
    console.log(`GameVault schema ready: ${catalog.length} games, ${catalog.length} reviews, ${platformIds.size} platforms, ${genreIds.size} genres.`)
    console.log(`Seeded ${reviewCount} reviews into MySQL database "${config.db.database}".`)
  } catch (error) {
    await connection.rollback()
    throw error
  }
} finally {
  await connection.end()
}

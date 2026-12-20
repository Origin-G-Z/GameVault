import { Router } from 'express'
import { query, jsonValue } from '../db.js'

const router = Router()

router.get('/', async (_req, res) => {
  const games = await query(
    'SELECT id, title, en, description AS `desc`, cover, rating, hours FROM games ORDER BY sort_order, id',
  )
  const [platformRows, genreRows] = await Promise.all([
    query(`SELECT gp.game_id, p.name
             FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id
            ORDER BY gp.game_id, gp.position`),
    query(`SELECT gg.game_id, g.name
             FROM game_genres gg JOIN genres g ON g.id = gg.genre_id
            ORDER BY gg.game_id, gg.position`),
  ])
  const byId = new Map(games.map(game => [game.id, {
    ...game, rating: Number(game.rating), hours: Number(game.hours), platforms: [], genres: [],
  }]))
  for (const row of platformRows) byId.get(row.game_id)?.platforms.push(row.name)
  for (const row of genreRows) byId.get(row.game_id)?.genres.push(row.name)
  res.json(games.map(game => byId.get(game.id)))
})

router.get('/:id/review', async (req, res) => {
  const rows = await query(
    'SELECT game_id AS id, title, en, tagline, tags, blocks FROM reviews WHERE game_id = ? LIMIT 1',
    [req.params.id],
  )
  if (!rows.length) return res.status(404).json({ error: '找不到这篇评测' })
  const row = rows[0]
  const blocks = jsonValue(row.blocks, null)
  if (!Array.isArray(blocks) || !blocks.length) {
    return res.status(500).json({ error: '评测数据不完整' })
  }
  res.json({
    id: row.id,
    title: row.title,
    en: row.en,
    tagline: row.tagline,
    tags: jsonValue(row.tags, []),
    blocks,
  })
})

export default router

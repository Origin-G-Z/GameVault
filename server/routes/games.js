import { Router } from 'express'
import { query, jsonValue } from '../db.js'
import { PENDING_INTRO, readCatalogGames, readViewerGames } from '../library.js'
import { catalogPage, createCatalogCache } from '../steamCatalog.js'
import { createChartsCache } from '../steamCharts.js'

const router = Router()
const readSteamCatalog = createCatalogCache()
const readSteamCharts = createChartsCache()

router.get('/steam-catalog', async (req, res) => {
  const snapshot = await readSteamCatalog(req.query.refresh === '1')
  let charts = null
  try {
    charts = await readSteamCharts()
  } catch (error) {
    console.error('[steam-charts]', error?.code || error?.name || 'unavailable')
  }
  const owned = req.user && req.query.outside === '1'
    ? await query('SELECT app_id FROM user_steam_games WHERE user_id = ?', [req.user.id]) : []
  const aliases = req.query.q
    ? await query('SELECT steam_appid, title, en FROM games WHERE steam_appid IS NOT NULL') : []
  res.json(catalogPage(snapshot, req.query, new Set(owned.map(row => Number(row.app_id))), aliases, charts))
})

router.get('/', async (req, res) => {
  if (req.query.scope === 'all') return res.json(await readCatalogGames(req.user))
  res.json(await readViewerGames(req.user))
})

router.get('/:id/review', async (req, res) => {
  const rows = await query(
    'SELECT game_id AS id, title, en, tagline, tags, blocks FROM reviews WHERE game_id = ? LIMIT 1',
    [req.params.id],
  )
  if (rows.length) {
    const row = rows[0]
    const blocks = jsonValue(row.blocks, null)
    if (!Array.isArray(blocks) || !blocks.length) {
      return res.status(500).json({ error: '评测数据不完整' })
    }
    return res.json({
      id: row.id,
      title: row.title,
      en: row.en,
      tagline: row.tagline,
      tags: jsonValue(row.tags, []),
      blocks,
    })
  }

  // Steam 库存里没有匹配到示例简介的游戏：仍展示详情页，但用明确占位而不是编造内容。
  if (req.user && /^steam-\d+$/.test(req.params.id)) {
    const appId = req.params.id.slice('steam-'.length)
    const own = await query(
      'SELECT name FROM user_steam_games WHERE user_id = ? AND app_id = ? LIMIT 1',
      [req.user.id, appId],
    )
    if (own.length) {
      return res.json({
        id: req.params.id,
        title: own[0].name,
        en: own[0].name,
        tagline: PENDING_INTRO,
        tags: ['Steam 游戏'],
        blocks: [{ type: 'callout', tone: 'accent', title: '游戏简介仍在更新', text: PENDING_INTRO + '。' }],
        pending: true,
      })
    }
  }
  res.status(404).json({ error: '找不到这篇评测' })
})

export default router

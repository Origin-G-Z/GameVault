import { Router } from 'express'
import { query } from '../db.js'
import { requireUser } from '../auth.js'
import { readRatingForApp, resolveUserGame } from '../library.js'

const router = Router()
router.use(requireUser)

export function normalizeRatingScore(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0 || value > 10) return null
  if (Math.abs(value * 2 - Math.round(value * 2)) > 1e-9) return null
  return Math.round(value * 2) / 2
}

async function target(req, res) {
  const game = await resolveUserGame(req.user.id, req.params.id)
  if (!game) {
    res.status(404).json({ error: '找不到这款游戏' })
    return null
  }
  return game
}

router.put('/:id', async (req, res) => {
  const game = await target(req, res)
  if (!game) return
  const score = normalizeRatingScore(req.body?.score)
  if (score == null) {
    return res.status(400).json({ error: '评分需为 0–10 分，以 0.5 分为步进' })
  }
  await query(
    `INSERT INTO user_ratings (user_id, app_id, score) VALUES (?, ?, ?) AS new
     ON DUPLICATE KEY UPDATE score = new.score, updated_at = CURRENT_TIMESTAMP(3)`,
    [req.user.id, game.appId, score],
  )
  res.json({ id: req.params.id, appId: game.appId, score, ...await readRatingForApp(game.appId, req.user.id) })
})

router.delete('/:id', async (req, res) => {
  const game = await target(req, res)
  if (!game) return
  await query('DELETE FROM user_ratings WHERE user_id = ? AND app_id = ?', [req.user.id, game.appId])
  res.json({ id: req.params.id, appId: game.appId, ...await readRatingForApp(game.appId, req.user.id) })
})

export default router

import { Router } from 'express'
import { query } from '../db.js'
import { requireUser } from '../auth.js'
import { getProfile } from '../profile.js'

const router = Router()
router.use(requireUser)

async function gameExists(id) {
  const rows = await query('SELECT 1 FROM games WHERE id = ? LIMIT 1', [id])
  return rows.length > 0
}

router.get('/', async (req, res) => {
  const profile = await getProfile(req.user.id)
  if (!profile) return res.status(401).json({ error: '请先登录' })
  res.json(profile)
})

router.put('/favorites/:id', async (req, res) => {
  if (!await gameExists(req.params.id)) return res.status(404).json({ error: '找不到这款游戏' })
  await query(
    'INSERT IGNORE INTO user_favorites (user_id, game_id) VALUES (?, ?)',
    [req.user.id, req.params.id],
  )
  res.status(204).end()
})

router.delete('/favorites/:id', async (req, res) => {
  if (!await gameExists(req.params.id)) return res.status(404).json({ error: '找不到这款游戏' })
  await query(
    'DELETE FROM user_favorites WHERE user_id = ? AND game_id = ?',
    [req.user.id, req.params.id],
  )
  res.status(204).end()
})

router.post('/recent/:id', async (req, res) => {
  if (!await gameExists(req.params.id)) return res.status(404).json({ error: '找不到这款游戏' })
  await query(
    `INSERT INTO user_recent (user_id, game_id, viewed_at)
     VALUES (?, ?, CURRENT_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE viewed_at = CURRENT_TIMESTAMP(3)`,
    [req.user.id, req.params.id],
  )
  res.status(204).end()
})

export default router

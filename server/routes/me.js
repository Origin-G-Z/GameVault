import { Router } from 'express'
import { query } from '../db.js'
import { requireUser } from '../auth.js'
import { getViewerProfile } from '../profile.js'
import { resolveUserGame } from '../library.js'

const router = Router()

router.get('/', async (req, res) => {
  res.json(await getViewerProfile(req.user))
})

router.use(requireUser)

router.put('/favorites/:id', async (req, res) => {
  if (!await resolveUserGame(req.user.id, req.params.id)) return res.status(404).json({ error: '找不到这款游戏' })
  await query(
    'INSERT IGNORE INTO user_favorites (user_id, game_id) VALUES (?, ?)',
    [req.user.id, req.params.id],
  )
  res.status(204).end()
})

router.delete('/favorites/:id', async (req, res) => {
  if (!await resolveUserGame(req.user.id, req.params.id)) return res.status(404).json({ error: '找不到这款游戏' })
  await query(
    'DELETE FROM user_favorites WHERE user_id = ? AND game_id = ?',
    [req.user.id, req.params.id],
  )
  res.status(204).end()
})

router.post('/recent/:id', async (req, res) => {
  if (!await resolveUserGame(req.user.id, req.params.id)) return res.status(404).json({ error: '找不到这款游戏' })
  await query(
    `INSERT INTO user_recent (user_id, game_id, viewed_at)
     VALUES (?, ?, CURRENT_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE viewed_at = CURRENT_TIMESTAMP(3)`,
    [req.user.id, req.params.id],
  )
  res.status(204).end()
})

export default router

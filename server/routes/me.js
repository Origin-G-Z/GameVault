import { Router } from 'express'
import { query, transaction } from '../db.js'
import { requireUser } from '../auth.js'
import { getProfile, getViewerProfile } from '../profile.js'
import { mailReady } from '../mail.js'
import { cleanProfile } from '../../src/services/player.js'
import { resolveUserGame } from '../library.js'

const router = Router()

router.get('/', async (req, res) => {
  res.json(await getViewerProfile(req.user))
})

router.use(requireUser)

router.put('/profile', async (req, res) => {
  const data = cleanProfile(req.body)
  if (!data) return res.status(400).json({ error: '请检查名称、签名与头像格式' })
  const id = req.user.id
  await transaction(async db => {
    await db.execute('UPDATE users SET display_name = ? WHERE id = ?', [data.displayName, id])
    await db.execute(
      `INSERT INTO account_profiles(user_id, signature, scene, avatar) VALUES(?,?,?,?)
       ON DUPLICATE KEY UPDATE signature = ?, scene = ?, avatar = ?`,
      [id, data.signature, data.scene, data.avatar, data.signature, data.scene, data.avatar])
  })
  res.json(await getProfile(id))
})

router.get('/activity', async (req, res) => {
  const id = req.user.id
  const offset = Number(req.query.offset || 0)
  if (!Number.isSafeInteger(offset) || offset < 0) return res.status(400).json({ error: '无效页码' })
  const ratings = req.query.kind === 'ratings'
  const records = ratings
    ? 'SELECT app_id AS appId, score, updated_at AS time FROM user_ratings WHERE user_id = ? ORDER BY updated_at DESC, app_id'
    : `SELECT id, app_id AS appId, content, created_at AS time, parent_id AS parentId,
              (SELECT COUNT(*) FROM game_comment_likes l WHERE l.comment_id = c.id) AS likes
         FROM game_comments c WHERE user_id = ? ORDER BY created_at DESC, id DESC`
  const [[counts], items] = await Promise.all([
    query(`SELECT (SELECT COUNT(*) FROM user_ratings WHERE user_id = ?) AS ratings,
                  (SELECT COUNT(*) FROM game_comments WHERE user_id = ?) AS comments,
                  (SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at_ms > ?) AS sessions`,
      [id, id, id, Date.now()]),
    query(records + ' LIMIT 8 OFFSET ' + offset, [id]),
  ])
  res.json({ ...counts, mailReady, items })
})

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

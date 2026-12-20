import { Router } from 'express'
import { query } from '../db.js'
import {
  clearSessionCookie, createSession, destroySession, hashPassword, setSessionCookie, verifyPassword,
} from '../auth.js'
import { getProfile } from '../profile.js'

const router = Router()
const USERNAME_RE = /^[a-z0-9_\u4e00-\u9fff]{2,24}$/

function credentials(body) {
  const usernameRaw = typeof body?.username === 'string' ? body.username.trim() : ''
  const username = usernameRaw.toLowerCase()
  const password = typeof body?.password === 'string' ? body.password : ''
  return { usernameRaw, username, password }
}

router.post('/register', async (req, res) => {
  const { usernameRaw, username, password } = credentials(req.body)
  const suppliedDisplayName = req.body?.displayName == null ? '' : req.body.displayName

  if (typeof suppliedDisplayName !== 'string') {
    return res.status(400).json({ error: '显示名称格式不正确' })
  }
  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({ error: '用户名需为 2–24 位字母、数字、下划线或中文' })
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: '密码长度需为 8–128 位' })
  }
  const displayName = suppliedDisplayName.trim()
  if (displayName.length > 32) {
    return res.status(400).json({ error: '显示名称最多 32 个字符' })
  }

  const passwordHash = await hashPassword(password)
  let result
  try {
    result = await query(
      'INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)',
      [username, displayName || usernameRaw, passwordHash],
    )
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: '这个用户名已被注册，请换一个' })
    }
    throw error
  }

  if (req.sessionHash) await destroySession(req.sessionHash)
  const session = await createSession(result.insertId)
  setSessionCookie(res, session.token, session.maxAge)
  res.status(201).json(await getProfile(result.insertId))
})

router.post('/login', async (req, res) => {
  const { username, password } = credentials(req.body)
  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' })
  }
  if (username.length > 64 || password.length > 128) {
    return res.status(400).json({ error: '用户名或密码格式不正确' })
  }

  const rows = await query(
    'SELECT id, password_hash FROM users WHERE username = ? LIMIT 1',
    [username],
  )
  const user = rows[0]
  const valid = user ? await verifyPassword(password, user.password_hash) : false
  if (!valid) return res.status(401).json({ error: '用户名或密码不正确' })

  if (req.sessionHash) await destroySession(req.sessionHash)
  const session = await createSession(user.id)
  setSessionCookie(res, session.token, session.maxAge)
  res.json(await getProfile(user.id))
})

router.post('/logout', async (req, res) => {
  await destroySession(req.sessionHash)
  clearSessionCookie(res)
  res.status(204).end()
})

export default router

import { Router } from 'express'
import { query } from '../db.js'
import {
  clearSessionCookie, createSession, destroySession, hashPassword, setSessionCookie, verifyPassword,
} from '../auth.js'
import { getProfile } from '../profile.js'
import { normalizeEmail } from '../../src/services/identity.js'
import { randomBytes } from 'node:crypto'

const router = Router()
const USERNAME_RE = /^[a-z0-9_\u4e00-\u9fff]{2,24}$/

function credentials(body) {
  const usernameRaw = typeof body?.username === 'string' ? body.username.trim() : ''
  const username = usernameRaw.toLowerCase()
  const password = typeof body?.password === 'string' ? body.password : ''
  return { usernameRaw, username, password }
}

function loginCredentials(body) {
  const email = normalizeEmail(body?.email)
  const password = typeof body?.password === 'string' ? body.password : ''
  return { email, password }
}

function duplicateMessage(error) {
  const detail = `${error?.sqlMessage || ''} ${error?.message || ''}`
  if (detail.includes('uq_users_username')) return '这个用户名已被注册，请换一个'
  if (detail.includes('uq_users_email')) return '这个邮箱已绑定其他账号'
  if (detail.includes('uq_users_steam_id')) return '这个 SteamID 已绑定其他账号'
  return '用户名、邮箱或 SteamID 已被注册'
}

router.post('/register', async (req, res) => {
  const { usernameRaw, username, password } = credentials(req.body)
  const suppliedDisplayName = req.body?.displayName == null ? '' : req.body.displayName
  const email = normalizeEmail(req.body?.email)
  // 不允许客户端声明 Steam 身份。只有通过 Steam 回调才能占用真实 ID。
  const steamId = 'pending-' + randomBytes(12).toString('hex')

  if (typeof suppliedDisplayName !== 'string') {
    return res.status(400).json({ error: '显示名称格式不正确' })
  }
  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({ error: '用户名需为 2–24 位字母、数字、下划线或中文' })
  }
  if (username === '__demo__') {
    return res.status(400).json({ error: '这个用户名为示例账户保留，请换一个' })
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: '密码长度需为 8–128 位' })
  }
  if (!email) {
    return res.status(400).json({ error: '请输入有效的邮箱地址' })
  }
  const displayName = suppliedDisplayName.trim()
  if (displayName.length > 32) {
    return res.status(400).json({ error: '显示名称最多 32 个字符' })
  }

  const conflicts = await query(
    'SELECT username, email FROM users WHERE username = ? OR email = ?',
    [username, email],
  )
  if (conflicts.length) {
    if (conflicts.some(user => String(user.username).toLowerCase() === username)) {
      return res.status(409).json({ error: '这个用户名已被注册，请换一个' })
    }
    return res.status(409).json({ error: '这个邮箱已绑定其他账号' })
  }

  const passwordHash = await hashPassword(password)
  let result
  try {
    result = await query(
      'INSERT INTO users (username, email, steam_id, display_name, password_hash) VALUES (?, ?, ?, ?, ?)',
      [username, email, steamId, displayName || usernameRaw, passwordHash],
    )
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: duplicateMessage(error) })
    }
    throw error
  }

  if (req.sessionHash) await destroySession(req.sessionHash)
  const session = await createSession(result.insertId, passwordHash)
  if (!session) return res.status(409).json({ error: '账号信息已变更，请重新登录' })
  setSessionCookie(res, session.token, session.maxAge)
  res.status(201).json(await getProfile(result.insertId))
})

router.post('/login', async (req, res) => {
  const { email, password } = loginCredentials(req.body)
  if (!email) return res.status(400).json({ error: '请输入有效的邮箱地址' })
  if (!password) return res.status(400).json({ error: '请输入密码' })
  if (password.length > 128) return res.status(400).json({ error: '密码最多 128 位' })

  const rows = await query(
    'SELECT id, password_hash FROM users WHERE email = ? AND is_demo = 0 LIMIT 1',
    [email],
  )
  const user = rows[0]
  const valid = user ? await verifyPassword(password, user.password_hash) : false
  if (!valid) return res.status(401).json({ error: '邮箱或密码不正确' })

  if (req.sessionHash) await destroySession(req.sessionHash)
  const session = await createSession(user.id, user.password_hash)
  if (!session) return res.status(401).json({ error: '账号信息已变更，请重新登录' })
  setSessionCookie(res, session.token, session.maxAge)
  res.json(await getProfile(user.id))
})

router.post('/logout', async (req, res) => {
  await destroySession(req.sessionHash)
  clearSessionCookie(res)
  res.status(204).end()
})

export default router

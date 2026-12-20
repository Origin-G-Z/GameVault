import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { randomBytes } from 'node:crypto'
import { query, transaction } from '../db.js'
import { config } from '../config.js'
import { requireUser, verifyPassword, hashPassword, clearSessionCookie, tokenHash } from '../auth.js'
import { normalizeEmail } from '../../src/services/identity.js'
import { mailReady, sendAccountLink } from '../mail.js'
import { steamLoginURL, verifySteamIdentity } from '../steamIdentity.js'

const router = Router()
const ttl = 15 * 60 * 1000
const validKey = value => typeof value === 'string' && /^[\w-]{43}$/.test(value)
const makeKey = () => randomBytes(32).toString('base64url')
const validPassword = value => typeof value === 'string' && value.length >= 8 && value.length <= 128
const invalidLink = res => res.status(400).json({ error: '链接无效或已过期，请重新申请' })
const limit = (count, minutes) => rateLimit({
  limit: count, windowMs: minutes * 60000, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: '操作过于频繁，请稍后再试' },
})
const loginLimit = limit(20, 10)
const mailLimit = limit(6, 15)
const securityLimit = limit(12, 10)

async function issueMail(userId, email, purpose) {
  const token = makeKey()
  const digest = tokenHash(token)
  const issued = await transaction(async db => {
    const [[account]] = await db.execute('SELECT email FROM users WHERE id = ? FOR UPDATE', [userId])
    if (account?.email !== email) return false
    const [[last]] = await db.execute(
      'SELECT expires_ms FROM account_challenges WHERE user_id = ? AND purpose = ?', [userId, purpose])
    if (last && last.expires_ms > Date.now() + ttl - 60000) return false
    await db.execute(
      'REPLACE INTO account_challenges(user_id, purpose, token_hash, address, expires_ms) VALUES(?,?,?,?,?)',
      [userId, purpose, digest, email, Date.now() + ttl])
    return true
  })
  if (!issued) return false
  try {
    await sendAccountLink(email, purpose, token)
    return true
  } catch {
    await query('DELETE FROM account_challenges WHERE token_hash = ?', [digest])
    throw new Error('投递失败')
  }
}

function requireMail(req, res, next) {
  if (!mailReady) return res.status(503).json({ error: '站点尚未配置发信服务，请联系管理员' })
  next()
}

router.post('/me/email', requireUser, requireMail, mailLimit, async (req, res) => {
  const { id, email } = req.user
  if (email.endsWith('@local.invalid')) return res.status(400).json({ error: '旧账号尚无有效邮箱，请联系管理员' })
  try {
    if (!await issueMail(id, email, 'email')) return res.status(429).json({ error: '请在一分钟后重试' })
    res.sendStatus(204)
  } catch {
    res.status(502).json({ error: '验证邮件发送失败，请稍后再试' })
  }
})

router.post('/auth/forgot', requireMail, mailLimit, async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  if (!email) return res.status(400).json({ error: '请输入有效的邮箱地址' })
  // 统一应答，发送工作不影响对外响应时间。找回密码仅限已验证邮箱。
  res.sendStatus(204)
  try {
    const [row] = await query(
      `SELECT u.id, u.email FROM users u JOIN account_profiles p ON p.user_id = u.id
        WHERE u.email = ? AND p.verified_email = u.email AND u.is_demo = 0`, [email])
    if (row && row.email === email) await issueMail(row.id, row.email, 'reset')
  } catch { console.warn('无法投递找回密码邮件，请检查发信设置。') }
})

async function replacePassword(db, id, hash) {
  await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id])
  await db.execute('DELETE FROM sessions WHERE user_id = ?', [id])
  await db.execute('DELETE FROM account_challenges WHERE user_id = ?', [id])
}

router.post('/auth/confirm', securityLimit, async (req, res) => {
  const { purpose, token, password } = req.body || {}
  if (!validKey(token) || !['reset', 'email'].includes(purpose)) return invalidLink(res)
  if (purpose === 'reset' && !validPassword(password)) return res.status(400).json({ error: '新密码需为 8–128 位' })
  const digest = tokenHash(token)
  const [candidate] = await query(
    'SELECT user_id FROM account_challenges WHERE token_hash = ? AND purpose = ? AND expires_ms > ?',
    [digest, purpose, Date.now()])
  if (!candidate) return invalidLink(res)
  const id = Number(candidate.user_id)
  if (purpose === 'email' && req.user?.id !== id) {
    return res.status(403).json({ error: '请先登录申请验证的账号，再打开邮件中的链接' })
  }
  const hash = purpose === 'reset' ? await hashPassword(password) : null
  const confirmed = await transaction(async db => {
    const [[user]] = await db.execute('SELECT email FROM users WHERE id = ? FOR UPDATE', [id])
    if (!user) return false
    const [removed] = await db.execute(
      `DELETE FROM account_challenges WHERE user_id = ? AND purpose = ? AND token_hash = ?
        AND address = ? AND expires_ms > ?`, [id, purpose, digest, user.email, Date.now()])
    if (!removed.affectedRows) return false
    if (purpose === 'reset') await replacePassword(db, id, hash)
    else await db.execute(
      'INSERT INTO account_profiles(user_id, verified_email) VALUES(?,?) ON DUPLICATE KEY UPDATE verified_email = ?',
      [id, user.email, user.email])
    return true
  })
  if (!confirmed) return invalidLink(res)
  if (hash && req.user?.id === id) clearSessionCookie(res)
  res.sendStatus(204)
})

router.put('/me/password', requireUser, securityLimit, async (req, res) => {
  const { currentPassword, password } = req.body || {}
  if (!validPassword(password) || password === currentPassword) {
    return res.status(400).json({ error: '新密码需为 8–128 位且不同于当前密码' })
  }
  const id = req.user.id
  const [account] = await query('SELECT password_hash FROM users WHERE id = ?', [id])
  if (typeof currentPassword !== 'string' || !await verifyPassword(currentPassword, account?.password_hash)) {
    return res.status(403).json({ error: '当前密码不正确' })
  }
  const hash = await hashPassword(password)
  const changed = await transaction(async db => {
    const [[row]] = await db.execute('SELECT password_hash FROM users WHERE id = ? FOR UPDATE', [id])
    if (row?.password_hash !== account.password_hash) return false
    await replacePassword(db, id, hash)
    return true
  })
  if (!changed) return res.status(409).json({ error: '密码已变更，请重新登录' })
  clearSessionCookie(res)
  res.sendStatus(204)
})

router.delete('/me/sessions', requireUser, securityLimit, async (req, res) => {
  const result = await query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [req.user.id, req.sessionHash])
  res.json({ removed: result.affectedRows })
})

const callback = state => config.siteOrigin + '/api/auth/steam/return?state=' + state
router.post('/me/steam/verify', requireUser, securityLimit, async (req, res) => {
  const state = makeKey()
  await query(
    `REPLACE INTO account_challenges(user_id, purpose, token_hash, expires_ms) VALUES(?, 'steam', ?, ?)`,
    [req.user.id, tokenHash(req.sessionHash + state), Date.now() + 10 * 60000])
  res.json({ url: steamLoginURL(config.siteOrigin, callback(state)) })
})

router.get('/auth/steam/return', async (req, res) => {
  res.setHeader('Referrer-Policy', 'no-referrer')
  const done = status => res.redirect(303, '/pages/profile.html?steam=' + status + '#security')
  const { state } = req.query
  if (!req.user || !validKey(state)) return done('expired')
  const consumed = await query(
    `DELETE FROM account_challenges WHERE user_id = ? AND purpose = 'steam' AND token_hash = ? AND expires_ms > ?`,
    [req.user.id, tokenHash(req.sessionHash + state), Date.now()])
  if (!consumed.affectedRows) return done('expired')
  if (req.query['openid.mode'] === 'cancel') return done('cancel')
  try {
    const steamId = await verifySteamIdentity(req.query, callback(state))
    if (!steamId) return done('failed')
    const status = await transaction(async db => {
      const [[row]] = await db.execute('SELECT steam_id FROM users WHERE id = ? FOR UPDATE', [req.user.id])
      if (/^\d{17}$/.test(row.steam_id) && row.steam_id !== steamId) return 'mismatch'
      const [[session]] = await db.execute(
        'SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at_ms > ? FOR UPDATE', [req.sessionHash, Date.now()])
      if (!session) return 'expired'
      await db.execute('UPDATE users SET steam_id = ? WHERE id = ?', [steamId, req.user.id])
      await db.execute(
        'INSERT INTO account_profiles(user_id, verified_steam) VALUES(?,?) ON DUPLICATE KEY UPDATE verified_steam = ?',
        [req.user.id, steamId, steamId])
      return 'verified'
    })
    done(status)
  } catch (error) { done(error.code === 'ER_DUP_ENTRY' ? 'taken' : 'failed') }
})

export { loginLimit }
export default router

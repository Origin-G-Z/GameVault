import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { config } from './config.js'
import { query, transaction } from './db.js'

const scrypt = promisify(scryptCallback)
const COOKIE_NAME = 'gv_session'
const SCRYPT = { N: 16384, r: 8, p: 1, keyLength: 64 }
const SCRYPT_MAXMEM = 64 * 1024 * 1024

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = await scrypt(password, salt, SCRYPT.keyLength, {
    N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT_MAXMEM,
  })
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt, derived.toString('hex')].join('$')
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const [algorithm, n, r, p, salt, expectedHex] = stored.split('$')
  if (algorithm !== 'scrypt' || !salt || !expectedHex) return false
  const expected = Buffer.from(expectedHex, 'hex')
  if (!expected.length) return false
  try {
    const actual = await scrypt(password, salt, expected.length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT_MAXMEM,
    })
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

export function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex')
}

export async function createSession(userId, checkedHash) {
  const token = randomBytes(32).toString('base64url')
  const maxAge = config.sessionTtlDays * 24 * 60 * 60
  const expiresAt = Date.now() + maxAge * 1000
  await query('DELETE FROM sessions WHERE expires_at_ms <= ?', [Date.now()])
  // 验密与创建会话之间可能发生改密。与密码更新使用相同的账号行锁。
  return transaction(async db => {
    const [[account]] = await db.execute('SELECT password_hash FROM users WHERE id = ? FOR UPDATE', [userId])
    if (!account || checkedHash !== account.password_hash) return null
    await db.execute(
      'INSERT INTO sessions (token_hash, user_id, expires_at_ms) VALUES (?, ?, ?)',
      [tokenHash(token), userId, expiresAt],
    )
    return { token, maxAge }
  })
}

export async function destroySession(sessionHash) {
  if (sessionHash) await query('DELETE FROM sessions WHERE token_hash = ?', [sessionHash])
}

export function setSessionCookie(res, token, maxAge) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookie,
    path: '/',
    maxAge: maxAge * 1000,
  })
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookie,
    path: '/',
  })
}

function cookies(header = '') {
  const result = {}
  for (const chunk of header.split(';')) {
    const index = chunk.indexOf('=')
    if (index === -1) continue
    const key = chunk.slice(0, index).trim()
    if (!key) continue
    try { result[key] = decodeURIComponent(chunk.slice(index + 1).trim()) }
    catch { /* 忽略格式损坏的 Cookie */ }
  }
  return result
}

// 只解析会话并把用户挂到 req；未登录不是错误，由需要登录的路由自行返回 401。
export async function attachUser(req, _res, next) {
  try {
    const token = cookies(req.headers.cookie)[COOKIE_NAME]
    if (token && /^[A-Za-z0-9_-]{32,128}$/.test(token)) {
      const hash = tokenHash(token)
      const rows = await query(
        `SELECT s.expires_at_ms, u.id, u.username, u.email, u.steam_id, u.display_name, p.verified_steam
           FROM sessions s JOIN users u ON u.id = s.user_id
           LEFT JOIN account_profiles p ON p.user_id = u.id
          WHERE s.token_hash = ? LIMIT 1`,
        [hash],
      )
      const row = rows[0]
      if (row && Number(row.expires_at_ms) > Date.now()) {
        req.sessionHash = hash
        req.user = {
          id: Number(row.id),
          username: row.username,
          displayName: row.display_name,
          email: row.email,
          steamId: row.steam_id,
          steamVerified: row.verified_steam === row.steam_id,
        }
      } else if (row) {
        await query('DELETE FROM sessions WHERE token_hash = ?', [hash])
      }
    }
    next()
  } catch (error) {
    next(error)
  }
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '请先登录' })
  next()
}

// 写请求必须带自定义头，浏览器跨站表单无法伪造它；再配合 SameSite Cookie 降低 CSRF 风险。
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  if (req.get('X-Requested-With') !== 'GameVault') {
    return res.status(403).json({ error: '缺少请求来源标识' })
  }
  next()
}

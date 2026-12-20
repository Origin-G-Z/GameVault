// 注册身份的纯函数，浏览器表单与 Node 服务端共用同一套规范化规则。
const STEAM64_BASE = 76561197960265728n
const STEAM64_MAX = STEAM64_BASE + 4294967295n
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

export function normalizeEmail(value) {
  if (typeof value !== 'string') return ''
  const email = value.trim().toLowerCase()
  if (email.length < 6 || email.length > 254) return ''
  return EMAIL_RE.test(email) ? email : ''
}

function fromAccountId(value) {
  try {
    const account = BigInt(value)
    if (account < 0n || account > 4294967295n) return ''
    return String(STEAM64_BASE + account)
  } catch {
    return ''
  }
}

// 唯一入库键始终是 SteamID64；同时接受个人资料链接与 SteamID2 / SteamID3 写法。
export function normalizeSteamId(value) {
  if (typeof value !== 'string') return ''
  let raw = value.trim()
  if (!raw || raw.length > 256) return ''
  const url = raw.match(/^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(?:profiles|openid\/id)\/(\d{17})(?:[/?#].*)?$/i)
  if (url) raw = url[1]

  if (/^\d{17}$/.test(raw)) {
    const id = BigInt(raw)
    return id >= STEAM64_BASE && id <= STEAM64_MAX ? raw : ''
  }
  const steam2 = raw.match(/^STEAM_[0-5]:([01]):(\d{1,10})$/i)
  if (steam2) return fromAccountId(BigInt(steam2[2]) * 2n + BigInt(steam2[1]))
  const steam3 = raw.match(/^\[U:1:(\d{1,10})\]$/i)
  if (steam3) return fromAccountId(steam3[1])
  return ''
}

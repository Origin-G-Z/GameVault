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

// 表单只检查本地可判断的规则，邮箱、SteamID 和用户名是否已绑定由服务端判定。
export function validateAuthField(key, values, registering) {
  const name = values.username.trim()
  switch (key) {
    case 'username':
      if (!name) return '请输入用户名'
      if (registering && name.toLowerCase() === '__demo__') return '这个用户名为示例账户保留，请换一个'
      if (registering && !/^[a-zA-Z0-9_\u4e00-\u9fff]{2,24}$/.test(name)) return '请用 2–24 位中英文、数字或下划线'
      break
    case 'displayName':
      if (values.displayName.trim().length > 32) return '显示名称最多 32 个字符'
      break
    case 'email':
      if (!normalizeEmail(values.email)) return values.email.trim() ? '请检查邮箱格式' : '请输入邮箱地址'
      break
    case 'steamId':
      if (/steamcommunity\.com\/id\//i.test(values.steamId)) return '自定义链接无法识别，请改用 17 位 SteamID64'
      if (!normalizeSteamId(values.steamId)) return values.steamId.trim() ? '请检查 SteamID 或数字资料链接' : '请填写 SteamID'
      break
    case 'password':
      if (!values.password) return '请输入密码'
      if (values.password.length > 128) return '密码最多 128 位'
      if (registering && values.password.length < 8) return '密码至少 8 位'
      break
    case 'confirmPassword':
      if (!values.confirmPassword) return '请再次输入密码'
      if (values.confirmPassword !== values.password) return '两次输入的密码不一致'
  }
  return ''
}

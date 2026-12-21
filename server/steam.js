import { config } from './config.js'
import { steamFetch } from './steamProxy.js'

export class SteamError extends Error {
  constructor(message, status = 502, code = 'STEAM_ERROR') {
    super(message)
    this.status = status
    this.code = code
  }
}

// Steam 只返回 totals，这里把外部 JSON 收敛为可安全入库的字段。
export function normalizeSteamLibrary(payload) {
  const response = payload?.response
  if (!response || !Array.isArray(response.games) || !response.games.length) return null
  const seen = new Set()
  const games = []
  for (const entry of response.games) {
    const appId = Number(entry?.appid)
    if (!Number.isSafeInteger(appId) || appId <= 0 || seen.has(appId)) continue
    seen.add(appId)
    if (![entry.playtime_forever, entry.playtime_2weeks].every(value =>
      value == null || Number.isSafeInteger(Number(value)))) return null
    const forever = Math.max(0, Math.floor(Number(entry.playtime_forever) || 0))
    const twoWeeks = Math.max(0, Math.floor(Number(entry.playtime_2weeks) || 0))
    const name = String(entry.name || `Steam App ${appId}`).trim().slice(0, 255) || `Steam App ${appId}`
    const iconHash = typeof entry.img_icon_url === 'string' ? entry.img_icon_url.trim() : ''
    const iconUrl = /^[0-9a-f]+$/i.test(iconHash)
      ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${iconHash}.jpg`
      : ''
    games.push({
      appId,
      name,
      playtimeForeverMinutes: forever,
      playtimeTwoWeeksMinutes: twoWeeks,
      iconUrl,
    })
  }
  // 截断的响应不能作为删除旧库存的依据。
  if (!games.length || (response.game_count != null && Number(response.game_count) !== games.length)) return null
  games.sort((a, b) => b.playtimeForeverMinutes - a.playtimeForeverMinutes || a.name.localeCompare(b.name, 'zh-CN'))
  return {
    gameCount: games.length,
    totalMinutes: games.reduce((sum, game) => sum + game.playtimeForeverMinutes, 0),
    games,
  }
}

export async function fetchOwnedGames(steamId) {
  if (!config.steamApiKey) {
    throw new SteamError('服务器尚未配置 Steam API Key', 503, 'STEAM_NOT_CONFIGURED')
  }
  if (!/^\d{17}$/.test(String(steamId))) {
    throw new SteamError('当前账号的 SteamID 不是有效的 SteamID64，请重新注册或联系管理员更新绑定', 400, 'STEAM_ID_INVALID')
  }

  const query = new URLSearchParams({
    key: config.steamApiKey,
    steamid: String(steamId),
    include_appinfo: '1',
    include_played_free_games: '1',
    format: 'json',
  })
  const url = `${config.steamApiBase}/IPlayerService/GetOwnedGames/v1/?${query}`
  let response
  let lastNetworkError
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await steamFetch(url, {
        signal: AbortSignal.timeout(config.steamTimeoutMs),
        headers: { Accept: 'application/json' },
      })
      lastNetworkError = null
      break
    } catch (error) {
      lastNetworkError = error
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 500))
    }
  }
  if (!response) {
    throw new SteamError(
      `无法连接 Steam 服务，请稍后重试（${lastNetworkError?.name === 'TimeoutError' ? '请求超时' : '网络不可达'}）`,
      503,
      'STEAM_NETWORK',
    )
  }
  if (response.status === 401 || response.status === 403) {
    throw new SteamError('Steam API Key 无效或没有权限，请检查服务端 STEAM_API_KEY 配置', 502, 'STEAM_KEY_REJECTED')
  }
  if (response.status === 429) {
    throw new SteamError('Steam 请求过于频繁，请稍后再试', 503, 'STEAM_RATE_LIMITED')
  }
  if (!response.ok) {
    throw new SteamError(`Steam 服务返回错误（${response.status}）`, 502, 'STEAM_HTTP_ERROR')
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new SteamError('Steam 返回的数据格式有误', 502, 'STEAM_BAD_DATA')
  }
  const library = normalizeSteamLibrary(payload)
  if (!library) {
    throw new SteamError(
      'Steam 游戏详情未公开，或该账号没有可读取的游戏。请把 Steam 隐私设置中的「游戏详情」设为公开后再试。',
      422,
      'STEAM_PRIVATE',
    )
  }
  return library
}

import { config } from './config.js'
import { SteamError } from './steam.js'
import { steamFetch } from './steamProxy.js'

export const chartsRefreshMs = 5 * 60 * 1000

async function readChart(request, url, settings) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response
    try {
      response = await request(url, {
        signal: AbortSignal.timeout(settings.steamTimeoutMs),
        redirect: 'error',
        headers: { Accept: 'application/json' },
      })
    } catch (error) {
      if (error instanceof SteamError) throw error
      if (attempt === 0) continue
      throw new SteamError('暂时无法连接 Steam 热度榜，请稍后重试', 503)
    }
    if (!response.ok) throw new SteamError('Steam 热度榜请求失败（' + response.status + '）', 502)
    try {
      return (await response.json())?.response
    } catch {
      throw new SteamError('Steam 热度榜响应不完整', 502)
    }
  }
}

// 只使用 Steam 官方榜单：当前同时在线人数（实时在线榜）与全球周热销榜排名。
// 两个榜单都只有前 100 名，未上榜的游戏保持 null，不推测销量或下载量。
export async function fetchSteamCharts(request = steamFetch, settings = config) {
  if (!settings.steamApiKey) throw new SteamError('服务器尚未配置 Steam API Key', 503)
  const currentUrl = settings.steamApiBase + '/ISteamChartsService/GetGamesByConcurrentPlayers/v1/'
  const sellerQuery = new URLSearchParams({
    key: settings.steamApiKey,
    input_json: JSON.stringify({
      context: { language: 'english', elanguage: 1, country_code: 'US' },
      page_start: 0,
      page_count: 100,
    }),
  })
  const sellerUrl = settings.steamApiBase + '/IStoreTopSellersService/GetWeeklyTopSellers/v1/?' + sellerQuery

  const [current, sellers] = await Promise.all([
    readChart(request, currentUrl, settings),
    readChart(request, sellerUrl, settings),
  ])
  if (!Array.isArray(current?.ranks) || !Array.isArray(sellers?.ranks)) {
    throw new SteamError('Steam 热度榜响应不完整', 502)
  }

  const currentPlayers = new Map()
  for (const row of current.ranks) {
    const appId = Number(row?.appid)
    const players = Number(row?.concurrent_in_game)
    if (!Number.isSafeInteger(appId) || appId <= 0 || !Number.isSafeInteger(players) || players < 0) continue
    currentPlayers.set(appId, players)
  }
  const topSellerRanks = new Map()
  for (const row of sellers.ranks) {
    const appId = Number(row?.appid)
    const rank = Number(row?.rank)
    if (!Number.isSafeInteger(appId) || appId <= 0 || !Number.isSafeInteger(rank) || rank <= 0) continue
    topSellerRanks.set(appId, rank)
  }
  if (!currentPlayers.size || !topSellerRanks.size) {
    throw new SteamError('Steam 热度榜响应不完整', 502)
  }

  const currentSeconds = Number(current.last_update)
  const sellerSeconds = Number(sellers.start_date)
  return {
    currentPlayers,
    topSellerRanks,
    currentUpdatedAt: Number.isFinite(currentSeconds) && currentSeconds > 0 ? currentSeconds * 1000 : null,
    topSellerWeek: Number.isFinite(sellerSeconds) && sellerSeconds > 0 ? sellerSeconds * 1000 : null,
  }
}

// 与目录缓存相同：并发请求合并、过期后台刷新、失败沿用旧快照并冷却 30 秒。
export function createChartsCache(load = fetchSteamCharts, now = Date.now) {
  let snapshot, pending, lastError
  let retryAt = 0
  return async function read() {
    if (!pending && now() >= retryAt && (!snapshot || now() - snapshot.updatedAt >= chartsRefreshMs)) {
      pending = load().then(data => {
        snapshot = { ...data, updatedAt: now() }
        lastError = null
      }).catch(error => {
        lastError = error
        retryAt = now() + 30000
      }).finally(() => { pending = null })
    }
    if (!snapshot) await pending
    if (!snapshot) throw lastError
    return { ...snapshot, stale: !!lastError }
  }
}

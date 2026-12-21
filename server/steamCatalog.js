import { config } from './config.js'
import { SteamError } from './steam.js'
import { steamFetch } from './steamProxy.js'

const batchSize = 50000
const pageSize = 24
const refreshMs = 6 * 60 * 60 * 1000
const normalize = text => text.replace(/[™®©]/g, '').normalize('NFKC').toLowerCase()

// 此目录仅含 Steam 商店的游戏。完整读取最后一批后才能替换在线索引。
export async function fetchSteamCatalog(request = steamFetch, settings = config) {
  if (!settings.steamApiKey) throw new SteamError('服务器尚未配置 Steam API Key', 503)
  const apps = new Map()
  let cursor = 0
  while (true) {
    const params = new URLSearchParams({
      key: settings.steamApiKey, include_games: 'true', include_dlc: 'false',
      include_software: 'false', include_videos: 'false', include_hardware: 'false',
      max_results: String(batchSize), last_appid: String(cursor),
    })
    let data
    try {
      const result = await request(settings.steamApiBase + '/IStoreService/GetAppList/v1/?' + params, {
        signal: AbortSignal.timeout(settings.steamTimeoutMs), redirect: 'error',
      })
      if (!result.ok) throw new SteamError('Steam 目录请求失败（' + result.status + '）', 502)
      data = (await result.json()).response
    } catch (error) {
      if (error instanceof SteamError) throw error
      throw new SteamError('暂时无法连接 Steam 游戏目录，请稍后重试', 503)
    }
    const rows = data?.apps
    if (!Array.isArray(rows) || !rows.length) throw new SteamError('Steam 游戏目录响应不完整')
    for (const { appid, name } of rows) {
      if (!Number.isSafeInteger(appid) || appid <= 0 || typeof name !== 'string' || !name.trim()) continue
      apps.set(appid, { appId: appid, name: name.trim(), search: normalize(name) })
    }
    if (!data.have_more_results) break
    const next = data.last_appid ?? rows.at(-1).appid
    if (!Number.isSafeInteger(next) || next <= cursor) throw new SteamError('Steam 目录分页异常')
    cursor = next
  }
  if (!apps.size) throw new SteamError('Steam 未返回可用游戏')
  return Array.from(apps.values()).sort((a, b) => a.appId - b.appId)
}

// 并发访问只拉取一次。刷新期间或刷新失败时继续使用上一次完整快照。
export function createCatalogCache(load = fetchSteamCatalog, now = Date.now) {
  let snapshot, pending, lastError
  let retryAt = 0
  return async function read() {
    if (!pending && now() >= retryAt && (!snapshot || now() - snapshot.updatedAt >= refreshMs)) {
      pending = load().then(apps => {
        snapshot = { apps, updatedAt: now() }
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

export function catalogPage(snapshot, params, owned = new Set(), aliases = []) {
  const q = normalize(String(params.q || '').trim().slice(0, 100))
  const appId = /^\d+$/.test(q) ? Number(q) : null
  const extra = new Set(aliases.filter(row => normalize(row.title + ' ' + row.en).includes(q))
    .map(row => Number(row.steam_appid)))
  const outside = params.outside === '1'
  const matches = !q && !outside ? snapshot.apps : snapshot.apps.filter(game =>
    (!outside || !owned.has(game.appId)) &&
    (!q || game.appId === appId || game.search.includes(q) || extra.has(game.appId)))
  const total = matches.length
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.page)) || 1))
  const start = (page - 1) * pageSize
  const items = params.order === 'desc'
    ? matches.slice(Math.max(0, total - start - pageSize), total - start).reverse()
    : matches.slice(start, start + pageSize)
  return {
    items: items.map(({ appId, name }) => ({ appId, name })),
    total, page, pages, count: snapshot.apps.length, updatedAt: snapshot.updatedAt, stale: snapshot.stale,
  }
}

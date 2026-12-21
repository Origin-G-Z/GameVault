import { config } from './config.js'
import { SteamError } from './steam.js'
import { steamFetch } from './steamProxy.js'

const batchSize = 50000
const pageSize = 24
const refreshMs = 6 * 60 * 60 * 1000
const normalize = text => text.replace(/[™®©]/g, '').normalize('NFKC').toLowerCase()

// 此目录仅含 Steam 商店的游戏。完整读取最后一批后才能替换在线索引。
export async function fetchSteamCatalog(request = steamFetch, settings = config, since = 0) {
  if (!settings.steamApiKey) throw new SteamError('服务器尚未配置 Steam API Key', 503)
  const apps = new Map()
  let cursor = 0
  while (true) {
    const params = new URLSearchParams({
      key: settings.steamApiKey, include_games: 'true', include_dlc: 'false',
      include_software: 'false', include_videos: 'false', include_hardware: 'false',
      max_results: String(batchSize), last_appid: String(cursor),
    })
    if (since) params.set('if_modified_since', String(since))
    let data
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let result
      try {
        result = await request(settings.steamApiBase + '/IStoreService/GetAppList/v1/?' + params, {
          signal: AbortSignal.timeout(settings.steamTimeoutMs), redirect: 'error',
        })
      } catch (error) {
        if (error instanceof SteamError) throw error
        if (attempt === 0) continue
        throw new SteamError('暂时无法连接 Steam 游戏目录，请稍后重试', 503)
      }
      if (!result.ok) throw new SteamError('Steam 目录请求失败（' + result.status + '）', 502)
      try {
        data = (await result.json()).response
      } catch {
        throw new SteamError('Steam 游戏目录响应不完整')
      }
      break
    }
    const rows = data?.apps
    if (since && !cursor && data && !data.have_more_results &&
        (Object.keys(data).length === 0 || (Array.isArray(rows) && rows.length === 0))) return []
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

// 打开目录时增量检查新增与变更，定期全量重建以移除下架项。并发请求共享进行中的任务。
export function createCatalogCache(load = since => fetchSteamCatalog(steamFetch, config, since), now = Date.now) {
  let snapshot, pending, lastError
  let retryAt = 0, lastFull = 0
  return async function read(refresh = false) {
    const start = now()
    const full = !snapshot || start - lastFull >= refreshMs
    if (!pending && start >= retryAt && (full || refresh)) {
      // 从上次请求开始前一秒算起，避免漏掉翻页期间或时间边界的更新。
      const since = full ? 0 : Math.max(1, Math.floor(snapshot.updatedAt / 1000) - 1)
      pending = load(since).then(rows => {
        let apps = rows
        if (full) lastFull = start
        else if (!rows.length) apps = snapshot.apps
        else {
          const merged = new Map(snapshot.apps.map(item => [item.appId, item]))
          for (const row of rows) merged.set(row.appId, row)
          apps = [...merged.values()].sort((a, b) => a.appId - b.appId)
        }
        snapshot = { apps, updatedAt: start }
        lastError = null
      }).catch(error => {
        lastError = error
        retryAt = now() + 30000
      }).finally(() => { pending = null })
    }
    if (!snapshot || refresh) await pending
    if (!snapshot) throw lastError
    return { ...snapshot, stale: !!lastError }
  }
}

function positiveInt(value) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : 0
}

export function catalogPage(snapshot, params, owned = new Set(), aliases = [], charts = null) {
  const q = normalize(String(params.q || '').trim().slice(0, 100))
  const appId = /^\d+$/.test(q) ? Number(q) : null
  const extra = new Set(aliases.filter(row => normalize(row.title + ' ' + row.en).includes(q))
    .map(row => Number(row.steam_appid)))
  const outside = params.outside === '1'
  const playersFor = id => charts?.currentPlayers?.get(id) ?? null
  const sellerRankFor = id => charts?.topSellerRanks?.get(id) ?? null
  const minPlayers = charts ? positiveInt(params.minPlayers) : 0
  const topSellerMax = charts ? positiveInt(params.topSellerMax) : 0
  const matches = (!q && !outside ? snapshot.apps : snapshot.apps.filter(game =>
    (!outside || !owned.has(game.appId)) &&
    (!q || game.appId === appId || game.search.includes(q) || extra.has(game.appId))))
    .filter(game =>
      (!minPlayers || (playersFor(game.appId) ?? -1) >= minPlayers) &&
      (!topSellerMax || (sellerRankFor(game.appId) ?? Infinity) <= topSellerMax))
  const total = matches.length
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.page)) || 1))
  const start = (page - 1) * pageSize
  let ordered = matches
  if (charts && params.order === 'players') {
    ordered = matches.slice().sort((a, b) =>
      (playersFor(b.appId) ?? -1) - (playersFor(a.appId) ?? -1) || a.appId - b.appId)
  } else if (charts && params.order === 'topSeller') {
    ordered = matches.slice().sort((a, b) =>
      (sellerRankFor(a.appId) ?? Infinity) - (sellerRankFor(b.appId) ?? Infinity) || a.appId - b.appId)
  } else if (params.order === 'desc') {
    ordered = matches.slice().reverse()
  }
  const items = ordered.slice(start, start + pageSize).map(({ appId, name }) => ({
    appId,
    name,
    currentPlayers: playersFor(appId),
    topSellerRank: sellerRankFor(appId),
  }))
  const popularity = charts
    ? {
        available: true,
        updatedAt: charts.updatedAt ?? null,
        stale: !!charts.stale,
        currentUpdatedAt: charts.currentUpdatedAt ?? null,
        topSellerWeek: charts.topSellerWeek ?? null,
      }
    : { available: false, updatedAt: null, stale: false, currentUpdatedAt: null, topSellerWeek: null }
  return {
    items,
    total, page, pages, count: snapshot.apps.length, updatedAt: snapshot.updatedAt, stale: snapshot.stale, popularity,
  }
}

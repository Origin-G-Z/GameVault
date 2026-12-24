import { ref, shallowRef, shallowReactive } from 'vue'
import { openingInventory } from './services/openingInventory.js'
import { formatPlaytime } from './services/playtime.js'
import { createApi } from './services/api.js'
import { normalizeGames, normalizeProfile, normalizeUser } from './services/catalog.js'
import { profileKeys } from './services/local.js'
export { motion } from './motion.js'

// 每个 HTML 入口创建独立应用。基础信息载入后再挂载页面，个人记录则持续同步。
export const page = document.body.dataset.page
export const root = page === 'home' ? './' : '../'
// Vite 将 public 目录映射到站点根路径，直接打开文件时保留实际目录名。
export const assetRoot = root + (import.meta.env.MODE === 'standalone' ? 'public/' : '')
export const games = shallowReactive([])
export const catalogGames = []
export const catalogError = ref('')
export const favorites = shallowRef([])
export const recent = shallowRef([])
export const user = ref(null)
export const authMode = ref('')
export const authTarget = shallowRef(null)
export const resumeAfterLogin = shallowRef(null)
export const steamOpen = ref(false)
export const libraryError = ref('')
export const syncingSteam = ref(false)
export const syncError = ref('')
export const inventoryVersion = ref(0)
export const homeSection = ref(0)
export const headerQuery = ref('')
export const terminal = {}
export const notice = ref('')

const params = ref('')
const pages = page === 'home' ? './pages/' : './'
export const links = {
  review(id) {
    return pages + 'detail.html?id=' + encodeURIComponent(id) + (params.value ? '&' + params.value : '')
  },
  update(input) {
    const query = new URLSearchParams()
    for (const key of ['q', 'platform', 'genre', 'twoWeeks', 'tab', 'sort']) {
      if (input.get(key)) query.set(key, input.get(key))
    }
    params.value = query.toString()
  },
  get libraries() { return pages + 'libraries.html' },
  get library() { return pages + 'library.html' + (params.value ? '?' + params.value : '') },
  get catalog() { return pages + 'catalog.html' },
  get profile() { return pages + 'profile.html' },
  get stats() { return pages + 'stats.html' + (params.value ? '?' + params.value : '') },
}
if (!['home', 'profile', 'catalog'].includes(page)) links.update(new URLSearchParams(location.search))

// Web 构建始终连接后端；独立的离线构建仍保留内置数据，但账号与足迹只属于在线服务。
const localBuild = import.meta.env.MODE === 'standalone'
const apiBase = localBuild ? '' : (import.meta.env.VITE_API_BASE_URL || '/api')
export const onlineMode = Boolean(apiBase)
const knownIds = new Set()
const reviews = new Map()
const pending = new Map()
let repository, channel, noticeTimer
let authenticated = false
let revision = 0

export function notify(message) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 4800)
}

export function openAuth(mode = 'login', target = null) {
  authTarget.value = target
  authMode.value = mode === 'register' ? 'register' : 'login'
}

export function closeAuth() {
  authMode.value = ''
  authTarget.value = null
}

export function openSteam() {
  if (!user.value) {
    openAuth('login')
    return
  }
  steamOpen.value = true
}

export function closeSteam() {
  steamOpen.value = false
}

function applyProfile(profile) {
  const source = profile && typeof profile === 'object' ? profile : { favorites: [], recent: [] }
  const values = normalizeProfile(source, knownIds)
  user.value = source.user ? normalizeUser(source.user) : null
  authenticated = user.value !== null
  if (!authenticated) steamOpen.value = false
  favorites.value = values.favorites
  recent.value = values.recent
}

export async function initialize() {
  libraryError.value = ''
  catalogError.value = ''
  repository = apiBase ? createApi(apiBase) : (await import('./services/builtin.js')).builtin
  const profile = await repository.readProfile()
  const { list, sync } = openingInventory(repository, profile)
  syncingSteam.value = !!sync
  syncError.value = ''
  const initial = await list
  let catalogList = []
  if (profile?.user && ['profile', 'catalog', 'detail'].includes(page) && repository.listCatalog) {
    try {
      catalogList = await repository.listCatalog()
    } catch (error) {
      catalogError.value = error?.message || '全部游戏目录加载失败'
    }
  }

  catalogGames.splice(0, catalogGames.length, ...normalizeGames(catalogList, assetRoot))
  replaceInventory(initial)
  applyProfile(profile)
  restoreSignIn()
  updateEmptyState()
  if (sync) finishSync(sync)
}

function updateEmptyState() {
  libraryError.value = ''
  if (!user.value || games.length) return
  libraryError.value = !user.value.steamVerified
    ? '在个人主页完成 Steam 验证，即可同步自己的库存和游玩记录。'
    : syncingSteam.value ? '正在获取 Steam 库存和游玩记录，稍后会自动显示。'
    : syncError.value || 'Steam 暂未返回任何游戏。'
}

function replaceInventory(list, changes = []) {
  const byId = new Map(changes.map(item => [item.appId, item]))
  const previous = new Map(games.map(game => [game.id, game]))
  const next = normalizeGames(list, assetRoot).map(game => {
    game.steamChange = byId.get(game.steamAppId)
    // 详情页和卡片持有同一个对象，更新时保留选中状态和输入中的内容。
    const old = previous.get(game.id)
    return old ? Object.assign(old, game) : shallowReactive(game)
  })
  knownIds.clear()
  for (const game of catalogGames) knownIds.add(game.id)
  for (const game of next) knownIds.add(game.id)
  games.splice(0, games.length, ...next)
  inventoryVersion.value++
}

async function finishSync(request, manual = false) {
  const account = user.value
  const current = () => user.value?.id === account.id && user.value?.steamVerified && user.value.steamId === account.steamId
  try {
    const { summary, error } = await request
    if (error) throw error
    if (!current()) return
    const changes = summary.changes || []
    if (summary.changed !== false || summary.gameCount !== games.length || manual) {
      const [list, profile] = await Promise.all([repository.listGames(), repository.readProfile()])
      if (!current() || String(profile.user?.id) !== account.id || !profile.user?.steamVerified ||
          (profile.user.steamId || '') !== account.steamId) return
      replaceInventory(list, changes)
      const records = normalizeProfile({ favorites: favorites.value, recent: recent.value }, knownIds)
      favorites.value = records.favorites
      recent.value = records.recent
    }
    if (changes.length) {
      const added = changes.filter(item => item.added).length
      const minutes = changes.reduce((sum, item) => item.added ? sum : sum + item.minutes, 0)
      const labels = [added && '新入库 ' + added + ' 款', minutes && '游玩时长 +' + formatPlaytime(minutes)]
      notify('Steam 已同步 · ' + labels.filter(Boolean).join(' · '))
    } else if (manual) notify('Steam 游戏库已重新同步')
  } catch (error) {
    if (current()) syncError.value = (error?.message || 'Steam 同步失败') + (games.length ? '，已保留上次库存' : '')
  } finally {
    syncingSteam.value = false
    updateEmptyState()
  }
}

export function loadReview(id) {
  if (!knownIds.has(id)) return Promise.reject(new Error('找不到这款游戏'))
  if (!reviews.has(id)) {
    const result = Promise.resolve().then(() => repository.loadReview(id)).then(review => {
      if (String(review?.id) !== id || !Array.isArray(review.blocks) || !review.blocks.length) {
        throw new Error('评测数据不完整')
      }
      return { ...review, id }
    }).catch(error => {
      reviews.delete(id)
      throw error
    })
    reviews.set(id, result)
  }
  return reviews.get(id)
}

async function refresh() {
  const request = ++revision
  try {
    await Promise.allSettled([...pending.values()])
    if (request !== revision) return
    const previousUserId = user.value?.id ?? null
    const profile = await repository.readProfile()
    if (request !== revision) return
    const nextUserId = normalizeUser(profile?.user)?.id ?? null
    if (previousUserId !== nextUserId) {
      window.location.reload()
      return
    }
    applyProfile(profile)
  } catch (error) {
    notify(error.message)
  }
}

// 标签页之间只广播“已更新”，个人数据总是从当前会话重新读取。
export function watchProfile() {
  const events = new AbortController()
  const { signal } = events
  if (apiBase) {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel('gv-profile')
      channel.onmessage = refresh
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() }, { signal })
  } else {
    window.addEventListener('storage', event => {
      if (!event.key || profileKeys.includes(event.key)) refresh()
    }, { signal })
  }
  window.addEventListener('pageshow', event => { if (event.persisted) refresh() }, { signal })
  return () => {
    events.abort()
    channel?.close()
    clearTimeout(noticeTimer)
  }
}

function updateFavorites(id, selected) {
  favorites.value = selected
    ? [...new Set([...favorites.value, id])]
    : favorites.value.filter(value => value !== id)
}

export function toggleFavorite(id) {
  if (!knownIds.has(id)) return
  if (!authenticated && apiBase) {
    openAuth('login')
    return notify('请先登录后再收藏')
  }
  revision++
  if (!apiBase) {
    repository.toggleFavorite(id)
    applyProfile(repository.readProfile())
    return
  }

  // 同一游戏按点击顺序写入。较早的响应不能覆盖后来一次点按的界面状态。
  const selected = !favorites.value.includes(id)
  updateFavorites(id, selected)
  const previous = pending.get(id)
  const write = async (lastConfirmed) => {
    try {
      await repository.setFavorite(id, selected)
      channel?.postMessage('changed')
      return selected
    } catch (error) {
      if (pending.get(id) === task) {
        updateFavorites(id, lastConfirmed)
        notify('收藏未同步，' + error.message)
      }
      return lastConfirmed
    }
  }
  const task = (previous ?? Promise.resolve(!selected)).then(write)
  pending.set(id, task)
  task.finally(() => { if (pending.get(id) === task) pending.delete(id) })
}

export async function recordVisit(id) {
  if ((!authenticated && apiBase) || !knownIds.has(id)) return
  revision++
  try {
    await repository.recordVisit(id)
    recent.value = [id, ...recent.value.filter(key => key !== id)].slice(0, 5)
    channel?.postMessage('changed')
  } catch (error) {
    notify('浏览记录未同步，' + error.message)
  }
}

export function accountRepository() {
  if (!repository?.login) throw new Error('离线版本不含账号服务，请使用连接 MySQL 后端的在线版本')
  return repository
}

export async function saveProfile(data) {
  const updated = await accountRepository().updateProfile(data)
  revision++
  applyProfile(updated)
  channel?.postMessage('changed')
}

export function signedOutEverywhere() {
  channel?.postMessage('changed')
  location.replace(links.profile)
}

function signedIn(profile, mode) {
  revision++
  applyProfile(profile)
  channel?.postMessage('changed')
  // 重新加载个人库存后回到触发登录的章节，不自动提交评论、点赞或评分。
  let target = authTarget.value
  if (target?.owner && target.owner !== user.value.id) target = { section: target.section }
  if (target?.section) history.replaceState(history.state, '', '#' + target.section)
  try {
    sessionStorage.setItem('gv_signin', JSON.stringify({
      mode, account: user.value.id, path: location.pathname + location.search, target,
    }))
  } catch { /* 禁止存储时仍可通过章节锚点返回。 */ }
  if (!target && !user.value.steamVerified && !profile.steam?.synced && page !== 'profile') location.assign(links.profile)
  else window.location.reload()
  return user.value
}

function restoreSignIn() {
  if (!onlineMode) return
  try {
    const saved = sessionStorage.getItem('gv_signin')
    if (!saved) return
    sessionStorage.removeItem('gv_signin')
    const last = JSON.parse(saved)
    if (!user.value || last.account !== user.value.id || last.path !== location.pathname + location.search) return
    resumeAfterLogin.value = last.target
    notify((last.mode === 'register' ? '注册成功，欢迎 ' : '欢迎回来，') + user.value.displayName)
  } catch { /* 没有可恢复的会话。 */ }
}

export async function signIn(credentials) {
  return signedIn(await accountRepository().login(credentials), 'login')
}

export async function signUp(details) {
  return signedIn(await accountRepository().register(details), 'register')
}

export async function signOut() {
  const repo = accountRepository()
  if (!repo.logout) return
  await repo.logout()
  revision++
  applyProfile(null)
  steamOpen.value = false
  channel?.postMessage('changed')
  if (typeof window !== 'undefined') {
    if (page === 'detail') window.location.href = root + 'index.html'
    else window.location.reload()
  }
}

function steamRepository() {
  if (!apiBase || !repository?.getSteamLibrary) {
    throw new Error('离线版本不含 Steam 同步服务，请使用连接后端与 MySQL 的在线版本')
  }
  return repository
}

export async function fetchSteamLibrary() {
  return steamRepository().getSteamLibrary()
}

export function refreshSteamLibrary() {
  if (syncingSteam.value || !user.value?.steamVerified) return
  syncingSteam.value = true
  syncError.value = ''
  updateEmptyState()
  return finishSync(steamRepository().syncSteamLibrary(true).then(summary => ({ summary })), true)
}

export async function rateGame(id, score) {
  if (!authenticated) {
    openAuth('login')
    throw new Error('请先登录后再评分')
  }
  return repository.setRating(id, score)
}

export async function clearGameRating(id) {
  if (!authenticated) {
    openAuth('login')
    throw new Error('请先登录后再评分')
  }
  return repository.clearRating(id)
}

function commentRepository() {
  if (!onlineMode || !repository?.readComments) {
    throw new Error('评论功能仅在线站点可用')
  }
  return repository
}

export async function loadGameComments(gameId) {
  return commentRepository().readComments(gameId)
}

export async function postGameComment(gameId, content, parentId = null) {
  if (!authenticated) {
    openAuth('login')
    throw new Error('请先登录后再评论')
  }
  return commentRepository().addComment(gameId, { content, parentId: parentId ?? null })
}

export async function deleteGameComment(commentId) {
  if (!authenticated) {
    openAuth('login')
    throw new Error('请先登录后再评论')
  }
  return commentRepository().removeComment(commentId)
}

export async function likeGameComment(commentId, liked) {
  if (!authenticated) {
    openAuth('login')
    throw new Error('请先登录后再点赞')
  }
  const repo = commentRepository()
  return liked ? repo.likeComment(commentId) : repo.unlikeComment(commentId)
}

export async function submitFeedback(payload) {
  if (!onlineMode || !repository?.submitFeedback) {
    throw new Error('意见反馈仅在线站点可用')
  }
  return repository.submitFeedback(payload)
}

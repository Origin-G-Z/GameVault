import { ref, shallowRef } from 'vue'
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
export const games = []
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
export const showCachedLibrary = shallowRef(null)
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
  const manual = takeManualSync()
  const profile = await repository.readProfile()
  const completed = profile?.user?.steamVerified && manual?.account === String(profile.user.id) ? manual : null
  syncingSteam.value = !!(onlineMode && profile?.user?.steamVerified && !completed)
  let timer
  const skip = syncingSteam.value && profile.steam?.synced && new Promise(resolve => {
    timer = setTimeout(() => { showCachedLibrary.value = () => resolve(null) }, 1600)
  })
  const { list, warning, changes } = await openingInventory(repository, profile, skip, completed).finally(() => {
    clearTimeout(timer)
    syncingSteam.value = false
    showCachedLibrary.value = null
  })
  if (warning && !list.length) libraryError.value = warning
  if (profile?.user && !libraryError.value && !list.length) {
    libraryError.value = profile.user.steamVerified ? 'Steam 游戏库暂无数据，请打开账户菜单重新同步 Steam 游戏库' : '在个人主页完成 Steam 验证，即可同步自己的库存和游玩记录。'
  }

  let catalogList = []
  if (profile?.user && ['profile', 'catalog', 'detail'].includes(page) && repository.listCatalog) {
    try {
      catalogList = await repository.listCatalog()
    } catch (error) {
      catalogError.value = error?.message || '全部游戏目录加载失败'
    }
  }

  const next = normalizeGames(list, assetRoot)
  const nextCatalog = normalizeGames(catalogList, assetRoot)
  knownIds.clear()
  next.forEach(game => knownIds.add(game.id))
  nextCatalog.forEach(game => knownIds.add(game.id))
  applyProfile(profile)
  restoreSignIn()
  if (warning && list.length) notify(warning)
  if (completed && !changes.length) notify('Steam 游戏库已重新同步')
  if (changes.length) {
    const byId = new Map(changes.map(item => [item.appId, item]))
    for (const game of next) game.steamChange = byId.get(game.steamAppId)
    const added = changes.filter(item => item.added).length
    const minutes = changes.reduce((sum, item) => sum + item.minutes, 0)
    const summary = [added && '新入库 ' + added + ' 款', minutes && '游玩时长 +' + formatPlaytime(minutes)]
    notify('Steam 已同步 · ' + summary.filter(Boolean).join(' · '))
  }
  games.length = 0
  next.forEach(game => games.push(game))
  catalogGames.length = 0
  nextCatalog.forEach(game => catalogGames.push(game))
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

// 手动同步后的程序刷新只消费一次结果，后续打开与用户刷新照常查询 Steam。
function takeManualSync() {
  if (typeof history === 'undefined' || !history.state?.steamSync) return null
  const { steamSync, ...rest } = history.state
  history.replaceState(rest, '')
  if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return null
  return Math.abs(performance.timeOrigin - steamSync.at) < 5000 ? steamSync : null
}

export async function refreshSteamLibrary() {
  const account = user.value.id
  const { changes = [] } = await steamRepository().syncSteamLibrary(true)
  try {
    history.replaceState({ ...history.state, steamSync: { account, changes, at: Date.now() } }, '')
  } catch { /* 浏览器禁止写入历史时，刷新后正常重新同步。 */ }
  window.location.reload()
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

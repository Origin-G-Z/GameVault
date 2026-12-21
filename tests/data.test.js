import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import catalog from '../src/data/games.js'
import { normalizeGames, normalizeProfile, normalizeUser } from '../src/services/catalog.js'
import { createLocalProfile } from '../src/services/local.js'
import { createApi } from '../src/services/api.js'
import { createAssistant } from '../src/services/assistant.js'
import { formatPlaytime, matchesTwoWeeks, TWO_WEEK_FILTERS } from '../src/services/playtime.js'
import { countFilterOptions, matchesLibraryFilters } from '../src/services/libraryFilters.js'

test('库内筛选预览与逐项换选后的游戏数一致，正确处理交叉筛选、空结果和重复标签', () => {
  const games = [
    { platforms: ['PC', 'PC'], genres: ['动作', '独立'], twoWeeksMinutes: 45 },
    { platforms: ['PC', 'PS5'], genres: ['动作'], twoWeeksMinutes: 0 },
    { platforms: ['PS5'], genres: ['独立'], twoWeeksMinutes: 60 },
  ]
  const filters = { platform: 'PC', genre: '动作', twoWeeks: '有游玩' }
  const counts = countFilterOptions(games, filters)
  assert.equal(counts.platform.get('PC'), 1)
  assert.equal(counts.genre.get('独立'), 1)
  assert.equal(counts.twoWeeks.get('全部'), 2)
  assert.equal(counts.twoWeeks.get('未游玩'), 1)
  for (const [type, options] of Object.entries({
    platform: ['全部', 'PC', 'PS5'], genre: ['全部', '动作', '独立'], twoWeeks: TWO_WEEK_FILTERS,
  })) {
    for (const option of options) {
      const expected = games.filter(game => matchesLibraryFilters(game, { ...filters, [type]: option }))
      assert.equal(counts[type].get(option) ?? 0, expected.length)
    }
  }
  assert.equal(countFilterOptions([], filters).genre.size, 0)
})

test('内置目录、封面和评测一一对应', async () => {
  const games = normalizeGames(catalog, '../')
  const steamAppIds = games.map(game => game.steamAppId)
  assert.ok(steamAppIds.every(id => Number.isSafeInteger(id) && id > 0))
  assert.equal(new Set(steamAppIds).size, steamAppIds.length)
  const recent = games.filter(game => game.twoWeeksMinutes > 0)
  assert.equal(recent.length, 8)
  assert.equal(recent.reduce((sum, game) => sum + game.twoWeeksMinutes, 0), 3465)
  const files = await readdir(new URL('../src/data/reviews/', import.meta.url))
  const images = await readdir(new URL('../public/image/', import.meta.url))
  assert.deepEqual(files.sort(), games.map(game => game.id + '.js').sort())
  for (const game of games) {
    const { default: review } = await import(`../src/data/reviews/${game.id}.js`)
    assert.equal(game.id, review.id)
    assert.ok(review.blocks.length, game.id)
    assert.ok(images.includes(game.cover.split('/').pop()), game.cover)
  }
})

test('后端记录校验、路径和个人记录去重', () => {
  const game = { id: 8, title: '新游戏', cover: 'image/new.jpg', rating: 12, hours: -5 }
  const [item] = normalizeGames([game], '../')
  assert.equal(item.cover, '../image/new.jpg')
  assert.equal(item.id, '8')
  assert.equal(item.rating, 10)
  assert.equal(item.hours, 0)
  assert.throws(() => normalizeGames([game, game], './'))
  assert.throws(() => normalizeGames([{ ...game, id: '../wrong' }], './'))
  const [steamOnly] = normalizeGames([{
    id: 'steam-123', title: 'Steam 游戏', rating: null, hours: 2.5,
    platforms: ['PC'], genres: [], desc: '该游戏简介仍在更新，请稍后再来', hasIntro: false,
  }], '../')
  assert.equal(steamOnly.rating, null)
  assert.equal(steamOnly.hours, 2.5)
  assert.equal(steamOnly.hasIntro, false)
  assert.deepEqual(steamOnly.platforms, ['PC'])
  assert.equal(steamOnly.twoWeeksMinutes, 0)
  assert.equal(steamOnly.ratingCount, 0)
  assert.equal(steamOnly.myRating, null)
  const [rated] = normalizeGames([{
    id: 'steam-730', title: 'Counter-Strike 2', rating: 8.75, ratingCount: 4, myRating: 8.5,
  }], '../')
  assert.equal(rated.rating, 8.75)
  assert.equal(rated.ratingCount, 4)
  assert.equal(rated.myRating, 8.5)
  assert.equal(rated.inLibrary, true)
  const [catalogOnly] = normalizeGames([{
    id: 'pragmata', title: '识质存在', rating: 8.8, ratingCount: 1, inLibrary: false,
  }], '../')
  assert.equal(catalogOnly.inLibrary, false)
  assert.throws(() => normalizeProfile({}, new Set()))
  const ids = ['8', '9', '10', '11', '12', '13']
  const profile = normalizeProfile({ favorites: [8, 8, 1000], recent: [null, 8, ...ids] }, new Set(ids))
  assert.deepEqual(profile, { favorites: ['8'], recent: ids.slice(0, 5) })
  assert.equal(normalizeUser(null), null)
  assert.equal(normalizeUser({ id: 1, username: '   ' }), null)
  assert.deepEqual(normalizeUser({ id: 7, username: 'alice' }), {
    id: '7', username: 'alice', displayName: 'alice', email: '', steamId: '',
    scene: 'frontier', avatar: '', signature: '', joinedAt: undefined, emailVerified: false, steamVerified: false,
  })
  assert.deepEqual(
    normalizeUser({
      id: 7, username: 'alice', displayName: ' 爱丽丝 ',
      scene: 'relay', signature: '你好', emailVerified: true, steamVerified: false,
      email: 'alice@example.com', steamId: '76561198012345678',
    }),
    {
      id: '7', username: 'alice', displayName: '爱丽丝',
      scene: 'relay', avatar: '', signature: '你好', joinedAt: undefined, emailVerified: true, steamVerified: false,
      email: 'alice@example.com', steamId: '76561198012345678',
    },
  )
})

test('近两周时长展示与筛选边界', () => {
  assert.deepEqual(TWO_WEEK_FILTERS, ['全部', '有游玩', '未游玩', '不足 1 小时', '1–5 小时', '5–20 小时', '20 小时以上'])
  assert.equal(formatPlaytime(0), '0 小时')
  assert.equal(formatPlaytime(45), '45 分钟')
  assert.equal(formatPlaytime(60), '1 小时')
  assert.equal(formatPlaytime(330), '5.5 小时')
  assert.equal(formatPlaytime(1320), '22 小时')
  const cases = [
    [0, '有游玩', false], [1, '有游玩', true], [0, '未游玩', true], [1, '未游玩', false],
    [59, '不足 1 小时', true], [60, '不足 1 小时', false], [60, '1–5 小时', true],
    [299, '1–5 小时', true], [300, '5–20 小时', true], [1199, '5–20 小时', true],
    [1200, '20 小时以上', true], [999, '20 小时以上', false], [330, '全部', true],
  ]
  for (const [minutes, filter, expected] of cases) assert.equal(matchesTwoWeeks(minutes, filter), expected, `${minutes}/${filter}`)
})

test('本地模式保留旧收藏，最近浏览按时间去重且只保留五条', t => {
  const storage = new Map([['gv_favorites', '["cs2"]']])
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const install = value => Object.defineProperty(globalThis, 'localStorage', { configurable: true, value })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })
  install({ getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) })
  const local = createLocalProfile(['another'])
  assert.deepEqual(local.readProfile().favorites, ['cs2'])
  local.toggleFavorite('cs2')
  assert.deepEqual(createLocalProfile(['another']).readProfile().favorites, [])
  for (const id of 'abcdefa') local.recordVisit(id)
  assert.deepEqual(local.readProfile().recent, ['a', 'f', 'e', 'd', 'c'])
  install(null)
  const memory = createLocalProfile([])
  memory.toggleFavorite('new')
  assert.deepEqual(memory.readProfile().favorites, ['new'])
})

test('远程模式使用当前会话，按契约读写且允许空的 204 响应', async () => {
  const calls = []
  const api = createApi('/api/', async (url, options) => {
    assert.equal(options.credentials, 'include')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.headers.Authorization, undefined)
    calls.push(`${options.method} ${url}`)
    if (options.method === 'GET') return Response.json({ url })
    assert.equal(options.headers['X-Requested-With'], 'GameVault')
    return new Response(null, { status: 204 })
  })
  await api.listGames()
  await api.loadReview('g1')
  await api.readProfile()
  await api.setFavorite('g1', true)
  await api.setFavorite('g1', false)
  await api.recordVisit('g1')
  await api.setRating('g1', 8.5)
  await api.clearRating('g1')
  await api.getSteamLibrary()
  await api.syncSteamLibrary()
  assert.deepEqual(calls, [
    'GET /api/games', 'GET /api/games/g1/review', 'GET /api/me',
    'PUT /api/me/favorites/g1', 'DELETE /api/me/favorites/g1', 'POST /api/me/recent/g1',
    'PUT /api/me/ratings/g1', 'DELETE /api/me/ratings/g1',
    'GET /api/me/steam', 'POST /api/me/steam/sync',
  ])
})

test('只有个人信息的 401 会进入访客模式，其他异常交给页面处理', async () => {
  const unavailable = status => createApi('/api', async () => new Response(null, { status }))
  assert.equal(await unavailable(401).readProfile(), null)
  await assert.rejects(unavailable(401).setFavorite('g1', true), { status: 401 })
  await assert.rejects(unavailable(403).readProfile(), { status: 403 })
  await assert.rejects(unavailable(503).listGames(), { status: 503 })
  const html = createApi('/api', async () => new Response('<!doctype html>'))
  await assert.rejects(html.listGames(), /响应格式/)
})

test('账号接口发送 JSON，并保留服务端的错误说明', async () => {
  const calls = []
  const api = createApi('/api', async (url, options) => {
    calls.push({ url, method: options.method, headers: options.headers, body: options.body })
    if (url.endsWith('/logout')) return new Response(null, { status: 204 })
    return Response.json({ user: { id: 1, username: 'alice' }, favorites: [], recent: [] })
  })
  await api.login({ email: 'alice@example.com', password: 'password123' })
  await api.register({
    username: 'alice', password: 'password123', displayName: 'Alice',
    email: 'alice@example.com',
  })
  await api.logout()
  assert.deepEqual(calls.map(call => `${call.method} ${call.url}`), [
    'POST /api/auth/login', 'POST /api/auth/register', 'POST /api/auth/logout',
  ])
  assert.equal(calls[0].headers['X-Requested-With'], 'GameVault')
  assert.equal(calls[0].headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(calls[0].body), { email: 'alice@example.com', password: 'password123' })
  assert.deepEqual(JSON.parse(calls[1].body), {
    username: 'alice', password: 'password123', displayName: 'Alice',
    email: 'alice@example.com',
  })
  assert.equal(calls[2].body, undefined)

  const rejected = createApi('/api', async () => Response.json({ error: '邮箱或密码不正确' }, { status: 401 }))
  await assert.rejects(rejected.login({ email: 'alice@example.com', password: 'wrong' }), {
    status: 401, message: '邮箱或密码不正确',
  })
})

test('本地问答适配动态目录，不为统计下载长评', async () => {
  const games = normalizeGames([{ id: 'g1', title: '单款游戏', hours: 0 }], './')
  const reads = []
  const assistant = createAssistant({
    games, favorites: { value: [] }, page: 'home',
    async loadReview(id) { reads.push(id); return { id, blocks: [] } },
  })
  for (const question of ['平均分', '玩得最久', '推荐一款游戏', '收藏']) {
    await assistant.prepare(question)
    assert.doesNotMatch(assistant.answerLocal(question).text, /31 款|NaN|undefined|Infinity/)
  }
  assert.deepEqual(reads, [])
  await assistant.prepare('单款游戏')
  assert.deepEqual(reads, ['g1'])
})

test('评分接口提交 0.5 步进的分值，并支持清除自己的评分', async () => {
  const calls = []
  const api = createApi('/api', async (url, options) => {
    calls.push({ url, method: options.method, headers: options.headers, body: options.body })
    return Response.json({ id: 'ready-or-not', appId: 1144200, rating: 8.7, ratingCount: 2, myRating: 8.5 })
  })
  const result = await api.setRating('ready-or-not', 8.5)
  assert.equal(result.rating, 8.7)
  assert.equal(result.myRating, 8.5)
  await api.clearRating('ready-or-not')
  assert.equal(calls[0].method, 'PUT')
  assert.equal(calls[0].headers['X-Requested-With'], 'GameVault')
  assert.equal(calls[0].headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(calls[0].body), { score: 8.5 })
  assert.equal(calls[1].method, 'DELETE')
  assert.equal(calls[1].body, undefined)
})

test('全部游戏目录与评论接口使用约定路径、请求体和 CSRF 头', async () => {
  const calls = []
  const api = createApi('/api', async (url, options) => {
    calls.push({ url, method: options.method, headers: options.headers, body: options.body })
    if (options.method === 'GET') return Response.json({ count: 0, comments: [] })
    return Response.json({ id: 9, commentId: 9, liked: true, likeCount: 1 })
  })
  await api.listCatalog()
  await api.readComments('pragmata')
  await api.addComment('pragmata', { content: '写一条评论', parentId: 3 })
  await api.likeComment(9)
  await api.unlikeComment(9)
  await api.removeComment(9)
  assert.deepEqual(calls.map(call => `${call.method} ${call.url}`), [
    'GET /api/games?scope=all',
    'GET /api/games/pragmata/comments',
    'POST /api/games/pragmata/comments',
    'PUT /api/comments/9/like',
    'DELETE /api/comments/9/like',
    'DELETE /api/comments/9',
  ])
  assert.equal(calls[2].headers['X-Requested-With'], 'GameVault')
  assert.equal(calls[2].headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(calls[2].body), { content: '写一条评论', parentId: 3 })
  assert.equal(calls[3].body, undefined)
  assert.equal(calls[5].body, undefined)
})

test('意见反馈接口发送分类、内容、可选邮箱与当前页面', async () => {
  const calls = []
  const api = createApi('/api', async (url, options) => {
    calls.push({ url, method: options.method, headers: options.headers, body: options.body })
    return Response.json({ id: 7, mailStatus: 'skipped' })
  })
  const result = await api.submitFeedback({
    category: 'suggestion', content: '希望增加夜间模式', contactEmail: 'alice@example.com',
    pageUrl: 'http://127.0.0.1:3000/pages/library.html',
  })
  assert.deepEqual(result, { id: 7, mailStatus: 'skipped' })
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].url, '/api/feedback')
  assert.equal(calls[0].headers['X-Requested-With'], 'GameVault')
  assert.equal(calls[0].headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(calls[0].body), {
    category: 'suggestion', content: '希望增加夜间模式', contactEmail: 'alice@example.com',
    pageUrl: 'http://127.0.0.1:3000/pages/library.html',
  })
})

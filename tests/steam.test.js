import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSteamLibrary } from '../server/steam.js'
import { buildViewerGames, PENDING_INTRO } from '../server/library.js'

test('Steam 返回的 games 被整理为去重、按游玩时长倒序的库', () => {
  const library = normalizeSteamLibrary({
    response: {
      game_count: 3,
      games: [
        { appid: 10, name: '较短的游戏', playtime_forever: 60, img_icon_url: 'abc123' },
        { appid: 620, name: 'Portal 2', playtime_forever: 1200, playtime_2weeks: 35, img_icon_url: 'abcdef' },
        { appid: 10, name: '重复的 AppID', playtime_forever: 999 },
        { appid: 400, name: '', playtime_forever: -5 },
      ],
    },
  })
  assert.equal(library.gameCount, 3)
  assert.equal(library.totalMinutes, 1260)
  assert.deepEqual(library.games.map(game => game.appId), [620, 10, 400])
  assert.deepEqual(library.games[0], {
    appId: 620,
    name: 'Portal 2',
    playtimeForeverMinutes: 1200,
    playtimeTwoWeeksMinutes: 35,
    iconUrl: 'https://media.steampowered.com/steamcommunity/public/images/apps/620/abcdef.jpg',
  })
  assert.equal(library.games[2].name, 'Steam App 400')
  assert.equal(library.games[2].playtimeForeverMinutes, 0)
  assert.equal(library.games[2].iconUrl, '')
})

test('私密资料或无游戏时 Steam 的 response 视为不可用而不是空库存', () => {
  assert.equal(normalizeSteamLibrary({ response: {} }), null)
  assert.equal(normalizeSteamLibrary({ response: { game_count: 0 } }), null)
  assert.equal(normalizeSteamLibrary({ response: { games: [] } }), null)
  assert.equal(normalizeSteamLibrary(null), null)
  assert.equal(normalizeSteamLibrary({ response: { games: [{ appid: 'bad' }] } }), null)
})

test('登录用户的 Steam 库存命中示例简介，未命中时给出占位简介和 Steam 时长', () => {
  const demo = [
    {
      id: 'ready-or-not', steamAppId: 1144200, title: '严阵以待', en: 'Ready or Not',
      desc: '示例简介', cover: './image/ready-or-not.jpg', platforms: ['PC'], genres: ['射击'],
      rating: 8.9, hours: 999, twoWeeksMinutes: 999, hasIntro: true,
    },
    { id: 'cs2', steamAppId: 730, title: '反恐精英2', desc: 'CS2 简介', platforms: ['PC'], genres: ['射击'], rating: 9.4, hours: 1027 },
  ]
  const steam = [
    { app_id: 1144200, name: 'Ready or Not', playtime_forever_minutes: 612, playtime_2weeks_minutes: 40 },
    { app_id: 1245620, name: 'ELDEN RING', playtime_forever_minutes: 150, playtime_2weeks_minutes: 0 },
    { app_id: 730, name: 'Counter-Strike 2', playtime_forever_minutes: 5, playtime_2weeks_minutes: 5 },
    { app_id: 1091500, name: 'Cyberpunk 2077', playtime_forever_minutes: 0, playtime_2weeks_minutes: 0 },
  ]
  const games = buildViewerGames(demo, steam)
  assert.deepEqual(games.map(game => game.id), ['ready-or-not', 'steam-1245620', 'cs2', 'steam-1091500'])
  assert.equal(games[0].hours, 10.2)
  assert.equal(games[0].rating, 8.9)
  assert.equal(games[0].desc, '示例简介')
  assert.equal(games[0].hasIntro, true)
  assert.equal(games[0].twoWeeksMinutes, 40)
  assert.equal(games[1].title, 'ELDEN RING')
  assert.equal(games[1].hours, 2.5)
  assert.equal(games[1].rating, null)
  assert.equal(games[1].desc, PENDING_INTRO)
  assert.equal(games[1].hasIntro, false)
  assert.equal(games[1].twoWeeksMinutes, 0)
  assert.deepEqual(games[1].platforms, ['PC'])
  assert.deepEqual(games[1].genres, [])
  assert.match(games[1].cover, /\/steam\/apps\/1245620\/library_600x900_2x\.jpg$/)
  assert.equal(games[2].hours, 0.1)
  assert.equal(games[2].twoWeeksMinutes, 5)
  assert.equal(games[3].hours, 0)
})

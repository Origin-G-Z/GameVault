import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSteamLibrary } from '../server/steam.js'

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

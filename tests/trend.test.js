import test from 'node:test'
import assert from 'node:assert/strict'
import { demoHistory, trendDays } from '../src/services/trend.js'
import games from '../src/data/games.js'

test('趋势跨月保留零值和未观测空档，并按周期裁切', () => {
  assert.deepEqual(trendDays('2024-03-01', [
    { date: '2024-02-21', minutes: 90 }, { date: '2024-02-28', minutes: 0 }, { date: '2024-03-01', minutes: 12 },
  ], 3), [
    { date: '2024-02-28', minutes: 0 }, { date: '2024-02-29', minutes: null }, { date: '2024-03-01', minutes: 12 },
  ])
})

test('演示曲线近两周分钟数与示例库存一致', () => {
  assert.equal(demoHistory().days.slice(-14).reduce((sum, day) => sum + day.minutes, 0),
    games.reduce((sum, game) => sum + (game.twoWeeksMinutes || 0), 0))
})

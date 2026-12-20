import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeRatingScore } from '../server/routes/ratings.js'
import { applyRatingStats } from '../server/library.js'

test('评分只接受 0–10 之间、0.5 步进的数值', () => {
  assert.equal(normalizeRatingScore(0), 0)
  assert.equal(normalizeRatingScore('8.5'), 8.5)
  assert.equal(normalizeRatingScore(10), 10)
  for (const invalid of [null, undefined, '', true, false, 'abc', NaN, Infinity, -0.5, 10.5, 8.3, 8.25]) {
    assert.equal(normalizeRatingScore(invalid), null, String(invalid))
  }
})

test('显示的评分取所有用户评分平均，并带上评分人数与我的评分', () => {
  const games = [
    { id: 'cs2', steamAppId: 730, rating: 9.4 },
    { id: 'steam-1245620', steamAppId: 1245620, rating: null },
    { id: 'steam-999', steamAppId: 999, rating: 6.0 },
  ]
  const aggregates = new Map([
    [730, { rating: 8.75, ratingCount: 4 }],
    [1245620, { rating: 9, ratingCount: 2 }],
  ])
  const mine = new Map([[730, 8.5], [1245620, 0]])
  const result = applyRatingStats(games, aggregates, mine)
  assert.equal(result[0].rating, 8.75)
  assert.equal(result[0].ratingCount, 4)
  assert.equal(result[0].myRating, 8.5)
  assert.equal(result[1].rating, 9)
  assert.equal(result[1].ratingCount, 2)
  assert.equal(result[1].myRating, 0)
  assert.equal(result[2].rating, null)
  assert.equal(result[2].ratingCount, 0)
  assert.equal(result[2].myRating, null)
})

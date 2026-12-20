import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeEmail, normalizeSteamId } from '../src/services/identity.js'

test('邮箱统一小写并拒绝明显无效的地址', () => {
  assert.equal(normalizeEmail('  Alice.Example+game@Example.COM '), 'alice.example+game@example.com')
  assert.equal(normalizeEmail(''), '')
  assert.equal(normalizeEmail('alice'), '')
  assert.equal(normalizeEmail('alice@example'), '')
  assert.equal(normalizeEmail('alice@@example.com'), '')
  assert.equal(normalizeEmail('alice @example.com'), '')
})

test('SteamID 的各种写法统一为同一个 SteamID64', () => {
  const steam64 = '76561198012345678'
  assert.equal(normalizeSteamId(steam64), steam64)
  assert.equal(normalizeSteamId(`  ${steam64}  `), steam64)
  assert.equal(normalizeSteamId(`https://steamcommunity.com/profiles/${steam64}/`), steam64)
  assert.equal(normalizeSteamId('steamcommunity.com/profiles/76561198012345678'), steam64)
  assert.equal(normalizeSteamId('[U:1:52079950]'), steam64)
  assert.equal(normalizeSteamId('STEAM_0:0:26039975'), steam64)
  assert.equal(normalizeSteamId('STEAM_1:0:26039975'), steam64)

  assert.equal(normalizeSteamId(''), '')
  assert.equal(normalizeSteamId('steam_user'), '')
  assert.equal(normalizeSteamId('7656119'), '')
  assert.equal(normalizeSteamId('12345678901234567'), '')
  assert.equal(normalizeSteamId('76561198012345678x'), '')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeEmail, normalizeSteamId, validateAuthField } from '../src/services/identity.js'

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

test('注册表单按字段检查用户名、邮箱、SteamID 和两次密码', () => {
  const values = {
    username: '远野_02', displayName: '', email: 'player@example.test',
    steamId: 'https://steamcommunity.com/profiles/76561198012345678/',
    password: 'pass1234', confirmPassword: 'pass1234',
  }
  for (const key of Object.keys(values)) assert.equal(validateAuthField(key, values, true), '')
  for (const [key, input, pattern] of [
    ['username', 'a', /2–24/],
    ['username', '__Demo__', /保留/],
    ['displayName', '名'.repeat(33), /32/],
    ['email', 'player@test', /邮箱格式/],
    ['steamId', 'https://steamcommunity.com/id/player/', /自定义链接/],
    ['steamId', '123', /SteamID/],
    ['password', '1234567', /至少 8/],
    ['confirmPassword', 'pass1235', /不一致/],
  ]) {
    assert.match(validateAuthField(key, { ...values, [key]: input }, true), pattern)
  }
})

test('登录只校验必填项，不套用注册时的用户名和密码下限', () => {
  const values = { username: 'x', password: 'short' }
  assert.equal(validateAuthField('username', values, false), '')
  assert.equal(validateAuthField('password', values, false), '')
  assert.match(validateAuthField('username', { username: '   ' }, false), /请输入用户名/)
  assert.match(validateAuthField('password', { username: 'x', password: '' }, false), /请输入密码/)
})

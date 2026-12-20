import test from 'node:test'
import assert from 'node:assert/strict'
import { steamLoginURL, verifySteamIdentity } from '../server/steamIdentity.js'
import { cleanProfile, milestones, portrait } from '../src/services/player.js'
import { createApi } from '../src/services/api.js'

const origin = 'https://vault.example'
const returnTo = origin + '/api/auth/steam/return?state=test'
const endpoint = 'https://steamcommunity.com/openid/login'
const id = '76561198012345678'
const claim = 'https://steamcommunity.com/openid/id/' + id
const assertion = {
  'openid.ns': 'http://specs.openid.net/auth/2.0',
  'openid.mode': 'id_res', 'openid.op_endpoint': endpoint, 'openid.return_to': returnTo,
  'openid.identity': claim, 'openid.claimed_id': claim, 'openid.assoc_handle': 'handle',
  'openid.response_nonce': '2026-04-04T12:00:00Ztest', 'openid.sig': 'example',
  'openid.signed': 'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
}
const now = Date.parse('2026-04-04T12:01:00Z')

test('Steam 授权只认可固定签发方的回验结果，身份由官方响应给出', async () => {
  const challenge = new URL(steamLoginURL(origin, returnTo))
  assert.equal(challenge.origin + challenge.pathname, endpoint)
  assert.equal(challenge.searchParams.get('openid.return_to'), returnTo)
  const verify = async (url, options) => {
    assert.equal(url, endpoint)
    assert.equal(options.body.get('openid.mode'), 'check_authentication')
    assert.equal(options.redirect, 'error')
    return new Response('is_valid:true\n')
  }
  assert.equal(await verifySteamIdentity(assertion, returnTo, verify, now), id)
  assert.equal(await verifySteamIdentity(assertion, returnTo, async () => new Response('is_valid:false\n'), now), '')
})

test('Steam 验证拒绝过期、签发方或回调不符、缺少签名字段和重复参数', async () => {
  for (const changes of [
    { 'openid.return_to': origin }, { 'openid.op_endpoint': origin }, { 'openid.mode': 'cancel' },
    { 'openid.identity': claim + '1' }, { 'openid.signed': 'identity,claimed_id' },
    { 'openid.response_nonce': '2026-04-04T11:00:00Ztest' }, { 'openid.sig': ['a','b'] },
  ]) {
    assert.equal(await verifySteamIdentity({ ...assertion, ...changes }, returnTo, assert.fail, now), '')
  }
})

test('档案白名单过滤远程头像、超长签名、空白名称和未知背景', () => {
  const profile = { displayName: '  远野 ', signature: '签名', scene: 'frontier', avatar: 'airfield' }
  assert.equal(cleanProfile(profile).displayName, '远野')
  for (const change of [{ avatar: 'https://example.test/a.jpg' }, { avatar: 'data:image/svg+xml,test' },
    { scene: 'constructor' }, { displayName: '   ' }, { signature: '字'.repeat(97) }]) {
    assert.equal(cleanProfile({ ...profile, ...change }), null)
  }
  assert.equal(portrait('airfield','../'), '../image/airfield.webp')
  assert.equal(portrait('javascript:alert(0)', ''), '')
  assert.ok(milestones([],0,0,0).every(b => !b.done))
  assert.ok(milestones([{ hours: 999.5 },{ hours: 0.5 }],5,10,5).every(b => b.done))
})

test('账号接口只发当前会话所需内容，写操作带来源头', async () => {
  const calls = []
  const api = createApi('/api', async (url, options) => {
    assert.equal(options.credentials, 'include')
    if (options.method !== 'GET') assert.equal(options.headers['X-Requested-With'], 'GameVault')
    calls.push(options.method + ' ' + url)
    return new Response('{}')
  })
  await api.updateProfile({})
  await api.verifySteam()
  await api.verifyEmail()
  await api.forgot('test@example.com')
  await api.confirm({ purpose: 'reset', token: 'test' })
  await api.password({})
  await api.revoke()
  await api.activity('comments', 8)
  await api.achievements(730)
  assert.deepEqual(calls, [
    'PUT /api/me/profile', 'POST /api/me/steam/verify', 'POST /api/me/email', 'POST /api/auth/forgot',
    'POST /api/auth/confirm', 'PUT /api/me/password', 'DELETE /api/me/sessions',
    'GET /api/me/activity?kind=comments&offset=8', 'GET /api/me/steam/achievements/730',
  ])
})

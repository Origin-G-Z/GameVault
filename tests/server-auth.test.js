import test from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, tokenHash, verifyPassword } from '../server/auth.js'

test('账号密码使用带随机盐的 scrypt 哈希，校验时拒绝错误密码', async () => {
  const password = 'GameVault-test-password'
  const first = await hashPassword(password)
  const second = await hashPassword(password)
  assert.match(first, /^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/)
  assert.notEqual(first, second)
  assert.equal(first.includes(password), false)
  assert.equal(await verifyPassword(password, first), true)
  assert.equal(await verifyPassword('wrong-password', first), false)
  assert.equal(await verifyPassword(password, 'not-a-valid-hash'), false)
  assert.equal(tokenHash('token-a').length, 64)
  assert.notEqual(tokenHash('token-a'), tokenHash('token-b'))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { FEEDBACK_CATEGORIES, validateFeedback } from '../server/feedback.js'

test('反馈类型限定为功能建议、问题反馈和其他', () => {
  assert.deepEqual(Object.keys(FEEDBACK_CATEGORIES), ['suggestion', 'bug', 'other'])
  assert.equal(validateFeedback({ category: 'bug', content: '页面有问题' }).value.category, 'bug')
  for (const category of ['', 'help', null, undefined, 'constructor']) {
    assert.equal(validateFeedback({ category, content: '内容' }).error, '请选择反馈类型')
  }
})

test('反馈内容会整理换行与首尾空白，并限制 1000 个字符', () => {
  const result = validateFeedback({ category: 'suggestion', content: '  第一行\r\n第二行  ' })
  assert.equal(result.value.content, '第一行\n第二行')
  assert.equal(validateFeedback({ category: 'other', content: '   ' }).error, '请填写反馈内容')
  assert.ok(validateFeedback({ category: 'other', content: '😀'.repeat(1000) }).value)
  assert.match(validateFeedback({ category: 'other', content: '😀'.repeat(1001) }).error, /最多 1000/)
})

test('联系邮箱可选但填写时必须有效，页面地址只保存 http(s) 来源', () => {
  assert.equal(validateFeedback({ category: 'other', content: '内容', contactEmail: '' }).value.contactEmail, null)
  assert.equal(
    validateFeedback({ category: 'other', content: '内容', contactEmail: ' Player@Example.COM ' }).value.contactEmail,
    'player@example.com',
  )
  assert.equal(validateFeedback({ category: 'other', content: '内容', contactEmail: 'not-an-email' }).error, '请检查联系邮箱格式')
  assert.equal(
    validateFeedback({ category: 'other', content: '内容', pageUrl: 'http://127.0.0.1:3000/pages/detail.html?id=cs2' }).value.pageUrl,
    'http://127.0.0.1:3000/pages/detail.html?id=cs2',
  )
  assert.equal(validateFeedback({ category: 'other', content: '内容', pageUrl: 'javascript:alert(1)' }).value.pageUrl, '')
  assert.equal(validateFeedback({ category: 'other', content: '内容', pageUrl: 'not a url' }).value.pageUrl, '')
})

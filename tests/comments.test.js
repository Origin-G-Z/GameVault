import test from 'node:test'
import assert from 'node:assert/strict'
import { commentCharLength, validateCommentContent, MAX_COMMENT_LENGTH, MAX_REPLY_DEPTH } from '../server/comments.js'
import {
  buildCommentRows, visibleCommentRows, formatCommentTime, commentCharLength as countInput,
  MAX_COMMENT_LENGTH as inputLimit, MAX_REPLY_DEPTH as replyLimit,
} from '../src/services/comments.js'

test('评论内容会整理换行与首尾空白，并限制 500 字', () => {
  assert.equal(validateCommentContent('  hello\r\nworld  ').content, 'hello\nworld')
  assert.equal(validateCommentContent('   ').error, '评论内容不能为空')
  assert.equal(validateCommentContent(null).error, '评论内容不能为空')
  assert.equal(validateCommentContent('字'.repeat(500)).content.length, 500)
  assert.match(validateCommentContent('字'.repeat(501)).error, /最多 500/)
  assert.equal(commentCharLength('😀'.repeat(500)), 500)
  assert.ok(validateCommentContent('😀'.repeat(500)).content)
})

test('评论整理为树状顺序：顶层最新在前，回复从旧到新并记录回复对象', () => {
  const comments = [
    { id: 1, parentId: null, createdAt: '2026-12-20T05:00:00.000Z', author: { name: '甲' } },
    { id: 2, parentId: 1, createdAt: '2026-12-20T05:01:00.000Z', author: { name: '乙' } },
    { id: 3, parentId: 2, createdAt: '2026-12-20T05:02:00.000Z', author: { name: '丙' } },
    { id: 4, parentId: null, createdAt: '2026-12-20T05:03:00.000Z', author: { name: '丁' } },
    { id: 5, parentId: 4, createdAt: '2026-12-20T05:04:00.000Z', author: { name: '戊' } },
  ]
  const rows = buildCommentRows(comments)
  assert.deepEqual(rows.map(row => [row.comment.id, row.depth]), [[4, 0], [5, 1], [1, 0], [2, 1], [3, 2]])
  assert.equal(rows[1].replyToName, '丁')
  assert.equal(rows[2].replyToName, null)
  assert.equal(rows[3].replyToName, '甲')
  assert.equal(rows[4].replyToName, '乙')
  assert.deepEqual(buildCommentRows([{ id: 9, parentId: 999, createdAt: 'invalid', author: { name: '孤' } }]).map(row => row.depth), [0])
})

test('评论输入框和接口对 emoji、字数与层级上限的处理一致', () => {
  assert.equal(inputLimit, MAX_COMMENT_LENGTH)
  assert.equal(replyLimit, MAX_REPLY_DEPTH)
  const text = '😀'.repeat(inputLimit - 1) + '好'
  assert.equal(countInput(text), inputLimit)
  assert.equal(validateCommentContent(text).content, text)
  assert.ok(validateCommentContent(text + '😀').error)
})

test('热度或时间仅排序话题，折叠时跳过全部子回复且不改变原数据', () => {
  const comments = [
    { id: 1, likeCount: 6 },
    { id: 2, parentId: 1, likeCount: 0 },
    { id: 3, parentId: 2, likeCount: 9 },
    { id: 4, parentId: 1, likeCount: 11 },
    { id: 5, likeCount: 6 },
    { id: 6, likeCount: 0 },
  ]
  const ids = rows => rows.map(row => row.comment.id)
  const rows = buildCommentRows(comments, 'popular')
  assert.deepEqual(ids(rows), [5, 1, 2, 3, 4, 6])
  assert.deepEqual(rows.map(row => row.replyCount), [0, 3, 1, 0, 0, 0])
  assert.deepEqual(ids(visibleCommentRows(rows, new Set([1]))), [5, 1, 6])
  assert.deepEqual(ids(visibleCommentRows(rows, new Set([2]))), [5, 1, 2, 4, 6])
  assert.deepEqual(ids(visibleCommentRows(rows, new Set())), [5, 1, 2, 3, 4, 6])
  assert.deepEqual(ids(buildCommentRows(comments, 'oldest')), [1, 2, 3, 4, 5, 6])
  assert.deepEqual(ids(buildCommentRows(comments)), [6, 5, 1, 2, 3, 4])
})

test('评论时间显示为相对时间，久远评论显示日期', () => {
  const now = Date.parse('2026-12-20T12:00:00+08:00')
  assert.equal(formatCommentTime('2026-12-20T11:59:30+08:00', now), '刚刚')
  assert.equal(formatCommentTime('2026-12-20T11:55:00+08:00', now), '5 分钟前')
  assert.equal(formatCommentTime('2026-12-20T10:00:00+08:00', now), '2 小时前')
  assert.equal(formatCommentTime('2026-12-17T12:00:00+08:00', now), '3 天前')
  assert.equal(formatCommentTime('2026-11-01T12:00:00+08:00', now), '2026-11-01')
})

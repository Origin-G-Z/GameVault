import { query } from './db.js'

export const MAX_COMMENT_LENGTH = 500
export const MAX_REPLY_DEPTH = 8

export function cleanCommentContent(raw) {
  if (typeof raw !== 'string') return ''
  return raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim()
}

export function commentCharLength(text) {
  return Array.from(text).length
}

export function validateCommentContent(raw) {
  const content = cleanCommentContent(raw)
  if (!content) return { error: '评论内容不能为空' }
  if (commentCharLength(content) > MAX_COMMENT_LENGTH) {
    return { error: `评论最多 ${MAX_COMMENT_LENGTH} 个字` }
  }
  return { content }
}

function toIso(value) {
  if (value instanceof Date) return value.toISOString()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value ?? '') : date.toISOString()
}

export async function readGameComments(appId, viewerId = null) {
  const rows = await query(
    `SELECT c.id, c.parent_id AS parentId, c.depth, c.content, c.created_at AS createdAt,
            c.user_id AS authorId, u.username AS authorUsername,
            COALESCE(NULLIF(u.display_name, ''), u.username) AS authorName,
            (SELECT COUNT(*) FROM game_comment_likes l WHERE l.comment_id = c.id) AS likeCount
       FROM game_comments c
       JOIN users u ON u.id = c.user_id
      WHERE c.app_id = ?
      ORDER BY c.created_at ASC, c.id ASC`,
    [appId],
  )
  let likedIds = new Set()
  if (viewerId != null && rows.length) {
    const likedRows = await query(
      `SELECT l.comment_id
         FROM game_comment_likes l
         JOIN game_comments c ON c.id = l.comment_id
        WHERE c.app_id = ? AND l.user_id = ?`,
      [appId, viewerId],
    )
    likedIds = new Set(likedRows.map(row => Number(row.comment_id)))
  }
  return rows.map(row => ({
    id: Number(row.id),
    parentId: row.parentId == null ? null : Number(row.parentId),
    depth: Number(row.depth),
    content: row.content,
    createdAt: toIso(row.createdAt),
    author: {
      id: Number(row.authorId),
      name: row.authorName,
      username: row.authorUsername,
    },
    likeCount: Number(row.likeCount),
    liked: likedIds.has(Number(row.id)),
  }))
}

export async function createGameComment({ appId, userId, content, parentId = null }) {
  let depth = 0
  if (parentId != null) {
    const parents = await query(
      'SELECT id, app_id AS appId, depth FROM game_comments WHERE id = ? LIMIT 1',
      [parentId],
    )
    if (!parents.length || Number(parents[0].appId) !== Number(appId)) {
      return { status: 400, error: '回复的评论不存在' }
    }
    depth = Number(parents[0].depth) + 1
    if (depth > MAX_REPLY_DEPTH) {
      return { status: 400, error: `回复层级最多 ${MAX_REPLY_DEPTH} 层` }
    }
  }
  const result = await query(
    'INSERT INTO game_comments (app_id, user_id, parent_id, depth, content) VALUES (?, ?, ?, ?, ?)',
    [appId, userId, parentId, depth, content],
  )
  return { id: Number(result.insertId), parentId, depth }
}

export async function deleteGameComment(commentId, userId) {
  const rows = await query('SELECT id, user_id AS userId FROM game_comments WHERE id = ? LIMIT 1', [commentId])
  if (!rows.length) return { status: 404, error: '评论不存在' }
  if (Number(rows[0].userId) !== Number(userId)) {
    return { status: 403, error: '只能删除自己的评论' }
  }
  const descendants = await query(
    `WITH RECURSIVE tree AS (
       SELECT id FROM game_comments WHERE id = ?
       UNION ALL
       SELECT c.id FROM game_comments c JOIN tree t ON c.parent_id = t.id
     )
     SELECT id FROM tree`,
    [commentId],
  )
  const ids = descendants.map(row => Number(row.id))
  if (ids.length) {
    await query(
      `DELETE FROM game_comments WHERE id IN (${ids.map(() => '?').join(', ')})`,
      ids,
    )
  }
  return { deletedIds: ids }
}

export async function setGameCommentLike(commentId, userId, liked) {
  const rows = await query('SELECT id FROM game_comments WHERE id = ? LIMIT 1', [commentId])
  if (!rows.length) return { status: 404, error: '评论不存在' }
  if (liked) {
    await query(
      'INSERT IGNORE INTO game_comment_likes (comment_id, user_id) VALUES (?, ?)',
      [commentId, userId],
    )
  } else {
    await query(
      'DELETE FROM game_comment_likes WHERE comment_id = ? AND user_id = ?',
      [commentId, userId],
    )
  }
  const [countRow] = await query(
    'SELECT COUNT(*) AS likeCount FROM game_comment_likes WHERE comment_id = ?',
    [commentId],
  )
  return { commentId: Number(commentId), liked: Boolean(liked), likeCount: Number(countRow.likeCount) }
}

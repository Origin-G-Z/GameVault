export function commentCharLength(text) {
  return Array.from(typeof text === 'string' ? text : '').length
}

function timeValue(comment) {
  const value = Date.parse(comment.createdAt)
  return Number.isFinite(value) ? value : 0
}

function byOldest(a, b) {
  return timeValue(a.comment) - timeValue(b.comment) || a.comment.id - b.comment.id
}

function byNewest(a, b) {
  return timeValue(b.comment) - timeValue(a.comment) || b.comment.id - a.comment.id
}

// 把服务端的平铺评论整理成树，再按前序展开成可直接渲染的行。顶层最新在前，回复按时间从旧到新。
export function buildCommentRows(comments = []) {
  if (!Array.isArray(comments)) return []
  const nodes = new Map()
  for (const comment of comments) nodes.set(comment.id, { comment, children: [] })
  const roots = []
  for (const node of nodes.values()) {
    const parent = node.comment.parentId == null ? null : nodes.get(node.comment.parentId)
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  roots.sort(byNewest)
  for (const node of nodes.values()) node.children.sort(byOldest)

  const rows = []
  const walk = (node, depth, parent) => {
    rows.push({ comment: node.comment, depth, replyToName: parent?.comment?.author?.name || null })
    for (const child of node.children) walk(child, depth + 1, node)
  }
  for (const root of roots) walk(root, 0, null)
  return rows
}

export function formatCommentTime(value, now = Date.now()) {
  const date = new Date(value)
  const time = date.getTime()
  if (!Number.isFinite(time)) return ''
  const diff = now - time
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff >= 0 && diff < minute) return '刚刚'
  if (diff >= 0 && diff < hour) return Math.floor(diff / minute) + ' 分钟前'
  if (diff >= 0 && diff < day) return Math.floor(diff / hour) + ' 小时前'
  if (diff >= 0 && diff < 7 * day) return Math.floor(diff / day) + ' 天前'
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const dateOfMonth = String(date.getDate()).padStart(2, '0')
  return date.getFullYear() + '-' + month + '-' + dateOfMonth
}

export function fullCommentTime(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return date.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  })
}

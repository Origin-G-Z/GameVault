import { h } from 'vue'

// 正文只解释 *斜体* 和 **加粗**，其余内容始终是 Vue 文本节点。
export function ReviewText({ text }) {
  const value = String(text ?? '')
  if (!value.includes('*')) return value

  const result = []
  let start = 0
  for (const match of value.matchAll(/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g)) {
    if (match.index > start) result.push(value.slice(start, match.index))
    result.push(match[1] ? h('strong', match[1]) : h('em', match[2]))
    start = match.index + match[0].length
  }
  if (start < value.length) result.push(value.slice(start))
  return result
}

function webAddress(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url : null
  } catch {
    return null
  }
}

function articleImage(src, assetRoot) {
  if (typeof src !== 'string') return null
  // 允许站内图片及网络图片，不把任意协议交给浏览器。
  const local = /^(?:\.\.?\/|\/)?(image\/(?:[\w-]+\/)*[\w-][\w.-]*)$/i.exec(src)
  if (local) return assetRoot + local[1]
  return webAddress(src)?.href
}

function linkCards(items) {
  return items.flatMap(item => {
    const url = webAddress(item?.url)
    if (!url) return []
    return [{ ...item, url: url.href, host: url.hostname.replace(/^www\./, '') }]
  })
}

export function prepareBlocks(blocks, assetRoot = '../') {
  const anchors = new Set()
  const result = []
  for (const block of blocks) {
    if (!block || typeof block.type !== 'string') continue
    const text = block.text ?? block.html ?? ''
    if (block.type === 'h2' || block.type === 'h3') {
      // 沿用原有章节链接。出现同名标题时，给后续章节加序号。
      const slug = String(text).replace(/[^\w\u4e00-\u9fa5]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase()
      const base = typeof block.id === 'string' && /^[\w\u4e00-\u9fa5-]+$/.test(block.id) ? block.id : slug || 'section'
      let id = base
      for (let n = 2; anchors.has(id) || document.getElementById(id); n++) id = base + '-' + n
      anchors.add(id)
      result.push({ type: block.type, id, text })
    } else if (block.type === 'table' && Array.isArray(block.rows)) {
      result.push({
        type: 'table',
        headers: Array.isArray(block.headers) ? block.headers : [],
        rows: block.rows.filter(Array.isArray)
      })
    } else if (block.type === 'image') {
      const src = articleImage(block.src, assetRoot)
      if (src) result.push({ ...block, src })
    } else if (block.type === 'links' && Array.isArray(block.items)) {
      const items = linkCards(block.items)
      if (items.length) result.push({ ...block, items })
    } else if (['ul', 'ol'].includes(block.type) && Array.isArray(block.items)) {
      result.push(block)
    } else if (['p', 'quote', 'callout', 'hr'].includes(block.type)) {
      result.push({ ...block, text })
    }
  }
  return result
}

import { normalizeEmail } from '../src/services/identity.js'

export const FEEDBACK_CATEGORIES = Object.freeze({
  suggestion: '功能建议',
  bug: '问题反馈',
  other: '其他',
})
export const MAX_FEEDBACK_LENGTH = 1000
export const MAX_FEEDBACK_PAGE_URL = 500

export function charLength(text) {
  return Array.from(text).length
}

export function cleanFeedbackContent(raw) {
  if (typeof raw !== 'string') return ''
  return raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim()
}

export function validateFeedback(payload) {
  const category = typeof payload?.category === 'string' ? payload.category : ''
  if (!Object.hasOwn(FEEDBACK_CATEGORIES, category)) return { error: '请选择反馈类型' }

  const content = cleanFeedbackContent(payload?.content)
  if (!content) return { error: '请填写反馈内容' }
  if (charLength(content) > MAX_FEEDBACK_LENGTH) {
    return { error: `反馈内容最多 ${MAX_FEEDBACK_LENGTH} 字` }
  }

  let contactEmail = null
  const rawEmail = typeof payload?.contactEmail === 'string' ? payload.contactEmail.trim() : ''
  if (rawEmail) {
    contactEmail = normalizeEmail(rawEmail)
    if (!contactEmail) return { error: '请检查联系邮箱格式' }
  }

  let pageUrl = ''
  if (typeof payload?.pageUrl === 'string') {
    const candidate = payload.pageUrl.trim()
    if (candidate && candidate.length <= MAX_FEEDBACK_PAGE_URL) {
      try {
        const url = new URL(candidate)
        if ((url.protocol === 'http:' || url.protocol === 'https:') && url.href.length <= MAX_FEEDBACK_PAGE_URL) {
          pageUrl = url.href
        }
      } catch { /* 忽略无效页面地址，反馈内容本身仍然有效。 */ }
    }
  }

  return { value: { category, content, contactEmail, pageUrl } }
}

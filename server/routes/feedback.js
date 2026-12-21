import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { query } from '../db.js'
import { FEEDBACK_CATEGORIES, validateFeedback } from '../feedback.js'
import { feedbackMailReady, sendFeedbackNotification } from '../mail.js'

const router = Router()
const feedbackLimit = rateLimit({
  limit: 8,
  windowMs: 15 * 60 * 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: '提交过于频繁，请稍后再试' },
})

router.post('/', feedbackLimit, async (req, res) => {
  const checked = validateFeedback(req.body)
  if (checked.error) return res.status(400).json({ error: checked.error })
  const { category, content, contactEmail, pageUrl } = checked.value
  const userId = req.user?.id ?? null

  const result = await query(
    'INSERT INTO feedback (user_id, category, content, contact_email, page_url) VALUES (?, ?, ?, ?, ?)',
    [userId, category, content, contactEmail, pageUrl],
  )
  const id = Number(result.insertId)
  let mailStatus = 'skipped'
  if (feedbackMailReady) {
    try {
      await sendFeedbackNotification({
        id,
        categoryLabel: FEEDBACK_CATEGORIES[category],
        content,
        contactEmail,
        pageUrl,
        createdAt: new Date(),
      }, req.user || null)
      mailStatus = 'sent'
    } catch (error) {
      mailStatus = 'failed'
      console.error('[feedback mail]', error?.code || error?.name || 'send failed')
    }
  }
  try {
    await query('UPDATE feedback SET mail_status = ? WHERE id = ?', [mailStatus, id])
  } catch (error) {
    console.error('[feedback mail status]', error?.code || error?.name || 'update failed')
  }
  res.status(201).json({ id, mailStatus })
})

export default router

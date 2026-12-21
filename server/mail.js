import nodemailer from 'nodemailer'
import { config } from './config.js'

export const mailReady = Boolean(config.smtpHost && config.mailFrom && config.smtpUser && config.smtpPassword)

function createTransport() {
  return nodemailer.createTransport({
    host: config.smtpHost, port: config.smtpPort, secure: config.smtpPort === 465,
    requireTLS: true, auth: { user: config.smtpUser, pass: config.smtpPassword },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
    disableFileAccess: true, disableUrlAccess: true,
  })
}

export async function sendAccountLink(to, purpose, token) {
  const title = purpose === 'reset' ? '重置密码' : '验证邮箱'
  const url = config.siteOrigin + '/pages/profile.html#' + purpose + '=' + token
  await createTransport().sendMail({
    from: config.mailFrom, to, subject: 'GameVault · ' + title,
    text: '打开以下链接，在 GameVault 中确认' + title + '。链接 15 分钟内有效，仅可使用一次。\n\n' +
      url + '\n\n如果不是你发起的请求，请忽略这封邮件。请勿转发链接。',
  })
}

export const feedbackMailReady = Boolean(mailReady && config.feedbackTo)

export async function sendFeedbackNotification(feedback, user = null) {
  if (!feedbackMailReady) throw new Error('意见反馈邮件通知未配置')
  const lines = [
    '收到一条新的 GameVault 意见反馈。',
    '',
    '反馈编号：#' + feedback.id,
    '反馈类型：' + feedback.categoryLabel,
    '提交时间：' + new Date(feedback.createdAt).toLocaleString('zh-CN', { hour12: false }),
    user
      ? '提交者：' + (user.displayName || user.username) + '（@' + user.username + '，' + user.email + '）'
      : '提交者：访客',
    '联系邮箱：' + (feedback.contactEmail || '未填写'),
    '页面地址：' + (feedback.pageUrl || '未记录'),
    '',
    '反馈内容：',
    feedback.content,
    '',
    '—— 来自 GameVault 意见反馈',
  ]
  const mail = {
    from: config.mailFrom,
    to: config.feedbackTo,
    subject: 'GameVault 意见反馈 #' + feedback.id + ' · ' + feedback.categoryLabel,
    text: lines.join('\n'),
  }
  if (feedback.contactEmail) mail.replyTo = feedback.contactEmail
  await createTransport().sendMail(mail)
}

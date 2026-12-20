import nodemailer from 'nodemailer'
import { config } from './config.js'

export const mailReady = Boolean(config.smtpHost && config.mailFrom && config.smtpUser && config.smtpPassword)

export async function sendAccountLink(to, purpose, token) {
  const transport = nodemailer.createTransport({
    host: config.smtpHost, port: config.smtpPort, secure: config.smtpPort === 465,
    requireTLS: true, auth: { user: config.smtpUser, pass: config.smtpPassword },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
    disableFileAccess: true, disableUrlAccess: true,
  })
  const title = purpose === 'reset' ? '重置密码' : '验证邮箱'
  const url = config.siteOrigin + '/pages/profile.html#' + purpose + '=' + token
  await transport.sendMail({
    from: config.mailFrom, to, subject: 'GameVault · ' + title,
    text: '打开以下链接，在 GameVault 中确认' + title + '。链接 15 分钟内有效，仅可使用一次。\n\n' +
      url + '\n\n如果不是你发起的请求，请忽略这封邮件。请勿转发链接。',
  })
}

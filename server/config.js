import { fileURLToPath } from 'node:url'

// 开发时由 node server/index.js 读取本地 .env；线上由进程环境变量提供。
try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)))
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

const number = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export const rootDir = fileURLToPath(new URL('../', import.meta.url))

export const config = Object.freeze({
  host: process.env.HOST || '127.0.0.1',
  port: number(process.env.PORT, 3000),
  db: Object.freeze({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: number(process.env.MYSQL_PORT, 3306),
    user: process.env.MYSQL_USER || 'gamevault_app',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'gamevault',
    // MySQL 8 默认使用 caching_sha2_password。本机自签证书加密回环连接，
    // 避免明文传输密码；如本机 MySQL 未开启 TLS，可在 .env 设置 MYSQL_SSL=false。
    ...(process.env.MYSQL_SSL === 'false'
      ? { allowPublicKeyRetrieval: true }
      : { ssl: { rejectUnauthorized: false } }),
  }),
  sessionTtlDays: number(process.env.SESSION_TTL_DAYS, 30),
  secureCookie: process.env.COOKIE_SECURE === 'true',
  siteOrigin: new URL(process.env.SITE_URL || 'http://127.0.0.1:' + number(process.env.PORT, 3000)).origin,
  smtpHost: process.env.SMTP_HOST,
  smtpPort: number(process.env.SMTP_PORT, 465),
  smtpUser: process.env.SMTP_USER,
  smtpPassword: process.env.SMTP_PASSWORD,
  mailFrom: process.env.MAIL_FROM,
  feedbackTo: process.env.FEEDBACK_TO || process.env.MAIL_FROM || '',
  steamApiKey: process.env.STEAM_API_KEY || '',
  steamApiBase: (process.env.STEAM_API_BASE || 'https://api.steampowered.com').replace(/\/+$/, ''),
  steamTimeoutMs: number(process.env.STEAM_TIMEOUT_MS, 15000),
})

import express from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { rootDir } from './config.js'
import { pool } from './db.js'
import { attachUser, csrfGuard } from './auth.js'
import authRoutes from './routes/auth.js'
import securityRoutes, { loginLimit } from './routes/security.js'
import commentRoutes from './routes/comments.js'
import feedbackRoutes from './routes/feedback.js'
import gameRoutes from './routes/games.js'
import meRoutes from './routes/me.js'
import ratingRoutes from './routes/ratings.js'
import steamRoutes from './routes/steam.js'
import { SteamError } from './steam.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store')
    next()
  })

  app.use('/api', express.json({ limit: '64kb' }))
  app.use('/api', csrfGuard)
  app.use('/api', attachUser)

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true, database: 'connected' })
  })
  app.use(['/api/auth/login', '/api/auth/register'], loginLimit)
  app.use('/api', securityRoutes)
  app.use('/api/auth', authRoutes)
  app.use('/api', commentRoutes)
  app.use('/api/feedback', feedbackRoutes)
  app.use('/api/games', gameRoutes)
  app.use('/api/me/ratings', ratingRoutes)
  app.use('/api/me/steam', steamRoutes)
  app.use('/api/me', meRoutes)
  app.use('/api', (_req, res) => res.status(404).json({ error: '接口不存在' }))

  const dist = path.join(rootDir, 'dist')
  const hasBuild = existsSync(path.join(dist, 'index.html'))
  if (hasBuild) {
    app.use(express.static(dist, {
      index: 'index.html',
      setHeaders(res, file) {
        if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache')
      },
    }))
  }

  app.use((req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: '接口不存在' })
    if (!hasBuild && req.method === 'GET') {
      return res.status(503).type('text/plain; charset=utf-8')
        .send('前端尚未构建。请先运行 npm run build，再启动 npm start。')
    }
    res.status(404).type('text/plain; charset=utf-8').send('页面不存在')
  })

  // Express 5 会把 async 路由的异常送到这里；统一返回 JSON，前端可显示具体原因。
  app.use((error, req, res, _next) => {
    if (error instanceof SteamError) {
      return res.status(error.status).json({ error: error.message, code: error.code })
    }
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: '请求格式有误' })
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: '请求内容过大' })
    }
    console.error(`[${req.method} ${req.path}]`, error.code || error.name)
    if (res.headersSent) return
    res.status(500).json({ error: '服务器内部错误' })
  })

  return app
}

import { config } from './config.js'
import { createApp } from './app.js'
import { pool } from './db.js'
import { ensureAccounts } from './db/accounts.js'
import { configureSteamProxy } from './steamProxy.js'

try {
  await pool.query('SELECT 1')
} catch (error) {
  console.error(`无法连接本地 MySQL（${config.db.host}:${config.db.port}/${config.db.database}）：${error.message}`)
  console.error('请检查 .env 中的 MYSQL_* 配置，并确认 MySQL80 服务正在运行。')
  process.exit(1)
}

await ensureAccounts(pool)
await configureSteamProxy(config.steamApiBase)
const app = createApp()
const server = app.listen(config.port, config.host, () => {
  console.log(`GameVault 已启动：http://${config.host}:${config.port}`)
  console.log(`MySQL：${config.db.host}:${config.db.port}/${config.db.database}`)
})

function shutdown() {
  server.close(async () => {
    await pool.end()
    process.exit(0)
  })
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

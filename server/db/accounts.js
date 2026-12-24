import { readFile } from 'node:fs/promises'

// 升级旧站只补建缺失的表，不重复导入示例数据。
export async function ensureAccounts(connection) {
  const sql = await readFile(new URL('./accounts.sql', import.meta.url), 'utf8')
  for (const statement of sql.split(';')) {
    if (statement.trim()) await connection.query(statement)
  }
}

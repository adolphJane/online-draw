import fs from 'node:fs/promises'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { config } from '../config.js'

if (!config.database.host || !config.database.database || !config.database.user) {
  throw new Error('请先在 .env 中填写 MySQL 连接信息')
}

const sql = await fs.readFile(path.resolve(process.cwd(), 'server/schema.sql'), 'utf8')
const connection = await mysql.createConnection({ ...config.database, multipleStatements: true, ssl: config.database.ssl ? {} : undefined })
try {
  await connection.query(sql)
  console.log('数据库表已准备完成')
} finally {
  await connection.end()
}

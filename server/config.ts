import path from 'node:path'
import { fileURLToPath } from 'node:url'

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), '.env'))
} catch {
  // .env is optional; local preview defaults to memory mode.
}

const currentFile = fileURLToPath(import.meta.url)

export const config = {
  port: Number(process.env.NODE_ENV === 'production' ? process.env.PORT || 3000 : process.env.DEV_API_PORT || 3001),
  host: process.env.HOST || '0.0.0.0',
  appOrigin: process.env.APP_ORIGIN || 'http://localhost:5173',
  basePath: (process.env.IDEPLOY_BASE_PATH || '/').replace(/\/$/, ''),
  dbMode: process.env.DB_MODE === 'mysql' ? 'mysql' as const : 'memory' as const,
  database: {
    host: process.env.DATABASE_HOST || '',
    port: Number(process.env.DATABASE_PORT || 3306),
    database: process.env.DATABASE_NAME || '',
    user: process.env.DATABASE_USER || '',
    password: process.env.DATABASE_PASSWORD || '',
    ssl: process.env.DATABASE_SSL === 'true',
  },
  staticDir: path.resolve(path.dirname(currentFile), '../dist'),
}

import fs from 'node:fs/promises'
import path from 'node:path'
import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise'
import { config } from '../config.js'
import { AppError } from '../errors.js'
import type { CreateDrawInput, DrawMode, DrawRecord, DrawRepository, DrawStatus } from '../types.js'

type DrawRow = RowDataPacket & {
  id: number
  share_code: string
  manage_token_hash: string
  title: string
  mode: DrawMode
  allow_duplicate_results: number
  allow_multiple_entries: number
  max_entries_per_participant: number
  participant_limit: number
  status: DrawStatus
  created_at: Date
}

export class MysqlDrawRepository implements DrawRepository {
  private pool: Pool

  constructor() {
    this.pool = mysql.createPool({
      ...config.database,
      waitForConnections: true,
      connectionLimit: 10,
      enableKeepAlive: true,
      ssl: config.database.ssl ? {} : undefined,
    })
  }

  async initialize() {
    const schema = await fs.readFile(path.resolve(process.cwd(), 'server/schema.sql'), 'utf8')
    const statements = schema.split(';').map((statement) => statement.trim()).filter(Boolean)
    for (const statement of statements) await this.pool.query(statement)
    const [columns] = await this.pool.query<RowDataPacket[]>(
      "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draws' AND COLUMN_NAME = 'mode'",
    )
    if (columns.length === 0) {
      await this.pool.query("ALTER TABLE draws ADD COLUMN mode ENUM('color', 'event', 'number', 'date', 'person', 'group', 'yesno', 'custom') NOT NULL DEFAULT 'color' AFTER title")
    } else if (!String(columns[0].COLUMN_TYPE).includes("'yesno'")) {
      await this.pool.query("ALTER TABLE draws MODIFY COLUMN mode ENUM('color', 'event', 'number', 'date', 'person', 'group', 'yesno', 'custom') NOT NULL DEFAULT 'color'")
    }
    const [multipleColumns] = await this.pool.query<RowDataPacket[]>(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draws' AND COLUMN_NAME = 'allow_multiple_entries'",
    )
    if (multipleColumns.length === 0) {
      await this.pool.query('ALTER TABLE draws ADD COLUMN allow_multiple_entries BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN max_entries_per_participant INT UNSIGNED NOT NULL DEFAULT 1')
    }
    const [uniqueIndexes] = await this.pool.query<RowDataPacket[]>(
      "SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_entries' AND INDEX_NAME = 'uk_entry_participant'",
    )
    if (uniqueIndexes.length > 0) {
      const [replacementIndexes] = await this.pool.query<RowDataPacket[]>(
        "SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'draw_entries' AND INDEX_NAME = 'idx_entry_participant'",
      )
      if (replacementIndexes.length === 0) {
        await this.pool.query('ALTER TABLE draw_entries ADD INDEX idx_entry_participant (draw_id, participant_token_hash)')
      }
      await this.pool.query('ALTER TABLE draw_entries DROP INDEX uk_entry_participant')
    }
  }

  async ping() {
    await this.pool.query('SELECT 1')
  }

  private async hydrate(row: DrawRow, connection: Pool | PoolConnection = this.pool): Promise<DrawRecord> {
    const [optionRows] = await connection.query<RowDataPacket[]>('SELECT id, label, color, assigned_count FROM draw_options WHERE draw_id = ? ORDER BY id', [row.id])
    const [entryRows] = await connection.query<RowDataPacket[]>('SELECT id, participant_name, participant_token_hash, option_id, created_at FROM draw_entries WHERE draw_id = ? ORDER BY id', [row.id])
    return {
      id: row.id,
      shareCode: row.share_code,
      manageTokenHash: row.manage_token_hash,
      title: row.title,
      mode: row.mode,
      allowDuplicateResults: Boolean(row.allow_duplicate_results),
      allowMultipleEntries: Boolean(row.allow_multiple_entries),
      maxEntriesPerParticipant: row.max_entries_per_participant,
      participantLimit: row.participant_limit,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      options: optionRows.map((option) => ({ id: option.id, label: option.label, color: option.color, assignedCount: option.assigned_count })),
      entries: entryRows.map((entry) => ({ id: entry.id, participantName: entry.participant_name, participantTokenHash: entry.participant_token_hash, optionId: entry.option_id, createdAt: new Date(entry.created_at).toISOString() })),
    }
  }

  async create(input: CreateDrawInput, shareCode: string, manageTokenHash: string) {
    const connection = await this.pool.getConnection()
    try {
      await connection.beginTransaction()
      const [result] = await connection.execute<mysql.ResultSetHeader>(
        'INSERT INTO draws (share_code, manage_token_hash, title, mode, allow_duplicate_results, allow_multiple_entries, max_entries_per_participant, participant_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [shareCode, manageTokenHash, input.title, input.mode, input.allowDuplicateResults, input.allowMultipleEntries, input.maxEntriesPerParticipant, input.participantLimit],
      )
      for (const item of input.items) {
        await connection.execute('INSERT INTO draw_options (draw_id, label, color, random_order) VALUES (?, ?, ?, ?)', [result.insertId, item.label, item.color, Math.random()])
      }
      await connection.commit()
      const [rows] = await connection.query<DrawRow[]>('SELECT * FROM draws WHERE id = ?', [result.insertId])
      return await this.hydrate(rows[0], connection)
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  }

  async getPublic(shareCode: string) {
    const [rows] = await this.pool.query<DrawRow[]>('SELECT * FROM draws WHERE share_code = ?', [shareCode])
    return rows[0] ? this.hydrate(rows[0]) : null
  }

  async claim(shareCode: string, participantName: string, participantTokenHash: string) {
    const connection = await this.pool.getConnection()
    try {
      await connection.beginTransaction()
      const [drawRows] = await connection.query<DrawRow[]>('SELECT * FROM draws WHERE share_code = ? FOR UPDATE', [shareCode])
      const row = drawRows[0]
      if (!row) throw new AppError(404, 'DRAW_NOT_FOUND', '这个抽签不存在或已失效')

      const [previousRows] = await connection.query<RowDataPacket[]>('SELECT * FROM draw_entries WHERE draw_id = ? AND participant_token_hash = ? ORDER BY id DESC', [row.id, participantTokenHash])
      if (previousRows[0] && !row.allow_multiple_entries) {
        const draw = await this.hydrate(row, connection)
        const entry = draw.entries.find((item) => item.id === previousRows[0].id)!
        const option = draw.options.find((item) => item.id === entry.optionId)!
        await connection.commit()
        return { draw, entry, option, existing: true }
      }

      const [[countRow]] = await connection.query<RowDataPacket[]>('SELECT COUNT(*) AS total FROM draw_entries WHERE draw_id = ?', [row.id])
      if (row.status !== 'open') throw new AppError(409, 'DRAW_CLOSED', '这个抽签已经结束')
      if (previousRows.length >= row.max_entries_per_participant) throw new AppError(409, 'ENTRY_LIMIT', '你已达到本次抽签的次数上限')
      if (countRow.total >= row.participant_limit) throw new AppError(409, 'DRAW_FULL', '名额已经抽完了')

      const optionSql = row.allow_duplicate_results
        ? 'SELECT id, label, color, assigned_count FROM draw_options WHERE draw_id = ? ORDER BY RAND() LIMIT 1 FOR UPDATE'
        : 'SELECT id, label, color, assigned_count FROM draw_options WHERE draw_id = ? AND assigned_count = 0 ORDER BY random_order LIMIT 1 FOR UPDATE'
      const [optionRows] = await connection.query<RowDataPacket[]>(optionSql, [row.id])
      if (!optionRows[0]) throw new AppError(409, 'NO_OPTIONS', '所有签面都已经被抽走')
      const optionRow = optionRows[0]

      await connection.execute('UPDATE draw_options SET assigned_count = assigned_count + 1 WHERE id = ?', [optionRow.id])
      const [entryResult] = await connection.execute<mysql.ResultSetHeader>(
        'INSERT INTO draw_entries (draw_id, option_id, participant_name, participant_token_hash) VALUES (?, ?, ?, ?)',
        [row.id, optionRow.id, participantName, participantTokenHash],
      )
      const draw = await this.hydrate(row, connection)
      const entry = draw.entries.find((item) => item.id === entryResult.insertId)!
      const option = draw.options.find((item) => item.id === optionRow.id)!
      await connection.commit()
      return { draw, entry, option, existing: false }
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  }

  async getMine(shareCode: string, participantTokenHash: string) {
    const draw = await this.getPublic(shareCode)
    if (!draw) return []
    return draw.entries.filter((entry) => entry.participantTokenHash === participantTokenHash).map((entry) => ({ entry, option: draw.options.find((item) => item.id === entry.optionId)! }))
  }

  async getManaged(manageTokenHash: string) {
    const [rows] = await this.pool.query<DrawRow[]>('SELECT * FROM draws WHERE manage_token_hash = ?', [manageTokenHash])
    return rows[0] ? this.hydrate(rows[0]) : null
  }

  async close(manageTokenHash: string) {
    await this.pool.execute("UPDATE draws SET status = 'closed' WHERE manage_token_hash = ?", [manageTokenHash])
    return this.getManaged(manageTokenHash)
  }
}

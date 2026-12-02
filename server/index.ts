import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import { nanoid } from 'nanoid'
import { z } from 'zod'
import { config } from './config.js'
import { AppError } from './errors.js'
import { MemoryDrawRepository } from './repositories/memory.js'
import { MysqlDrawRepository } from './repositories/mysql.js'
import type { DrawRecord } from './types.js'

const app = Fastify({ logger: true })
const repository = config.dbMode === 'mysql' ? new MysqlDrawRepository() : new MemoryDrawRepository()
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const participantCookie = (shareCode: string) => `draw_${shareCode}`
const appPath = (path: string) => `${config.basePath}${path}`
const overallResults = (draw: DrawRecord, viewerHash?: string) => draw.entries.map((entry) => ({
  id: entry.id,
  participantName: entry.participantName,
  option: draw.options.find((item) => item.id === entry.optionId),
  createdAt: entry.createdAt,
  isMine: entry.participantTokenHash === viewerHash,
}))

const createSchema = z.object({
  title: z.string().trim().min(2, '请填写抽签名称').max(60),
  mode: z.enum(['color', 'event', 'number', 'date', 'person', 'group', 'yesno', 'custom']),
  items: z.array(z.object({ label: z.string().trim().min(1).max(100), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) })).min(2).max(50),
  allowDuplicateResults: z.boolean(),
  allowMultipleEntries: z.boolean(),
  maxEntriesPerParticipant: z.number().int().min(1).max(20),
  participantLimit: z.number().int().min(1).max(500),
}).superRefine((value, context) => {
  if (!value.allowMultipleEntries && value.maxEntriesPerParticipant !== 1) {
    context.addIssue({ code: 'custom', path: ['maxEntriesPerParticipant'], message: '每人只能抽一次时，次数上限须为 1' })
  }
  const keys = value.items.map((item) => value.mode === 'color' ? item.color.toLowerCase() : item.label.toLocaleLowerCase())
  if (new Set(keys).size !== keys.length) {
    context.addIssue({ code: 'custom', path: ['items'], message: value.mode === 'color' ? '请不要添加相同的颜色' : '请不要添加重复的签面' })
  }
  if (!value.allowDuplicateResults && value.participantLimit > value.items.length) {
    context.addIssue({ code: 'custom', path: ['participantLimit'], message: '结果不可重复时，参与人数不能超过签面数量' })
  }
})

await app.register(cookie)

app.setErrorHandler((error, _request, reply) => {
  if (error instanceof AppError) return reply.status(error.statusCode).send({ error: error.code, message: error.message })
  if (error instanceof z.ZodError) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: error.issues[0]?.message || '提交内容有误' })
  app.log.error(error)
  return reply.status(500).send({ error: 'INTERNAL_ERROR', message: '服务暂时开小差了，请稍后再试' })
})

app.get(appPath('/api/health'), async () => {
  await repository.ping()
  return { ok: true, database: config.dbMode }
})

app.post(appPath('/api/draws'), async (request, reply) => {
  const input = createSchema.parse(request.body)
  const shareCode = nanoid(10)
  const manageCode = randomBytes(24).toString('base64url')
  const draw = await repository.create(input, shareCode, hash(manageCode))
  return reply.status(201).send({
    shareCode: draw.shareCode,
    manageCode,
    title: draw.title,
    mode: draw.mode,
  })
})

app.get(appPath('/api/draws/:shareCode'), async (request) => {
  const { shareCode } = request.params as { shareCode: string }
  const draw = await repository.getPublic(shareCode)
  if (!draw) throw new AppError(404, 'DRAW_NOT_FOUND', '这个抽签不存在或已失效')
  const mineToken = request.cookies[participantCookie(shareCode)]
  const viewerHash = mineToken ? hash(mineToken) : undefined
  const mine = viewerHash ? await repository.getMine(shareCode, viewerHash) : []
  const canViewResults = mine.length > 0 || draw.status === 'closed' || draw.entries.length >= draw.participantLimit
  return {
    title: draw.title,
    mode: draw.mode,
    status: draw.status,
    allowDuplicateResults: draw.allowDuplicateResults,
    allowMultipleEntries: draw.allowMultipleEntries,
    maxEntriesPerParticipant: draw.maxEntriesPerParticipant,
    participantLimit: draw.participantLimit,
    participantCount: draw.entries.length,
    optionCount: draw.options.length,
    myResults: mine.map(({ entry, option }) => ({ participantName: entry.participantName, option })),
    overallResults: canViewResults ? overallResults(draw, viewerHash) : null,
  }
})

app.post(appPath('/api/draws/:shareCode/entries'), async (request, reply) => {
  const { shareCode } = request.params as { shareCode: string }
  const { name } = z.object({ name: z.string().trim().min(1, '请输入你的名字').max(40) }).parse(request.body)
  let participantToken = request.cookies[participantCookie(shareCode)]
  if (!participantToken) participantToken = randomBytes(24).toString('base64url')
  const result = await repository.claim(shareCode, name, hash(participantToken))
  reply.setCookie(participantCookie(shareCode), participantToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && config.appOrigin.startsWith('https://'),
    path: appPath(`/api/draws/${shareCode}`),
    maxAge: 60 * 60 * 24 * 365,
  })
  return {
    participantName: result.entry.participantName,
    option: result.option,
    existing: result.existing,
    overallResults: overallResults(result.draw, hash(participantToken)),
  }
})

app.get(appPath('/api/manage/:manageCode'), async (request) => {
  const { manageCode } = request.params as { manageCode: string }
  const draw = await repository.getManaged(hash(manageCode))
  if (!draw) throw new AppError(404, 'MANAGE_NOT_FOUND', '管理链接无效')
  return {
    shareCode: draw.shareCode,
    title: draw.title,
    mode: draw.mode,
    status: draw.status,
    allowDuplicateResults: draw.allowDuplicateResults,
    allowMultipleEntries: draw.allowMultipleEntries,
    maxEntriesPerParticipant: draw.maxEntriesPerParticipant,
    participantLimit: draw.participantLimit,
    options: draw.options.map(({ id, label, color, assignedCount }) => ({ id, label, color, assignedCount })),
    entries: draw.entries.map((entry) => ({ id: entry.id, participantName: entry.participantName, option: draw.options.find((item) => item.id === entry.optionId), createdAt: entry.createdAt })),
  }
})

app.post(appPath('/api/manage/:manageCode/close'), async (request) => {
  const { manageCode } = request.params as { manageCode: string }
  const draw = await repository.close(hash(manageCode))
  if (!draw) throw new AppError(404, 'MANAGE_NOT_FOUND', '管理链接无效')
  return { status: draw.status }
})

if (process.env.NODE_ENV === 'production' && fs.existsSync(config.staticDir)) {
  await app.register(fastifyStatic, { root: config.staticDir, prefix: `${config.basePath}/`, wildcard: false })
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith(appPath('/api/'))) return reply.status(404).send({ error: 'NOT_FOUND', message: '接口不存在' })
    if (!request.url.startsWith(`${config.basePath}/`)) return reply.status(404).send({ error: 'NOT_FOUND' })
    return reply.type('text/html').sendFile('index.html', { maxAge: 0, immutable: false })
  })
}

await repository.initialize()
await app.listen({ port: config.port, host: config.host })

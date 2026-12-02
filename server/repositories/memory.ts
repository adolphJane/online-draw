import { randomInt } from 'node:crypto'
import { AppError } from '../errors.js'
import type { CreateDrawInput, DrawEntry, DrawRecord, DrawRepository } from '../types.js'

export class MemoryDrawRepository implements DrawRepository {
  private draws = new Map<string, DrawRecord>()
  private drawSequence = 1
  private entrySequence = 1

  async initialize() {}

  async create(input: CreateDrawInput, shareCode: string, manageTokenHash: string) {
    const draw: DrawRecord = {
      id: this.drawSequence++,
      shareCode,
      manageTokenHash,
      title: input.title,
      mode: input.mode,
      allowDuplicateResults: input.allowDuplicateResults,
      allowMultipleEntries: input.allowMultipleEntries,
      maxEntriesPerParticipant: input.maxEntriesPerParticipant,
      participantLimit: input.participantLimit,
      status: 'open',
      createdAt: new Date().toISOString(),
      options: input.items.map((item, index) => ({ id: index + 1, ...item, assignedCount: 0 })),
      entries: [],
    }
    this.draws.set(shareCode, draw)
    return structuredClone(draw)
  }

  async getPublic(shareCode: string) {
    const draw = this.draws.get(shareCode)
    return draw ? structuredClone(draw) : null
  }

  async claim(shareCode: string, participantName: string, participantTokenHash: string) {
    const draw = this.draws.get(shareCode)
    if (!draw) throw new AppError(404, 'DRAW_NOT_FOUND', '这个抽签不存在或已失效')

    const previousEntries = draw.entries.filter((entry) => entry.participantTokenHash === participantTokenHash)
    const previous = previousEntries.at(-1)
    if (previous && !draw.allowMultipleEntries) {
      const option = draw.options.find((item) => item.id === previous.optionId)!
      return { draw: structuredClone(draw), entry: structuredClone(previous), option: structuredClone(option), existing: true }
    }

    if (draw.status !== 'open') throw new AppError(409, 'DRAW_CLOSED', '这个抽签已经结束')
    if (previousEntries.length >= draw.maxEntriesPerParticipant) throw new AppError(409, 'ENTRY_LIMIT', '你已达到本次抽签的次数上限')
    if (draw.entries.length >= draw.participantLimit) throw new AppError(409, 'DRAW_FULL', '名额已经抽完了')

    const available = draw.allowDuplicateResults ? draw.options : draw.options.filter((option) => option.assignedCount === 0)
    if (!available.length) throw new AppError(409, 'NO_OPTIONS', '所有签面都已经被抽走')

    const option = available[randomInt(available.length)]
    option.assignedCount += 1
    const entry: DrawEntry = {
      id: this.entrySequence++,
      participantName,
      participantTokenHash,
      optionId: option.id,
      createdAt: new Date().toISOString(),
    }
    draw.entries.push(entry)
    return { draw: structuredClone(draw), entry: structuredClone(entry), option: structuredClone(option), existing: false }
  }

  async getMine(shareCode: string, participantTokenHash: string) {
    const draw = this.draws.get(shareCode)
    if (!draw) return []
    return draw.entries
      .filter((entry) => entry.participantTokenHash === participantTokenHash)
      .map((entry) => ({ entry: structuredClone(entry), option: structuredClone(draw.options.find((item) => item.id === entry.optionId)!) }))
  }

  async getManaged(manageTokenHash: string) {
    const draw = [...this.draws.values()].find((item) => item.manageTokenHash === manageTokenHash)
    return draw ? structuredClone(draw) : null
  }

  async close(manageTokenHash: string) {
    const draw = [...this.draws.values()].find((item) => item.manageTokenHash === manageTokenHash)
    if (!draw) return null
    draw.status = 'closed'
    return structuredClone(draw)
  }

  async ping() {}
}

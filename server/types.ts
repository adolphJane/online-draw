export type DrawStatus = 'open' | 'closed'
export type DrawMode = 'color' | 'event' | 'number' | 'date' | 'person' | 'group' | 'yesno' | 'custom'

export interface DrawOption {
  id: number
  label: string
  color: string
  assignedCount: number
}

export interface DrawEntry {
  id: number
  participantName: string
  participantTokenHash: string
  optionId: number
  createdAt: string
}

export interface DrawRecord {
  id: number
  shareCode: string
  manageTokenHash: string
  title: string
  mode: DrawMode
  allowDuplicateResults: boolean
  allowMultipleEntries: boolean
  maxEntriesPerParticipant: number
  participantLimit: number
  status: DrawStatus
  createdAt: string
  options: DrawOption[]
  entries: DrawEntry[]
}

export interface CreateDrawInput {
  title: string
  mode: DrawMode
  items: Array<{ label: string; color: string }>
  allowDuplicateResults: boolean
  allowMultipleEntries: boolean
  maxEntriesPerParticipant: number
  participantLimit: number
}

export interface DrawRepository {
  initialize(): Promise<void>
  create(input: CreateDrawInput, shareCode: string, manageTokenHash: string): Promise<DrawRecord>
  getPublic(shareCode: string): Promise<DrawRecord | null>
  claim(shareCode: string, participantName: string, participantTokenHash: string): Promise<{ draw: DrawRecord; entry: DrawEntry; option: DrawOption; existing: boolean }>
  getMine(shareCode: string, participantTokenHash: string): Promise<Array<{ entry: DrawEntry; option: DrawOption }>>
  getManaged(manageTokenHash: string): Promise<DrawRecord | null>
  close(manageTokenHash: string): Promise<DrawRecord | null>
  ping(): Promise<void>
}

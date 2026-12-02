export type DrawMode = 'color' | 'event' | 'number' | 'date' | 'person' | 'group' | 'yesno' | 'custom'

export interface DrawOption {
  id: number
  label: string
  color: string
  assignedCount: number
}

export interface PublicDraw {
  title: string
  mode: DrawMode
  status: 'open' | 'closed'
  allowDuplicateResults: boolean
  allowMultipleEntries: boolean
  maxEntriesPerParticipant: number
  participantLimit: number
  participantCount: number
  optionCount: number
  myResults: Array<{ participantName: string; option: DrawOption }>
  overallResults: null | Array<{ id: number; participantName: string; option: DrawOption; createdAt: string; isMine: boolean }>
}

export interface ManagedDraw {
  shareCode: string
  title: string
  mode: DrawMode
  status: 'open' | 'closed'
  allowDuplicateResults: boolean
  allowMultipleEntries: boolean
  maxEntriesPerParticipant: number
  participantLimit: number
  options: DrawOption[]
  entries: Array<{ id: number; participantName: string; option: DrawOption; createdAt: string }>
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}${url.replace(/^\//, '')}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || '请求失败，请稍后重试')
  return data as T
}

export const api = {
  createDraw: (payload: { title: string; mode: DrawMode; items: Array<{ label: string; color: string }>; allowDuplicateResults: boolean; allowMultipleEntries: boolean; maxEntriesPerParticipant: number; participantLimit: number }) =>
    request<{ shareCode: string; manageCode: string; title: string }>('/api/draws', { method: 'POST', body: JSON.stringify(payload) }),
  getDraw: (shareCode: string) => request<PublicDraw>(`/api/draws/${shareCode}`),
  claim: (shareCode: string, name: string) => request<{ participantName: string; option: DrawOption; existing: boolean; overallResults: NonNullable<PublicDraw['overallResults']> }>(`/api/draws/${shareCode}/entries`, { method: 'POST', body: JSON.stringify({ name }) }),
  getManaged: (manageCode: string) => request<ManagedDraw>(`/api/manage/${manageCode}`),
  closeDraw: (manageCode: string) => request<{ status: 'closed' }>(`/api/manage/${manageCode}/close`, { method: 'POST' }),
}

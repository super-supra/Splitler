import type { Expense, Group, Settlement } from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface GroupPayload {
  group: Group
  ver: string
}

export interface AdminGroup {
  id: string
  name: string
  createdAt: number
  /** every balance is zero and there is at least one expense */
  settled: boolean
  currency: string
  /** total of all expenses, in minor units */
  spent: number
  people: number
}

/** Random id for this browser, so the admin log can tell devices apart (names are self-chosen). */
function deviceId(): string | undefined {
  try {
    let d = localStorage.getItem('splitler-device')
    if (!d) {
      d = crypto.getRandomValues(new Uint8Array(9)).reduce((a, b) => a + b.toString(36).padStart(2, '0'), '')
      localStorage.setItem('splitler-device', d)
    }
    return d
  } catch { return undefined }
}
const who = (actor?: string) => ({ actor, device: deviceId() })

export type AuditAction =
  | 'group.create' | 'member.add'
  | 'expense.add' | 'expense.update' | 'expense.delete' | 'expense.restore'
  | 'settlement.add' | 'settlement.delete' | 'settlement.restore'

export interface AuditEntry {
  id: string
  at: number
  seq: number
  action: AuditAction
  actor?: string
  device?: string
  before?: unknown
  after?: unknown
  ref?: string
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'Request failed')
  return data as T
}

export type ExpenseInput = Omit<Expense, 'id'>
export type SettlementInput = Omit<Settlement, 'id'>

export interface VoiceDraft extends ExpenseInput { warnings: string[] }

export const api = {
  me: () => call<{ admin: boolean }>('GET', '/api/admin/me'),
  login: (password: string) => call<{ admin: boolean }>('POST', '/api/admin/login', { password }),
  logout: () => call<{ admin: boolean }>('POST', '/api/admin/logout'),
  adminGroups: () => call<{ groups: AdminGroup[] }>('GET', '/api/admin/groups'),
  createGroup: (name: string, currency: string, members: string[]) =>
    call<GroupPayload>('POST', '/api/groups', { name, currency, members }),
  deleteGroup: (id: string) => call<{ deleted: boolean }>('DELETE', `/api/groups/${id}`),
  audit: (id: string) => call<{ entries: AuditEntry[] }>('GET', `/api/groups/${id}/audit`),
  restore: (id: string, entryId: string) => call<GroupPayload>('POST', `/api/groups/${id}/audit/${entryId}/restore`),

  getGroup: (id: string, ver?: string) =>
    call<GroupPayload | { unchanged: true }>('GET', `/api/groups/${id}${ver ? `?v=${encodeURIComponent(ver)}` : ''}`),
  addMember: (id: string, name: string, actor?: string) =>
    call<GroupPayload>('POST', `/api/groups/${id}/members`, { name, ...who(actor) }),
  parseVoice: (id: string, transcript: string, me: string | null, today: string) =>
    call<{ draft: VoiceDraft }>('POST', `/api/groups/${id}/voice`, { transcript, me: me ?? undefined, today }),
  createExpense: (id: string, e: ExpenseInput, actor?: string) =>
    call<GroupPayload>('POST', `/api/groups/${id}/expenses`, { ...e, ...who(actor) }),
  updateExpense: (id: string, eid: string, e: ExpenseInput, actor?: string) =>
    call<GroupPayload>('PUT', `/api/groups/${id}/expenses/${eid}`, { ...e, ...who(actor) }),
  deleteExpense: (id: string, eid: string, actor?: string) =>
    call<GroupPayload>('DELETE', `/api/groups/${id}/expenses/${eid}`, { ...who(actor) }),
  createSettlement: (id: string, s: SettlementInput, actor?: string) =>
    call<GroupPayload>('POST', `/api/groups/${id}/settlements`, { ...s, ...who(actor) }),
  deleteSettlement: (id: string, sid: string, actor?: string) =>
    call<GroupPayload>('DELETE', `/api/groups/${id}/settlements/${sid}`, { ...who(actor) }),
}

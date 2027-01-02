// Only the HostUI credential boundary can supply this transport. No caller-chosen URLs.
export const askBase = '/v1/workspaces/demo/ask'
export const corners = ['bottom-right', 'bottom-left', 'top-right', 'top-left'] as const
export type Corner = typeof corners[number]
interface Reference { id: string; name: string }
export interface Source extends Reference { worklist: boolean }
export interface Settings { documents: string[]; addendum: string; servers: string[] }
export interface Agent extends Reference {
  type: 'reader' | 'openai' | 'graphrag'
  fields: (keyof Settings)[]
  defaultDocuments: string[]
  servers: Reference[]
  settings: Settings
}
export interface Catalog { scope: string; corner: Corner; documents: Source[]; agents: Agent[] }
export interface Citation extends Reference { documentId: string; quote?: string; locator?: string }
export interface Turn {
  revision: number; question: string; answer: string; citations: Citation[]
  documents: string[]; servers: string[]; created: number
}
export interface Summary { id: string; title: string; agent: string; revision: number; updated: number }
export interface Thread extends Summary { turns: Turn[]; before: number | null }
export interface HistoryPage { items: Summary[]; before: number | null }
export interface Question {
  question: string; selection: readonly string[]; attachments: string[]; agent: string
  thread?: string; revision?: number; options?: Partial<Settings>
}
type Preference = { corner: Corner } | { agent: string; options: Partial<Settings> }
type Request = (path: string, method?: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>

function valid(condition: unknown): asserts condition {
  if (!condition) throw Error('Invalid AskΩ response')
}
function strings(value: unknown) { return Array.isArray(value) && value.every(item => typeof item === 'string') }
function named(item: Reference) { return item && typeof item.id === 'string' && typeof item.name === 'string' }
function cursor(n: number | null) {
  valid(n === null || (Number.isSafeInteger(n) && n > 0))
  return n ? `?before=${n}` : ''
}
function threadId(id: string) {
  valid(typeof id === 'string' && /^[a-f0-9]{32}$/.test(id))
  return id
}
function catalog(data: unknown) {
  const c = data as Catalog
  valid(c && typeof c.scope === 'string' && /^[a-f0-9]{64}$/.test(c.scope) && corners.includes(c.corner))
  valid(Array.isArray(c.documents) && c.documents.every(d => named(d) && typeof d.worklist === 'boolean'))
  valid(Array.isArray(c.agents) && c.agents.length && c.agents.every(a => named(a) &&
    ['reader', 'graphrag', 'openai'].includes(a.type) && strings(a.fields) && strings(a.defaultDocuments) &&
    Array.isArray(a.servers) && a.servers.every(named) && a.settings && strings(a.settings.documents) &&
    strings(a.settings.servers) && typeof a.settings.addendum === 'string'))
  return c
}
function summary(s: Summary) {
  return s && threadId(s.id) && typeof s.title === 'string' && typeof s.agent === 'string' &&
    Number.isSafeInteger(s.revision) && s.revision > 0 && Number.isSafeInteger(s.updated)
}
function thread(data: unknown) {
  const t = data as Thread
  valid(summary(t) && Array.isArray(t.turns))
  cursor(t.before)
  valid(t.turns.every(m => m && Number.isSafeInteger(m.revision) && Number.isSafeInteger(m.created) &&
    typeof m.question === 'string' && typeof m.answer === 'string' && strings(m.documents) && strings(m.servers) &&
    Array.isArray(m.citations) && m.citations.every(c => named(c) && m.documents.includes(c.documentId) &&
      (c.locator === undefined || typeof c.locator === 'string') && (c.quote === undefined || typeof c.quote === 'string'))))
  return t
}

export type AskService = ReturnType<typeof askService>
export function askService(request: Request) {
  return {
    catalog: async (signal?: AbortSignal) => catalog(await request(askBase, 'GET', undefined, signal)),
    save: async (change: Preference) => catalog(await request(`${askBase}/preferences`, 'POST', change)),
    send: async (input: Question) => thread(await request(`${askBase}/turns`, 'POST', input)),
    async history(before: number | null = null) {
      const page = await request(`${askBase}/threads${cursor(before)}`) as HistoryPage
      valid(page && Array.isArray(page.items) && page.items.every(summary))
      cursor(page.before)
      return page
    },
    async open(id: string, before: number | null = null) {
      const result = thread(await request(`${askBase}/threads/${threadId(id)}${cursor(before)}`))
      valid(result.id === id)
      return result
    },
  }
}

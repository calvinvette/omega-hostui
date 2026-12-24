import type { RecordEntry } from '../workspace.ts'

export const fields = { title: 'Record', kind: 'Type', person: 'Participant', at: 'Timestamp (UTC)' }
export type Field = keyof typeof fields
export const kinds = ['Email', 'Text', 'Call', 'Appointment', 'Incident', 'Voicemail', 'Holiday']
export const pageSizes = [3, 5, 10, 25]
export interface Sort { field: Field; desc: boolean }
export interface View {
  name: string
  query: string
  kind: string
  columns: Field[]
  sorts: Sort[]
  size: number
  page: number
}
export interface SavedView {
  id: string
  version: number
  link?: string | null
  view: View
  references: string[]
}
export const initial: View = {
  name: '', query: '', kind: '', columns: ['title', 'kind', 'person', 'at'],
  sorts: [{ field: 'at', desc: false }], size: 5, page: 0,
}

function isField(field: unknown): field is Field {
  return typeof field === 'string' && Object.hasOwn(fields, field)
}

export function readView(value: unknown): SavedView {
  const item = value as Partial<SavedView> | null
  const view = item?.view
  if (!item || typeof item.id !== 'string' || !/^[a-f0-9]{32}$/.test(item.id) ||
      (item.link != null && (typeof item.link !== 'string' || !/^[a-f0-9]{32}$/.test(item.link))) ||
      typeof item.version !== 'number' || !Number.isSafeInteger(item.version) || item.version < 1 ||
      !Array.isArray(item.references) || !item.references.every(ref => typeof ref === 'string') ||
      !view || typeof view.name !== 'string' || !view.name.trim() || typeof view.query !== 'string' ||
      (view.kind !== '' && !kinds.includes(view.kind)) || !Array.isArray(view.sorts) || !Array.isArray(view.columns) ||
      !pageSizes.includes(view.size) || !Number.isSafeInteger(view.page) || view.page < 0) throw Error('Invalid saved view')
  const columns = Array.from(new Set(view.columns.filter(isField)))
  if (!columns.length) throw Error('No available columns')
  const sorts = view.sorts.filter(sort => isField(sort?.field) && typeof sort.desc === 'boolean')
  return { id: item.id, link: item.link, version: item.version, references: item.references, view: { ...view, columns, sorts } }
}

export function cycleSort(view: View, field: Field): View {
  const index = view.sorts.findIndex(item => item.field === field)
  const sorts = [...view.sorts]
  if (index < 0) sorts.push({ field, desc: false })
  else if (sorts[index].desc) sorts.splice(index, 1)
  else sorts[index] = { field, desc: true }
  return { ...view, sorts, page: 0 }
}

export function recordsForView(rows: RecordEntry[], view: View, references?: string[]) {
  const allowed = references && new Set(references)
  const term = view.query.trim().toLowerCase()
  const filtered = rows.filter(row => (!allowed || allowed.has(row.id)) && (!view.kind || row.kind === view.kind) &&
    `${row.id} ${row.title} ${row.person}`.toLowerCase().includes(term))
  filtered.sort((left, right) => {
    for (const sort of view.sorts) {
      const order = sort.field === 'at' ? Date.parse(left.at) - Date.parse(right.at) : left[sort.field].localeCompare(right[sort.field])
      if (order) return sort.desc ? -order : order
    }
    return left.id.localeCompare(right.id)
  })
  const lastPage = Math.max(0, Math.ceil(filtered.length / view.size) - 1)
  const page = Math.min(lastPage, view.page)
  return { page, lastPage, count: filtered.length, items: filtered.slice(page * view.size, (page + 1) * view.size) }
}

export function sharedId() {
  return /^#view=([a-f0-9]{32})$/.exec(window.location.hash)?.[1]
}

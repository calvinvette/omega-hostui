import { day, initialRange, movePlayhead, type Range } from '../workspace.ts'

export interface Selection {
  workspace: string
  origin: string
  revision: number
  selection: string[]
  range: Range
  at: number
}

type Patch = Partial<Pick<Selection, 'selection' | 'range' | 'at'>>

export class SelectionChannel {
  private value: Selection
  private readonly allowed: Set<string>
  private readonly listeners = new Set<() => void>()
  private notifying = false

  constructor(workspace: string, references: string[]) {
    this.allowed = new Set(references)
    this.value = { workspace, origin: 'host', revision: 0, selection: [], range: initialRange, at: initialRange.from }
  }

  snapshot = () => this.value

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  publish(workspace: string, origin: string, patch: Patch) {
    const previous = this.value
    if (workspace !== previous.workspace || this.notifying) return false
    const range = patch.range ?? previous.range
    if (!Number.isSafeInteger(range.from) || !Number.isSafeInteger(range.to) || range.to <= range.from ||
        range.to - range.from > 366 * day || range.from < Date.UTC(1900, 0) || range.to > Date.UTC(10000, 0)) return false
    const selection = patch.selection ? [...new Set(patch.selection)] : previous.selection
    if (selection.some(id => !this.allowed.has(id))) return false
    if (patch.at !== undefined && !Number.isFinite(patch.at)) return false
    const at = movePlayhead(previous.at, Math.trunc(patch.at ?? previous.at), range)
    const sameRefs = selection.length === previous.selection.length && selection.every((id, index) => previous.selection[index] === id)
    const sameRange = previous.range.from === range.from && previous.range.to === range.to
    if (sameRefs && sameRange && previous.at === at) return false
    this.value = {
      workspace, origin, revision: previous.revision + 1, at,
      selection: sameRefs ? previous.selection : selection,
      range: sameRange ? previous.range : { ...range },
    }
    this.notifying = true
    try { this.listeners.forEach(listener => listener()) }
    finally { this.notifying = false }
    return true
  }
}

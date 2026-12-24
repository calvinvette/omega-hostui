export interface LinkedState {
  readonly workspace: string
  readonly selection: readonly string[]
  readonly range: Readonly<{ from: number; to: number }>
  readonly at: number
}

export interface MountedView {
  update(state: LinkedState): void
  dispose(): void
}

export interface ComponentPackage {
  readonly id: string
  readonly digest: string
  readonly api: 1
  mount(element: HTMLElement, state: LinkedState): MountedView
}

// A complete, workspace-specific snapshot supplied by the trusted host.
export interface Catalog {
  workspace: string
  revision: number
  entries: readonly {
    id: string
    digest: string
    api: number
    approved: boolean
    authorized: boolean
    available: boolean
  }[]
}

// Only bundled implementations can be resolved. Discovery never supplies a URL or executable code.
export function resolveComponents(packages: readonly ComponentPackage[], catalog: Catalog) {
  const allowed = new Map<string, ComponentPackage>()
  for (const pkg of packages) {
    if (packages.some(other => other !== pkg && other.id === pkg.id)) continue
    const matches = catalog.entries.filter(entry => entry?.id === pkg.id)
    const entry = matches[0]
    if (matches.length === 1 && entry.api === pkg.api && entry.digest === pkg.digest &&
        entry.approved === true && entry.authorized === true && entry.available === true) {
      allowed.set(pkg.id, pkg)
    }
  }
  return allowed
}

// Each panel owns a separate slot. A faulty adapter cannot leave stale DOM behind.
export class ViewSlot {
  private current?: { pkg: ComponentPackage; view: MountedView }
  private revision = -1
  private allowed = new Map<string, ComponentPackage>()
  private readonly element: HTMLElement
  private readonly workspace: string
  private readonly packages: readonly ComponentPackage[]

  constructor(element: HTMLElement, workspace: string, packages: readonly ComponentPackage[]) {
    this.element = element
    this.workspace = workspace
    this.packages = packages
  }

  show(id: string, catalog: Catalog, state: LinkedState) {
    if (catalog.workspace !== this.workspace || state.workspace !== this.workspace ||
        !Array.isArray(catalog.entries) || !Number.isSafeInteger(catalog.revision) ||
        catalog.revision < 0 || catalog.revision < this.revision) {
      this.clear()
      return false
    }
    const approved = resolveComponents(this.packages, catalog)
    if (catalog.revision > this.revision) {
      this.allowed = approved
      this.revision = catalog.revision
    } else {
      // Conflicting copies of one revision can withdraw access, never restore it.
      for (const key of this.allowed.keys()) {
        if (!approved.has(key)) this.allowed.delete(key)
      }
    }
    const pkg = this.allowed.get(id)
    try {
      if (!pkg || this.current?.pkg !== pkg) this.clear()
      if (!pkg) return false
      const snapshot = Object.freeze({ ...state, selection: Object.freeze([...state.selection]),
        range: Object.freeze({ ...state.range }) })
      if (this.current) this.current.view.update(snapshot)
      else this.current = { pkg, view: pkg.mount(this.element, snapshot) }
      return true
    } catch {
      this.clear()
      return false
    }
  }

  clear() {
    const previous = this.current
    this.current = undefined
    try {
      previous?.view.dispose()
    } catch {
      // Keep the other panels usable even if an extension fails during cleanup.
    } finally {
      this.element.replaceChildren()
    }
  }
}

// Angular's createComponent can supply the ref via a factory bound to its EnvironmentInjector.
export function angularAdapter(create: (hostElement: HTMLElement) => {
  setInput(name: string, value: unknown): void
  changeDetectorRef: { detectChanges(): void }
  destroy(): void
}): ComponentPackage['mount'] {
  return (host, initial) => {
    const ref = create(host)
    const update = (state: LinkedState) => {
      ref.setInput('linkedState', state)
      ref.changeDetectorRef.detectChanges()
    }
    try {
      update(initial)
      return { update, dispose: () => ref.destroy() }
    } catch (error) {
      ref.destroy()
      throw error
    }
  }
}

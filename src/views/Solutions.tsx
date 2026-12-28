import { useEffect, useRef, useState } from 'react'
import { ViewSlot, type Catalog, type ComponentPackage, type LinkedState } from '@omega/hostui-components'
import { AngularPanel } from '../adapters/AngularPanel'
import { StackSolution } from '../registry/StackSolution'
import { dateTime } from '../workspace'

const sample: ComponentPackage = {
  id: 'omega-view-sample',
  digest: 'bundled-demo-v1',
  api: 1,
  mount(element, initial) {
    const label = document.createElement('p')
    label.className = 'empty'
    element.append(label)
    function update(state: LinkedState) {
      label.textContent = `${state.selection.length} selected · ${dateTime(state.at)} UTC`
    }
    update(initial)
    return { update, dispose: () => label.remove() }
  },
}
const packages = [sample]
const workspace = 'demo'

export function Solutions({ state }: { state: LinkedState }) {
  const host = useRef<HTMLDivElement>(null)
  const slot = useRef<ViewSlot | null>(null)
  const [catalog, setCatalog] = useState<Catalog>({
    workspace, revision: 0,
    entries: [{ id: sample.id, digest: sample.digest, api: 1, approved: true, authorized: true, available: false }],
  })
  const available = catalog.entries[0].available
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (!host.current) return
    const currentSlot = new ViewSlot(host.current, workspace, packages)
    slot.current = currentSlot
    return () => { currentSlot.clear(); slot.current = null }
  }, [])

  useEffect(() => { setMounted(slot.current?.show(sample.id, catalog, state) ?? false) }, [catalog, state])

  return <><StackSolution state={state} /><section className="card"><div className="card-head"><h2>Bundled sample solution</h2><button onClick={() => setCatalog(current => ({ ...current, revision: current.revision + 1, entries: [{ ...current.entries[0], available: !current.entries[0].available }] }))}>{available ? 'Unload sample' : 'Load sample'}</button></div><div ref={host} />{!mounted && <p className="empty" role="status">Sample solution is unloaded.</p>}</section><AngularPanel state={state} /></>
}

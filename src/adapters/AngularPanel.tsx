import { useEffect, useState } from 'react'
import { ComponentPanel } from '@omega/hostui-components/Panel'
import type { ComponentPackage, LinkedState } from '@omega/hostui-components'

export function AngularPanel({ state }: { state: LinkedState }) {
  const [active, setActive] = useState(false)
  const [packages, setPackages] = useState<ComponentPackage[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!active) return
    let cancelled = false
    let dispose: (() => void) | undefined
    import('./angular').then(module => module.angularSample()).then(sample => {
      if (cancelled) return sample.dispose()
      dispose = sample.dispose
      setPackages(sample.packages)
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; dispose?.() }
  }, [active])
  return <section className="card">
    <div className="card-head"><h2>Angular selection summary</h2>
      <button onClick={() => { setPackages([]); setFailed(false); setActive(!active) }}>{active ? 'Unload Angular' : 'Load Angular'}</button>
    </div>
    {active && <div className="toolbar">{packages.length ? <ComponentPanel id="angular-summary" state={state} packages={packages} catalog={{
      workspace: state.workspace, revision: 1,
      entries: [{ id: 'angular-summary', digest: 'bundled-angular-v1', api: 1, approved: true, authorized: true, available: true }],
    }} /> : failed ? 'Angular unavailable' : 'Loading Angular…'}</div>}
  </section>
}

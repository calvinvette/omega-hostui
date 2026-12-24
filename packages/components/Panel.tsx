import { Component, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ViewSlot, type Catalog, type ComponentPackage, type LinkedState } from './lifecycle'

export class PanelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="card notice" role="alert">This view is unavailable. <button onClick={() => this.setState({ failed: false })}>Retry</button></section>
  }
}

interface PanelProps {
  id: string
  packages: readonly ComponentPackage[]
  catalog: Catalog
  state: LinkedState
}

export function ComponentPanel({ id, packages, catalog, state }: PanelProps) {
  const host = useRef<HTMLDivElement>(null)
  const slot = useRef<ViewSlot | null>(null)
  const [available, setAvailable] = useState(true)
  useLayoutEffect(() => {
    const panel = new ViewSlot(host.current!, state.workspace, packages)
    slot.current = panel
    return () => { panel.clear(); slot.current = null }
  }, [state.workspace, packages])
  useLayoutEffect(() => {
    setAvailable(slot.current!.show(id, catalog, state))
  }, [id, packages, catalog, state])
  return <><div ref={host} />{!available && <span role="status">Component unavailable</span>}</>
}

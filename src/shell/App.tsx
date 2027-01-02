import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { hasPeer, type Launch } from '../registry/peers'
import { Scale } from 'lucide-react'
import { SelectionChannel } from '../context/selection'
import { Activity, Boxes, CalendarDays, ChevronDown, CircleHelp, Columns2, FileSpreadsheet, GitFork, LayoutList, MapPin, Menu, MessageSquare, Orbit, PanelTop, Puzzle, Rows3, X } from 'lucide-react'
import { Calendar, Timeline, Transport } from '../views/TimeViews'
import { Pipeline } from '../views/Pipeline'
import { Solutions } from '../views/Solutions'
import { SessionProvider, useSession } from '../registry/Session'
import { Account } from '../registry/Account'
import { StackSolution } from '../registry/StackSolution'
import { sharedId } from '../worklist/ViewState'
import { Worklist, type View } from '../views/Worklist'
import { Presentation, Spreadsheet } from '../views/Content'
import { records, toggleReference, type Range } from '../workspace'

import { ComponentPanel, PanelBoundary } from '@omega/hostui-components/Panel'
import type { Catalog, ComponentPackage, LinkedState } from '@omega/hostui-components'

const demoCatalog: Catalog = {
  workspace: 'demo', revision: 1,
  entries: [{ id: 'selection', digest: 'demo-v1', api: 1, approved: true, authorized: true, available: true }],
}
const components: ComponentPackage[] = [{
  id: 'selection', digest: 'demo-v1', api: 1,
  mount(element, initial) {
    const update = (state: LinkedState) => {
      element.textContent = `${state.selection.length} selected`
    }
    update(initial)
    return { update, dispose: () => element.replaceChildren() }
  },
}]

const ReferencePanel = lazy(() => import('../adapters/ReferencePanel').then(module => ({ default: module.ReferencePanel })))
const Graph = lazy(() => import('../views/Spatial').then(module => ({ default: module.Graph })))
const Locations = lazy(() => import('../views/Spatial').then(module => ({ default: module.Locations })))
const Floorplan = lazy(() => import('../views/Spatial').then(module => ({ default: module.Floorplan })))

const allViews = [
  { id: 'pipeline', name: 'Pipeline monitor', icon: Activity, group: 'Operations', description: 'Review search coverage, document progress and processing errors.' },
  { id: 'solutions', name: 'Solutions', icon: Puzzle, group: 'Operations', description: 'Connect to the registry and manage workspace components.' },
  { id: 'stack', name: 'Omega Stack', icon: Boxes, group: 'Operations', description: 'Check pipeline availability through the registered Stack solution.' },
  { id: 'court', name: 'Court Research', icon: Scale, group: 'Analysis', description: 'Find cases for a verified participant and time range.' },
  { id: 'messages', name: 'Message Analysis', icon: MessageSquare, group: 'Analysis', description: 'Review messages by participant and time range.' },
  { id: 'worklist', name: 'Worklist', icon: Rows3, group: 'Analysis', description: 'Filter, sort and save views of workspace records.' },
  { id: 'graph', name: 'Graph', icon: GitFork, group: 'Analysis', description: 'Select participants and open their related records.' },
  { id: 'calendar', name: 'Calendar', icon: CalendarDays, group: 'Analysis', description: 'Review workspace records by month and date.' },
  { id: 'timeline', name: 'Timeline', icon: LayoutList, group: 'Analysis', description: 'Explore events in chronological order.' },
  { id: 'replay', name: 'Message replay', icon: MessageSquare, group: 'Analysis', description: 'Step through communications with linked playback.' },
  { id: 'map', name: 'Map', icon: MapPin, group: 'Analysis', description: 'Inspect recorded and estimated locations alongside communications.' },
  { id: 'floorplan', name: 'Floorplan', icon: Boxes, group: 'Analysis', description: 'Review movements across linked 2D and 3D views.' },
  { id: 'spreadsheet', name: 'Spreadsheet', icon: FileSpreadsheet, group: 'Documents', description: 'Open, edit and export a local XLSX workbook.' },
  { id: 'presentation', name: 'Presentation', icon: PanelTop, group: 'Documents', description: 'View a published Google Slides presentation.' },
] as const

type ViewId = typeof allViews[number]['id']
type Theme = 'system' | 'light' | 'dark'
const timed: ViewId[] = ['calendar', 'timeline', 'replay', 'map', 'floorplan']

function initialTheme(): Theme {
  try {
    const value = localStorage.getItem('omega-theme')
    if (value === 'light' || value === 'dark') return value
  } catch { /* Sandboxed clients can still use the system theme. */ }
  return 'system'
}

export function App() {
  return <SessionProvider><Workspace /></SessionProvider>
}

function Workspace() {
  const { epoch } = useSession()
  return <Studio key={epoch} />
}

function Navigation({ navigation, view, menu, close, navigate }: {
  navigation: readonly (typeof allViews[number])[]
  view: ViewId
  menu: boolean
  close: () => void
  navigate: (id: ViewId) => void
}) {
  const drawer = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = drawer.current
    if (!dialog) return
    dialog.showModal()
    const compact = window.matchMedia('(max-width: 680px)')
    const resize = () => { if (!compact.matches) dialog.close() }
    compact.addEventListener('change', resize)
    return () => compact.removeEventListener('change', resize)
  }, [menu])

  const contents = <>
    <div className="brand">
      <span className="brand-icon"><Orbit size={21} /></span><span>Omega <small>PLATFORM</small></span>
      {menu && <button className="icon-button mobile-only" aria-label="Close menu" onClick={() => drawer.current?.close()}><X size={19} /></button>}
    </div>
    <div className="workspace">
      <span className="workspace-avatar">D</span><span><strong>Demo workspace</strong><small>Fictional records</small></span>
    </div>
    <nav>{(['Operations', 'Analysis', 'Documents'] as const).map(group =>
      <div className="nav-group" key={group}>
        <p>{group}</p>
        {navigation.filter(item => item.group === group).map(item =>
          <button key={item.id} aria-current={view === item.id ? 'page' : undefined} onClick={() => {
            drawer.current?.close()
            navigate(item.id)
          }}><item.icon size={17} />{item.name}</button>)}
      </div>)}
    </nav>
  </>
  if (!menu) return <aside className="sidebar" aria-label="Workspace navigation">{contents}</aside>
  return <dialog ref={drawer} className="sidebar shown" aria-label="Workspace navigation" onClose={close}
    onClick={event => {
      const dialog = event.currentTarget
      if (event.target === dialog && event.clientX > dialog.getBoundingClientRect().right) dialog.close()
    }}>{contents}</dialog>
}

const AskOmega = lazy(() => import('../ask/AskOmega'))

function Studio() {
  const { connection, epoch, account } = useSession()
  const peers = connection?.snapshot.peers
  const navigation = allViews.filter(({ id }) => {
    if (id === 'stack') return connection?.available
    if (id === 'court' || id === 'messages') return hasPeer(peers, id)
    return true
  })
  const [launch, setLaunch] = useState<Launch>()
  const [shared, setShared] = useState(sharedId)
  const [requested, setView] = useState<ViewId>(() => {
    if (sharedId()) return connection ? 'worklist' : 'solutions'
    return epoch ? 'solutions' : 'pipeline'
  })
  useEffect(() => {
    function followLink() {
      const key = sharedId()
      setShared(key)
      if (key) setView(connection ? 'worklist' : 'solutions')
    }
    window.addEventListener('hashchange', followLink)
    return () => window.removeEventListener('hashchange', followLink)
  }, [connection])
  const [comparison, setSecond] = useState<ViewId | ''>('')
  const view = navigation.some(item => item.id === requested) ? requested : 'solutions'
  const second = comparison !== view && navigation.some(item => item.id === comparison) ? comparison : ''
  const openPeer = useCallback((intent: Launch) => {
    setLaunch(intent)
    setSecond('')
    setView(intent.target)
  }, [])
  useEffect(() => {
    if (launch && (launch.revision !== peers?.revision || launch.target !== view)) setLaunch(undefined)
  }, [launch, peers, view])
  useEffect(() => {
    if (requested !== view) setView(view)
    if (comparison !== second) setSecond(second)
  }, [requested, view, comparison, second])
  const [savedViews, setSavedViews] = useState<View[]>([])
  const [selectionOnly, setSelectionOnly] = useState(false)
  const [linked, setLinked] = useState(true)
  const [theme, setTheme] = useState(initialTheme)
  const [menu, setMenu] = useState(false)
  const main = useRef<HTMLElement>(null)
  const compare = useRef<HTMLSelectElement>(null)
  const [help, setHelp] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('omega-theme', theme) } catch { /* Theme remains in memory. */ }
  }, [theme])

  const scope = connection?.snapshot.demoRecordIds
  const workspaceRows = useMemo(() => scope ? records.filter(row => scope.includes(row.id)) : records, [scope])
  const primary = useMemo(() => new SelectionChannel('demo', workspaceRows.map(row => row.id)), [workspaceRows])
  const independent = useMemo(() => new SelectionChannel('demo', []), [])
  const { range, at, selection: selected } = useSyncExternalStore(primary.subscribe, primary.snapshot)
  const secondary = useSyncExternalStore(independent.subscribe, independent.snapshot)
  function setSelected(selection: string[]) {
    primary.publish('demo', view, { selection })
    if (!selection.length) setSelectionOnly(false)
  }
  const rows = useMemo(() => selectionOnly && selected.length ? workspaceRows.filter(row => selected.includes(row.id)) : workspaceRows, [workspaceRows, selected, selectionOnly])
  const current = navigation.find(item => item.id === view)!
  const showTransport = timed.includes(view) || (second && timed.includes(second) && linked)
  function openRelated(next: 'worklist' | 'calendar' | 'timeline') {
    setSelectionOnly(true)
    if (view === 'graph') setSecond(next)
    else setView(next)
  }

  function timeProps(detached: boolean, origin: string = view) {
    const channel = detached ? independent : primary
    return {
      rows,
      range: detached ? secondary.range : range,
      at: detached ? secondary.at : at,
      seek: (value: number) => channel.publish('demo', origin, { at: value }),
      setRange: (next: Range, playhead?: number) => channel.publish('demo', origin, { range: next, at: playhead }),
    }
  }

  function render(id: ViewId, independent = false) {
    const time = timeProps(independent, id)
    switch (id) {
      case 'pipeline': return <Pipeline />
      case 'stack': return <StackSolution state={{ workspace: 'stack', selection: [], range: time.range, at: time.at }} />
      case 'solutions': return <Solutions state={{ workspace: 'demo', selection: selected, range: time.range, at: time.at }} />
      case 'court':
      case 'messages': return connection && peers && <ReferencePanel peer={id} catalog={peers} api={connection.client.peers}
        open={openPeer} launch={launch?.target === id && launch.revision === peers.revision ? launch : undefined} />
      case 'worklist': return <Worklist key={shared} rows={rows} selected={selected} saved={savedViews} setSaved={setSavedViews} toggle={id => setSelected(toggleReference(selected, id))} />
      case 'graph': return <Graph rows={workspaceRows} selected={selected} select={setSelected} open={openRelated} />
      case 'calendar': return <Calendar {...time} />
      case 'timeline': return <Timeline {...time} />
      case 'replay': return <Timeline {...time} replay />
      case 'map': return <Locations {...time} />
      case 'floorplan': return <Floorplan {...time} />
      case 'spreadsheet': return <Spreadsheet />
      case 'presentation': return <Presentation />
    }
  }

  return <div className="shell">
    <a className="skip" href="#main" onClick={event => {
      event.preventDefault()
      main.current?.focus()
    }}>Skip to content</a>
    <Navigation navigation={navigation} view={view} menu={menu} close={() => setMenu(false)} navigate={id => {
      setView(id)
      if (second === id) setSecond('')
      if (menu) main.current?.focus()
    }} />
    <div className="studio">
      <header className="topbar"><div className="breadcrumbs"><button className="icon-button mobile-only" aria-label="Open menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={20} /></button><span>Workspace</span><ChevronDown size={13} /><strong>{current.group}</strong></div><div className="controls"><Account account={account} snapshot={connection?.snapshot} /><label className="theme"><select aria-label="Theme" value={theme} onChange={event => setTheme(event.target.value as Theme)}><option value="system">System theme</option><option value="light">Light theme</option><option value="dark">Dark theme</option></select></label><button className="icon-button" aria-label="Workspace help" aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp size={19} /></button></div></header>
      <main ref={main} className="main" id="main" tabIndex={-1}>
        <div className="page-heading"><div><h1>{current.name}</h1><p>{current.description}</p></div><label className="compare"><Columns2 size={17} /><span className="sr-only">Compare with</span><select ref={compare} value={second} onChange={event => setSecond(event.target.value as ViewId | '')}><option value="">Compare with…</option>{navigation.filter(item => item.id !== view && !(item.id === 'stack' && view === 'solutions') && !(item.id === 'solutions' && view === 'stack')).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label></div>
        {shared && !connection && <p className="card notice">Connect to verify access to the shared worklist.</p>}
        {help && <p className="card notice" role="status">Use Compare with to open a second view. Timed views share playback and dates while Link time ranges is enabled.</p>}
        {(second || selected.length > 0) && <div className="linked-toolbar">{second && <label><input type="checkbox" checked={linked} onChange={event => { if (!event.target.checked) independent.publish('demo', 'unlink', { range, at }); setLinked(event.target.checked) }} /> Link time ranges</label>}{selected.length > 0 && <><ComponentPanel id="selection" packages={components} catalog={demoCatalog} state={{ workspace: 'demo', selection: selected, range, at }} /><label><input type="checkbox" checked={selectionOnly} onChange={event => setSelectionOnly(event.target.checked)} /> Selection only</label><button onClick={() => { setSelected([]); setSelectionOnly(false) }}>Clear selection</button></>}</div>}
        {showTransport && <Transport {...timeProps(false, 'playback')} />}
        <div className={`panels ${second ? 'split' : ''}`}><Suspense fallback={<p role="status">Loading view…</p>}><div className="panel" key={view}><PanelBoundary>{render(view)}</PanelBoundary></div></Suspense>
          {second && <section className="panel secondary" key={second} aria-label="Comparison view"><div className="compare-heading"><h2>{navigation.find(item => item.id === second)?.name}</h2><button className="icon-button" aria-label="Close comparison" onClick={() => { setSecond(''); compare.current?.focus() }}><X size={19} /></button></div>{!linked && timed.includes(second) && <Transport {...timeProps(true, 'comparison playback')} comparison />}<Suspense fallback={<p role="status">Loading comparison…</p>}><PanelBoundary>{render(second, !linked)}</PanelBoundary></Suspense></section>}
        </div>
      </main>
    </div>
    {connection?.snapshot.permissions.includes('ask.use') && <Suspense fallback={null}>
      <PanelBoundary><AskOmega key={epoch} service={connection.client.ask} selected={selected} select={setSelected} /></PanelBoundary>
    </Suspense>}
  </div>
}

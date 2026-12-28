import { useMemo, useState } from 'react'
import { Download, MapPin, Undo2 } from 'lucide-react'
import { Scene, type Coordinate, type Wall } from '@omega/hostui-components/Scene'
import { dateTime, inRange, type Range, type RecordEntry } from '../workspace'
import './floorplan.css'

const walls: Wall[] = [
  [[0, 0], [10, 0]], [[10, 0], [10, 8]], [[10, 8], [0, 8]], [[0, 8], [0, 0]],
  [[5, 0], [5, 2.5]], [[5, 3.5], [5, 6]], [[5, 7], [5, 8]],
  [[0, 4], [2, 4]], [[3, 4], [7, 4]], [[8, 4], [10, 4]],
]
interface Mark {
  id: string
  title: string
  at: string
  floor: Coordinate
  inferred: boolean
}
type Change = { wall: Wall } | { mark: Mark }

function downloadPlan(plan: Wall[], events: Mark[]) {
  const data = { units: 'grid', origin: 'top-left', width: 10, height: 8, walls: plan, events }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'floorplan.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Floorplan({ rows, range, at, seek }: { rows: RecordEntry[]; range: Range; at: number; seek: (value: number) => void }) {
  const [mode, setMode] = useState<'plan' | 'isometric' | 'shaded'>('plan')
  const [tool, setTool] = useState<'inspect' | 'wall' | 'mark'>('inspect')
  const [changes, setChanges] = useState<Change[]>([])
  const [start, setStart] = useState<Coordinate>()
  const [cursor, setCursor] = useState<Coordinate>([5, 4])
  const plan = useMemo(() => [...walls, ...changes.flatMap(change => 'wall' in change ? [change.wall] : [])], [changes])
  const events = useMemo(() => {
    const recorded = inRange(rows, range).flatMap(row => row.floor
      ? [{ id: row.id, title: row.title, at: row.at, floor: row.floor, inferred: false }] : [])
    const inferred = changes.flatMap(change => 'mark' in change ? [change.mark] : [])
      .filter(mark => Date.parse(mark.at) >= range.from && Date.parse(mark.at) < range.to)
    return [...recorded, ...inferred].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  }, [rows, range, changes])
  const active = events.findLast(row => Date.parse(row.at) <= at)?.id
  const points = useMemo(() => events.map(row => ({ id: row.id, label: row.title, x: row.floor[0] - 5,
    z: row.floor[1] - 4, active: row.id === active, inferred: row.inferred })), [events, active])
  function pick(id: string) {
    const row = events.find(item => item.id === id)
    if (row) seek(Date.parse(row.at))
  }
  function place(position: Coordinate) {
    setCursor(position)
    if (tool === 'wall') {
      if (!start) return setStart(position)
      if (position[0] === start[0] && position[1] === start[1]) return
      setChanges(previous => [...previous, { wall: [start, position] }])
      setStart(undefined)
    } else if (tool === 'mark') {
      const mark: Mark = { id: `mark-${changes.length}`, title: `Inferred position ${changes.length + 1}`,
        floor: position, inferred: true, at: new Date(at).toISOString() }
      setChanges(previous => [...previous, { mark }])
    }
  }
  return <section className="card">
    <div className="card-head"><h2>Floorplan and reconstruction</h2>
      <select aria-label="Floorplan perspective" value={mode} onChange={event => { setMode(event.target.value as typeof mode); setStart(undefined) }}>
        <option value="plan">2D plan</option><option value="isometric">Isometric</option><option value="shaded">Shaded 3D</option>
      </select>
    </div>
    <div className="toolbar">
      {mode === 'plan' && <select aria-label="Floorplan tool" value={tool} onChange={event => { setTool(event.target.value as typeof tool); setStart(undefined) }}>
        <option value="inspect">Inspect positions</option><option value="wall">Draw wall</option><option value="mark">Mark at playhead</option>
      </select>}
      <button disabled={!start && !changes.length} onClick={() => start ? setStart(undefined) : setChanges(previous => previous.slice(0, -1))}><Undo2 size={16} />Undo</button>
      <button onClick={() => downloadPlan(plan, events)}><Download size={16} />Export coordinates</button>
    </div>
    {mode === 'plan' ? <>
      {tool !== 'inspect' && <div className="toolbar">
        <span role="status">{tool === 'mark' ? `Inferred · ${dateTime(at)} UTC` : start ? 'Choose wall end' : 'Choose wall start'}</span>
        {(['X', 'Y'] as const).map((label, axis) => <label key={label}>{label} <input type="number" min={0} max={axis ? 8 : 10} step={0.25} value={cursor[axis]}
          onChange={event => {
            if (!event.target.validity.valid || !Number.isFinite(event.target.valueAsNumber)) return
            const next: Coordinate = [...cursor]
            next[axis] = event.target.valueAsNumber
            setCursor(next)
          }} /></label>)}
        <button onClick={() => place(cursor)}>Place point</button>
      </div>}
      <div className="plan-surface">
        <span>Intake</span><span>Records room</span><span>Review room</span><span>Archive</span>
        <svg viewBox="0 0 10 8" preserveAspectRatio="none" aria-hidden="true">
          {plan.map(([[x, y], [x2, y2]], index) => <line key={index} x1={x} y1={y} x2={x2} y2={y2} />)}
          {start && <circle cx={start[0]} cy={start[1]} r={0.13} />}
        </svg>
        {events.map(row => <button className="pin" key={row.id} aria-label={row.title} aria-pressed={active === row.id}
          style={{ left: `${row.floor[0] * 10}%`, top: `${row.floor[1] * 12.5}%` }} onClick={() => pick(row.id)}>
          <MapPin size={19} />{row.inferred && 'Inferred'}
        </button>)}
        {tool !== 'inspect' && <button className="drawing-layer" aria-label="Place on plan" onClick={event => {
          if (!event.detail) return place(cursor)
          const box = event.currentTarget.getBoundingClientRect()
          place([Math.round((event.clientX - box.left) / box.width * 40) / 4,
            Math.round((event.clientY - box.top) / box.height * 32) / 4])
        }} />}
      </div>
    </> : <Scene mode={mode} points={points} pick={pick} walls={plan} />}
    <ul className="spatial-list">{events.map(row => <li key={row.id}>
      <button className="text-button" aria-pressed={active === row.id} onClick={() => pick(row.id)}>{row.title}</button>
      <span>{dateTime(row.at)} UTC · {row.inferred ? 'Inferred' : 'Recorded'} · {row.floor.join(', ')}</span>
    </li>)}</ul>
  </section>
}

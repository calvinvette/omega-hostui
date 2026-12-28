import { useMemo, useState } from 'react'
import { Box } from 'lucide-react'
import { CoordinatePlot } from '@omega/hostui-components/CoordinatePlot'
import { estimate, motionSegments } from '@omega/hostui-components/motion'
import { Capacitor } from '@capacitor/core'
import { useLocations } from './useLocations'
import { GoogleMap } from '@omega/hostui-components/GoogleMap'
import { Scene } from '@omega/hostui-components/Scene'
import { dateTime, type Range, type RecordEntry } from '../workspace'

export { Floorplan } from './Floorplan'

interface GraphProps {
  rows: RecordEntry[]
  selected: string[]
  select: (ids: string[]) => void
  open: (view: 'worklist' | 'calendar' | 'timeline') => void
}

export function Graph({ rows, selected, select, open }: GraphProps) {
  const people = useMemo(() => {
    const groups = new Map<string, RecordEntry[]>()
    for (const row of rows) {
      const entries = groups.get(row.participantRef) ?? []
      entries.push(row)
      groups.set(row.participantRef, entries)
    }
    return groups
  }, [rows])
  const points = useMemo(() => Array.from(people, ([id, entries], index) => {
    const angle = 2 * Math.PI * index / people.size
    return { id, label: entries[0].person, x: 3 * Math.cos(angle), z: 3 * Math.sin(angle),
      active: entries.every(row => selected.includes(row.id)) }
  }), [people, selected])
  const edges = useMemo(() => {
    const links: [string, string][] = []
    for (const row of rows) {
      if (row.relatedParticipantRef && people.has(row.relatedParticipantRef)) links.push([row.participantRef, row.relatedParticipantRef])
    }
    return links
  }, [people, rows])
  function pick(id: string) {
    const ids = people.get(id)?.map(row => row.id) ?? []
    select(ids.every(item => selected.includes(item)) ? selected.filter(item => !ids.includes(item)) : Array.from(new Set([...selected, ...ids])))
  }
  return <section className="card">
    <div className="card-head"><h2>Participant network</h2><Box size={18} /></div>
    <Scene points={points} edges={edges} mode="graph" pick={pick} />
    <div className="toolbar">{points.map(point => <button key={point.id} aria-pressed={point.active} onClick={() => pick(point.id)}>{point.label}</button>)}</div>
    <div className="toolbar saved"><span>Open selection in</span>
      {(['worklist', 'calendar', 'timeline'] as const).map(view => <button key={view} disabled={!selected.length} onClick={() => open(view)}>{view[0].toUpperCase() + view.slice(1)}</button>)}
    </div>
  </section>
}

export function Locations({ rows, range, at, seek }: { rows: RecordEntry[]; range: Range; at: number; seek: (value: number) => void }) {
  const { located, source } = useLocations(rows, range)
  const [google, setGoogle] = useState(false)
  const active = located.findLast(row => Date.parse(row.at) <= at)
  const key = import.meta.env.VITE_GOOGLE_MAPS_KEY
  const mapId = import.meta.env.VITE_GOOGLE_MAPS_ID
  const available = key && mapId && !Capacitor.isNativePlatform()
  const segments = useMemo(() => motionSegments(located), [located])
  const moving = segments.filter(segment => estimate(segment, at))
  return <section className="card">
    <div className="card-head"><h2>Location observations</h2><span className="muted" role="status">{source}</span>
      {available && <button onClick={() => setGoogle(!google)}>{google ? 'Coordinate plot' : 'Google Maps'}</button>}
    </div>
    {available && google ? <GoogleMap apiKey={key} mapId={mapId} observations={located} at={at} seek={seek} /> :
      located.length > 0 && <CoordinatePlot observations={located} at={at} seek={seek} />}
    {segments.length > 0 && <div className="detail muted">Dashed paths show inferred movement. Gaps over an hour stay open.</div>}
    {moving.map(segment => <p className="toolbar" role="status" key={segment.to.id}>
      Inferred position · {segment.from.participantRef} · Between {segment.from.title} and {segment.to.title}
    </p>)}
    {!active && located.length > 0 && <p className="toolbar" role="status">No location recorded yet in this range.</p>}
    {active && <div className="toolbar" role="status">Last location · {active.title} · {dateTime(active.at)} UTC</div>}
    <ul className="spatial-list">{located.map((row, index) => <li key={row.id}>
      <button className="text-button" aria-pressed={active?.id === row.id} onClick={() => seek(Date.parse(row.at))}>{row.title}</button>
      <span>{index + 1} · {row.person} · {dateTime(row.at)} UTC · {row.location.lat}, {row.location.lng} · {row.location.evidence}
        {row.location.radiusMeters && ` within ${row.location.radiusMeters} m`}</span>
    </li>)}</ul>
    {!located.length && <p className="empty">No locations in the selected time range.</p>}
  </section>
}

import { useMemo, useState } from 'react'
import { dateTime, day, inRange, isoDay, type RecordEntry } from '../workspace'
import type { TimeProps } from '../time/Transport'
import '../time/time.css'
export { Transport } from '../time/Transport'
export type { TimeProps } from '../time/Transport'

export function Calendar({ rows, range, at, seek, setRange }: TimeProps) {
  const [months, setMonths] = useState(1)
  const origin = new Date(range.from)
  const month = origin.getUTCMonth()
  const year = origin.getUTCFullYear()
  const monthRange = (start: number, count: number, selectedYear = year) => setRange({
    from: Date.UTC(selectedYear, start, 1), to: Date.UTC(selectedYear, start + count, 1),
  })
  const byDate = useMemo(() => {
    const groups = new Map<number, number[]>()
    for (const row of rows) {
      const time = Date.parse(row.at)
      const key = Math.floor(time / day) * day
      const entries = groups.get(key) ?? []
      entries.push(time)
      groups.set(key, entries)
    }
    return groups
  }, [rows])
  return <section className="card"><div className="card-head"><h2>Calendar</h2><div className="controls">
    <select aria-label="Calendar month" value={month} onChange={event => monthRange(Number(event.target.value), months)}>
      {Array.from({ length: 12 }, (_, index) => <option key={index} value={index}>
        {new Date(Date.UTC(year, index, 1)).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' })}
      </option>)}
    </select>
    <input type="number" aria-label="Calendar year" min="1900" max="9998" key={year} defaultValue={year}
      onBlur={event => { event.target.value = String(year) }}
      onChange={event => { if (event.target.validity.valid && event.target.value) monthRange(month, months, event.target.valueAsNumber) }} />
    <select aria-label="Calendar span" value={months} onChange={event => {
      const count = Number(event.target.value)
      setMonths(count)
      monthRange(month, count)
    }}><option value="1">1 month</option><option value="3">3 months</option><option value="12">12 months</option></select>
  </div></div><div className={`months ${months > 1 ? 'compact' : ''}`}>
    {Array.from({ length: months }, (_, index) => {
      const start = Date.UTC(year, month + index, 1)
      const end = Date.UTC(year, month + index + 1, 1)
      const offset = (new Date(start).getUTCDay() + 6) % 7
      const monthLabel = new Date(start).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      return <article className="month" key={start}><h3>{monthLabel}</h3>
        <div className="calendar-grid">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(name => <strong key={name}>{name}</strong>)}
          {Array.from({ length: offset }, (_, gap) => <span key={`gap-${gap}`} />)}
          {Array.from({ length: (end - start) / day }, (_, date) => {
            const from = start + date * day
            const matches = byDate.get(from) ?? []
            const current = at >= from && at < from + day
            return <button key={from} className={current ? 'current-day' : ''} aria-pressed={current}
              title={isoDay(from)} aria-label={`${monthLabel}, day ${date + 1}, ${matches.length} ${matches.length === 1 ? 'record' : 'records'}`}
              onClick={() => {
                const target = matches.length ? Math.min(...matches) : from
                if (from < range.from || from >= range.to) {
                  setRange({ from: Date.UTC(year, month, 1), to: Date.UTC(year, month + months, 1) }, target)
                } else seek(target)
              }}>{date + 1} {matches.length > 0 && <small>{matches.length}</small>}</button>
          })}
        </div>
      </article>
    })}
  </div></section>
}

function summarizePeriods(events: RecordEntry[], scale: string) {
  const prefix = scale === 'hour' ? 13 : scale === 'month' ? 7 : 10
  const groups = new Map<string, RecordEntry[]>()
  for (const row of events) {
    const key = new Date(row.at).toISOString().slice(0, prefix)
    const entries = groups.get(key) ?? []
    entries.push(row)
    groups.set(key, entries)
  }
  return groups
}

export function Timeline({ rows, range, at, seek, replay = false }: TimeProps & { replay?: boolean }) {
  const [vertical, setVertical] = useState(false)
  const [separate, setSeparate] = useState(false)
  const [scale, setScale] = useState('day')
  const events = useMemo(() => inRange(rows, range).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .filter(row => !replay || ['Email', 'Text', 'Voicemail'].includes(row.kind)), [rows, range, replay])
  const current = events.findLast(row => Date.parse(row.at) <= at)
  const groups = separate ? Array.from(new Set(events.map(row => row.kind))) : ['All events']
  const buckets = useMemo(() => summarizePeriods(events, scale), [events, scale])
  return <section className="card"><div className="card-head"><h2>{replay ? 'Conversation' : 'Events'}</h2>
    <div className="controls">
      <select aria-label="Timeline orientation" value={vertical ? 'vertical' : 'horizontal'} onChange={event => setVertical(event.target.value === 'vertical')}>
        <option value="horizontal">Horizontal</option><option value="vertical">Vertical</option>
      </select>
      <select aria-label="Timeline summary scale" value={scale} onChange={event => setScale(event.target.value)}>
        <option value="hour">Hour</option><option value="day">Day</option><option value="month">Month</option>
      </select>
      <label><input type="checkbox" checked={separate} onChange={event => setSeparate(event.target.checked)} /> Separate types</label>
    </div>
  </div>
  <div className="time-content">
    {events.length ? <details className="periods"><summary>{events.length} events across {buckets.size} {scale} periods</summary>
      <div className="controls">{Array.from(buckets, ([period, group]) => <button key={period} onClick={() => seek(Date.parse(group[0].at))}>
        {period.replace('T', ' ')}{scale === 'hour' ? ':00' : ''} · {group.length}
      </button>)}</div>
    </details> : <p>No events in the selected time range.</p>}
    <div className={separate && vertical ? 'tracks' : undefined}>
      {events.length > 0 && groups.map(group => <div key={group}><h3>{group}</h3><ol className={`events ${vertical ? 'vertical' : ''}`}>
        {events.filter(row => !separate || row.kind === group).map(row => <li key={row.id}>
          <button aria-pressed={current?.id === row.id} onClick={() => seek(Date.parse(row.at))}>
            <small>{dateTime(row.at)}</small><strong>{row.title}</strong><span>{row.kind} · {row.person}</span>
          </button>
        </li>)}
      </ol></div>)}
    </div>
    {replay && <div className="detail" aria-live="polite">{current ? <><strong>{current.person}</strong><p>{current.excerpt}</p></> : 'Select a message or start playback.'}</div>}
  </div></section>
}

import { useEffect, useEffectEvent, useState } from 'react'
import { FastForward, Pause, Play, Rewind, SkipBack, SkipForward, Square } from 'lucide-react'
import { dateTime, day, isoDay, nextMessage, type Range, type RecordEntry } from '../workspace'

export interface TimeProps {
  rows: RecordEntry[]
  range: Range
  at: number
  seek: (value: number) => void
  setRange: (range: Range, playhead?: number) => void
}

function inputTime(value: number) {
  return new Date(value).toISOString().slice(0, 19)
}

export function Transport({ rows, at, range, seek, setRange, comparison = false }: TimeProps & { comparison?: boolean }) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [editing, setEditing] = useState(false)
  const next = nextMessage(rows, at, range)
  const step = useEffectEvent(() => {
    // One simulated hour every 250ms at normal speed. Stop on the last millisecond.
    const target = at + 3_600_000 * speed
    seek(target)
    if (target >= range.to - 1) setPlaying(false)
  })
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(step, 250)
    const suspend = () => { if (document.hidden) setPlaying(false) }
    document.addEventListener('visibilitychange', suspend)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', suspend) }
  }, [playing])
  function shiftDate(value: string) {
    const from = Date.parse(value)
    setRange({ from, to: comparison ? from + (range.to - range.from) : range.to })
  }
  return <section className="card transport" aria-label={comparison ? 'Comparison playback' : 'Playback controls'}>
    <div className="controls">
      <button aria-label="Return to start" onClick={() => seek(range.from)}><SkipBack size={17} /></button>
      <button aria-label="Rewind one hour" onClick={() => seek(at - 3_600_000)}><Rewind size={17} /></button>
      <button className="primary" aria-label={playing ? 'Pause playback' : 'Start playback'} onClick={() => {
        if (!playing && at >= range.to - 1) seek(range.from)
        setPlaying(!playing)
      }}>{playing ? <Pause size={17} /> : <Play size={17} />}</button>
      <button aria-label="Stop playback" onClick={() => { setPlaying(false); seek(range.from) }}><Square size={15} /></button>
      <button aria-label="Fast forward one hour" onClick={() => seek(at + 3_600_000)}><FastForward size={17} /></button>
      <button aria-label={comparison ? 'Next comparison message' : 'Next message'} disabled={next === undefined} onClick={() => { if (next !== undefined) seek(next) }}><SkipForward size={17} /></button>
      <select aria-label="Playback speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}>
        {[0.5, 1, 2, 4].map(value => <option key={value} value={value}>{value}×</option>)}
      </select>
    </div>
    <div className="scrub">
      <input type="range" aria-label="Playback position" aria-valuetext={`${dateTime(at)} UTC`} min={range.from} max={range.to - 1} step="any" value={at} onChange={event => seek(Number(event.target.value))} />
      <button className="text-button" aria-label={`${dateTime(at)} UTC · Seek to timestamp`} aria-expanded={editing} onClick={() => { setPlaying(false); setEditing(!editing) }}><output>{dateTime(at)} UTC</output></button>
    </div>
    <div className="controls date-controls">
      <label>{comparison ? 'Comparison date' : 'From'} <input type="date" value={isoDay(range.from)} min={comparison ? '1900-01-01' : isoDay(range.to - 366 * day)}
        max={comparison ? '9998-12-31' : isoDay(range.to - day)} onChange={event => shiftDate(event.target.value)} /></label>
      <label>Through <input type="date" value={isoDay(range.to - day)} min={isoDay(range.from)} max={isoDay(range.from + 365 * day)}
        onChange={event => setRange({ ...range, to: Date.parse(event.target.value) + day })} /></label>
    </div>
    {editing && <form className="controls" onSubmit={event => {
      event.preventDefault()
      const stamp = new FormData(event.currentTarget).get('timestamp')
      seek(Date.parse(`${stamp}Z`))
      setEditing(false)
    }}>
      <label>Timestamp (UTC) <input type="datetime-local" name="timestamp" step="1" min={inputTime(range.from)} max={inputTime(range.to - 1)} defaultValue={inputTime(at)} required /></label>
      <button>Seek</button>
    </form>}
  </section>
}

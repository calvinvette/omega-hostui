import { useEffect, useMemo, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import type { Observation } from './GoogleMap'
import { estimate, motionSegments, plotScale } from './motion'

interface Props {
  observations: Observation[]
  at: number
  seek: (at: number) => void
}

export function CoordinatePlot({ observations, at, seek }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  const height = 320
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  const { position, scale, metres } = useMemo(() => plotScale(observations, width, height), [observations, width])
  const segments = useMemo(() => motionSegments(observations), [observations])
  const active = observations.findLast(row => Date.parse(row.at) <= at)
  const distance = metres >= 1000 ? `${metres / 1000} km` : `${metres} m`
  return <div ref={host} className="coordinate-plot" style={{ height }} role="group" aria-label="Location plot">
    <svg width="100%" height={height} aria-hidden="true" style={{ display: 'block' }}>
      <g stroke="var(--muted)" fill="none"><path d={`M16 ${height - 22}v6h${metres * scale}v-6`} />
        <path d={`M${width - 25} 35v-22m-5 6 5-6 5 6`} /></g>
      <g fill="var(--ink)" fontSize="12"><text x="16" y={height - 28}>≈ {distance}</text><text x={width - 29} y="50">N</text></g>
      {observations.map(({ id, location }) => {
        const { x, y } = position(location)
        const radius = scale * (location.radiusMeters ?? 0)
        const colour = location.evidence === 'Observed' ? 'var(--accent)' : 'var(--amber)'
        return <g key={id} fill={colour}>
          {radius > 0 && <circle className="uncertainty" cx={x} cy={y} r={radius} stroke={colour} fillOpacity=".22" />}
          <circle cx={x} cy={y} r={5} stroke="var(--surface)" strokeWidth={1.5} />
        </g>
      })}
      {segments.map(segment => {
        if (segment.start >= at) return null
        const start = position(segment.from.location)
        const inferred = estimate(segment, at)
        const end = position(inferred ?? segment.to.location)
        return <g key={segment.to.id}>
          <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 4" />
          {inferred && <circle cx={end.x} cy={end.y} r="7" fill="var(--amber-soft)" stroke="var(--amber)" strokeWidth={2} />}
        </g>
      })}
    </svg>
    {observations.map((row, index) => {
      const { x, y } = position(row.location)
      const observed = row.location.evidence === 'Observed'
      const offset = Math.max(8, scale * (row.location.radiusMeters ?? 0) + 5)
      return <button className="pin" key={row.id} title={`${row.title} · ${row.location.evidence}`}
        aria-label={`${index + 1} · ${row.title}, ${row.location.evidence}`} aria-pressed={row === active}
        style={{ left: x, top: observed ? y - offset : y + offset,
          transform: observed ? 'translate(-50%, -100%)' : 'translateX(-50%)',
          borderStyle: observed ? 'solid' : 'dashed' }}
        onClick={() => seek(Date.parse(row.at))}>
        <MapPin size={18} color={observed ? 'var(--accent)' : 'var(--amber)'} />{index + 1}
      </button>
    })}
  </div>
}

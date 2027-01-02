import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Corner } from './service'

export function OmegaMark({ size = 22 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" fill="currentColor">
    <path d="M3 26.6v-5h2.6l.7 2.1h4C6.4 21 4.5 17.6 4.5 13.9 4.5 7.7 9.4 3 16 3s11.5 4.7 11.5 10.9c0 3.7-1.9 7.1-5.8 9.8h4l.7-2.1H29v5H18.3v-3.9c3.3-2.7 4.9-5.4 4.9-8.9 0-4.7-2.8-7.8-7.2-7.8s-7.2 3.1-7.2 7.8c0 3.5 1.6 6.2 4.9 8.9v3.9Z" />
  </svg>
}

type Point = { x: number; y: number }
function constrain(x: number, y: number): Point {
  return { x: Math.max(8, Math.min(x, innerWidth - 62)), y: Math.max(8, Math.min(y, innerHeight - 62)) }
}
function lastPoint(key: string) {
  try {
    const point = JSON.parse(localStorage.getItem(key) || 'null') as Point | null
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) return constrain(point.x, point.y)
  } catch { /* Use the account's preferred corner. */ }
}

export function useLauncher(scope: string) {
  const key = `omega.ask.position.${scope}`
  const [point, setPoint] = useState(() => lastPoint(key))
  const ref = useRef<HTMLButtonElement>(null)
  function move(next?: Point) {
    setPoint(next)
    try {
      if (next) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
    } catch { /* Session placement still works. */ }
  }
  useEffect(() => {
    const resize = () => setPoint(old => old && constrain(old.x, old.y))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return { point, move, buttonRef: ref }
}

interface Props {
  buttonRef: RefObject<HTMLButtonElement | null>
  point?: Point
  move: (next?: Point) => void
  corner: Corner
  open: () => void
  detached: boolean
}

export function Launcher({ point, move, buttonRef, corner, open, detached }: Props) {
  const drag = useRef<{ start: Point; left: number; top: number; id: number } | null>(null)
  const moved = useRef(false)
  const [live, setLive] = useState<Point>()
  const at = live || point
  return <button type="button" ref={buttonRef} className="ask-launch" data-corner={corner}
    style={at && { inset: 'auto', left: at.x, top: at.y }} aria-label="AskΩ" aria-haspopup="dialog" aria-expanded={detached}
    title={detached ? 'Focus AskΩ' : 'AskΩ · Drag or use arrow keys to move'}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return
      moved.current = false
      const { left, top } = event.currentTarget.getBoundingClientRect()
      drag.current = { start: { x: event.clientX, y: event.clientY }, left, top, id: event.pointerId }
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      const d = drag.current
      if (!d || event.pointerId !== d.id) return
      const dx = event.clientX - d.start.x, dy = event.clientY - d.start.y
      if (!moved.current && Math.hypot(dx, dy) < 5) return
      moved.current = true
      setLive(constrain(d.left + dx, d.top + dy))
    }}
    onPointerUp={event => {
      const d = drag.current
      if (!d || d.id !== event.pointerId) return
      if (moved.current) move(constrain(d.left + event.clientX - d.start.x, d.top + event.clientY - d.start.y))
      drag.current = null
      setLive(undefined)
    }}
    onLostPointerCapture={() => { drag.current = null; setLive(undefined) }}
    onKeyDown={event => {
      if (event.key === 'Home') { event.preventDefault(); move(); return }
      const step = event.shiftKey ? 48 : 12
      const delta: Record<string, number[]> = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] }
      const offset = delta[event.key]
      if (!offset) return
      event.preventDefault()
      const box = event.currentTarget.getBoundingClientRect()
      move(constrain(box.x + offset[0], box.y + offset[1]))
    }}
    onClick={e => { if (!e.detail || !moved.current) open(); moved.current = false }}>
    <OmegaMark size={31} />
  </button>
}

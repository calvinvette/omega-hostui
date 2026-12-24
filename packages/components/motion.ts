import type { Observation } from './GoogleMap.tsx'

export interface Segment {
  start: number
  end: number
  from: Observation
  to: Observation
}

/** Interpolation is optional display data. It never creates evidence or fills long gaps. */
export function motionSegments(points: readonly Observation[], maxGapMs = 3_600_000) {
  const prior = new Map<string, Observation>()
  const result: Segment[] = []
  for (const to of [...points].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    if (!to.participantRef) continue
    const from = prior.get(to.participantRef)
    prior.set(to.participantRef, to)
    if (!from) continue
    const start = Date.parse(from.at)
    const end = Date.parse(to.at)
    if (end > start && end - start <= maxGapMs && Math.abs(to.location.lng - from.location.lng) < 180) {
      result.push({ start, end, from, to })
    }
  }
  return result
}

export function estimate(segment: Segment, at: number) {
  if (!(at > segment.start && at < segment.end)) return undefined
  const progress = (at - segment.start) / (segment.end - segment.start)
  const { from, to } = segment
  return {
    lat: from.location.lat + (to.location.lat - from.location.lat) * progress,
    lng: from.location.lng + (to.location.lng - from.location.lng) * progress,
  }
}

// A local equirectangular projection for the coordinate-only view. Keep x/y on
// the same approximate metre scale, including each uncertainty radius.
export function plotScale(observations: readonly Observation[], width: number, height: number) {
  const north = observations.map(point => point.location.lat)
  const east = observations.map(point => point.location.lng)
  const centreLat = north.length ? (Math.min(...north) + Math.max(...north)) / 2 : 0
  const centreLng = east.length ? (Math.min(...east) + Math.max(...east)) / 2 : 0
  const latMetres = 111_320
  const lngMetres = latMetres * Math.cos(centreLat * Math.PI / 180)
  let extentX = 10
  let extentY = 10
  for (const { location } of observations) {
    const radius = location.radiusMeters ?? 0
    extentX = Math.max(extentX, Math.abs(location.lng - centreLng) * lngMetres + radius)
    extentY = Math.max(extentY, Math.abs(location.lat - centreLat) * latMetres + radius)
  }
  const scale = Math.max(0.000001, Math.min((width - 100) / (extentX * 2), (height - 100) / (extentY * 2)))
  const position = ({ lat, lng }: { lat: number; lng: number }) => ({
    x: width / 2 + (lng - centreLng) * lngMetres * scale,
    y: height / 2 - (lat - centreLat) * latMetres * scale,
  })
  const unit = 10 ** Math.floor(Math.log10(80 / scale))
  const metres = ([5, 2, 1].find(size => size * unit * scale <= 80) ?? 1) * unit
  return { position, scale, metres }
}

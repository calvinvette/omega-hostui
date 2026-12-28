/// <reference types="google.maps" />
import { useEffect, useRef, useState } from 'react'
import { importLibrary, setOptions } from '@googlemaps/js-api-loader'
import { estimate, motionSegments } from './motion'

export interface Observation {
  id: string
  title: string
  participantRef: string
  at: string
  location: {
    lat: number
    lng: number
    evidence: 'Observed' | 'Estimated'
    radiusMeters?: number
  }
}

let configured = false
async function libraries(key: string) {
  if (!configured) {
    setOptions({ key, v: 'quarterly' })
    configured = true
  }
  return Promise.all([importLibrary('maps'), importLibrary('marker'), importLibrary('core')])
}

interface MapProps {
  apiKey: string
  mapId: string
  observations: Observation[]
  at: number
  seek: (time: number) => void
}

export function GoogleMap({ apiKey, mapId, observations, at, seek }: MapProps) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const onSeek = useRef(seek)
  const playhead = useRef(at)
  const update = useRef<(time: number) => void>(undefined)
  useEffect(() => { onSeek.current = seek }, [seek])
  useEffect(() => { playhead.current = at; update.current?.(at) }, [at])
  useEffect(() => {
    const element = host.current
    if (!element || observations.length === 0) return
    let cancelled = false
    const cleanup: Array<() => void> = []
    setFailed(false)
    libraries(apiKey).then(([maps, marker, core]) => {
      if (cancelled) return
      const map = new maps.Map(element, { mapId, zoom: 14, center: observations[0].location, streetViewControl: false })
      const bounds = new core.LatLngBounds()
      const pins = observations.map(observation => {
        const { lat, lng, evidence, radiusMeters } = observation.location
        const position = { lat, lng }
        bounds.extend(position)
        const pin = new marker.PinElement({ background: evidence === 'Observed' ? '#197d71' : '#f1ab46' })
        const point = new marker.AdvancedMarkerElement({ map, position, title: `${observation.title} · ${evidence}` })
        point.append(pin)
        const listener = point.addListener('click', () => onSeek.current(Date.parse(observation.at)))
        cleanup.push(() => { listener.remove(); point.map = null })
        if (radiusMeters && radiusMeters > 0) {
          const area = new maps.Circle({ map, center: position, radius: radiusMeters, strokeColor: '#b86a00', fillColor: '#f1ab46', fillOpacity: 0.2 })
          cleanup.push(() => area.setMap(null))
        }
        return { observation, point, pin }
      })
      if (observations.length > 1) map.fitBounds(bounds, 48)
      const segments = motionSegments(observations).map(segment => {
        const line = new maps.Polyline({ strokeOpacity: 0,
          icons: [{ icon: { path: 'M 0,-1 0,1', strokeColor: '#147c72', strokeOpacity: 1, scale: 3 }, repeat: '16px' }] })
        const cursor = new marker.AdvancedMarkerElement({ title: `Inferred position · ${segment.from.participantRef}` })
        cursor.append(new marker.PinElement({ background: '#f1ab46', glyphText: '?' }))
        cleanup.push(() => { line.setMap(null); cursor.map = null })
        return { line, cursor, segment }
      })
      update.current = time => {
        const last = observations.findLast(row => Date.parse(row.at) <= time)
        for (const { point, pin, observation } of pins) {
          point.zIndex = last === observation ? 2 : 1
          pin.scale = last === observation ? 1.35 : 0.9
        }
        for (const { line, cursor, segment } of segments) {
          const position = estimate(segment, time)
          if (position) cursor.position = position
          cursor.map = position ? map : null
          line.setPath([segment.from.location, position ?? segment.to.location])
          line.setMap(segment.start < time ? map : null)
        }
      }
      update.current(playhead.current)
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      update.current = undefined
      for (const dispose of cleanup) dispose()
      element.replaceChildren()
    }
  }, [apiKey, mapId, observations])
  return <>{failed && <p role="status" className="empty">Map unavailable. Locations remain in the list.</p>}
    <div ref={host} hidden={failed || !observations.length} style={{ height: 380 }} aria-label="Google Maps" />
  </>
}

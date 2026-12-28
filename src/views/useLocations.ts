import { useEffect, useMemo, useState } from 'react'
import type { Observation } from '@omega/hostui-components/GoogleMap'
import { useSession } from '../registry/Session'
import type { Range, RecordEntry } from '../workspace'

interface Fix {
  id: string
  recordId: string
  at?: string
  location: Observation['location']
}

function projection(value: unknown): Fix[] {
  if (!Array.isArray(value)) throw Error('Expected an observation list')
  const ids = new Set<string>()
  return value.map(fix => {
    if (!fix || typeof fix.id !== 'string' || !fix.id || ids.has(fix.id) ||
        (fix.recordId !== undefined && typeof fix.recordId !== 'string') ||
        (fix.at !== undefined && (typeof fix.at !== 'string' || !fix.at.endsWith('Z') || !Number.isFinite(Date.parse(fix.at)))) ||
        !Number.isFinite(fix.lat) || Math.abs(fix.lat) > 90 || !Number.isFinite(fix.lng) || Math.abs(fix.lng) > 180 ||
        !['Observed', 'Estimated'].includes(fix.evidence) || !Number.isFinite(fix.radiusMeters) || fix.radiusMeters < 0) {
      throw Error('Invalid observation')
    }
    ids.add(fix.id)
    return { id: fix.id, recordId: fix.recordId ?? fix.id, at: fix.at,
      location: { lat: fix.lat, lng: fix.lng, evidence: fix.evidence, radiusMeters: fix.radiusMeters || undefined } }
  })
}

function demo(rows: RecordEntry[]): Fix[] {
  const fixes: Fix[] = [{ id: 'M02-b', recordId: 'M02', at: '2026-12-15T10:45:00Z',
    location: { lat: 43.648, lng: -79.3967, evidence: 'Observed' } }]
  for (const row of rows) if (row.location) fixes.push({ id: row.id, recordId: row.id, location: row.location })
  return fixes
}

export function useLocations(rows: RecordEntry[], range: Range) {
  const { connection } = useSession()
  const connected = !!connection
  const client = connection?.available && connection.snapshot.permissions.includes('locations.read') ? connection.client : undefined
  const [fixes, setFixes] = useState<Fix[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    setFailed(false)
    setFixes(undefined)
    if (client) client.locations(request.signal).then(projection).then(data => {
      if (!request.signal.aborted) setFixes(data)
    }).catch(() => { if (!request.signal.aborted) setFailed(true) })
    return () => request.abort()
  }, [client])
  const located = useMemo(() => {
    const byId = new Map(rows.map(row => [row.id, row]))
    const points = connected ? (client && fixes) ?? [] : demo(rows)
    return points.flatMap(fix => {
      const row = byId.get(fix.recordId)
      if (!row) return []
      const at = fix.at ?? row.at
      if (Date.parse(at) < range.from || Date.parse(at) >= range.to) return []
      return [{ ...row, id: fix.id, recordId: row.id, at, location: fix.location,
        title: fix.id === row.id ? row.title : `Location update · ${row.id}` }]
    }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  }, [rows, range, client, fixes, connected])
  if (!connection) return { located, source: 'Demo coordinates' }
  if (!client || failed) return { located, source: 'Location data unavailable' }
  return { located, source: fixes ? 'PostGIS · Demo observations' : 'Loading locations…' }
}

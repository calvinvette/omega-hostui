import { useEffect, useRef, useState } from 'react'
import type { StackClient } from '../registry/client'
import type { Issue } from './projection'

interface Inbox {
  enabled: boolean
  pending: number
  entries: { eventId: string; attempt: number }[]
}

function parseInbox(value: unknown) {
  const data = value as Inbox | null
  if (typeof data?.enabled !== 'boolean' || !Number.isSafeInteger(data.pending) || data.pending < 0 ||
      !Array.isArray(data.entries) || !data.entries.every(item => item && typeof item.eventId === 'string' &&
        Number.isSafeInteger(item.attempt) && item.attempt > 0)) throw Error('Invalid inbox')
  return data
}

interface Props {
  client: StackClient
  issues: readonly Issue[]
  review: (issue: Issue) => void
}

export function IssueInbox({ client, issues, review }: Props) {
  const [inbox, setInbox] = useState<Inbox>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const timer = useRef<number | undefined>(undefined)

  async function refresh(change?: { enabled: boolean } | { replay: 'ev-45' }) {
    window.clearTimeout(timer.current)
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    if (change) {
      setBusy(true)
      if ('enabled' in change) setInbox({ enabled: change.enabled, pending: 0, entries: [] })
    }
    let delay = 15000
    try {
      const data = parseInbox(await client.notifications(request.signal, change))
      if (request.signal.aborted) return
      setInbox(data)
      setFailed(false)
      if (data.pending) delay = 2000
    } catch {
      if (request.signal.aborted) return
      setInbox(undefined)
      setFailed(true)
    }
    setBusy(false)
    timer.current = window.setTimeout(() => void refresh(), delay)
  }

  useEffect(() => {
    void refresh()
    return () => { pending.current?.abort(); window.clearTimeout(timer.current) }
  }, [client])

  if (failed) return <p className="detail" role="status">Notifications unavailable. <button onClick={() => void refresh()}>Retry</button></p>
  if (!inbox) return null
  // Resolve only alerts whose issue is still visible under the current user's policy.
  const visible = issues.filter(issue => inbox.entries.some(item => item.eventId === issue.eventId && item.attempt === issue.attempt))
  return <div className="detail controls" role="group" aria-label="Pipeline notifications">
    <label><input type="checkbox" checked={inbox.enabled} disabled={busy}
      onChange={event => void refresh({ enabled: event.target.checked })} /> Receive pipeline alerts</label>
    {inbox.enabled && <>
      <span role="status">Trial inbox · {visible.length} received{inbox.pending ? ` · ${inbox.pending} pending` : ''}</span>
      {issues.some(item => item.eventId === 'ev-45') && <button disabled={busy} onClick={() => void refresh({ replay: 'ev-45' })}>Replay R1 alert</button>}
      {visible.map(item => <button key={item.eventId} onClick={() => review(item)}>Review {item.run} · Attempt {item.attempt}</button>)}
    </>}
  </div>
}

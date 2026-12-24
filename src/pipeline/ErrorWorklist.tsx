import { useLayoutEffect, useRef, useState } from 'react'
import { useSession } from '../registry/Session'
import { dateTime } from '../workspace'
import { taskUrl } from './airflow'
import type { Issue } from './projection'
import { IssueInbox } from './IssueInbox'

interface Props {
  issues: Issue[]
  onOpen: (search: string, document: string) => void
}

export function ErrorWorklist({ issues, onOpen }: Props) {
  const { connection } = useSession()
  const [activeOnly, setActiveOnly] = useState(true)
  const [stage, setStage] = useState('')
  const [attempt, setAttempt] = useState('')
  const [term, setTerm] = useState('')
  const [detail, setDetail] = useState('')
  const [message, setMessage] = useState('')
  const filtered = issues.filter(issue => (!activeOnly || !issue.resolved) && (!stage || issue.stage === stage) &&
    (!attempt || String(issue.attempt) === attempt) &&
    [issue.code, issue.correlation, issue.task, issue.run, issue.search, issue.document, issue.severity]
      .some(value => value.toLowerCase().includes(term.trim().toLowerCase())))
  const selected = filtered.find(issue => issue.eventId === detail)
  const canOpen = connection?.snapshot.permissions.includes('airflow.open')
  const lookup = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => lookup.current?.abort(), [connection?.client, canOpen, selected?.eventId])

  async function openTask(id: string) {
    if (!connection || !canOpen || selected?.eventId !== id) return
    lookup.current?.abort()
    const request = new AbortController()
    lookup.current = request
    setMessage('')
    try {
      const url = await taskUrl(connection.client, id, request.signal)
      if (url && !request.signal.aborted) return window.location.assign(url)
    } catch { /* Missing and denied mappings use the same message. */ }
    if (!request.signal.aborted) setMessage('Task unavailable.')
  }
  return <section className="card">
    <div className="card-head"><h2>Error log</h2>
      <div className="controls">
        <label><input type="checkbox" checked={activeOnly} onChange={event => setActiveOnly(event.target.checked)} /> Active only</label>
        <input type="search" aria-label="Filter errors" placeholder="Code, task or reference…" value={term} onChange={event => setTerm(event.target.value)} />
        <select aria-label="Filter by stage" value={stage} onChange={event => setStage(event.target.value)}>
          <option value="">All stages</option>{Array.from(new Set(issues.map(issue => issue.stage)), item => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Filter by attempt" value={attempt} onChange={event => setAttempt(event.target.value)}>
          <option value="">All attempts</option>{Array.from(new Set([1, 2, ...issues.map(issue => issue.attempt)]), item => <option key={item}>{item}</option>)}
        </select>
      </div>
    </div>
    {connection?.snapshot.permissions.includes('notifications.manage') &&
      <IssueInbox client={connection.client} issues={issues} review={issue => {
        setActiveOnly(false)
        setStage(issue.stage)
        setAttempt(String(issue.attempt))
        setTerm(issue.correlation)
        setDetail(issue.eventId)
        setMessage('')
        onOpen(issue.search, issue.document)
      }} />}
    {filtered.length ? <div className="table-scroll"><table>
      <thead><tr>{['Error', 'Search', 'Document', 'Run', 'Stage', 'Task', 'Attempt', 'Correlation'].map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{filtered.map(issue => <tr key={issue.eventId}>
        <td>{issue.code}<small>{issue.resolved ? 'Resolved' : 'Active'}</small></td>
        <td><button className="text-button" onClick={() => onOpen(issue.search, '')}>{issue.search}</button></td>
        <td><button className="text-button" onClick={() => onOpen(issue.search, issue.document)}>{issue.document}</button></td>
        <td><button className="text-button" onClick={() => onOpen('', '')}>{issue.run}</button></td>
        <td>{issue.stage}</td><td><button className="text-button" aria-pressed={selected === issue} onClick={() => {
          setMessage('')
          setDetail(selected === issue ? '' : issue.eventId)
        }}>{issue.task}</button></td><td>{issue.attempt}</td><td>{issue.correlation}</td>
      </tr>)}</tbody>
    </table></div> : <p className="empty">No {activeOnly ? 'active ' : ''}errors match these filters.</p>}
    {selected && <div className="detail">
      <strong>{selected.task} · Attempt {selected.attempt}</strong>
      <p>{dateTime(selected.occurredAt)} UTC · {selected.severity} · {selected.code} · {selected.correlation}</p>
      {canOpen && <button onClick={() => openTask(selected.eventId)}>Open Airflow task</button>}
      {message && <span role="status">{message}</span>}
    </div>}
  </section>
}

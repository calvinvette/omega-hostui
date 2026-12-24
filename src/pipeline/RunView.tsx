import { useState } from 'react'
import { AlertTriangle, CheckCircle2, FileText, Search } from 'lucide-react'
import { dateTime } from '../workspace'
import { summarize, type Run } from './projection'
import { ErrorWorklist } from './ErrorWorklist'

interface RunProps {
  run: Run
  canReadIssues: boolean
  issuesUnavailable?: boolean
  changeSnapshot?: (failed: boolean) => void
}

export function RunView({ run, canReadIssues, issuesUnavailable = false, changeSnapshot }: RunProps) {
  const [search, setSearch] = useState('')
  const [document, setDocument] = useState('')
  const totals = summarize(run)
  const picked = totals.searches.find(row => row.id === search)
  const displayed = totals.documents.filter(row => !picked || picked.documents.includes(row.id))
  const selected = displayed.find(item => item.id === document)
  const complete = totals.searches.length > 0 && totals.completeSearches === totals.searches.length
  const coverage = complete ? 'Complete coverage' : totals.partialSearches ? 'Partial coverage' : 'Coverage unknown'
  const resolved = totals.errors.length - totals.active
  function open(searchId: string, documentId: string) {
    setSearch(searchId)
    setDocument(documentId)
  }
  return <div className="flow">
    <div className="run-strip"><div><span className="run-dot" /><strong>Run {run.runId}</strong><span className="run-separator" />
      {changeSnapshot ? <select aria-label="Reference scenario" value={run.revision === 10 ? 'failed' : 'retry'} onChange={event => changeSnapshot(event.target.value === 'failed')}>
        <option value="failed">Attempt 1 · failure</option><option value="retry">Attempt 2 · retry</option>
      </select> : <span>Revision {run.revision}</span>}
    </div><span className={`status ${complete ? 'complete' : 'partial'}`}>{coverage}</span></div>
    {run.stale && <p className="notice card" role="status">Stale projection · Last updated {dateTime(run.updatedAt)} UTC</p>}
    <div className="metrics">
      {[
        { label: 'Searches triggered', value: totals.searches.length, detail: `${totals.completeSearches} complete · ${totals.partialSearches} partial`, Icon: Search },
        { label: 'Documents downloaded', value: totals.downloaded, detail: 'Distinct documents in this run', Icon: FileText },
        { label: 'Documents complete', value: totals.complete, detail: totals.complete === totals.documents.length && totals.complete ? 'All required outputs available' : 'Outputs pending', Icon: CheckCircle2 },
        { label: 'Active errors', value: canReadIssues ? totals.active : '—', detail: canReadIssues ? `${resolved} resolved ${resolved === 1 ? 'issue' : 'issues'}` : issuesUnavailable ? 'Unavailable' : 'Restricted', Icon: AlertTriangle },
      ].map(({ label, value, detail, Icon }) => <article className="metric" key={label}>
        <div><span>{label}</span><Icon size={17} /></div><strong>{value}</strong><small>{detail}</small>
      </article>)}
    </div>
    <div className="pipeline-grid">
      <section className="card"><div className="card-head"><h2>Search coverage</h2>{search && <button onClick={() => open('', '')}>Show all</button>}</div>
        <div className="table-scroll"><table><thead><tr><th>Search</th><th>Coverage</th><th>Documents</th></tr></thead>
          <tbody>{totals.searches.map(row => <tr key={row.id}>
            <td><button className="text-button" aria-pressed={search === row.id} onClick={() => open(row.id, '')}>{row.name}</button><small>{row.id}</small></td>
            <td><span className={`status ${row.coverage === 'Complete' ? 'complete' : 'partial'}`}>{row.coverage || 'Unknown'}</span></td>
            <td>{new Set(row.documents).size}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section className="card"><div className="card-head"><h2>Document progress</h2><span className="muted">{picked?.id ?? `Run ${run.runId}`}</span></div>
        {displayed.length ? <div className="table-scroll"><table><thead><tr><th>Document</th><th>Latest stage</th><th>Attempts</th></tr></thead>
          <tbody>{displayed.map(row => <tr key={row.id}>
            <td><button className="text-button" aria-pressed={document === row.id} onClick={() => setDocument(document === row.id ? '' : row.id)}>{row.title}</button>
              <small>{row.id} · {totals.searches.filter(item => item.documents.includes(row.id)).map(item => item.id).join(', ')}</small></td>
            <td><span className={`status ${row.stages.at(-1) === 'Complete' ? 'complete' : 'partial'}`}>{row.stages.at(-1) ?? 'Unknown'}</span></td>
            <td>{row.attempts.length}</td>
          </tr>)}</tbody>
        </table></div> : <p className="empty">{picked?.coverage === 'Complete' && !picked.documents.length ? 'This search completed with zero matches.' : 'Document coverage unknown.'}</p>}
        {selected && <div className="detail"><strong>{selected.title}</strong><p>{selected.stages.join(' → ')}</p>
          <ul>{selected.attempts.map(item => <li key={item.number}>Attempt {item.number} · {item.outcome}</li>)}</ul>
        </div>}
      </section>
    </div>
    {issuesUnavailable && <p className="card notice" role="status">Error log unavailable. Retrying…</p>}
    {canReadIssues && <ErrorWorklist issues={totals.errors} onOpen={open} />}
  </div>
}

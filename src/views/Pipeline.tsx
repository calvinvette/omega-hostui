import { useEffect, useState } from 'react'
import { RunView } from '../pipeline/RunView'
import { afterRetry, failedAttempt, parseRun, type Run } from '../pipeline/projection'
import { useSession } from '../registry/Session'

export function Pipeline() {
  const { connection } = useSession()
  const client = connection?.client
  const canReadIssues = !connection || connection.snapshot.permissions.includes('errors.read')
  const [failed, setFailed] = useState(false)
  const [snapshot, setSnapshot] = useState<{ run: Run; issuesUnavailable: boolean }>()
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    if (!client) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function refresh() {
      try {
        const [projection, issues] = await Promise.all([
          client!.run(signal), canReadIssues ? client!.errors(signal).catch(() => null) : [],
        ])
        if (signal.aborted) return
        let run: Run
        let issuesUnavailable = false
        try {
          run = parseRun(projection, issues)
        } catch {
          // Never interpret an inaccessible log as zero issues or suppress verified progress.
          run = parseRun(projection, [])
          issuesUnavailable = true
        }
        setSnapshot(previous => previous && previous.run.revision > run.revision
          ? { run: { ...previous.run, stale: true, errors: [] }, issuesUnavailable: canReadIssues }
          : { run, issuesUnavailable })
        setUnavailable(false)
      } catch {
        if (!signal.aborted) { setSnapshot(undefined); setUnavailable(true) }
      }
      if (!signal.aborted) timer = window.setTimeout(refresh, 15000)
    }
    void refresh()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [client, canReadIssues])
  if (!client) return <RunView run={failed ? failedAttempt : afterRetry} canReadIssues changeSnapshot={setFailed} />
  if (!snapshot) return <p className="card notice" role="status">{unavailable ? 'Run status unknown. Retrying…' : 'Loading run…'}</p>
  return <RunView run={snapshot.run} canReadIssues={canReadIssues && !snapshot.issuesUnavailable}
    issuesUnavailable={snapshot.issuesUnavailable} />
}

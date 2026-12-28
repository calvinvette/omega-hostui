import fixture from './r1.json' with { type: 'json' }

export type Run = typeof fixture
export type Issue = Run['errors'][number]
export const afterRetry = fixture
export const failedAttempt: Run = {
  ...fixture, revision: 10, updatedAt: fixture.errors[0].occurredAt,
  documents: fixture.documents.map(row => row.id === 'D2'
    ? { ...row, stages: ['Downloaded', 'Processing failed'], attempts: row.attempts.slice(0, 1) } : row),
  errors: fixture.errors.map(row => ({ ...row, resolved: false })),
}

// Run totals come from distinct documents. A terminal task never changes search coverage.
export function summarize(run: Run) {
  const documents = new Map(run.documents.map(row => [row.id, row]))
  const searches = new Map(run.searches.map(row => [row.id, row]))
  const issues = new Map<string, Issue>()
  for (const issue of run.errors) {
    // A late copy of the original failure cannot undo its recorded resolution.
    if (!issues.get(issue.eventId)?.resolved) issues.set(issue.eventId, issue)
  }
  const rows = [...documents.values()]
  const coverage = [...searches.values()]
  const errors = [...issues.values()]
  // A missing row or a conflicting duplicate cannot certify an output, even without an issue log.
  const required = new Set(run.searches.flatMap(search => search.documents))
  const pending = new Set(run.documents.filter(row => row.stages.at(-1) !== 'Complete').map(row => row.id))
  const complete = rows.filter(row => required.has(row.id) && !pending.has(row.id)).length
  return {
    documents: rows, searches: coverage, errors,
    outputsReady: required.size > 0 && complete === required.size && complete === documents.size,
    completeSearches: coverage.filter(row => row.coverage === 'Complete').length,
    partialSearches: coverage.filter(row => row.coverage === 'Partial').length,
    downloaded: rows.filter(row => row.stages.includes('Downloaded')).length,
    complete,
    active: errors.filter(row => !row.resolved).length,
  }
}

export function parseRun(value: unknown, issues: unknown): Run {
  const run = value as Partial<Run> | null
  if (!run || run.workspaceId !== 'demo' || run.runId !== 'R1' || run.solutionId !== fixture.solutionId ||
      !Number.isSafeInteger(run.revision) || Number(run.revision) < 0 || typeof run.updatedAt !== 'string' || !Number.isFinite(Date.parse(run.updatedAt)) ||
      typeof run.stale !== 'boolean' || !Array.isArray(run.searches) || !Array.isArray(run.documents) || !Array.isArray(issues)) {
    throw Error('Run projection unavailable')
  }
  for (const search of run.searches) {
    if (!search || typeof search.id !== 'string' || typeof search.name !== 'string' || typeof search.coverage !== 'string' ||
        !Array.isArray(search.documents) || !search.documents.every(id => typeof id === 'string')) throw Error('Invalid search')
  }
  for (const row of run.documents) {
    if (!row || typeof row.id !== 'string' || typeof row.title !== 'string' || !Array.isArray(row.stages) ||
        !row.stages.every(item => typeof item === 'string') || !Array.isArray(row.attempts) ||
        !row.attempts.every(item => Number.isSafeInteger(item?.number) && item.number > 0 && typeof item.outcome === 'string')) throw Error('Invalid document')
  }
  for (const issue of issues) {
    if (!issue || issue.run !== run.runId || typeof issue.resolved !== 'boolean' ||
        !Number.isSafeInteger(issue.attempt) || issue.attempt < 1 ||
        ![issue.search, issue.document, issue.correlation, issue.eventId, issue.task].every(item =>
          typeof item === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(item)) ||
        typeof issue.code !== 'string' || !/^[A-Z][A-Z0-9_]{0,63}$/.test(issue.code) ||
        typeof issue.stage !== 'string' || typeof issue.severity !== 'string' ||
        typeof issue.occurredAt !== 'string' || !Number.isFinite(Date.parse(issue.occurredAt)) ||
        !run.searches.some(search => search.id === issue.search && search.documents.includes(issue.document)) ||
        !run.documents.some(row => row.id === issue.document && row.attempts.some(item => item.number === issue.attempt))) {
      throw Error('Invalid incident')
    }
  }
  return { ...run, errors: issues } as Run
}

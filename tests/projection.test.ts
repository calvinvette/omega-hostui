import assert from 'node:assert/strict'
import test from 'node:test'
import { afterRetry, failedAttempt, parseRun, summarize } from '../src/pipeline/projection.ts'

test('missing or conflicting document output stays pending when the issue log is unavailable', () => {
  const [first, second] = afterRetry.documents
  const snapshot = (documents: typeof afterRetry.documents) => summarize(parseRun({ ...afterRetry, documents }, []))
  const missing = snapshot([first])
  assert.equal(missing.complete, 1)
  assert.equal(missing.outputsReady, false)
  assert.equal(missing.partialSearches, 1)
  assert.equal(snapshot([first, { ...second, stages: ['Downloaded'] }, second]).outputsReady, false)
  assert.equal(snapshot([first, { ...second, id: 'other' }]).outputsReady, false)
  assert.equal(snapshot([first, second, second]).outputsReady, true)
})

test('a green task and a late copy of an error leave partial coverage and resolved attempts intact', () => {
  const run = parseRun({ ...afterRetry, stale: true, taskState: 'success' }, [...afterRetry.errors, ...failedAttempt.errors])
  const totals = summarize(run)
  assert.equal(run.stale, true)
  assert.equal(totals.errors.length, 1)
  assert.equal(totals.active, 0)
  assert.equal(totals.complete, 2)
  assert.equal(totals.partialSearches, 1)
  assert.equal(totals.documents[1].attempts.length, 2)
  assert.equal(summarize({ ...failedAttempt, errors: [] }).complete, 1)
})

test('a run must belong to the expected solution, workspace and revision range', () => {
  for (const invalid of [{ solutionId: 'other' }, { workspaceId: 'other' }, { runId: 'R2' },
    { revision: -1 }, { updatedAt: 'invalid' }, { stale: null }]) {
    assert.throws(() => parseRun({ ...afterRetry, ...invalid }, []))
  }
})

test('reject unsafe incident details and mismatched attempt or document references', () => {
  for (const invalid of [{ attempt: 3 }, { attempt: 0 }, { document: 'D3' }, { search: 'S2' },
    { code: 'Raw diagnostic text' }, { eventId: '../other' }, { correlation: 'bad\nline' }, { occurredAt: null }]) {
    assert.throws(() => parseRun(afterRetry, [{ ...afterRetry.errors[0], ...invalid }]))
  }
})

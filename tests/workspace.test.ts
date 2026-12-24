import assert from 'node:assert/strict'
import test from 'node:test'
import { records, day, initialRange, inRange, movePlayhead, nextMessage } from '../src/workspace.ts'
import { cycleSort, initial, readView, recordsForView } from '../src/worklist/ViewState.ts'
import { afterRetry, failedAttempt, parseRun, summarize } from '../src/pipeline/projection.ts'

test('R1 retries preserve independent search coverage and count a repeated issue and document once', () => {
  const failed = summarize({ ...failedAttempt, errors: Array(3).fill(failedAttempt.errors[0]) })
  assert.equal(failed.active, 1)
  assert.equal(failed.complete, 1)
  const final = summarize({ ...afterRetry, documents: [...afterRetry.documents, afterRetry.documents[0]] })
  assert.equal(final.partialSearches, 1)
  assert.equal(final.downloaded, 2)
  assert.equal(final.complete, 2)
  assert.equal(final.active, 0)
  assert.equal(final.errors[0].attempt, 1)
  assert.deepEqual(final.searches.filter(row => row.documents.includes('D1')).map(row => row.id), ['S1', 'S3'])
  assert.deepEqual(final.searches[1].documents, [])
  const stale = parseRun({ ...afterRetry, stale: true }, afterRetry.errors)
  assert.ok(stale.stale)
  assert.throws(() => parseRun({ ...afterRetry, workspaceId: 'other' }, []))
  assert.throws(() => parseRun(null, []))
  assert.throws(() => parseRun(afterRetry, [{ code: 'unspecified' }]))
})

test('saved query round-trip retains priorities, page, size, visible order and filters', () => {
  const view = cycleSort(cycleSort({ ...initial, name: 'Team', page: 1 }, 'person'), 'person')
  view.size = 3
  view.columns = ['person', 'at']
  view.page = 1
  const raw = { id: 'a'.repeat(32), version: 1, view, references: ['M01'] }
  const item = readView(JSON.parse(JSON.stringify(raw)))
  assert.deepEqual(item.view, view)
  assert.deepEqual(view.sorts, [{ field: 'at', desc: false }, { field: 'person', desc: true }])
  assert.equal(recordsForView(records, view).page, 1)
  const limited = recordsForView(records, view, item.references)
  assert.equal(limited.page, 0)
  assert.deepEqual(limited.items.map(row => row.id), ['M01'])
  assert.equal(recordsForView(records, { ...view, query: 'avery', kind: 'Text' }).count, 0)
  assert.deepEqual(readView({ ...raw, view: { ...view, columns: ['old', 'person'] } }).view.columns, ['person'])
  assert.throws(() => readView({ ...raw, view: { ...view, columns: ['old'] } }))
})

test('UTC ranges include the lower bound and exclude the upper across daylight saving and month changes', () => {
  for (const start of ['2026-03-08', '2026-11-01', '2026-12-31']) {
    const from = Date.parse(start)
    const to = from + day
    const rows = [from - 1, from, to - 1, to].map(at => ({ ...records[0], at: new Date(at).toISOString() }))
    assert.deepEqual(inRange(rows, { from, to }), rows.slice(1, 3))
    assert.equal(movePlayhead(from, to, { from, to }), to - 1)
    assert.equal(movePlayhead(to - 1, from - day, { from, to }), from)
  }
  const first = Date.parse(records[0].at)
  assert.equal(nextMessage([...records].reverse(), initialRange.from, initialRange), first)
  assert.equal(nextMessage(records, first, initialRange), Date.parse(records[1].at))
  assert.equal(nextMessage(records, initialRange.to - 1, initialRange), undefined)
})

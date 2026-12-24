import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SelectionChannel } from '../src/context/selection.ts'
import { day, initialRange } from '../src/workspace.ts'

test('linked panels receive one update, cannot echo it and stop receiving it on unlink', () => {
  const channel = new SelectionChannel('W1', ['R1', 'R2'])
  const revisions: number[] = []
  let other = 0
  channel.subscribe(() => {
    revisions.push(channel.snapshot().revision)
    assert.equal(channel.publish('W1', 'calendar', { selection: [] }), false)
  })
  const unlink = channel.subscribe(() => { other++ })
  assert.ok(channel.publish('W1', 'graph', { selection: ['R1', 'R1'] }))
  assert.deepEqual(channel.snapshot().selection, ['R1'])
  assert.equal(channel.snapshot().origin, 'graph')
  assert.equal(channel.publish('W1', 'timeline', { selection: ['R1'] }), false)
  unlink()
  channel.publish('W1', 'replay', { at: initialRange.to + day })
  assert.deepEqual(revisions, [1, 2])
  assert.equal(other, 1)
  assert.equal(channel.snapshot().at, initialRange.to - 1)
})

test('foreign references, bad clocks and invalid ranges cannot mutate workspace state', () => {
  const channel = new SelectionChannel('W1', ['R1'])
  const initial = channel.snapshot()
  assert.equal(channel.publish('W2', 'linked', { selection: ['R1'] }), false)
  assert.equal(channel.publish('W1', 'linked', { selection: ['R2'] }), false)
  assert.equal(channel.publish('W1', 'calendar', { range: { from: 7, to: 7 } }), false)
  assert.equal(channel.publish('W1', 'timeline', { at: NaN }), false)
  assert.equal(channel.publish('W1', 'timeline', { range: { from: 1, to: day * 368 } }), false)
  assert.equal(channel.snapshot(), initial)
})

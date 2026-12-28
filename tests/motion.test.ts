import assert from 'node:assert/strict'
import test from 'node:test'
import { estimate, motionSegments, plotScale } from '../packages/components/motion.ts'

function point(participantRef: string, minutes: number) {
  return { id: `${participantRef}-${minutes}`, participantRef, at: new Date(minutes * 60000).toISOString(), title: 'Sample',
    location: { lat: 43 + minutes / 1000, lng: -79 - minutes / 1000, evidence: 'Observed' as const } }
}

test('movement is inferred only between nearby timestamps for one verified participant', () => {
  const points = [point('A', 100), point('B', 5), point('A', 30), point('A', 0)]
  const segments = motionSegments(points)
  assert.equal(segments.length, 1)
  assert.equal(segments[0].from.id, 'A-0')
  assert.equal(segments[0].to.id, 'A-30')
  assert.equal(estimate(segments[0], 0), undefined)
  assert.equal(estimate(segments[0], 30 * 60000), undefined)
  assert.deepEqual(estimate(segments[0], 15 * 60000), { lat: 43.015, lng: -79.015 })
  assert.equal(motionSegments([point('', 0), point('', 1)]).length, 0)
  assert.equal(motionSegments([point('A', 0), point('A', 61)]).length, 0)
})

test('coordinate plot keeps north up, west left and reserves space for estimated areas', () => {
  const first = point('A', 0)
  const second = { ...point('A', 10), location: { ...point('A', 10).location, radiusMeters: 250 } }
  const plot = plotScale([first, second], 350, 320)
  const a = plot.position(first.location)
  const b = plot.position(second.location)
  assert.ok(b.x < a.x && b.y < a.y)
  assert.ok(b.y - 250 * plot.scale >= 49)
  assert.ok(plot.metres > 0 && plot.metres * plot.scale <= 80)
})

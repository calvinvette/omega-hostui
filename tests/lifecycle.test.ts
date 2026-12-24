import test from 'node:test'
import assert from 'node:assert/strict'
import { angularAdapter, resolveComponents, ViewSlot, type ComponentPackage } from '../packages/components/lifecycle.ts'

const state = { workspace: 'sample', selection: [], range: { from: 0, to: 100 }, at: 1 }
const entry = { id: 'chart', digest: 'build-a', approved: true, authorized: true, available: true, api: 1 }
const catalog = { workspace: state.workspace, revision: 1, entries: [entry] }
const host = { replaceChildren() {} } as HTMLElement

test('only the authorized, available, pinned version resolves', () => {
  const pkg: ComponentPackage = { ...entry, api: 1, mount() { throw Error('unexpected mount') } }
  for (const change of [{ api: 2 }, { approved: false }, { authorized: false }, { digest: 'build-b' }, { available: false }]) {
    assert.equal(resolveComponents([pkg], { ...catalog, entries: [{ ...entry, ...change }] }).size, 0)
  }
  assert.equal(resolveComponents([pkg], { ...catalog, entries: [entry, entry] }).size, 0)
})

test('Angular input updates reuse the instance and stale snapshots cannot undo revocation', () => {
  const calls: unknown[] = []
  const mount = angularAdapter(() => ({
    setInput(name, value) { calls.push([name, value]) },
    changeDetectorRef: { detectChanges() { calls.push('render') } },
    destroy() { calls.push('destroy') }
  }))
  const panel = new ViewSlot(host, state.workspace, [{ ...entry, api: 1, mount }])
  const next = { ...state, at: 2 }
  assert.ok(panel.show(entry.id, catalog, state))
  assert.ok(panel.show(entry.id, catalog, next))
  assert.equal(panel.show(entry.id, { ...catalog, revision: 2, entries: [] }, next), false)
  assert.equal(panel.show(entry.id, catalog, state), false)
  assert.equal(panel.show(entry.id, { ...catalog, revision: 2 }, next), false)
  panel.clear()
  assert.deepEqual(calls, [['linkedState', state], 'render', ['linkedState', next], 'render', 'destroy'])
})

test('conflicting snapshots fail closed and disposal errors cannot retain a stale view', () => {
  let disposals = 0
  let clears = 0
  const element = { replaceChildren() { clears++ } } as HTMLElement
  const pkg: ComponentPackage = { ...entry, api: 1, mount(_, snapshot) {
    assert.ok(Object.isFrozen(snapshot.selection) && Object.isFrozen(snapshot.range))
    return { update() {}, dispose() { disposals++; throw Error('cleanup failed') } }
  } }
  assert.equal(resolveComponents([pkg, { ...pkg }], catalog).size, 0)
  const slot = new ViewSlot(element, state.workspace, [pkg])
  assert.ok(slot.show(entry.id, catalog, state))
  const before = clears
  assert.equal(slot.show(entry.id, { ...catalog, entries: [] }, state), false)
  assert.equal(disposals, 1)
  assert.ok(clears > before)
  assert.equal(slot.show(entry.id, catalog, state), false)
  assert.ok(slot.show(entry.id, { ...catalog, revision: 2 }, state))
  assert.equal(slot.show(entry.id, catalog, state), false)
  assert.equal(disposals, 2)
})

test('mount failures and workspace mismatches clear panel content', () => {
  let cleared = 0
  const element = { replaceChildren() { cleared++ } } as HTMLElement
  const panel = new ViewSlot(element, state.workspace, [{ ...entry, api: 1, mount() { throw Error('unavailable') } }])
  assert.equal(panel.show(entry.id, catalog, state), false)
  assert.ok(cleared > 0)
  cleared = 0
  assert.equal(panel.show(entry.id, catalog, { ...state, workspace: 'other' }), false)
  assert.equal(cleared, 1)
})

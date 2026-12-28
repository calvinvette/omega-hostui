import assert from 'node:assert/strict'
import test from 'node:test'
import { compatible, digest, gatewayOrigin, parseSnapshot, stackClient } from '../src/registry/client.ts'
import { taskUrl } from '../src/pipeline/airflow.ts'

test('only a native build uses the configured HTTPS gateway', () => {
  assert.equal(gatewayOrigin(false, 'https://elsewhere.example'), '')
  assert.equal(gatewayOrigin(true, 'https://stack.example:9443/'), 'https://stack.example:9443')
  for (const invalid of [undefined, '', 'http://host', '//host', 'https://user@host', 'https://host/path',
    'https://host?token=x', 'https://host#fragment', 'https://host\\other', 'https://host:99999']) {
    assert.throws(() => gatewayOrigin(true, invalid))
  }
})

const release = { id: 'omega-stack', api: 1, digest, version: '1.0.0', action: 'pipeline.readiness' }
const approved = { workspace: 'stack', revision: 2, principal: 'operator', permissions: ['stack.execute'], entries: [release] }

test('validate the exact Stack action, digest and version, failing closed on conflicting entries', () => {
  assert.ok(compatible(parseSnapshot(approved)))
  for (const change of [{ api: 2 }, { version: '1.1.0' }, { digest: 'stale' }, { action: 'other' }]) {
    assert.equal(compatible({ ...approved, entries: [{ ...release, ...change }] }), false)
  }
  assert.equal(compatible({ ...approved, entries: [release, release] }), false)
  assert.equal(compatible({ ...approved, workspace: 'other' }), false)
  for (const revision of [-1, '2', null, 1.5]) assert.throws(() => parseSnapshot({ ...approved, revision }))
})

test('the proxy sends a scoped request, refuses redirects and cannot run on a disposed connection', async t => {
  const controller = new AbortController()
  const client = stackClient('local', controller.signal)
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    assert.equal(path, '/api/solutions/omega-stack/pipeline.readiness')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer local')
    return Response.json({ status: 'ok' })
  })
  assert.equal(await client.execute(), 'Pipeline ready')
  controller.abort()
  await assert.rejects(client.execute())
})

test('Airflow drill-down rejects denied, missing and unsafe destinations', async t => {
  const client = stackClient('local', new AbortController().signal)
  const urls = [null, 'javascript:alert(1)', 'http://untrusted.test', 'https://person:pass@airflow.test', 'https://airflow.test/dags/extract/grid']
  t.mock.method(client, 'resolveTask', async () => ({ url: urls.shift() }))
  for (let i = 0; i < 4; i++) assert.equal(await taskUrl(client, 'ev-45'), undefined)
  assert.equal(await taskUrl(client, 'ev-45'), 'https://airflow.test/dags/extract/grid')
  t.mock.method(client, 'resolveTask', async () => { throw new Error('Denied') })
  await assert.rejects(taskUrl(client, 'ev-45'))
})

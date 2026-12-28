import assert from 'node:assert/strict'
import test from 'node:test'
import { stackClient, parseSnapshot } from '../src/registry/client.ts'
import { identityConfig, credentialFor } from '../src/registry/identity.ts'

const subject = '3f773231-387c-4ac3-9a85-956732a85912'
const config = { issuer: 'https://host.example:8443/realms/omega', origin: 'https://host.example:8444',
  factory: 'https://host.example:8445', clientId: 'omega-hostui' }
const snapshot = { subject, workspace: 'stack', revision: 1, principal: 'viewer', permissions: ['views.read'], entries: [] }

test('browser configuration trusts only the HTTPS installation and known client', () => {
  assert.deepEqual(identityConfig(config), config)
  for (const patch of [{ issuer: 'http://host.example/realms/omega' }, { issuer: 'https://host.example/realms/master' },
    { clientId: 'omega-factory-ui' }, { origin: 'https://host.example@other.example/' },
    { factory: 'https://other.example' }, { origin: 'https://host.example/redirect' }, { factory: 'javascript:void(0)' }]) {
    assert.throws(() => identityConfig({ ...config, ...patch }))
  }
  assert.throws(() => parseSnapshot({ ...snapshot, subject: 'operator' }))
  assert.equal(parseSnapshot(snapshot).subject, subject)
})

test('refresh before a request, reject changed subjects and cancel before sending the credential', async t => {
  const auth = { subject, token: 'old', async updateToken(validity: number) {
    assert.ok(validity >= 10)
    this.token = 'renewed'
    return true
  } }
  const controller = new AbortController()
  const credential = credentialFor(auth)
  const client = stackClient(credential, controller.signal)
  const fetch = t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer renewed')
    assert.equal(init.redirect, 'error')
    return Response.json(snapshot)
  })
  assert.equal((await client.discover()).subject, subject)
  fetch.mock.mockImplementationOnce(async () => Response.json({ ...snapshot, subject: crypto.randomUUID() }))
  await assert.rejects(client.discover())
  auth.subject = crypto.randomUUID()
  await assert.rejects(client.discover())
  controller.abort()
  await assert.rejects(client.discover())
  assert.equal(fetch.mock.callCount(), 2)
})

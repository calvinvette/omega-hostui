import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer as http, request, type Server } from 'node:http'
import { test } from 'node:test'
import { createServer } from 'vite'
import configure from '../vite.config.ts'

async function listen(server: Server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Expected a loopback port')
  return address.port
}

test('Vite accepts the configured DNS name and only forwards user routes to a loopback gateway', async t => {
  const hits: string[] = []
  const upstream = http((req, res) => {
    hits.push(`${req.method} ${req.url}`)
    res.writeHead(204).end()
  })
  t.after(() => upstream.close())
  const port = await listen(upstream)
  const env = { command: 'serve', mode: 'test' } as const
  process.env.HOSTUI_ALLOWED_HOSTS = ' workstation.example.ts.net, , workstation.lan '
  process.env.HOSTUI_GATEWAY = 'http://not-loopback.example:3000'
  assert.throws(() => configure(env), /HOSTUI_GATEWAY/)
  process.env.HOSTUI_GATEWAY = ''
  assert.equal(configure(env).server?.proxy, undefined)
  process.env.HOSTUI_GATEWAY = `http://127.0.0.1:${port}`
  const config = configure(env)
  assert.deepEqual(config.preview?.allowedHosts, ['workstation.example.ts.net', 'workstation.lan'])
  const vite = await createServer({ ...config, configFile: false, appType: 'custom',
    server: { ...config.server, middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } })
  t.after(() => vite.close())
  const app = http((req, res) => vite.middlewares(req, res, () => res.writeHead(404).end()))
  t.after(() => app.close())
  const address = await listen(app)
  const check = (path: string, host = 'workstation.example.ts.net', method = 'GET') => new Promise<number | undefined>((resolve, reject) => {
    request({ host: '127.0.0.1', port: address, path, method, headers: { Host: `${host}:${address}` } }, response => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject).end()
  })
  const snapshot = '/v1/workspaces/stack/solutions'
  const readiness = '/api/solutions/omega-stack/pipeline.readiness'
  assert.equal(await check(snapshot, 'unlisted.example.ts.net'), 403)
  assert.equal(await check(snapshot), 204)
  assert.equal(await check(readiness, 'workstation.lan'), 204)
  assert.equal(await check('/v1/registrations', 'workstation.lan', 'POST'), 404)
  assert.equal(await check('/api/solutions/other/action'), 404)
  assert.deepEqual(hits, [`GET ${snapshot}`, `GET ${readiness}`])
})

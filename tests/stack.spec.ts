import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test as base, expect, type Page } from '@playwright/test'

interface Trial {
  url: string
  send: (command: string) => Promise<void>
}
const test = base.extend<{ trial: Trial }>({
  trial: async ({}, use) => {
    // The parent owns cleanup even when the child exits during setup. Keep the
    // disposable SQLite fixture off a busy disk when Linux provides tmpfs.
    const onDisk = () => mkdtemp(join(tmpdir(), 'omega-stack-fixture-'))
    const directory = process.platform === 'linux' && !process.env.TMPDIR
      ? await mkdtemp('/dev/shm/omega-stack-fixture-').catch(onDisk) : await onDisk()
    const server = spawn('python3', ['-B', 'tests/stack-fixture.py'], {
      stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, TMPDIR: directory },
    })
    const closed = new Promise<void>(resolve => server.once('close', () => resolve()))
    const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]()
    async function send(command: string) {
      server.stdin.write(command + '\n')
      expect((await lines.next()).value).toBe('done')
    }
    try {
      const url = (await lines.next()).value
      if (!url) throw Error('Stack fixture did not start')
      await use({ url, send })
    } finally {
      server.stdin.end()
      server.kill()
      await closed
      await rm(directory, { recursive: true, force: true })
    }
  },
})
test.skip(!process.env.STACK_INTEROP, 'Requires sibling omega-stack and production build')

async function connect(page: Page, token: string) {
  await page.getByLabel('Access token').fill(token)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
}

async function visit(page: Page, trial: Trial) {
  await page.goto(trial.url)
  await page.locator('nav').getByText('Solutions', { exact: true }).click()
  await connect(page, 'fixture')
  await expect(page.locator('nav').getByText('Omega Stack')).toHaveCount(1)
}

test('packaged apps can preflight user routes but still need authorization', async ({ trial, request }) => {
  const snapshot = trial.url + '/v1/workspaces/stack/solutions'
  const preflight = (url: string, origin: string, headers = 'authorization, content-type') =>
    request.fetch(url, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': headers } })
  for (const origin of ['capacitor://localhost', 'https://localhost']) {
    for (const url of [snapshot, trial.url + '/api/solutions/omega-stack/pipeline.readiness']) {
      const response = await preflight(url, origin)
      expect(response.status()).toBe(204)
      expect(response.headers()['access-control-allow-origin']).toBe(origin)
      expect(response.headers()['access-control-allow-credentials']).toBeUndefined()
      expect((await request.get(url, { headers: { Origin: origin } })).status()).toBe(403)
      const granted = await request.get(url, { headers: { Origin: origin, Authorization: 'Bearer fixture' } })
      expect(granted.status()).toBe(200)
      expect(granted.headers()['access-control-allow-origin']).toBe(origin)
    }
    expect((await preflight(trial.url + '/v1/registrations', origin)).status()).toBe(403)
    expect((await preflight(snapshot, origin, 'authorization, x-extra')).status()).toBe(403)
  }
  const denied = await preflight(snapshot, 'https://localhost.example')
  expect(denied.status()).toBe(403)
  expect(denied.headers()['access-control-allow-origin']).toBeUndefined()
})

test('suspension and network loss purge grants, and a role change is enforced on resume', async ({ trial, page }) => {
  await visit(page, trial)
  await expect(page.getByText('Check pipeline')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect(page.locator('nav').getByText('Omega Stack')).toHaveCount(0)
  await trial.send('demote')
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await page.locator('nav').getByText('Solutions', { exact: true }).click()
  await expect(page.getByLabel('Access token')).toHaveValue('')
  await connect(page, 'fixture')
  await expect(page.getByText(/No approved solution/)).toBeVisible()
  await expect(page.getByText('Check pipeline')).toHaveCount(0)
  await page.context().setOffline(true)
  await expect(page.getByText(/Reconnect to verify access/)).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByLabel('Access token')).toHaveValue('')
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain('fixture')
})

for (const order of ['court', 'messages'] as const) {
  test(`reference solutions work independently and together, starting with ${order}`, async ({ trial, page }, info) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await trial.send(`peers ${order}`)
    await visit(page, trial)
    const nav = page.locator('nav')
    const court = nav.getByText('Court Research')
    const messages = nav.getByText('Message Analysis')
    const panel = page.locator('.reference-view')
    if (order === 'court') {
      await expect(messages).toHaveCount(0)
      await court.click()
      await expect(panel).toContainText('Hearing 101')
      await expect(page.getByText('Open message timeline')).toHaveCount(0)
    } else {
      await expect(court).toHaveCount(0)
      await messages.click()
      await expect(panel.locator('article')).toHaveCount(2)
      await panel.getByLabel('Verified participant').selectOption('P01')
      await expect(panel.locator('article')).toHaveCount(1)
      await expect(panel).toContainText('Confirmed arrival')
      await expect(panel).not.toContainText('Different participant')
      await expect(panel).not.toContainText('Next day')
      await panel.getByLabel('Before (UTC)').fill('2026-12-17')
      await expect(panel).toContainText('Next day')
      await expect(panel).not.toContainText('Different participant')
    }
    await trial.send(order === 'court' ? 'peers both' : 'peers reverse')
    await expect(messages).toHaveCount(1, { timeout: 9000 })
    await expect(court).toHaveCount(1, { timeout: 9000 })
    await court.click()
    await page.getByRole('button', { name: 'Open message timeline' }).press('Enter')
    await expect(panel.getByLabel('Verified participant')).toHaveValue('P01')
    await expect(panel).toContainText('Confirmed arrival')
    await expect(panel.locator('article')).toHaveCount(1)
    await info.attach('W1 message timeline', { body: await page.screenshot(), contentType: 'image/png' })
    await panel.getByRole('button', { name: 'Open related cases' }).click()
    await expect(panel).toContainText('Hearing 101')
    await trial.send('peers incompatible')
    await expect(messages).toHaveCount(0, { timeout: 9000 })
    await expect(panel).toContainText('Hearing 101')
    await expect(panel.locator('button')).toHaveCount(0)
    await expect(nav.getByText('Omega Stack')).toHaveCount(1)
    expect(errors).toEqual([])
  })
}

test('links recheck source, target, expiry and caller without leaking previews', async ({ trial, request }) => {
  const headers = { Authorization: 'Bearer fixture' }
  const base = `${trial.url}/v1/workspaces/W1/links`
  const intent = { sourceRef: 'case-1', participantRef: 'P01', targetAction: 'messages.timeline.open.v1',
    from: '2026-12-15T00:00:00Z', to: '2026-12-16T00:00:00Z' }
  await trial.send('peers both')
  for (const change of [{ sourceRef: 'W2/case-1' }, { participantRef: 'P99' }, { to: intent.from }]) {
    const denied = await request.post(base, { headers, data: { ...intent, ...change } })
    expect(denied.status()).toBe(404)
    expect(await denied.json()).toEqual({})
  }
  for (const command of ['expire', 'deny', 'court', 'incompatible', 'same']) {
    await trial.send('peers both')
    const issued = await request.post(base, { headers, data: intent })
    expect(issued.status()).toBe(201)
    const { linkId } = await issued.json()
    const resolve = (auth = headers) => request.post(`${base}/${linkId}/resolve`, { headers: auth, data: {} })
    expect((await resolve({ Authorization: 'Bearer viewer' })).status()).toBe(404)
    if (command === 'same') expect((await resolve()).status()).toBe(200)
    else await trial.send(`peers ${command}`)
    const denied = await resolve()
    expect(denied.status()).toBe(404)
    expect(await denied.json()).toEqual({})
  }
})

test('narrowing record scope purges the active worklist and requires fresh authorization', async ({ trial, page }) => {
  await visit(page, trial)
  await page.locator('nav').getByText('Worklist').click()
  await expect(page.locator('tbody tr')).not.toHaveCount(0)
  await trial.send('restrict')
  await expect(page.getByText(/Access changed/)).toBeVisible({ timeout: 9000 })
  await expect(page.locator('tbody tr')).toHaveCount(0)
  await connect(page, 'fixture')
  await expect(page.locator('nav').getByText('Omega Stack')).toHaveCount(1)
  await page.locator('nav').getByText('Worklist').click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
})

test('Airflow opens only the selected attempt and cancels abandoned handoffs', async ({ trial, page }) => {
  const destination = 'https://airflow.example.test/dags/R1/extract/1'
  const lookup = '**/v1/workspaces/demo/errors/ev-45/airflow'
  await page.route(destination, route => route.fulfill({ contentType: 'text/html', body: '<h1>Task attempt</h1>' }))
  await trial.send('airflow')
  await visit(page, trial)
  await page.locator('nav').getByText('Pipeline monitor').click()
  await page.getByLabel('Active only').uncheck()
  const task = page.getByRole('button', { name: 'extract', exact: true })
  const open = page.getByRole('button', { name: 'Open Airflow task' })
  for (const status of [403, 404]) {
    await task.click()
    await page.route(lookup, route => route.fulfill({ status, json: {} }), { times: 1 })
    await open.click()
    await expect(page.getByText('Task unavailable.')).toBeVisible()
    await expect(page.getByText('Partial coverage')).toBeVisible()
    await task.click()
  }
  await task.click()
  // Hold the response until the attempt is closed. A late result must never navigate.
  const held = Promise.withResolvers<void>()
  const requested = Promise.withResolvers<void>()
  await page.route(lookup, async route => {
    requested.resolve()
    await held.promise
    await route.fulfill({ json: { url: destination } })
  }, { times: 1 })
  const canceled = page.waitForEvent('requestfailed', request => request.url().endsWith('/ev-45/airflow'))
  try {
    await open.click()
    await requested.promise
    await task.click()
    await canceled
  } finally { held.resolve() }
  await expect(open).toHaveCount(0)
  await task.click()
  await open.click()
  await expect(page).toHaveURL(destination)
  await expect(page.getByRole('heading', { name: 'Task attempt' })).toBeVisible()
})

test('an unavailable log preserves valid progress, and a foreign run clears the projection', async ({ trial, page }, info) => {
  await visit(page, trial)
  await page.route('**/v1/workspaces/demo/errors', route => route.fulfill({ status: 503, json: {} }))
  let foreign = false
  await page.route('**/v1/workspaces/demo/runs/R1', async route => {
    const response = await route.fetch()
    const run = await response.json()
    await route.fulfill({ json: { ...run, workspaceId: foreign ? 'forbidden' : 'demo', stale: true, taskState: 'success' } })
  })
  const nav = page.locator('nav')
  await nav.getByText('Pipeline monitor').click()
  await expect(page.getByText('Partial coverage')).toBeVisible()
  await expect(page.getByText(/Stale projection · Last updated/)).toBeVisible()
  await expect(page.getByText('All required outputs available')).toBeVisible()
  await expect(page.getByText(/Error log unavailable/)).toBeVisible()
  await expect(page.getByLabel('Filter errors')).toHaveCount(0)
  await info.attach('Independent progress during a log outage', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
  foreign = true
  await nav.getByText('Worklist', { exact: true }).click()
  await nav.getByText('Pipeline monitor').click()
  await expect(page.getByText(/Run status unknown/)).toBeVisible()
  await expect(page.getByText('Registry extract')).toHaveCount(0)
})

test('only opted-in analysts can record and review an issue, including a duplicate replay', async ({ trial, page, request }) => {
  const path = `${trial.url}/v1/workspaces/demo/notifications`
  const viewer = { Authorization: 'Bearer viewer' }
  expect((await request.get(path, { headers: viewer })).status()).toBe(403)
  expect((await request.post(path, { headers: viewer, data: { enabled: true } })).status()).toBe(403)
  await visit(page, trial)
  await page.locator('nav').getByText('Pipeline monitor').click()
  const enable = page.getByLabel('Receive pipeline alerts')
  await expect(enable).not.toBeChecked()
  await enable.check()
  const replay = page.getByRole('button', { name: 'Replay R1 alert' })
  await replay.click()
  await expect(page.getByText(/0 received · 1 pending/)).toBeVisible()
  await replay.click()
  await expect(replay).toBeEnabled()
  await trial.send('deliver')
  await expect(page.getByText(/Trial inbox · 1 received$/)).toBeVisible()
  await page.getByRole('button', { name: /Review R1/ }).click()
  await expect(page.getByLabel('Filter errors')).toHaveValue('corr-7')
  await expect(page.getByText(/EXTRACT_FAILED · corr-7/)).toBeVisible()
  await expect(page.getByText('Open Airflow task')).toHaveCount(0)
  await enable.uncheck()
  await expect(replay).toHaveCount(0)
  await expect(page.locator('nav').getByText('Omega Stack')).toHaveCount(1)
})

test('Stack discovery, execution, revocation, recovery and crash', async ({ page, request, trial }) => {
  test.setTimeout(60000)
  const { url, send } = trial
  const action = `${url}/api/solutions/omega-stack/pipeline.readiness`
  expect((await request.get(action)).status()).toBe(403)
  expect((await request.get(`${url}/api/registry`)).status()).toBe(403)
  expect((await request.post(`${url}/v1/registrations`, { headers: { Authorization: 'Bearer fixture' }, data: {} })).status()).toBe(403)
  await page.addInitScript(() => {
    const tools = new Map()
    Object.defineProperty(navigator, 'modelContext', { value: {
      registerTool: (tool: { name: string }) => tools.set(tool.name, tool),
      unregisterTool: (name: string) => tools.delete(name),
    } })
    Object.assign(window, { tools })
  })
  await page.goto(url)
  await page.locator('nav').getByText('Solutions').click()
  const check = page.getByRole('button', { name: 'Check pipeline' })
  const item = page.locator('nav').getByText('Omega Stack')
  await expect(check).toHaveCount(0)
  await connect(page, 'fixture')
  await expect(item).toHaveCount(1)
  await item.click()
  await check.click()
  await expect(page.getByText('Pipeline ready', { exact: true })).toBeVisible()
  const result = await page.evaluate('window.tools.get("omega_stack_readiness").execute()')
  expect(result).toMatchObject({ content: [{ text: 'Pipeline ready' }] })
  await send('revoke')
  expect((await request.get(action, { headers: { Authorization: 'Bearer fixture' } })).status()).toBe(404)
  await expect(check).toHaveCount(0, { timeout: 9000 })
  await expect(item).toHaveCount(0)
  expect(await page.evaluate('window.tools.size')).toBe(0)
  await send('restore')
  await expect(check).toBeVisible({ timeout: 9000 })
  await send('fail')
  await check.click()
  await expect(page.getByText('Pipeline unavailable', { exact: true })).toBeVisible()
  await send('stop')
  await expect(check).toHaveCount(0, { timeout: 9000 })
  await expect(page.getByText('Bundled sample solution')).toBeVisible()
})

test('shared queries restore column order and page, recheck access and close on revocation', async ({ page, browser, request, trial }, info) => {
  const { url } = trial
  const viewer = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const tablet = await browser.newPage({ viewport: { width: 820, height: 1180 }, hasTouch: true, reducedMotion: 'reduce' })
  try {
    await page.goto(url)
    await page.locator('nav').getByText('Solutions').click()
    await connect(page, 'fixture')
    await expect(page.locator('nav').getByText('Omega Stack')).toBeVisible()
    await page.locator('nav').getByText('Worklist').click()
    await page.getByText('Columns', { exact: true }).click()
    await page.getByLabel('Move Record right').click()
    await page.getByText('Columns', { exact: true }).click()
    await page.getByLabel('Rows').selectOption('3')
    await page.getByLabel('Next page').click()
    await page.getByLabel('View name').fill('Investigation')
    await page.getByRole('button', { name: 'Save view' }).click()
    await page.getByRole('button', { name: 'Share view' }).click()
    const link = await page.getByLabel('Shared view link').inputValue()
    await page.locator('nav').getByText('Calendar').click()
    await page.locator('nav').getByText('Worklist').click()
    await page.getByLabel('Saved views').selectOption('Investigation')
    await expect(page.getByText('Page 2 of 2')).toBeVisible()
    await tablet.goto(link)
    await tablet.getByLabel('Access token').fill('fixture')
    await tablet.getByRole('button', { name: 'Connect', exact: true }).tap()
    await expect(tablet.getByText('Page 2 of 2')).toBeVisible()
    await expect(tablet.locator('th').nth(1)).toContainText('Type')
    await tablet.getByRole('link', { name: 'Skip to content' }).focus()
    await tablet.keyboard.press('Enter')
    await expect(tablet.getByRole('main')).toBeFocused()
    expect(tablet.url()).toBe(link)
    await info.attach('Shared worklist on tablet', { body: await tablet.screenshot(), contentType: 'image/png' })
    await viewer.goto(link)
    await expect(viewer.locator('tbody')).toHaveCount(0)
    await connect(viewer, 'viewer')
    await expect(viewer.getByText('2 records', { exact: true })).toBeVisible()
    await expect(viewer.locator('th').nth(1)).toContainText('Type')
    await expect(viewer.locator('tbody tr')).toHaveCount(2)
    await expect(viewer.getByText('Share view')).toHaveCount(0)
    await info.attach('Scoped worklist on phone', { body: await viewer.screenshot(), contentType: 'image/png' })
    await viewer.getByLabel('Open menu').tap()
    await expect(viewer.getByLabel('Close menu')).toBeFocused()
    await viewer.keyboard.press('Escape')
    await expect(viewer.getByLabel('Open menu')).toBeFocused()
    await viewer.getByLabel('Compare with').selectOption('calendar')
    await viewer.getByLabel('Close comparison').press('Enter')
    await expect(viewer.getByLabel('Compare with')).toBeFocused()
    const headers = { Authorization: 'Bearer viewer' }
    expect((await request.post(`${url}/v1/workspaces/demo/views`, { headers, data: {} })).status()).toBe(403)
    expect((await request.get(`${url}/api/solutions/omega-stack/pipeline.readiness`, { headers })).status()).toBe(404)
    await page.getByText('Stop sharing').click()
    await expect(viewer.getByText('Shared view unavailable.')).toBeVisible({ timeout: 7000 })
    await expect(viewer.locator('tbody')).toHaveCount(0)
    await page.getByText('Delete view').click()
    await expect(page.getByText('Deleted Investigation.')).toBeVisible()
    await expect(tablet.getByText('Shared view unavailable.')).toBeVisible({ timeout: 7000 })
    await expect(tablet.locator('tbody')).toHaveCount(0)
  } finally { await Promise.all([viewer.close(), tablet.close()]) }
})

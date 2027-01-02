import { expect, test as base, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

type Gateway = { url: string; demote: () => void; withdraw: () => Promise<void> }
const test = base.extend<{ gateway: Gateway }>({
  gateway: async ({}, use) => {
    const folder = await mkdtemp(join(tmpdir(), 'omega-ask-'))
    const config = join(folder, 'ask.json')
    const agent = createServer(async (req, res) => {
      let raw = ''
      for await (const chunk of req) raw += chunk
      const body = JSON.parse(raw)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        answer: `## Findings\n\n**${body.addendum || 'Summary'}** [^x]\n\n- First point\n- Second point\n\n<img src=x onerror=alert(1)> [unsafe](javascript:alert)`,
        citations: [{ documentId: 'guide', id: 'x', locator: '§ 3', quote: 'Morning review' }],
      }))
    })
    agent.listen(0, '127.0.0.1')
    await once(agent, 'listening')
    const address = agent.address()
    if (!address || typeof address === 'string') throw Error('No test agent')
    await writeFile(config, JSON.stringify({
      documents: [{ id: 'guide', name: 'Handbook.md', text: 'Morning review' }],
      servers: ['east', 'west'].map(id => ({ id, name: `Index ${id}`,
        url: `http://127.0.0.1:${address.port}/${id}`, tools: ['find'] })),
      agents: [{ id: 'reader', name: 'Document reader', type: 'reader' },
        { id: 'graph', name: 'Research', type: 'graphrag', url: `http://127.0.0.1:${address.port}/`,
          servers: ['east', 'west'], defaultDocuments: ['guide'], systemPrompt: 'Cite accessible sources', allowAddendum: true }],
    }))
    const child = spawn('python3', ['-u', 'tests/stack-fixture.py'], {
      env: { ...process.env, HOSTUI_ASK_CONFIG: config }, stdio: ['pipe', 'pipe', 'inherit'],
    })
    try {
      const [url] = await once(createInterface({ input: child.stdout }), 'line')
      await use({ url, demote: () => { child.stdin.write('demote\n') }, withdraw: () => writeFile(config, '{}') })
    } finally {
      child.stdin.end()
      if (child.exitCode === null) await once(child, 'exit')
      agent.close()
      await rm(folder, { recursive: true, force: true })
    }
  },
})

test.skip(process.env.STACK_INTEROP !== '1', 'Requires the sibling Stack gateway')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const input = (page: Page) => page.getByRole('textbox', { name: 'Question' })
async function connect(page: Page, url: string, token = 'fixture') {
  await page.goto(url)
  await button(page, 'Solutions').click()
  await page.getByLabel('Access token').fill(token)
  await button(page, 'Connect').click()
  await expect(button(page, 'Disconnect')).toBeVisible()
  await button(page, 'Worklist').click()
}

async function send(page: Page, question: string) {
  await input(page).fill(question)
  await input(page).press('Enter')
  await expect(page.getByRole('log').getByText(question, { exact: true }).last()).toBeVisible()
  await expect(input(page)).toHaveValue('')
}

test('worklist, filename completion and the detached dialog share a single selection until revocation', async ({ page, gateway }) => {
  await connect(page, gateway.url)
  await page.getByLabel('Select Intake confirmation').check()
  await button(page, 'AskΩ').click({ timeout: 4000 })
  await expect(button(page, 'Remove Intake confirmation.eml')).toBeVisible()
  await input(page).fill('Check @file tra')
  await expect(page.getByRole('option', { name: 'File transfer.txt' })).toBeVisible()
  await input(page).press('Enter')
  await expect(page.getByLabel('Select File transfer')).toBeChecked()
  await expect(input(page)).toHaveValue(/File transfer\.txt/)
  const opening = page.waitForEvent('popup')
  await button(page, 'Pop out').click()
  const popup = await opening
  await expect(input(popup)).toHaveValue(/File transfer\.txt/)
  await page.getByLabel('Select Review call').check()
  await expect(button(popup, 'Remove Review call.txt')).toBeVisible()
  await button(popup, 'Remove File transfer.txt').click()
  await expect(page.getByLabel('Select File transfer')).not.toBeChecked()
  await send(popup, 'Which documents are ready?')
  await expect(popup.getByText('Discussed the outstanding document.', { exact: false }).first()).toBeVisible()
  await button(popup, 'Dock').click()
  await expect.poll(() => popup.isClosed()).toBe(true)
  await button(page, 'Expand').click()
  await expect(page.getByRole('dialog', { name: 'AskΩ' })).toHaveCSS('width', `${page.viewportSize()!.width}px`)
  await button(page, 'Restore').click()
  const again = page.waitForEvent('popup')
  await button(page, 'Pop out').click()
  const second = await again
  gateway.demote()
  await expect.poll(() => second.isClosed(), { timeout: 12000 }).toBe(true)
  await expect(button(page, 'AskΩ')).toHaveCount(0)
})

test('withdrawing a static document clears visible chat even without a role change', async ({ page, gateway }) => {
  await connect(page, gateway.url)
  await button(page, 'AskΩ').click()
  await input(page).fill('@hand')
  await input(page).press('Enter')
  await expect(button(page, 'Remove Handbook.md')).toBeVisible()
  await send(page, 'From the guide?')
  await expect(page.getByRole('log')).toContainText('Morning review')
  await gateway.withdraw()
  await expect(page.getByRole('dialog', { name: 'AskΩ' })).toHaveCount(0, { timeout: 9000 })
  await expect(button(page, 'AskΩ')).toHaveCount(0)
})

test('MRU retains one copy of each question, restores draft, and permanent threads survive reconnect', async ({ page, gateway }) => {
  await connect(page, gateway.url)
  await page.getByLabel('Select Intake confirmation').check()
  await button(page, 'AskΩ').click({ timeout: 4000 })
  for (const q of ['First?', 'Second?', 'Third?', 'Second?']) await send(page, q)
  await input(page).fill('Draft')
  for (const expected of ['Second?', 'Third?', 'First?']) {
    await input(page).press('ArrowUp')
    await expect(input(page)).toHaveValue(expected)
  }
  for (const expected of ['Third?', 'Second?', 'Draft']) {
    await input(page).press('ArrowDown')
    await expect(input(page)).toHaveValue(expected)
  }
  await button(page, 'New chat').click()
  await expect(page.getByRole('log').getByText('First?')).toHaveCount(0)
  await connect(page, gateway.url)
  await button(page, 'AskΩ').click()
  await button(page, 'Chat history').click()
  await page.getByRole('button', { name: /First\?/ }).click()
  await expect(page.getByRole('log').getByText('Second?', { exact: true })).toHaveCount(2)
})

test('settings respect agent policy and user vs session scopes, and GraphRAG footnotes are safe', async ({ page, gateway }) => {
  await connect(page, gateway.url)
  await button(page, 'AskΩ').click({ timeout: 4000 })
  await page.getByLabel('Agent', { exact: true }).selectOption('graph')
  await expect(page.getByText('Handbook.md', { exact: true }).first()).toBeVisible()
  await button(page, 'AskΩ settings').click()
  await page.getByLabel('Default corner').selectOption('top-left')
  await page.getByLabel('Apply to').selectOption('user')
  await page.getByLabel('Prompt addendum').fill('Saved style')
  await page.getByLabel('Pin Review call.txt').check()
  await button(page, 'Save settings').click()
  await expect(page.getByText('Review call.txt', { exact: true }).first()).toBeVisible()
  await button(page, 'AskΩ settings').click()
  await page.getByLabel('Apply to').selectOption('session')
  await page.getByLabel('Prompt addendum').fill('Session style')
  await button(page, 'Save settings').click()
  await send(page, 'Find the review')
  const log = page.getByRole('log')
  await expect(log.getByRole('heading', { name: 'Findings' })).toBeVisible()
  await expect(log.locator('strong').getByText('Session style')).toBeVisible()
  await expect(log.locator('img,script,[href^="javascript:"]')).toHaveCount(0)
  await log.getByRole('button', { name: 'Citation 1' }).click()
  await expect(log.getByText('Morning review')).toBeVisible()
  await connect(page, gateway.url)
  const launcher = button(page, 'AskΩ')
  await expect(launcher).toHaveAttribute('data-corner', 'top-left')
  await launcher.click()
  await page.getByLabel('Agent', { exact: true }).selectOption('graph')
  await send(page, 'Show saved settings')
  await expect(log.locator('strong').getByText('Saved style')).toBeVisible()
})

test('account MCP choices persist across browsers and session changes only affect that connection', async ({ page, gateway, browser }) => {
  const settings = async (target: Page) => {
    await connect(target, gateway.url)
    await button(target, 'AskΩ').click()
    await target.getByRole('dialog').getByRole('combobox').selectOption({ label: 'Research' })
    await button(target, 'AskΩ settings').click()
  }
  const server = (target: Page, side: string) => target.getByRole('checkbox', { name: `Index ${side}` })
  await settings(page)
  for (const side of ['east', 'west']) await server(page, side).check()
  await button(page, 'Save settings').click()
  await expect(input(page)).toBeVisible()
  await button(page, 'AskΩ settings').click()
  await page.getByLabel('Apply to').selectOption('session')
  for (const side of ['east', 'west']) await server(page, side).uncheck()
  await button(page, 'Save settings').click()
  // The fake endpoint only handles inference. Contacting a deselected server fails this turn.
  await send(page, 'Only use the handbook')
  await expect(page.getByRole('log')).toContainText('Findings')
  await button(page, 'AskΩ settings').click()
  await expect(server(page, 'east')).not.toBeChecked()
  const other = await browser.newPage()
  try {
    await settings(other)
    for (const side of ['east', 'west']) await expect(server(other, side)).toBeChecked()
    await button(other, 'Cancel').click()
    await input(other).press('ArrowUp')
    await expect(input(other)).toHaveValue('')
    await button(other, 'Chat history').click()
    await other.getByRole('button', { name: /Only use the handbook/ }).click()
    await expect(other.getByRole('log')).toContainText('Findings')
  } finally { await other.close() }
})

test('viewer has no launcher and an operator can drag the launcher without opening it', async ({ page, gateway }) => {
  await connect(page, gateway.url, 'viewer')
  await expect(button(page, 'AskΩ')).toHaveCount(0)
  await connect(page, gateway.url)
  const launcher = button(page, 'AskΩ')
  await expect(launcher).toBeVisible()
  const bounds = (await launcher.boundingBox())!
  expect(bounds.x).toBeGreaterThan(page.viewportSize()!.width - 100)
  await page.mouse.move(bounds.x + 10, bounds.y + 10)
  await page.mouse.down()
  await page.mouse.move(340, 320, { steps: 8 })
  await page.mouse.up()
  expect((await launcher.boundingBox())!.x).toBeLessThan(360)
  await expect(page.getByRole('dialog', { name: 'AskΩ' })).toHaveCount(0)
  await launcher.click()
  await expect(input(page)).toBeVisible()
})

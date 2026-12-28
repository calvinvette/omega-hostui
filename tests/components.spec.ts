import { expect, test } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'

test('Angular mounts once, receives linked selections and releases the view', async ({ page }) => {
  await page.goto('/')
  await page.locator('nav').getByText('Solutions').click()
  await page.getByText('Load Angular').click()
  await expect(page.getByText('0 selected', { exact: true })).toBeVisible()
  await page.getByLabel('Compare with').selectOption('worklist')
  await page.locator('.secondary tbody input').first().check()
  await expect(page.locator('.panel strong').filter({ hasText: '1 selected' })).toHaveCount(1)
  await page.getByText('Unload Angular').click()
  await expect(page.locator('.panel strong').filter({ hasText: '1 selected' })).toHaveCount(0)
})

test('draw a wall, mark the playhead and export the same plan in three perspectives', async ({ page }) => {
  await page.goto('/')
  await page.locator('nav').getByText('Floorplan').click()
  await page.getByLabel('Floorplan tool').selectOption('wall')
  await page.getByText('Place point').click()
  await page.getByRole('spinbutton', { name: 'X' }).fill('7')
  await page.getByText('Place point').click()
  await page.getByLabel('Floorplan tool').selectOption('mark')
  await page.getByLabel('Fast forward one hour').click()
  await page.getByText('Place point').click()
  for (const mode of ['plan', 'isometric', 'shaded']) {
    await page.getByLabel('Floorplan perspective').selectOption(mode)
    await expect(page.locator('.spatial-list [aria-pressed=true]')).toHaveText('Inferred position 2')
  }
  const download = page.waitForEvent('download')
  await page.getByText('Export coordinates').click()
  const plan = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(plan.walls.at(-1)).toEqual([[5, 4], [7, 4]])
  expect(plan.events[0]).toMatchObject({ floor: [7, 4], inferred: true, at: '2026-12-15T01:00:00.000Z' })
  await page.getByText('Undo').click()
  await expect(page.getByText('Inferred position 2')).toHaveCount(0)
})

for (const theme of ['light', 'dark'] as const) {
  test(`tablet keyboard and ${theme} theme accessibility`, async ({ page }, info) => {
    test.setTimeout(60000)
    await page.setViewportSize({ width: 1024, height: 850 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/')
    await page.keyboard.press('Tab')
    await expect(page.getByText('Skip to content')).toBeFocused()
    const nav = page.locator('nav')
    const results = []
    for (const label of ['Pipeline monitor', 'Solutions', 'Worklist', 'Calendar', 'Timeline', 'Message replay', 'Map', 'Graph', 'Floorplan', 'Spreadsheet', 'Presentation']) {
      await nav.getByRole('button', { name: label, exact: true }).press('Enter')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(label)
      await expect(page.locator('.panel:visible .card').first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024)
      const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const violations = report.violations.map(item => [item.id, item.nodes.map(node => node.target)])
      results.push({ label, passedRules: report.passes.length, violations,
        needsReview: report.incomplete.map(item => ({ rule: item.id, targets: item.nodes.map(node => node.target) })) })
      expect.soft(violations, label).toEqual([])
      await info.attach(`${label}-${theme}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
    }
    await info.attach(`accessibility-${theme}.json`, {
      body: Buffer.from(JSON.stringify({ theme, results }, null, 2)), contentType: 'application/json',
    })
  })
}

import { expect, test } from '@playwright/test'
import Excel from 'exceljs'

test('large workbook edits cross pages and preserve formulas and other sheets', async ({ page }) => {
  const source = new Excel.Workbook()
  const sheet = source.addWorksheet('Ledger')
  sheet.getCell('A1').value = 3
  sheet.getCell('B1').value = { formula: 'A1+1', result: 4 }
  sheet.getCell('AE103').value = 'Original'
  source.addWorksheet('Notes').getCell('A1').value = 'Untouched'
  const buffer = Buffer.from(await source.xlsx.writeBuffer())
  await page.goto('/')
  await page.locator('nav').getByText('Spreadsheet').click()
  const choose = page.getByLabel('Open XLSX')
  await choose.setInputFiles({ name: 'broken.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('broken') })
  await expect(page.getByRole('alert')).toContainText('Could not open')
  await choose.setInputFiles({ name: 'ledger.xlsx', mimeType: 'application/octet-stream', buffer })
  await expect(page.getByLabel('Ledger B1', { exact: true })).not.toBeEditable()
  await page.getByLabel('Ledger A1', { exact: true }).fill('7')
  for (const direction of ['rows', 'rows', 'columns', 'columns']) {
    await page.getByRole('button', { name: `Next ${direction}` }).click()
  }
  await page.getByLabel('Ledger AE103').fill('=literal')
  await page.getByLabel('Worksheet', { exact: true }).selectOption({ label: 'Notes' })
  await expect(page.getByLabel('Notes A1')).toHaveValue('Untouched')
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download XLSX' }).click()
  const result = new Excel.Workbook()
  await result.xlsx.readFile(await (await downloaded).path())
  expect(result.getWorksheet('Ledger')!.getCell('A1').value).toBe(7)
  expect(result.getWorksheet('Ledger')!.getCell('B1').formula).toBe('A1+1')
  expect(result.getWorksheet('Ledger')!.getCell('AE103').value).toBe('=literal')
  expect(result.getWorksheet('Notes')!.getCell('A1').value).toBe('Untouched')
})

test('presentation viewer pins a published Slides origin and disposes the sandbox', async ({ page }) => {
  await page.route('https://docs.google.com/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Example deck</h1>' }))
  await page.goto('/')
  await page.locator('nav').getByText('Presentation').click()
  const input = page.getByLabel('Published Google Slides link')
  const open = page.getByRole('button', { name: 'Open presentation' })
  const frame = page.getByTitle('Google Slides presentation')
  await input.fill('https://docs.google.com.untrusted.invalid/presentation/d/e/example/pub')
  await open.click()
  await expect(frame).toHaveCount(0)
  await expect(page.getByRole('alert')).toBeVisible()
  await input.fill('https://docs.google.com/presentation/d/e/example/pub?start=true#test')
  await open.click()
  await expect(frame).toHaveAttribute('src', 'https://docs.google.com/presentation/d/e/example/embed')
  await expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer')
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin')
  await expect(frame.contentFrame().getByRole('heading')).toHaveText('Example deck')
  await page.getByRole('button', { name: 'Close presentation' }).click()
  await expect(frame).toHaveCount(0)
})

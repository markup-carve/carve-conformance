import { test, expect } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
const summary = existsSync('dist/0.2-summary.json') ? JSON.parse(readFileSync('dist/0.2-summary.json')) : null

test('the Carve 0.2 page shows every reader, the pins and the differences', async ({ page }) => {
  test.skip(!summary, 'Carve 0.2 was not measured')
  await page.goto('/')
  await page.getByRole('link', { name: 'Carve 0.2', exact: true }).click()
  await expect(page.locator('#status')).toContainText(`${summary.totals.passed} comparisons passed`)
  await expect(page.locator('#readers-table tbody tr')).toHaveCount(summary.tools.length)
  await expect(page.locator('#pins dd')).toHaveCount(1 + Object.keys(summary.engines).length)
  await expect(page.locator('#engine-differences details')).toHaveCount(Object.values(summary.agreement.engines).reduce((n, e) => n + e.differences.length, 0))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('a run without a 0.2 report says so, and evidence stays text', async ({ page }) => {
  await page.route('**/0.2-summary.json', route => route.fulfill({ status: 404 }))
  await page.goto('/0.2.html')
  await expect(page.locator('#status')).toHaveText('Carve 0.2 was not measured in this report.')
  test.skip(!summary, 'Carve 0.2 was not measured')
  const payload = '<img src=x onerror="window.injected=true">'
  const changed = { ...summary, djot: undefined, commonmark: { ...summary.commonmark, mismatches: [], disagreements: [{ example: 1, section: payload, stage: 'import', input: payload, status: { javascript: 'match' }, outputs: { javascript: { carve: payload, html: payload } } }] } }
  await page.unroute('**/0.2-summary.json')
  await page.route('**/0.2-summary.json', route => route.fulfill({ json: changed }))
  await page.reload()
  await page.locator('#suite-findings summary').click()
  await expect(page.locator('#suite-findings pre').first()).toHaveText(payload)
  expect(await page.evaluate(() => window.injected)).toBeUndefined()
})

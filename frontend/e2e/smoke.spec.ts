import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('home renders, passes axe, sends no POSTs', async ({ page }) => {
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST') posts.push(r.url())
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
  expect(posts).toEqual([])
})

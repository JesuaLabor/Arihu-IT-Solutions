import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations, mockProjects, noSidewaysScroll, visit } from './helpers.ts'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const search = (page: Page) => page.getByRole('dialog', { name: 'Search this website' })

test.beforeEach(({ page }) => mockProjects(page))

test('a flat bar at the top, a floating pill once the page scrolls, and nothing on the page moves', async ({ page }) => {
  await visit(page, '/services')
  const header = page.getByRole('banner')
  const bar = header.locator('.bar')
  await expect(header).toHaveCSS('background-color', 'rgb(20, 23, 22)')
  await expect(header).toHaveCSS('border-bottom', '1px solid rgba(255, 255, 255, 0.1)')
  await expect(header.getByRole('link', { name: 'Book a consultation' })).toHaveCSS('background-color', 'rgb(158, 230, 0)')
  expect(await bar.boundingBox()).toMatchObject({ y: 0, width: 1024 })
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.evaluate(() => scrollTo(0, 1500))
  await expect.poll(() => bar.boundingBox()).toMatchObject({ y: 12, width: 928, height: 50 })
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height)
  await expectNoViolations(page)
  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(async () => (await bar.boundingBox())!.width).toBe(1024)
})

const rows = (page: Page) => nav(page).locator('.drop-panel a:visible')

test('the menus open one at a time, go where they say and close', async ({ page }) => {
  await visit(page, '/about')
  const services = nav(page).getByRole('button', { name: 'Services' })
  const projects = nav(page).getByRole('button', { name: 'Projects' })
  await services.focus()
  await page.keyboard.press('Enter')
  await expect(rows(page)).toHaveText([/^Managed IT services/, /^Cloud and infrastructure/, /^Custom software development/, /^Cybersecurity/, /^Tabulation Solutions/, 'All services'])
  await expectNoViolations(page)
  for (let i = 0; i < 7; i++) await page.keyboard.press('Tab')
  await expect(projects).toBeFocused()
  await expect(services).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Enter')
  await expect(rows(page)).toHaveText([/^Records system/, /^Office cloud move/, /^Office sign/, 'All projects', 'Ask for a quote', 'Try the tabulation'])
  await expectNoViolations(page)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(rows(page)).toHaveCount(0)
  await expect(projects).toBeFocused()
})

test('tabbing through the header leaves the page where it is', async ({ page }) => {
  await visit(page, '/')
  await page.evaluate(() => {
    scrollTo(0, 1500)
    document.querySelector<HTMLElement>('.logo-link')!.focus({ preventScroll: true })
  })
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  await expect(page.getByRole('banner').getByRole('button', { name: 'Search' })).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(1500)
})

test('with a mouse the menus open on hover, survive a click and the way down, and close behind it', async ({ page }) => {
  await visit(page, '/about')
  const services = nav(page).getByRole('button', { name: 'Services' })
  await services.hover()
  await expect(rows(page)).toHaveCount(6)
  await services.click()
  await expect(rows(page)).toHaveCount(6)
  const from = (await services.boundingBox())!
  await page.mouse.move(from.x + 30, from.y + 120, { steps: 40 })
  await expect(rows(page)).toHaveCount(6)
  await page.mouse.move(700, 600)
  await expect(rows(page)).toHaveCount(0)
  await services.hover()
  await rows(page).filter({ hasText: 'Cybersecurity' }).click()
  await expect(page).toHaveURL(/\/services#cybersecurity$/)
  await expect(services).toHaveAttribute('aria-expanded', 'false')
})

test.describe('a wide touch screen', () => {
  test.use({ hasTouch: true })
  test('taps open and close the menus', async ({ page }) => {
    await visit(page, '/about')
    const services = nav(page).getByRole('button', { name: 'Services' })
    await services.tap()
    await expect(rows(page)).toHaveCount(6)
    await services.tap()
    await expect(rows(page)).toHaveCount(0)
    await services.tap()
    await page.touchscreen.tap(900, 600)
    await expect(rows(page)).toHaveCount(0)
  })
})

test('without projects the menu still leads to the page', async ({ page }) => {
  await page.route('**/api/projects/', (r) => r.abort())
  await visit(page, '/about')
  await nav(page).getByRole('button', { name: 'Projects' }).hover()
  await expect(rows(page)).toHaveText(['All projects', 'Ask for a quote', 'Try the tabulation'])
  await rows(page).last().click()
  await expect(page).toHaveURL(/\/#tabulation$/)
})

for (const width of [1440, 375])
  test(`search at ${width}: type, see, open, close`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await visit(page, '/')
    const button = page.getByRole('banner').getByRole('button', { name: 'Search' })
    const menu = page.getByRole('button', { name: 'Menu' })
    const open = async () => {
      if (width < 1024) await menu.click()
      await button.click()
    }
    await open()
    await expect(search(page).getByRole('textbox')).toBeFocused()
    await expectNoViolations(page)
    await page.keyboard.type('records')
    await expect(search(page).getByRole('link')).toHaveText([/^Records system/])
    await expect(search(page).getByRole('status')).toHaveText('1 result')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/projects\/records-system$/)
    await expect(search(page)).toBeHidden()

    await open()
    await page.keyboard.type('zzzz')
    await expect(search(page).getByText('Nothing found.')).toBeVisible()
    expect(await noSidewaysScroll(page)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(search(page)).toBeHidden()
    await expect(width < 1024 ? menu : button).toBeFocused()
  })

/** The heading is clear of the floating bar, and near the top. */
async function expectClear(page: Page, heading: string) {
  const h = page.getByRole('main').getByRole('heading', { name: heading, exact: true })
  await expect
    .poll(async () => {
      const bar = (await page.getByRole('banner').locator('.bar').boundingBox())!
      const gap = (await h.boundingBox())!.y - (bar.y + bar.height)
      return bar.y === 12 && gap >= 4 && gap < 200 ? 'clear' : `bar at ${bar.y}, gap ${gap}`
    })
    .toBe('clear')
}

test('links in the header land with the heading clear of the bar', async ({ page }) => {
  await visit(page, '/')
  const go = async (menu: string, link: string) => {
    await nav(page).getByRole('button', { name: menu }).focus()
    await page.keyboard.press('Enter')
    await rows(page).filter({ hasText: link }).focus()
    await page.keyboard.press('Enter')
  }
  await go('Services', 'Cybersecurity')
  await expectClear(page, 'Cybersecurity')
  await nav(page).getByRole('button', { name: 'Services' }).hover()
  await rows(page).filter({ hasText: 'Cloud and infrastructure' }).click()
  await expectClear(page, 'Cloud and infrastructure')
  await go('Projects', 'Try the tabulation')
  await expectClear(page, 'Be the fifth judge.')
})

for (const width of [1440, 375])
  test(`search works with the mouse on a scrolled page at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await visit(page, '/')
    const open = async () => {
      await page.evaluate(() => scrollTo(0, 1500))
      await expect(page.locator('.floating')).toHaveCount(1)
      if (width < 1024) await page.getByRole('button', { name: 'Menu' }).click()
      await page.getByRole('banner').getByRole('button', { name: 'Search' }).click()
    }
    await open()
    await search(page).getByRole('button', { name: 'Close search' }).click({ timeout: 3000 })
    await expect(search(page)).toBeHidden()
    await open()
    await page.keyboard.type('reserve')
    await search(page).getByRole('link').first().click({ timeout: 3000 })
    await expect(page).toHaveURL(/\/faq#reserve$/)
    await expectClear(page, (await page.locator('#reserve h2').textContent())!)
  })

for (const width of [320, 360, 375, 768])
  test(`at ${width} the links are in a menu and the header keeps its button on one line`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await visit(page, '/')
    const header = page.getByRole('banner')
    const menu = page.getByRole('button', { name: 'Menu' })
    const cta = header.getByRole('link', { name: 'Book a consultation' })
    const middle = async (l: typeof cta) => ((b) => b!.y + b!.height / 2)(await l.boundingBox())
    expect(Math.abs((await middle(cta)) - (await middle(header.getByRole('link').first())))).toBeLessThan(4)
    expect(Math.abs((await middle(cta)) - (await middle(menu)))).toBeLessThan(4)
    await expect(nav(page)).toBeHidden()
    await menu.click()
    await expect(nav(page).getByRole('link', { name: /^(Cybersecurity|Records system)/ })).toHaveCount(2)
    await expect(cta).toBeInViewport({ ratio: 1 }) // the one at the foot of the menu
    await nav(page).getByRole('link', { name: 'FAQ' }).click()
    await expect(page).toHaveURL(/\/faq$/)
    await expect(nav(page)).toBeHidden()
    await menu.click()
    await expect(cta).toBeVisible()
    await cta.click()
    await expect(page).toHaveURL(/\/book$/)
    expect(await noSidewaysScroll(page)).toBe(true)
  })

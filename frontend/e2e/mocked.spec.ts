// Everything here is mocked or POST-free: it never spends throttle budget.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openChat, routes, sendChat, sseBody } from './helpers.ts'

const noPosts = (page: Page) => {
  const posts: string[] = []
  page.on('request', (r) => r.method() === 'POST' && posts.push(r.url()))
  return posts
}

test.describe('validation UX (no POST)', () => {
  for (const [tab, name] of [['Message', 'Send a message'], ['Quote', 'Request a quote']] as const) {
    test(`${tab}: empty submit shows inline errors, consent required`, async ({ page }) => {
      const posts = noPosts(page)
      await page.goto('/contact')
      await page.getByRole('tab', { name: tab }).click()
      const form = page.getByRole('form', { name })
      await form.getByRole('button', { name: /^(Send message|Request quote)$/ }).click()
      await expect(form.getByText('Please enter your name.')).toBeVisible()
      await expect(form.getByText('Please enter your email.')).toBeVisible()
      await expect(form.getByText('Please enter a message.')).toBeVisible()
      await expect(form.getByText('You must agree to the privacy notice.')).toBeVisible()
      await expect(form.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true')

      await form.getByLabel('Name').fill('Ana')
      await form.getByLabel('Email').fill('ana@example.ph')
      await form.getByLabel('Message').fill('Hello')
      await form.getByRole('button', { name: /^(Send message|Request quote)$/ }).click()
      await expect(form.getByText('You must agree to the privacy notice.')).toBeVisible()
      await expect(form.getByText('Please enter your name.')).toHaveCount(0)
      expect(posts).toEqual([])
    })
  }

  test('booking form: empty submit shows errors and topic required', async ({ page }) => {
    const posts = noPosts(page)
    await page.goto('/book')
    await page.locator('.slot-btn').first().click()
    const form = page.getByRole('form', { name: 'Booking details' })
    await form.getByRole('button', { name: 'Confirm booking' }).click()
    await expect(form.getByText('Please enter your name.')).toBeVisible()
    await expect(form.getByText('Please choose a topic.')).toBeVisible()
    await expect(form.getByText('You must agree to the privacy notice.')).toBeVisible()
    expect(posts).toEqual([])
  })
})

test('booking 409 (mocked): says slot was taken, refetches slots, keeps typed details', async ({ page }) => {
  let slotGets = 0
  page.on('request', (r) => r.url().endsWith('/api/slots/') && slotGets++)
  await page.route('**/api/bookings/', (route) =>
    route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ detail: 'This slot was just booked. Please pick another time.' }) }),
  )
  await page.goto('/book')
  await page.locator('.slot-btn').first().click()
  const form = page.getByRole('form', { name: 'Booking details' })
  await form.getByLabel('Name').fill('Kept Name')
  await form.getByLabel('Email').fill('kept@example.ph')
  await form.getByLabel('Topic').selectOption('cloud')
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText(/That slot was just taken/)).toBeVisible()
  await expect.poll(() => slotGets).toBeGreaterThanOrEqual(2)
  await page.locator('.slot-btn').first().click()
  await expect(page.getByRole('form', { name: 'Booking details' }).getByLabel('Name')).toHaveValue('Kept Name')
  await expect(page.getByRole('form', { name: 'Booking details' }).getByLabel('Email')).toHaveValue('kept@example.ph')
})

test('inquiry 429 (mocked) shows try-again-later and keeps input', async ({ page }) => {
  await page.route('**/api/inquiries/', (route) =>
    route.fulfill({ status: 429, contentType: 'application/json', headers: { 'Retry-After': '60' }, body: JSON.stringify({ detail: 'Request was throttled.' }) }),
  )
  await page.goto('/contact')
  const form = page.getByRole('form', { name: 'Send a message' })
  await form.getByLabel('Name').fill('Ana')
  await form.getByLabel('Email').fill('ana@example.ph')
  await form.getByLabel('Message').fill('Hello')
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText(/try again later/)).toBeVisible()
  await expect(form.getByLabel('Name')).toHaveValue('Ana')
})

test.describe('chat streaming (mocked)', () => {
  const sse = (page: Page, status: number, body: string, contentType = 'text/event-stream') =>
    page.route('**/api/chat/', (route) => route.fulfill({ status, contentType, body }))

  test('renders multi-frame reply in the aria-live log', async ({ page }) => {
    await sse(page, 200, sseBody(['data: "Yes, we offer"\n\n', 'data: " pageant tabulation. Costs \\u20b1\\n"\n\n', 'event: done\ndata: {}\n\n']))
    await page.goto('/')
    await openChat(page)
    await sendChat(page, 'Do you do pageants?')
    const log = page.getByRole('log')
    await expect(log).toHaveAttribute('aria-live', 'polite')
    await expect(log).toContainText('Yes, we offer pageant tabulation. Costs ₱')
  })

  test('refusal text renders like any other reply', async ({ page }) => {
    await sse(page, 200, sseBody(['data: "I can\'t help with that. Please use the contact form."\n\n', 'event: done\ndata: {}\n\n']))
    await page.goto('/')
    await openChat(page)
    await sendChat(page, 'Write me a poem')
    await expect(page.getByRole('log')).toContainText("I can't help with that. Please use the contact form.")
  })

  test('event: error shows a generic message without internals', async ({ page }) => {
    await sse(page, 200, sseBody(['data: "partial"\n\n', 'event: error\ndata: {"detail": "SECRET internal"}\n\n']))
    await page.goto('/')
    await openChat(page)
    await sendChat(page, 'hi')
    await expect(page.getByRole('alert')).toContainText('Something went wrong.')
    await expect(page.getByRole('log')).not.toContainText('SECRET')
  })

  test('429 shows try again later', async ({ page }) => {
    await sse(page, 429, JSON.stringify({ detail: 'Request was throttled.' }), 'application/json')
    await page.goto('/')
    await openChat(page)
    await sendChat(page, 'hi')
    await expect(page.getByRole('alert')).toContainText('try again later')
  })
})

test('/services "Request a demo" opens /book with the tabulation demo topic preselected', async ({ page }) => {
  await page.goto('/services')
  await page.getByRole('link', { name: 'Request a demo' }).click()
  await expect(page).toHaveURL(/\/book\?topic=tabulation_demo$/)
  await page.locator('.slot-btn').first().click()
  await expect(page.getByRole('form', { name: 'Booking details' }).getByLabel('Topic')).toHaveValue('tabulation_demo')
})

test.describe('axe', () => {
  const clean = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  for (const r of routes)
    test(`no violations on ${r}`, async ({ page }) => {
      await page.goto(r)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await clean(page)
    })
  test('contact quote tab', async ({ page }) => {
    await page.goto('/contact')
    await page.getByRole('tab', { name: 'Quote' }).click()
    await clean(page)
  })
  test('contact with inline errors', async ({ page }) => {
    await page.goto('/contact')
    await page.getByRole('button', { name: 'Send message' }).click()
    await clean(page)
  })
  test('book with form open', async ({ page }) => {
    await page.goto('/book')
    await page.locator('.slot-btn').first().click()
    await expect(page.getByRole('form', { name: 'Booking details' })).toBeVisible()
    await clean(page)
  })
  test('chat open', async ({ page }) => {
    await page.goto('/')
    await openChat(page)
    await clean(page)
  })
})

test.describe('375px viewport', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  for (const r of routes)
    test(`no horizontal scroll and header CTA visible on ${r}`, async ({ page }) => {
      await page.goto(r)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      await expect(page.getByRole('banner').getByRole('link', { name: 'Book a consultation' })).toBeVisible()
    })
})

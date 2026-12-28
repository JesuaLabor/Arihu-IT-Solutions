// Everything here is mocked or POST-free: it never spends throttle budget.
import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations as clean, mockProjects, noSidewaysScroll, openChat, routes, sendChat, sseBody, visit } from './helpers.ts'

test.beforeEach(({ page }) => mockProjects(page))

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
      await form.getByLabel('Email').fill('ana@example.com')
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
    await expect(form.getByText('Please choose a phone or video call.')).toBeVisible()
    await expect(form.getByText('Please choose a topic.')).toBeVisible()
    await expect(form.getByText('You must agree to the privacy notice.')).toBeVisible()
    await form.getByLabel('How should we meet?').selectOption('phone')
    await form.getByRole('button', { name: 'Confirm booking' }).click()
    await expect(form.getByText('Please enter a phone number, so we can call you.')).toBeVisible()
    expect(posts).toEqual([])
  })
})

for (const emailed of [true, false])
  test(`booking (mocked) says what happens next; confirmation ${emailed ? 'sent' : 'not sent'}`, async ({ page }) => {
    await page.route('**/api/bookings/', (route) => route.fulfill({ status: 201, json: { id: 1, start: route.request().postDataJSON().start, emailed } }))
    await page.goto('/book')
    await page.locator('.slot-btn').first().click()
    const form = page.getByRole('form', { name: 'Booking details' })
    await form.getByLabel('Name').fill('Ana')
    await form.getByLabel('Email').fill('ana@example.com')
    await form.getByLabel('How should we meet?').selectOption('video')
    await form.getByLabel('Topic').selectOption('cloud')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: 'Confirm booking' }).click()
    const done = page.getByRole('status').filter({ hasText: 'You are booked.' })
    await expect(done).toContainText('We will email you the link for the video call before it starts.')
    await expect(done).toContainText(emailed ? 'We sent a confirmation to your email.' : 'We could not send you a confirmation email')
    await expect(done.getByRole('link', { name: 'send us a message' })).toHaveCount(emailed ? 0 : 1)
    await clean(page)
  })

test('event quote (mocked): only the date is needed, and the event is sent instead of a budget', async ({ page }) => {
  let sent: Record<string, unknown> = {}
  await page.route('**/api/inquiries/', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 201, json: { id: 1 } })
  })
  await page.goto('/contact?form=quote&service=tabulation&package=premium')
  const form = page.getByRole('form', { name: 'Request a quote' })
  await expect(form.getByLabel('Budget')).toHaveCount(0)
  await form.getByLabel('Name').fill('Ana')
  await form.getByLabel('Email').fill('ana@example.com')
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: 'Request quote' }).click()
  await expect(form.getByText('Please fix 1 field below.')).toBeVisible()
  await expect(form.getByText('Please choose the event date.')).toBeVisible()
  await form.getByLabel('Event date').fill('2099-02-14')
  await form.getByLabel('Contestants').fill('10 to 15')
  await form.getByRole('button', { name: 'Request quote' }).click()
  await expect(page.getByText('Thank you.')).toBeVisible()
  expect(sent).toMatchObject({ kind: 'quote', service: 'tabulation', budget: '', package: 'premium', event_date: '2099-02-14', contestants: '10 to 15', message: '' })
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
  await form.getByLabel('Email').fill('kept@example.com')
  await form.getByLabel('How should we meet?').selectOption('video')
  await form.getByLabel('Topic').selectOption('cloud')
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByText(/That slot was just taken/)).toBeVisible()
  await expect.poll(() => slotGets).toBeGreaterThanOrEqual(2)
  await page.locator('.slot-btn').first().click()
  await expect(page.getByRole('form', { name: 'Booking details' }).getByLabel('Name')).toHaveValue('Kept Name')
  await expect(page.getByRole('form', { name: 'Booking details' }).getByLabel('Email')).toHaveValue('kept@example.com')
})

test('inquiry 429 (mocked) shows try-again-later and keeps input', async ({ page }) => {
  await page.route('**/api/inquiries/', (route) =>
    route.fulfill({ status: 429, contentType: 'application/json', headers: { 'Retry-After': '60' }, body: JSON.stringify({ detail: 'Request was throttled.' }) }),
  )
  await page.goto('/contact')
  const form = page.getByRole('form', { name: 'Send a message' })
  await form.getByLabel('Name').fill('Ana')
  await form.getByLabel('Email').fill('ana@example.com')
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
  for (const r of routes)
    test(`no violations on ${r}`, async ({ page }) => {
      await visit(page, r)
      await clean(page)
    })
  test('contact quote tab', async ({ page }) => {
    await page.goto('/contact')
    await page.getByRole('tab', { name: 'Quote' }).click()
    await clean(page)
  })
  for (const colorScheme of ['light', 'dark'] as const)
    test(`event quote with inline errors, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto('/contact?form=quote&service=tabulation')
      await clean(page)
      await page.getByRole('button', { name: 'Request quote' }).click()
      await expect(page.getByText('Please choose the event date.')).toBeVisible()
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

for (const width of [320, 375])
  test.describe(`${width}px viewport`, () => {
    test.use({ viewport: { width, height: 812 } })
    for (const r of routes)
      test(`no horizontal scroll and header CTA visible on ${r}`, async ({ page }) => {
        await visit(page, r)
        expect(await noSidewaysScroll(page)).toBe(true)
        await expect(page.getByRole('banner').getByRole('link', { name: 'Book a consultation' })).toBeVisible()
      })
    test('no horizontal scroll with the event quote and the booking form open', async ({ page }) => {
      await page.goto('/contact?form=quote&service=tabulation')
      await page.getByRole('button', { name: 'Request quote' }).click()
      await expect(page.getByText('Please choose the event date.')).toBeVisible()
      expect(await noSidewaysScroll(page)).toBe(true)
      await page.goto('/book')
      await page.locator('.slot-btn').first().click()
      expect(await noSidewaysScroll(page)).toBe(true)
    })
  })

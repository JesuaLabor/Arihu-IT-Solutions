// Real-POST specs against the running stack. Budget per run: 2 inquiries, 1 booking, 1 chat.
// Throttle counts persist in the DB cache, so clear them between local runs:
//   docker compose exec backend python manage.py shell -c "from django.core.cache import cache; cache.clear()"
import { expect, test } from '@playwright/test'
import { clearMailbox, openChat, sendChat, waitForMail } from './helpers.ts'

test.describe.configure({ mode: 'serial' }) // one worker owns the shared Mailpit inbox

test.beforeAll(async ({ request }) => {
  await clearMailbox(request)
})

for (const [kind, tab, button, subject] of [
  ['contact', 'Message', 'Send message', /New contact inquiry/],
  ['quote', 'Quote', 'Request quote', /New quote inquiry/],
] as const) {
  test(`${kind} form posts for real, shows success and emails staff`, async ({ page, request }) => {
    const name = `E2E ${kind} ${Date.now()}`
    await page.goto('/contact')
    await page.getByRole('tab', { name: tab }).click()
    const form = page.getByRole('form', { name: kind === 'quote' ? 'Request a quote' : 'Send a message' })
    await form.getByLabel('Name').fill(name)
    await form.getByLabel('Email').fill('e2e@example.ph')
    await form.getByLabel('Message').fill('Pageant on 14 Feb, 10 judges.')
    if (kind === 'quote') await form.getByLabel('Budget').selectOption('under_50k')
    await form.getByRole('checkbox').check()
    const resp = page.waitForResponse((r) => r.url().endsWith('/api/inquiries/') && r.request().method() === 'POST')
    await form.getByRole('button', { name: button }).click()
    expect((await resp).status()).toBe(201)
    await expect(page.getByText('Thank you.')).toBeVisible()

    const mail = await waitForMail(request, new RegExp(kind, 'i'))
    expect(mail.Subject).toMatch(subject)
    expect(mail.To.map((t) => t.Address)).toContain('staff@arihu.example') // STAFF_EMAIL default; override via .env
    const body = await (await request.get(`http://localhost:8025/api/v1/message/latest`)).json()
    expect(body.Text).toContain(name)
  })
}

test('booking posts for real, confirms in Asia/Manila, hides the slot and emails both parties', async ({ page, request }) => {
  await page.goto('/book')
  const first = page.locator('.slot-btn').first()
  await expect(first).toBeVisible()
  const label = (await first.textContent())!.trim()
  await first.click()
  const form = page.getByRole('form', { name: 'Booking details' })
  await form.getByLabel('Name').fill('E2E Booker')
  await form.getByLabel('Email').fill('booker@example.ph')
  await form.getByLabel('Topic').selectOption('cloud')
  await form.getByRole('checkbox').check()
  const resp = page.waitForResponse((r) => r.url().endsWith('/api/bookings/') && r.request().method() === 'POST')
  await form.getByRole('button', { name: 'Confirm booking' }).click()
  const r = await resp
  expect(r.status()).toBe(201)
  const { start } = (await r.json()) as { start: string }

  const ok = page.getByRole('status').filter({ hasText: 'You are booked.' })
  await expect(ok).toContainText('Asia/Manila')
  await expect(ok).toContainText(label)

  await page.reload()
  const slots = (await (await request.get('/api/slots/')).json()) as { start: string }[]
  expect(slots.map((s) => s.start)).not.toContain(start)

  await waitForMail(request, /./)
  await expect
    .poll(async () => {
      const m = (await (await request.get('http://localhost:8025/api/v1/messages')).json()) as { messages: { To: { Address: string }[] }[] }
      return m.messages.some((x) => x.To.some((t) => t.Address === 'booker@example.ph'))
    })
    .toBe(true)
  const m = (await (await request.get('http://localhost:8025/api/v1/messages')).json()) as { messages: { Subject: string; To: { Address: string }[] }[] }
  const staff = m.messages.find((x) => x.To.every((t) => t.Address !== 'booker@example.ph') && /book|consult/i.test(x.Subject))
  expect(staff, 'staff booking alert').toBeTruthy()
})

test('chat offline: real 503 shows the offline message linking to /contact; Esc returns focus', async ({ page }) => {
  await page.goto('/')
  await openChat(page)
  await expect(page.getByLabel('Your message')).toBeFocused()
  await sendChat(page, 'Do you do pageant tabulation?')
  const alert = page.getByRole('alert') // the failure notice now sits outside the log, in its own alert
  await expect(alert).toContainText('Chat is unavailable right now.')
  await expect(alert.getByRole('link', { name: 'contact form' })).toHaveAttribute('href', '/contact')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Chat with us' })).toBeFocused()
})

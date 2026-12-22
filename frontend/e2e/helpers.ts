import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025/api/v1'

export const routes = ['/', '/services', '/about', '/contact', '/book', '/privacy', '/no-such-page']

export async function clearMailbox(request: APIRequestContext) {
  const r = await request.delete(`${MAILPIT}/messages`)
  expect(r.ok()).toBeTruthy()
}

interface Mail {
  Subject: string
  To: { Address: string }[]
}

/** Polls Mailpit until a message whose subject matches arrives, and returns it. */
export async function waitForMail(request: APIRequestContext, subject: RegExp): Promise<Mail> {
  let found: Mail | undefined
  await expect
    .poll(
      async () => {
        const r = await request.get(`${MAILPIT}/messages`)
        const body = (await r.json()) as { messages: Mail[] }
        found = body.messages.find((m) => subject.test(m.Subject))
        return !!found
      },
      { timeout: 15_000 },
    )
    .toBe(true)
  return found!
}

export const sseBody = (frames: string[]) => frames.join('')

export async function openChat(page: Page) {
  await page.getByRole('button', { name: 'Chat with us' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Chat assistant' })).toBeVisible()
}

export async function sendChat(page: Page, text: string) {
  await page.getByLabel('Your message').fill(text)
  await page.getByRole('button', { name: 'Send' }).click()
}

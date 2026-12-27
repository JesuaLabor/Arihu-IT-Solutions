import AxeBuilder from '@axe-core/playwright'
import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025/api/v1'

export const routes = ['/', '/services', '/projects', '/projects/records-system', '/about', '/faq', '/contact', '/book', '/privacy', '/no-such-page']

const project = (id: number, title: string, over = {}) => ({
  id, slug: title.toLowerCase().replaceAll(' ', '-'), title, service: 'software', summary: 'What we did for them.\nAnd a second line.', image: `/media/projects/${id}.webp`,
  image_alt: `Picture of ${title}`, client: '', year: null as number | null, link: '', ...over,
})
export const sampleProjects = [
  project(7, 'Records system', { client: 'a sample barangay', year: 2026, link: 'https://www.example.com/records' }),
  project(3, 'Office cloud move', { service: 'cloud', year: 2025 }),
  project(9, 'Office sign', { service: 'other', client: 'a sample company' }),
]

export const sampleStory = { problem: 'Records were on paper.\nSome went missing.', solution: 'A records system.', result: 'Found in seconds.' }

/** Stands in for the owner's projects, so no test depends on what has been entered. */
export async function mockProjects(page: Page, list: unknown[] = sampleProjects, story: object = sampleStory) {
  await page.route('**/api/projects/', (r) => r.fulfill({ json: list }))
  await page.route('**/api/projects/*/', (r) => {
    const slug = new URL(r.request().url()).pathname.split('/')[3]
    const found = (list as { slug: string }[]).find((p) => p.slug === slug)
    return found ? r.fulfill({ json: { ...found, ...story } }) : r.fulfill({ status: 404, json: { detail: 'Not found.' } })
  })
  await page.route('**/media/projects/*', (r) =>
    r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="100%" height="100%" fill="#f8f9fa"/></svg>' }),
  )
}

/** Opens a page and waits until it has stopped loading. */
export async function visit(page: Page, route: string) {
  await page.goto(route)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/^Loading/)).toHaveCount(0)
}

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
  await page.getByRole('button', { name: 'Send', exact: true }).click()
}

/** Zero axe violations, once no colour transition is halfway. */
export async function expectNoViolations(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'))
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
}

export const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

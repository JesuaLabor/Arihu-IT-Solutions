// The chat panel and its launcher. The chat endpoint and the projects are mocked, so nothing is posted.
import { expect, test, type Page } from '@playwright/test'
import { expectNoViolations, mockProjects, noSidewaysScroll, openChat, routes, sendChat, visit } from './helpers.ts'

const stream = (text: string) => ({ contentType: 'text/event-stream', body: `data: ${JSON.stringify(text)}\n\nevent: done\ndata: {}\n\n` })
const long = `${'A long line of the reply.\n'.repeat(40)}${'x'.repeat(300)}\nTHE END`

test.beforeEach(async ({ page }) => {
  await mockProjects(page)
  await page.route('**/api/chat/', (r) => r.fulfill(stream('A short reply.')))
})

const panel = (page: Page) => page.getByRole('dialog', { name: 'Chat assistant' })
const launcher = (page: Page) => page.getByRole('button', { name: 'Chat with us' })
const field = (page: Page) => panel(page).getByLabel('Your message')
const dots = (page: Page) => page.locator('.chat-dots')
const pill = (page: Page, name: string) => panel(page).locator('.chat-replies').getByText(name)
const offline = (page: Page) => page.route('**/api/chat/', (r) => r.fulfill({ status: 503, json: { detail: 'off' } }))

/** The first reply waits for release(); later ones answer at once. */
async function holdReply(page: Page) {
  let release = () => {}
  const gate = new Promise<void>((done) => (release = done))
  const sent: unknown[] = []
  await page.route('**/api/chat/', async (r) => {
    sent.push(r.request().postDataJSON())
    if (sent.length === 1) await gate
    await r.fulfill(stream('Held reply.')).catch(() => {}) // the page may have given up on it
  })
  return { sent, release }
}

test('a suggested question is sent once, shows dots until the reply, and keeps the typed draft', async ({ page }) => {
  const held = await holdReply(page)
  await visit(page, '/')
  await openChat(page)
  await field(page).fill('my draft')
  await pill(page, 'Ask about services').click()
  await expect(dots(page)).toBeVisible()
  await expect(panel(page).locator('.chat-replies')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: 'Send' })).toBeDisabled()
  await field(page).press('Enter') // busy: the draft must not be sent
  held.release()
  await expect(panel(page).getByRole('log')).toContainText('Held reply.')
  await expect(dots(page)).toHaveCount(0)
  await expect(field(page)).toHaveValue('my draft')
  expect(held.sent).toEqual([{ messages: [{ role: 'user', content: 'What services do you offer?' }] }])
})

test('closing while a reply is on its way leaves no dots, and Send works again', async ({ page }) => {
  const held = await holdReply(page)
  await visit(page, '/')
  await openChat(page)
  await sendChat(page, 'first')
  await expect(dots(page)).toBeVisible()
  await panel(page).getByRole('button', { name: 'Close chat' }).click()
  await launcher(page).click()
  await expect(dots(page)).toHaveCount(0)
  await sendChat(page, 'second')
  await expect(panel(page).getByRole('log')).toContainText('Held reply.')
  await expect(dots(page)).toHaveCount(0)
  held.release()
  expect(held.sent).toHaveLength(2)
})

test('offline: an alert with a link to the contact form, and no dots', async ({ page }) => {
  await offline(page)
  await visit(page, '/')
  await openChat(page)
  await sendChat(page, 'hi')
  const alert = panel(page).getByRole('alert')
  await expect(alert).toContainText('Chat is unavailable right now.')
  await expect(dots(page)).toHaveCount(0)
  await alert.getByRole('link', { name: 'contact form' }).click()
  await expect(page).toHaveURL(/\/contact$/)
  await expect(panel(page)).toHaveCount(0)
  await expect(launcher(page)).toBeFocused()
})

test('"Start a project" goes to booking', async ({ page }) => {
  await visit(page, '/')
  await openChat(page)
  await pill(page, 'Start a project').click()
  await expect(page).toHaveURL(/\/book$/)
  await expect(panel(page)).toHaveCount(0)
  await expect(launcher(page)).toBeFocused()
})

test('"Request a quote" selects the Quote tab every time, keeping what was typed; the skip link does not', async ({ page }) => {
  const tab = (name: string) => page.getByRole('tab', { name })
  const name = page.getByRole('form', { name: 'Send a message' }).getByLabel('Name')
  const askForQuote = async () => {
    await openChat(page)
    await pill(page, 'Request a quote').click()
    await expect(tab('Quote')).toHaveAttribute('aria-selected', 'true')
    await expect(launcher(page)).toBeFocused()
  }
  await visit(page, '/')
  await askForQuote() // from another page
  await expect(page).toHaveURL(/\/contact\?form=quote$/)
  await tab('Message').click()
  await name.fill('Ana')
  await askForQuote() // again, on the page it leads to
  await tab('Message').click()

  await page.locator('.skip-link').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#main$/)
  await expect(tab('Message')).toHaveAttribute('aria-selected', 'true')
  await expect(name).toHaveValue('Ana')

  await page.getByRole('contentinfo').getByRole('link', { name: 'Contact' }).click() // plain /contact
  await expect(page).toHaveURL(/\/contact$/)
  await expect(tab('Message')).toHaveAttribute('aria-selected', 'true')
  await askForQuote()
  await tab('Message').click()
  await expect(name).toHaveValue('Ana')
})

test('a quote request about a project keeps the project when the chat asks for a quote', async ({ page }) => {
  await visit(page, '/contact?project=records-system')
  await expect(page.getByText('About: Records system')).toBeVisible()
  await page.getByRole('tab', { name: 'Message' }).click()
  await openChat(page)
  await pill(page, 'Request a quote').click()
  await expect(page.getByRole('tab', { name: 'Quote' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('About: Records system')).toBeVisible()
})

for (const width of [1280, 375])
  test(`at ${width}px the panel opens and closes by mouse and keyboard, and focus returns to the launcher`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 })
    await visit(page, '/')
    const closed = async () => {
      await expect(panel(page)).toHaveCount(0)
      await expect(launcher(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(launcher(page)).toBeFocused()
    }

    await launcher(page).click()
    await expect(field(page)).toBeFocused()
    if (width < 480) await expect(page.locator('.chat-launcher')).toBeHidden()
    else {
      await launcher(page).click() // a second click closes, and does not open it again
      await closed()
      await launcher(page).click()
    }
    await panel(page).getByRole('button', { name: 'Close chat' }).click()
    await closed()

    await page.keyboard.press('Enter') // keyboard only from here
    await expect(field(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await closed()

    await page.keyboard.press('Space')
    const close = panel(page).getByRole('button', { name: 'Close chat' })
    for (let i = 0; i < 8 && !(await close.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Shift+Tab')
    await expect(close).toBeFocused()
    await page.keyboard.press('Enter')
    await closed()

    if (width >= 480) {
      await page.keyboard.press('Enter')
      await expect(field(page)).toBeFocused()
      await page.keyboard.press('Tab') // Send
      await page.keyboard.press('Tab')
      await expect(launcher(page)).toBeFocused()
      await page.keyboard.press('Escape')
      await closed()
    }
  })

test('looks the same, dark, on light and dark devices', async ({ page }) => {
  await offline(page)
  await page.emulateMedia({ colorScheme: 'light' })
  await visit(page, '/contact') // this page itself follows the device
  await openChat(page)
  await sendChat(page, 'hi')
  await expect(panel(page).getByRole('alert')).toBeVisible()
  await page.mouse.move(0, 0)
  const paint = () =>
    page.locator('.chat-panel, .chat-panel *, .chat-launcher, .chat-launcher *').evaluateAll((all) =>
      all.map((e) => {
        const s = getComputedStyle(e)
        // what the launcher and its tip merely inherit from the page paints nothing
        const own = e.closest('.chat-panel') ? [s.color, s.colorScheme] : e.matches('.chat-tip') ? [s.color] : []
        const border = s.borderTopWidth === '0px' ? '' : s.borderTopColor // unpainted, it follows the inherited colour
        return [e.tagName, s.backgroundColor, border, s.boxShadow, s.fill, ...own].join('|')
      }),
    )
  const light = await paint()
  await expect(panel(page)).toHaveCSS('background-color', 'rgb(20, 24, 29)') // obsidian
  await expect(panel(page)).toHaveCSS('color-scheme', 'dark')
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await paint()).toEqual(light)
})

test('passes axe when open, after a reply and with an error', async ({ page }) => {
  await visit(page, '/')
  await openChat(page)
  await expectNoViolations(page)
  await sendChat(page, 'hi')
  await expect(panel(page).getByRole('log')).toContainText('A short reply.')
  await expectNoViolations(page)
  await offline(page)
  await sendChat(page, 'again')
  await expect(panel(page).getByRole('alert')).toBeVisible()
  await expectNoViolations(page)
})

test('controls are at least 44px on a phone, before and after a message', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await visit(page, '/')
  await openChat(page)
  const small = () =>
    panel(page)
      .locator('button, input, .chat-replies a')
      .evaluateAll((all) =>
        all.flatMap((e) => {
          const { width, height } = e.getBoundingClientRect()
          return width >= 43.5 && height >= 43.5 ? [] : [`${e.getAttribute('aria-label') ?? e.textContent} ${width}x${height}`]
        }),
      )
  expect(await small()).toEqual([])
  await sendChat(page, 'hi')
  await expect(panel(page).getByRole('log')).toContainText('A short reply.')
  expect(await small()).toEqual([])
})

/** The panel is inside the screen and nothing in it spills sideways. */
const fits = (page: Page) =>
  panel(page).evaluate((d) => {
    const r = d.getBoundingClientRect()
    const body = d.querySelector('.chat-body')!
    return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && body.scrollWidth <= body.clientWidth
  })
const fromBottom = (page: Page) => page.locator('.chat-body').evaluate((b) => Math.round(b.scrollHeight - b.scrollTop - b.clientHeight))

for (const [width, height] of [
  [320, 640],
  [667, 375],
  [1280, 800],
] as const)
  test(`at ${width}x${height} the panel fits and a long reply is scrolled into view`, async ({ page }) => {
    await page.route('**/api/chat/', (r) => r.fulfill(stream(long)))
    await page.setViewportSize({ width, height })
    await visit(page, '/')
    await openChat(page)
    const header = panel(page).locator('.chat-head')
    await expect(header).toBeInViewport({ ratio: 1 })
    await expect(field(page)).toBeInViewport({ ratio: 1 })
    expect(await fits(page)).toBe(true)
    if (height < 416) {
      // a short screen gets the sheet: at the right, down to the bottom, no round button
      await expect(page.locator('.chat-launcher')).toBeHidden()
      const box = (await panel(page).boundingBox())!
      expect(box.width).toBeLessThanOrEqual(384)
      expect(Math.round(box.y + box.height)).toBe(height)
      expect(width - box.x - box.width).toBeLessThan(40)
    }

    await sendChat(page, 'tell me everything')
    await expect(panel(page).getByRole('log')).toContainText('THE END')
    const body = page.locator('.chat-body')
    expect(await body.evaluate((b) => b.scrollHeight > b.clientHeight)).toBe(true)
    await expect.poll(() => fromBottom(page)).toBeLessThanOrEqual(1)
    await expect(header).toBeInViewport({ ratio: 1 })
    await expect(field(page)).toBeInViewport({ ratio: 1 })
    expect(await fits(page)).toBe(true)
    expect(await noSidewaysScroll(page)).toBe(true)

    // the keyboard can read it from the start and get back to the end
    await body.focus()
    await page.keyboard.press('Home')
    await expect.poll(() => body.evaluate((b) => b.scrollTop)).toBe(0)
    await page.keyboard.press('End')
    await expect.poll(() => fromBottom(page)).toBeLessThanOrEqual(1)
    await panel(page).getByRole('button', { name: 'Close chat' }).click() // nothing lies over it
    await expect(panel(page)).toHaveCount(0)
  })

test('at the bottom of a page the launcher covers no footer text or link', async ({ page }) => {
  await visit(page, '/privacy')
  await page.evaluate(() => document.fonts.ready)
  const covered: string[] = []
  for (const width of [375, 768, 1024, 1100, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await expect
      .poll(() => page.evaluate(() => (scrollTo(0, document.body.scrollHeight), Math.round(document.documentElement.scrollHeight - scrollY - innerHeight))))
      .toBeLessThanOrEqual(1)
    const found = await launcher(page).evaluate((button) => {
      const b = button.getBoundingClientRect()
      const footer = document.querySelector('footer')!
      const boxes: [string, DOMRect][] = [...footer.querySelectorAll('nav a, svg')].map((e) => [e.textContent || e.tagName, e.getBoundingClientRect()])
      const texts = document.createTreeWalker(footer, NodeFilter.SHOW_TEXT)
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const r of range.getClientRects()) boxes.push([node.textContent!, r])
      }
      return boxes.filter(([, r]) => Math.min(b.right, r.right) - Math.max(b.left, r.left) > 1 && Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 1).map(([what]) => what)
    })
    covered.push(...found.map((what) => `${width}px: ${what}`))
  }
  expect(covered).toEqual([])
})

test('with motion on, nothing in the panel stays invisible or half faded', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await visit(page, '/')
  await openChat(page)
  const faint = () =>
    page.locator('.chat-panel, .chat-panel *, .chat-launcher, .chat-launcher svg').evaluateAll(async (all) => {
      // the typing dots never end, so only animations with an end are waited for
      const ending = all.flatMap((e) => e.getAnimations()).filter((a) => a.effect!.getComputedTiming().iterations !== Infinity)
      await Promise.allSettled(ending.map((a) => a.finished))
      return all.filter((e) => Number(getComputedStyle(e).opacity) < 0.99).map((e) => `${e.tagName}.${e.getAttribute('class')}`)
    })
  expect(await faint()).toEqual([])
  await sendChat(page, 'hi')
  await expect(panel(page).getByRole('log')).toContainText('A short reply.')
  await expect(panel(page).getByRole('button', { name: 'Send' })).toBeEnabled()
  expect(await faint()).toEqual([])
})

test.describe('on a touch device', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true })

  test('neither opening nor a quick reply raises the keyboard', async ({ page }) => {
    await visit(page, '/')
    await launcher(page).tap()
    const body = panel(page).locator('.chat-body')
    await expect(body).toBeFocused()
    await pill(page, 'Ask about services').tap()
    await expect(panel(page).getByRole('log')).toContainText('A short reply.')
    await expect(body).toBeFocused()
  })
})

test('the button is on every page, and the bot says its name and that it is an AI', async ({ page }) => {
  for (const r of routes) {
    await visit(page, r)
    await expect(page.getByRole('button', { name: 'Chat with us' }), r).toBeVisible()
  }
  await openChat(page)
  const chat = page.getByRole('dialog', { name: 'ArihuBot' })
  await expect(chat.getByText('ArihuBot', { exact: true })).toBeVisible()
  await expect(chat.getByRole('log')).toHaveText(/I'm ArihuBot, Arihu's AI assistant\..*How can I help\?/s)
})

test('over the judging demo the button still closes an open chat', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await visit(page, '/')
  await openChat(page)
  const demo = page.locator('.judge-demo')
  const button = page.getByRole('button', { name: 'Chat with us' })
  // put the demo, which lies above a closed chat's button, right behind this one
  await demo.evaluate(async (d) => {
    await document.fonts.ready
    scrollBy(0, d.getBoundingClientRect().bottom - innerHeight - 100)
  })
  const [d, b] = [(await demo.boundingBox())!, (await button.boundingBox())!]
  expect(d.y < b.y && d.y + d.height >= b.y + b.height).toBe(true)
  await button.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('with reduced motion nothing in the open chat moves, not even the dots', async ({ page }) => {
  await page.route('**/api/chat/', () => {}) // never answered
  await visit(page, '/about')
  await openChat(page)
  await sendChat(page, 'hi')
  await expect(page.locator('.chat-dots')).toBeVisible()
  expect(await page.locator('.chat-panel').evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0)
})

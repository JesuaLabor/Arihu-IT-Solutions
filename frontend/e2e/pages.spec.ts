// The redesigned pages. POST-free: it never spends throttle budget.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoViolations, mockProjects, noSidewaysScroll, openChat, routes, sendChat, visit } from './helpers.ts'

test.beforeEach(({ page }) => mockProjects(page))

const sections = [
  ['Try the tabulation', 'tabulation', 'Be the fifth judge.'],
  ['What we do', 'services', 'What we do'],
  ['How a job runs', 'how', 'How a job runs'],
  ['Prices', 'prices', 'Pageant tabulation prices'],
  ['Free times', 'book', /consultation/],
] as const

const loaded = async (page: Page, route: string) => {
  await visit(page, route)
  await page.evaluate(() => document.fonts.ready)
}

/** The section starts below the sticky header and inside the screen. */
async function expectLanded(page: Page, section: Locator) {
  const header = page.getByRole('banner')
  await expect
    .poll(async () => {
      const top = (await section.boundingBox())!.y
      const under = (await header.boundingBox())!.height
      return top >= under - 2 && top < page.viewportSize()!.height / 2
    })
    .toBe(true)
}

test('home has its sections in order, each with its heading', async ({ page }) => {
  await loaded(page, '/')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 2 })).toHaveText(sections.map((s) => s[2]))
  await expect(main.getByRole('img', { name: /Arihu IT Solutions sign/ })).toBeVisible()
  await expect(main.getByRole('navigation', { name: 'On this page' }).getByRole('link')).toHaveText(sections.map((s) => s[0]))
})

for (const [label, viewport] of [
  ['desktop', { width: 1280, height: 720 }],
  ['phone', { width: 375, height: 812 }],
] as const)
  test.describe(`hash links, ${label}`, () => {
    test.use({ viewport })
    for (const [name, id] of sections)
      test(`hero block "${name}" scrolls to its section`, async ({ page }) => {
        await loaded(page, '/')
        await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name }).click()
        await expect(page).toHaveURL(new RegExp(`#${id}$`))
        await expectLanded(page, page.locator(`#${id}`))
      })
    test('/services#tabulation lands on the section, not under the header', async ({ page }) => {
      await loaded(page, '/services#tabulation')
      await expectLanded(page, page.getByRole('region', { name: 'Tabulation Solutions' }))
    })
  })

test.describe('hash links while the fonts are slow', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  const top = (page: Page) => page.locator('#tabulation').evaluate((e) => Math.round(e.getBoundingClientRect().top))
  /** Opens the section with a much wider stand-in font, in a browser that does not correct the shift by itself. The returned function lets the real fonts through. */
  async function open(page: Page) {
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    await page.route('**/*.woff2', async (r) => {
      await held
      await r.continue()
    })
    await page.route('**/*.css', async (r) => {
      const response = await r.fetch()
      await r.fulfill({ response, body: (await response.text()).replaceAll('system-ui', 'monospace') + 'html { overflow-anchor: none }' })
    })
    await visit(page, '/services#tabulation')
    await expect.poll(() => top(page)).toBe(72)
    return async () => {
      release()
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    }
  }

  test('the section is still in place once they arrive', async ({ page }) => {
    const arrive = await open(page)
    await arrive()
    expect(await top(page)).toBe(72)
  })

  test('a visitor who has scrolled on is left alone', async ({ page }) => {
    const arrive = await open(page)
    await page.mouse.move(200, 400)
    await page.mouse.wheel(0, 900)
    await expect.poll(() => top(page)).toBeLessThan(-700)
    await arrive()
    expect(await top(page)).toBeLessThan(-500)
  })
})

test.describe('judging demo', () => {
  const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
  const top = async (l: Locator) => (await l.boundingBox())!.y
  const expectStart = async (page: Page) => {
    await expect(row(page, 'San Isidro')).toContainText(/1st.*tie settled by question and answer.*88\.60/)
    await expect(row(page, 'Poblacion')).toContainText(/2nd.*88\.60/)
    await expect.poll(async () => (await top(row(page, 'San Isidro'))) < (await top(row(page, 'Poblacion')))).toBe(true)
  }

  test('one point by keyboard reranks and announces, reset restores, nothing is sent', async ({ page }) => {
    const slots = page.waitForResponse('**/api/slots/')
    await loaded(page, '/')
    await slots
    const sent: string[] = []
    page.on('request', (r) => (r.url().includes('/api/') || r.method() !== 'GET') && sent.push(`${r.method()} ${r.url()}`))
    await expectStart(page)
    const news = page.getByRole('status').filter({ hasText: 'first' })
    await expect(news).toHaveCount(0)

    await page.getByRole('slider', { name: 'Beauty and poise' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(row(page, 'Poblacion')).toContainText(/1st.*88\.80/)
    await expect(row(page, 'San Isidro')).toContainText(/2nd.*88\.60/)
    await expect.poll(async () => (await top(row(page, 'Poblacion'))) < (await top(row(page, 'San Isidro')))).toBe(true)
    await expect(news).toHaveText('Poblacion is now first with 88.80')

    await page.getByRole('button', { name: 'Reset scores' }).focus()
    await page.keyboard.press('Enter')
    await expectStart(page)
    await expect(news).toHaveText('San Isidro is now first with 88.60')
    expect(sent).toEqual([])
  })

  test.describe('touch', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
    test('a thumb drags the slider; a swipe on the bare track leaves the score alone', async ({ page }) => {
      await loaded(page, '/')
      const slider = page.getByRole('slider', { name: 'Beauty and poise' })
      await slider.evaluate((e) => e.scrollIntoView({ block: 'center' }))
      const box = (await slider.boundingBox())!
      const cdp = await page.context().newCDPSession(page)
      const drag = async (from: number, to: number) => {
        const at = (x: number) => [{ x, y: box.y + box.height / 2 }]
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) })
        for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 5) })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      await drag(box.x + box.width * 0.2, box.x + box.width * 0.5)
      await expect(slider).toHaveValue('35')
      const thumb = box.x + 22 + (box.width - 44) * (35 / 40)
      await drag(thumb, box.x + box.width * 0.3)
      await expect.poll(async () => Number(await slider.inputValue())).toBeLessThan(20)
    })
  })
})

test.describe('next free time', () => {
  // 8:30 on 8 January in Manila, the evening before in New York.
  test.use({ timezoneId: 'America/New_York' })
  const mock = (page: Page, status: number, body: unknown) =>
    page.route('**/api/slots/', (route) => route.fulfill({ status, json: body }))

  for (const [label, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 375, height: 812 }],
  ] as const)
    test(`is shown in the visitor's time zone, ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await mock(page, 200, [{ start: '2027-01-08T00:30:00Z' }])
      await loaded(page, '/')
      await expect(page.getByRole('link', { name: /Next free time:/ })).toContainText(/Thu, Jan 7, 7:30\sPM/)
      await expect(page.getByRole('link', { name: /Next free 30-minute consultation:/ })).toContainText(/Thursday, January 7 at 7:30\sPM/)
    })

  for (const [label, status, body] of [
    ['the API fails', 500, { detail: 'boom' }],
    ['nothing is free', 200, []],
  ] as const)
    test(`is absent with no error when ${label}`, async ({ page }) => {
      const crashes: string[] = []
      page.on('pageerror', (e) => crashes.push(e.message))
      await mock(page, status, body)
      const answered = page.waitForResponse('**/api/slots/')
      await loaded(page, '/')
      await (await answered).finished()
      await expect(page.getByRole('link', { name: /Book a free 30-minute consultation/ })).toBeVisible()
      await expect(page.getByText(/Next free/)).toHaveCount(0)
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(crashes).toEqual([])
    })
})

test('no route shows a TODO or its label', async ({ page }) => {
  for (const r of routes) {
    await loaded(page, r)
    expect(await page.content(), r).not.toContain('TODO')
    for (const label of ['Phone', 'Facebook', 'Founded', 'Team'])
      await expect(page.getByRole('term').filter({ hasText: label }), r).toHaveCount(0)
  }
  await openChat(page)
  expect(await page.content()).not.toContain('TODO')
})

for (const from of ['/', '/services'])
  test(`"Get a quote for Standard" on ${from} opens the quote form with the event fields and the package`, async ({ page }) => {
    await loaded(page, from)
    await page.getByRole('link', { name: 'Get a quote for Standard' }).click()
    await expect(page.getByRole('tab', { name: 'Quote' })).toHaveAttribute('aria-selected', 'true')
    const form = page.getByRole('form', { name: 'Request a quote' })
    await expect(form.getByLabel('Service')).toHaveValue('tabulation')
    await expect(form.getByLabel('Package')).toHaveValue('standard')
    await expect(form.getByLabel('Event date')).toBeVisible()
  })

test('"Send your event details" on /services opens the event quote', async ({ page }) => {
  await loaded(page, '/services')
  await page.getByRole('link', { name: 'Send your event details' }).click()
  await expect(page.getByRole('group', { name: 'Your event' })).toBeVisible()
})

test('with reduced motion nothing animates on any route', async ({ page }) => {
  for (const r of routes) {
    await loaded(page, r)
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
    expect(await page.evaluate(() => document.getAnimations().length), r).toBe(0)
  }
})

/** Relative brightness, 0 to 1, of the first ground painted behind the element. */
const ground = (el: Locator) =>
  el.evaluate((node) => {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    for (let n: Element | null = node; n; n = n.parentElement) {
      c.clearRect(0, 0, 1, 1)
      c.fillStyle = getComputedStyle(n).backgroundColor
      c.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
      if (a) return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255
    }
    return 1
  })

for (const colorScheme of ['light', 'dark'] as const)
  test(`no lime text on a light ground, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    for (const r of routes) {
      await loaded(page, r)
      const lime = await page.locator('body *').evaluateAll((all) =>
        all.flatMap((e, i) =>
          getComputedStyle(e).color === 'rgb(140, 230, 0)' && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
            ? [i]
            : [],
        ),
      )
      for (const i of lime) expect(await ground(page.locator('body *').nth(i)), r).toBeLessThan(0.2)
    }
  })

test.describe('dark device setting', () => {
  test.use({ colorScheme: 'dark' })
  const expectDark = async (l: Locator) => expect(await ground(l)).toBeLessThan(0.2)
  const page_ = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })

  for (const r of ['/contact', '/book', '/privacy'])
    test(`${r} has a dark ground and passes axe`, async ({ page }) => {
      await loaded(page, r)
      await expectDark(page_(page))
      await expectNoViolations(page)
    })

  test('contact with errors, both tabs', async ({ page }) => {
    await loaded(page, '/contact')
    for (const [tab, button] of [['Message', 'Send message'], ['Quote', 'Request quote']] as const) {
      await page.getByRole('tab', { name: tab }).click()
      await page.getByRole('button', { name: button }).click()
      await expect(page.getByRole('tabpanel').getByText('Please enter your name.')).toBeVisible()
      await expectNoViolations(page)
    }
  })

  test('book with a slot chosen and errors showing', async ({ page }) => {
    await loaded(page, '/book')
    await page.locator('.slot-btn').first().click()
    await page.getByRole('button', { name: 'Confirm booking' }).click()
    await expect(page.getByText('Please choose a topic.')).toBeVisible()
    await expectNoViolations(page)
  })

  test('open chat with a reply error is dark and passes axe', async ({ page }) => {
    await page.route('**/api/chat/', (route) => route.fulfill({ status: 503, json: { detail: 'off' } }))
    await loaded(page, '/')
    await openChat(page)
    await sendChat(page, 'hi')
    await expect(page.getByRole('alert')).toBeVisible()
    await expectDark(page.getByRole('log'))
    await expectNoViolations(page)
  })
})

const paint = (els: Locator, scheme = true) =>
  els.evaluateAll(
    (all, scheme) =>
      all.filter((e) => e.checkVisibility()).map((e) => { // a hidden button keeps the browser's own colours
        const s = getComputedStyle(e)
        return [e.tagName, s.color, s.backgroundColor, s.borderTopColor, scheme && s.colorScheme].join('|')
      }),
    scheme,
  )

for (const r of ['/', '/services', '/projects', '/projects/records-system', '/about', '/faq', '/no-such-page'])
  test(`${r} looks the same in light and dark`, async ({ page }) => {
    await page.route('**/api/slots/', (route) => route.fulfill({ json: [] })) // the next free time arrives late
    const colours = async (colorScheme: 'light' | 'dark') => {
      await page.emulateMedia({ colorScheme })
      await loaded(page, r)
      return paint(page.locator('body, body *'))
    }
    const light = await colours('light')
    expect(await colours('dark')).toEqual(light)
  })

test('header and footer look the same in both settings on a form page too', async ({ page }) => {
  const colours = async (colorScheme: 'light' | 'dark') => {
    await page.emulateMedia({ colorScheme })
    await loaded(page, '/contact')
    // color-scheme is left out: it follows the page, for the scrollbar.
    return paint(page.locator('header, header *, footer, footer *'), false)
  }
  const light = await colours('light')
  expect(await colours('dark')).toEqual(light)
})

test('on a light device the form pages and the privacy notice are light, and the chat stays dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  for (const r of ['/contact', '/book', '/privacy']) {
    await loaded(page, r)
    expect(await ground(page.getByRole('main').getByRole('heading', { level: 1 })), r).toBeGreaterThan(0.8)
  }
  await openChat(page)
  expect(await ground(page.getByRole('log'))).toBeLessThan(0.2)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

  test('menu opens, closes, and closes again after choosing a page', async ({ page }) => {
    await loaded(page, '/')
    const nav = page.getByRole('navigation', { name: 'Main' })
    const menu = page.getByRole('button', { name: 'Menu' })
    await expect(nav).toBeHidden()
    await menu.click()
    await expect(nav).toBeVisible()
    await expectNoViolations(page)
    await page.keyboard.press('Escape')
    await expect(nav).toBeHidden()
    await menu.click()
    await nav.getByRole('link', { name: 'About' }).click()
    await expect(page).toHaveURL(/\/about$/)
    await expect(nav).toBeHidden()
  })

  for (const r of routes)
    test(`no axe violations on ${r}`, async ({ page }) => {
      await loaded(page, r)
      await expectNoViolations(page)
    })

  /** Controls smaller than 44px. A checkbox counts with its label; links inside a sentence are exempt (WCAG 2.5.5). */
  const small = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary')].flatMap((e) => {
        if (e.closest('.hp, .skip-link') || !e.checkVisibility({ visibilityProperty: true })) return []
        const parent = e.parentElement!
        if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && parent.textContent!.trim() !== e.textContent!.trim()) return []
        let { left, top, right, bottom } = e.getBoundingClientRect()
        for (const l of (e as HTMLInputElement).type === 'checkbox' ? (e as HTMLInputElement).labels! : []) {
          const b = l.getBoundingClientRect()
          ;[left, top, right, bottom] = [Math.min(left, b.left), Math.min(top, b.top), Math.max(right, b.right), Math.max(bottom, b.bottom)]
        }
        const [w, h] = [right - left, bottom - top]
        return w >= 43.5 && h >= 43.5 ? [] : [`${e.tagName} "${(e.textContent || e.getAttribute('aria-label') || e.id).trim()}" ${w.toFixed(0)}x${h.toFixed(0)}`]
      }),
    )

  for (const r of routes)
    test(`touch targets are at least 44px on ${r}`, async ({ page }) => {
      await loaded(page, r)
      expect(await small(page)).toEqual([])
    })

  test('touch targets with the event quote open', async ({ page }) => {
    await loaded(page, '/contact?form=quote&service=tabulation')
    await expect(page.getByRole('group', { name: 'Your event' })).toBeVisible()
    expect(await small(page)).toEqual([])
  })

  test('touch targets with the menu, the booking form and the chat open', async ({ page }) => {
    await loaded(page, '/book')
    await page.locator('.slot-btn').first().click()
    expect(await small(page), 'booking form').toEqual([])
    await page.getByRole('button', { name: 'Menu' }).click()
    expect(await small(page), 'menu').toEqual([])
    await page.keyboard.press('Escape')
    await openChat(page)
    expect(await small(page), 'chat').toEqual([])
    expect(await noSidewaysScroll(page)).toBe(true)
  })
})

for (const r of routes)
  test(`every Tab stop on ${r} shows a focus ring`, async ({ page }) => {
    await loaded(page, r)
    if (r === '/book') await page.locator('.slot-btn').first().click()
    await page.evaluate(() => scrollTo(0, 0))
    const bare: string[] = []
    let stops = 0
    for (; stops < 100; stops++) {
      await page.keyboard.press('Tab')
      const found = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement
        if (e === document.body || e.dataset.tabbed) return null
        e.dataset.tabbed = '1'
        const s = getComputedStyle(e)
        return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 ? '' : e.outerHTML.slice(0, 120)
      })
      if (found === null) break
      if (found) bare.push(found)
    }
    expect(stops).toBeGreaterThan(5)
    expect(bare).toEqual([])
  })

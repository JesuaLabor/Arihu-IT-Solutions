// The Projects page, always on mocked data: the real table holds the owner's projects.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoViolations, mockProjects, noSidewaysScroll, sampleProjects, visit } from './helpers.ts'

async function open(page: Page, width: number, list?: unknown[]) {
  await page.setViewportSize({ width, height: 900 })
  await mockProjects(page, list)
  await visit(page, '/projects')
  await page.evaluate(() => document.fonts.ready)
}

const box = async (l: Locator) => (await l.boundingBox())!
const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...sampleProjects[i % 3]!, id: i + 1, slug: `p-${i + 1}` }))

test('shows the projects in order with their picture, words and link, and every menu links here', async ({ page }) => {
  await open(page, 1440)
  const items = page.getByRole('main').getByRole('listitem')
  await expect(items.getByRole('heading', { level: 2 })).toHaveText(['Records system', 'Office cloud move', 'Office sign'])
  await expect(items.nth(0)).toContainText('Custom software development for a sample barangay, 2026')
  await expect(items.nth(1)).toContainText('Cloud and infrastructure, 2025')
  await expect(items.nth(2)).toContainText('For a sample company')
  expect((await items.nth(0).getByText('What we did').innerText()).split('\n')).toHaveLength(2)
  await expect(items.nth(0).getByRole('img', { name: 'Picture of Records system' })).toHaveAttribute('src', '/media/projects/7.webp')
  await expect(page.getByRole('main').getByRole('link')).toHaveText(['Records system', 'Visit example.com', 'Office cloud move', 'Office sign'])
  await expect(page.getByRole('link', { name: 'Visit example.com, Records system' })).toHaveAttribute('href', 'https://www.example.com/records')
  for (const name of ['Main', 'Footer'])
    await expect(page.getByRole('navigation', { name }).getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects')

  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' })).toBeVisible()
})

// How many projects stand in each row, for 1 to 6 projects.
for (const [width, shapes] of [
  [1440, [[1], [1, 1], [1, 2], [1, 3], [1, 3, 1], [1, 3, 2]]],
  [768, [[1], [1, 1], [1, 2], [1, 2, 1], [1, 2, 2], [1, 2, 2, 1]]],
] as const)
  for (const [i, shape] of shapes.entries())
    test(`${i + 1} projects at ${width} leave no gap in the wall`, async ({ page }) => {
      await open(page, width, many(i + 1))
      const wall = await box(page.getByRole('main').getByRole('list'))
      const rows = new Map<number, { x: number; width: number; height: number }[]>()
      for (const li of await page.getByRole('main').getByRole('listitem').all()) {
        const b = await box(li)
        rows.set(Math.round(b.y), [...(rows.get(Math.round(b.y)) ?? []), b])
        // picture and words fill the whole project, side by side or one above the other
        const [img, words] = [await box(li.locator('img')), await box(li.locator('div'))]
        const side = Math.abs(img.y - words.y) < 1
        expect(side ? img.width + 8 + words.width : img.height + 8 + words.height).toBeCloseTo(side ? b.width : b.height, 0)
        expect(img.height).toBeGreaterThanOrEqual((img.width * 10) / 16 - 1)
      }
      expect([...rows.values()].map((r) => r.length)).toEqual(shape)
      for (const row of rows.values()) {
        expect(row[0]!.x).toBeCloseTo(wall.x, 0)
        expect(row.at(-1)!.x + row.at(-1)!.width).toBeCloseTo(wall.x + wall.width, 0)
        for (const [j, b] of row.entries()) {
          expect(b.height).toBeCloseTo(row[0]!.height, 0)
          if (j) expect(b.x - row[j - 1]!.x - row[j - 1]!.width).toBeCloseTo(8, 0)
        }
      }
    })

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`
const band = (y: number, height: number, fill: string) => `<rect y="${y}" width="100%" height="${height}" fill="${fill}"/>`
const pictures = {
  tall: svg(1000, 2000, band(0, 2000, '#ffffff') + band(0, 500, '#ff0000') + band(1500, 500, '#0000ff')),
  wide: svg(2000, 1000, band(0, 1000, '#ffffff')),
  square: svg(1000, 1000, band(0, 1000, '#ffffff') + band(0, 250, '#ff0000') + band(750, 250, '#0000ff')),
}

/** The colours on screen at the given points of an element; a negative number counts from the far side. */
async function colours(page: Page, l: Locator, points: [number, number][]) {
  const png = (await l.screenshot()).toString('base64')
  return page.evaluate(async ([png, points]) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]))
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
    ctx.drawImage(bitmap, 0, 0)
    return points.map(([x, y]) => `rgb(${[...ctx.getImageData((x + bitmap.width) % bitmap.width, (y + bitmap.height) % bitmap.height, 1, 1).data].slice(0, 3).join(', ')})`)
  }, [png, points] as const)
}

for (const width of [1440, 390])
  test(`at ${width} tall and square pictures are shown whole and a wide one fills its tile`, async ({ page }) => {
    // six projects: a full row, three thirds and two halves
    const list = many(6).map((p, i) => ({ ...p, image: `/media/projects/${i === 1 ? 'square' : [0, 4].includes(i) ? 'tall' : 'wide'}-${i}.svg` }))
    await page.setViewportSize({ width, height: 900 })
    await mockProjects(page, list)
    await page.route('**/media/projects/*', (r) =>
      r.fulfill({ contentType: 'image/svg+xml', body: pictures[/(tall|wide|square)-/.exec(r.request().url())![1] as keyof typeof pictures] }),
    )
    await visit(page, '/projects')
    const [red, white, blue] = ['rgb(255, 0, 0)', 'rgb(255, 255, 255)', 'rgb(0, 0, 255)']
    for (const [i, img] of (await page.getByRole('main').getByRole('img').all()).entries()) {
      await img.scrollIntoViewIfNeeded()
      await expect(img).toHaveClass(/^(tall|wide)$/)
      const ground = await img.evaluate((e) => getComputedStyle(e).backgroundColor)
      const { width: w, height: h } = await box(img)
      if (!w || !h) throw new Error('no picture')
      if ([0, 1, 4].includes(i))
        // air above, the top of the picture, its middle, its bottom, air below, ground at the side
        expect(await colours(page, img, [[Math.floor(w / 2), 8], [Math.floor(w / 2), 30], [Math.floor(w / 2), Math.floor(h / 2)], [Math.floor(w / 2), -30], [Math.floor(w / 2), -8], [8, Math.floor(h / 2)]]))
          .toEqual([ground, red, white, blue, ground, ground])
      else expect(await colours(page, img, [[3, 3], [-3, 3], [3, -3], [-3, -3]])).toEqual([white, white, white, white])
    }
  })

test('a picture that has not loaded is out of sight on screen but not in print', async ({ page }) => {
  await mockProjects(page)
  await page.route('**/media/projects/*', (r) => r.abort())
  await visit(page, '/projects')
  const img = page.getByRole('main').getByRole('img').first()
  await expect(img).not.toHaveClass(/tall|wide/)
  await expect(img).toHaveCSS('object-position', `${page.viewportSize()!.width}px 0px`)
  await page.emulateMedia({ media: 'print' })
  await expect(img).toHaveCSS('object-position', '50% 50%')
})

for (const width of [1440, 390])
  test(`at ${width} the heading does not move when the projects arrive`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await mockProjects(page)
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    await page.route('**/api/projects/', async (r) => {
      await held
      await r.fulfill({ json: sampleProjects })
    })
    await page.goto('/projects')
    await expect(page.getByRole('status')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const header = page.getByRole('main').locator('header')
    const sentence = header.locator('p')
    await expect(sentence).toBeHidden()
    const before = await box(header)
    release()
    await expect(sentence).toBeVisible()
    expect(await box(header)).toEqual(before)
  })

const extreme = many(5).map((p, i) => ({
  ...p,
  title: i % 2 ? 'A very long title about the municipal pageant tabulation and results system for the whole fiesta week' : 'W'.repeat(120),
  client: 'C'.repeat(150),
  summary: `First line.\nSecond line.\n${'x'.repeat(575)}`,
  link: `https://www.${'a'.repeat(63)}.com/`,
}))

for (const width of [320, 375, 1440])
  test(`the longest texts stay inside the page at ${width}, with no axe violations`, async ({ page }) => {
    await open(page, width, extreme)
    expect(await noSidewaysScroll(page)).toBe(true)
    // nothing sticks out of its own tile either
    expect(await page.locator('.wall li > div').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).length)).toBe(0)
    await expectNoViolations(page)
  })

for (const width of [768, 1024, 1440])
  test(`at ${width} the header stays on one line and no menu link wraps`, async ({ page }) => {
    await open(page, width)
    const header = page.getByRole('banner')
    const main = header.getByRole('navigation', { name: 'Main' }).getByRole('link')
    await expect(main).toHaveText(['Services', 'Projects', 'About', 'Contact'])
    const items = [header.getByRole('link').first(), ...(await main.all()), header.getByRole('link', { name: 'Book a consultation' })]
    let right = 0
    for (const item of items) {
      const b = await box(item)
      expect(b.x).toBeGreaterThanOrEqual(right - 0.5)
      expect(b.y + b.height).toBeLessThanOrEqual((await box(header)).height)
      right = b.x + b.width
    }
    expect(right).toBeLessThanOrEqual(width)
    for (const link of [...(await main.all()), ...(await page.getByRole('navigation', { name: 'Footer' }).getByRole('link').all())])
      expect((await box(link)).height).toBeLessThan(48)
  })

test('at 390 the footer menu is one column', async ({ page }) => {
  await open(page, 390)
  const boxes = await Promise.all((await page.getByRole('navigation', { name: 'Footer' }).getByRole('link').all()).map(box))
  expect(new Set(boxes.map((b) => b.x)).size).toBe(1)
  expect(boxes.every((b) => b.height < 48)).toBe(true)
  expect(await noSidewaysScroll(page)).toBe(true)
})

test('from the list to a project, to asking, to a filled quote form', async ({ page }) => {
  await open(page, 390)
  await page.getByRole('link', { name: 'Records system', exact: true }).click()
  await expect(page).toHaveURL(/\/projects\/records-system$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Records system')
  await page.getByRole('link', { name: 'Ask for something like this' }).click()
  await expect(page).toHaveURL(/\/contact\?project=records-system$/)
  const form = page.getByRole('form', { name: 'Request a quote' })
  await expect(form.getByText('About: Records system')).toBeVisible()
  await expect(form.getByLabel('Service')).toHaveValue('software')
  await expect(form.getByLabel('Message')).toHaveValue('I saw "Records system" and would like something similar. ')
  await expectNoViolations(page)
  expect(await noSidewaysScroll(page)).toBe(true)

  // removing the project must not throw the visitor back to the top
  const remove = form.getByRole('button', { name: 'Remove Records system from this request' })
  await remove.scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 60))
  const before = await page.evaluate(() => window.scrollY)
  expect(before).toBeGreaterThan(0)
  await remove.click()
  await expect(form.getByText('About: Records system')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
})

for (const width of [1440, 390, 320])
  test(`a project with the longest texts and no story stays inside the page at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await mockProjects(page, extreme, { problem: '', solution: '', result: '' })
    await visit(page, `/projects/${extreme[0]!.slug}`)
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(0)
    expect(await noSidewaysScroll(page)).toBe(true)
    await expectNoViolations(page)
  })

// The live light on the hero sign. Software WebGL, so it also runs on a machine without a GPU.
import { expect, test, type Page } from '@playwright/test'

// launchOptions starts its own worker, so it has to be set at the top of a file.
test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] } })

/** Opens Home and reports the light passes fetched and anything the CSP blocked. */
async function open(page: Page) {
  const seen = { passes: [] as string[], blocked: [] as string[] }
  page.on('console', (m) => /content security policy/i.test(m.text()) && seen.blocked.push(m.text()))
  page.on('request', (r) => /\/(land|port)-(amb|lime|height|k\d)-/.test(r.url()) && seen.passes.push(r.url()))
  await page.goto('/', { waitUntil: 'networkidle' })
  return seen
}

const poster = (page: Page) => page.getByRole('img', { name: /Arihu IT Solutions sign/ })
const canvas = (page: Page) => page.locator('.sign canvas') // decoration, hidden from the accessibility tree

/** Average brightness of the hero picture as the visitor sees it, 0 to 255. */
async function brightness(page: Page) {
  const png = (await page.locator('.sign').screenshot()).toString('base64')
  return page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = new OffscreenCanvas(1, 1).getContext('2d')!
    c.drawImage(img, 0, 0, 1, 1)
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data
    return (r! + g! + b!) / 3
  }, png)
}

test.describe('motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })
  test.setTimeout(90_000)

  test('a canvas lights up over the poster, follows the pointer, and goes when motion is reduced', async ({ page }) => {
    const seen = await open(page)
    await expect(canvas(page)).toBeAttached({ timeout: 30_000 })
    await expect(poster(page)).toBeVisible()
    expect(await canvas(page).boundingBox()).toEqual(await poster(page).boundingBox())

    const shot = () => canvas(page).screenshot()
    let last = await shot()
    const settled = async () => {
      const now = await shot()
      const same = now.equals(last)
      last = now
      return same
    }
    await expect.poll(settled, { timeout: 30_000, intervals: [1000] }).toBe(true)
    const rest = last
    const box = (await poster(page).boundingBox())!
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.2, { steps: 5 })
    await expect.poll(async () => (await shot()).equals(rest), { timeout: 15_000 }).toBe(false)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(canvas(page)).toHaveCount(0)
    await expect(poster(page)).toBeVisible()
    expect(seen.passes.length).toBeGreaterThan(0)
    expect(seen.blocked).toEqual([])
  })

  test('the sign is lit like the poster, also after leaving the hero during the switch-on', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const still = await brightness(page)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(canvas(page)).toBeAttached({ timeout: 30_000 })
    await page.evaluate(() => scrollTo(0, 3000))
    await page.waitForTimeout(3000) // the fade and the switch-on would be over
    await page.evaluate(() => scrollTo(0, 0))
    await expect.poll(async () => Math.abs((await brightness(page)) - still), { timeout: 10_000 }).toBeLessThan(4)
  })

  test('a lost WebGL context leaves the poster', async ({ page }) => {
    await open(page)
    await expect(canvas(page)).toBeAttached({ timeout: 30_000 })
    await canvas(page).evaluate((c: HTMLCanvasElement) => c.getContext('webgl')!.getExtension('WEBGL_lose_context')!.loseContext())
    await expect(canvas(page)).toHaveCount(0)
    await expect(poster(page)).toBeVisible()
  })

  test('a pass that fails to load leaves the poster and releases the WebGL context', async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof get>) {
        const context = get.apply(this, args)
        if (args[0] === 'webgl') Object.assign(window, { lamp: context })
        return context
      } as typeof get
    })
    const errors: Error[] = []
    page.on('pageerror', (e) => errors.push(e))
    await page.route('**/land-k3-*', (r) => r.abort())
    await open(page)
    await expect.poll(() => page.evaluate(() => (window as { lamp?: WebGLRenderingContext }).lamp?.isContextLost()), { timeout: 30_000 }).toBe(true)
    await expect(canvas(page)).toHaveCount(0)
    await expect(poster(page)).toBeVisible()
    expect(errors).toEqual([])
  })

  for (const [label, script] of [
    ['data is being saved', () => Object.defineProperty(navigator, 'connection', { value: { saveData: true } })],
    ['there is no WebGL', () => void (HTMLCanvasElement.prototype.getContext = (() => null) as never)],
  ] as const)
    test(`the poster stays when ${label}`, async ({ page }) => {
      await page.addInitScript(script)
      const seen = await open(page)
      await page.waitForTimeout(2000) // nothing to wait for: the light must not arrive after idle
      await expect(canvas(page)).toHaveCount(0)
      await expect(poster(page)).toBeVisible()
      expect(seen.passes).toEqual([])
    })
})

test('with reduced motion there is no canvas, no light pass is fetched and the poster stays', async ({ page }) => {
  const seen = await open(page)
  await page.waitForTimeout(2000) // as above
  await expect(canvas(page)).toHaveCount(0)
  await expect(poster(page)).toBeVisible()
  expect(seen).toEqual({ passes: [], blocked: [] })
})

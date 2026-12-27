// What the entrances and the floating chat button must never hide. POST-free.
import { expect, test } from '@playwright/test'
import { mockProjects, visit } from './helpers.ts'

test('with motion on, nothing on Services is missing in print', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference', media: 'print' })
  await page.goto('/services')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const faint = await page.locator('main *').evaluateAll((all) => all.filter((e) => Number(getComputedStyle(e).opacity) < 1).map((e) => e.textContent!.slice(0, 30)))
  expect(faint).toEqual([])
})

for (const route of ['/', '/services', '/projects', '/about'])
  test(`with motion on, everything on ${route} is fully visible once it is in the middle of the screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await mockProjects(page)
    await visit(page, route)
    const faint = await page.evaluate(async () => {
      // The colour blocks in the hero arrive by time, everything else by scroll position. The canvas fades over the poster by design.
      await Promise.all(document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline).map((a) => a.finished))
      const out: string[] = []
      for (const e of [...document.querySelectorAll('main :not(canvas)')].filter((x) => x.getAnimations().length)) {
        e.scrollIntoView({ block: 'center' })
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        if (Number(getComputedStyle(e).opacity) < 0.99) out.push(`${e.tagName} ${e.textContent!.slice(0, 30)}`)
      }
      return out
    })
    expect(faint).toEqual([])
  })

test('on a phone the chat button never covers a control of the demo, and is on top under the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const chat = page.getByRole('button', { name: 'Chat with us' })
  const { overlaps, covered, at } = await chat.evaluate(async (button) => {
    const demo = document.querySelector('.judge-demo')!
    const { top, bottom } = demo.getBoundingClientRect()
    let overlaps = 0
    let at = 0
    const covered = new Set<string>()
    for (let y = scrollY + top - innerHeight; y < scrollY + bottom; y += 16) {
      scrollTo(0, y)
      await new Promise((done) => requestAnimationFrame(done))
      const b = button.getBoundingClientRect()
      for (const control of demo.querySelectorAll('button, input')) {
        const c = control.getBoundingClientRect()
        const [l, r, t, u] = [Math.max(b.left, c.left), Math.min(b.right, c.right), Math.max(b.top, c.top), Math.min(b.bottom, c.bottom)]
        if (r - l < 2 || u - t < 2) continue
        overlaps++
        at = scrollY
        if (button.contains(document.elementFromPoint((l + r) / 2, (t + u) / 2))) covered.add(control.id || control.textContent!)
      }
    }
    return { overlaps, covered: [...covered], at }
  })
  expect(overlaps).toBeGreaterThan(0)
  expect(covered).toEqual([])

  await page.evaluate((y) => scrollTo(0, y), at)
  await page.keyboard.press('Shift') // the focus below counts as keyboard focus
  await chat.evaluate((b) => b.focus({ preventScroll: true }))
  expect(
    await chat.evaluate((b) => {
      const r = b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }),
  ).toBe(true)
})

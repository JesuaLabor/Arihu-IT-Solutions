import { useEffect, useRef } from 'react'
import { site } from '../content'
import { createSignLight, type Light } from '../signLight'

const files = import.meta.glob<string>('../assets/sign/*.webp', { eager: true, import: 'default' })
const file = (name: string) => files[`../assets/sign/${name}.webp`]!

const TALL = '(max-width: 47.99rem)'
const STILL = '(prefers-reduced-motion: reduce)'
const SWITCH_ON = 1400 // ms

/** The lime comes up with one soft dip, like a tube. Never more than one: repeated flashes can harm. */
function lime(ms: number) {
  if (ms < 180) return (0.55 * ms) / 180
  if (ms < 300) return 0.55 - (0.25 * (ms - 180)) / 120
  return Math.min(1, 0.3 + (0.7 * (ms - 300)) / 400)
}

/** Lays the live light over the poster in `box`. Returns the function that takes it away again. */
function liveLight(box: HTMLElement) {
  const ending = new AbortController()
  const { signal } = ending
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  let lamp: Awaited<ReturnType<typeof createSignLight>> = null

  function stop() {
    ending.abort()
    canvas.remove()
    lamp?.destroy()
  }

  async function start() {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (matchMedia(STILL).matches || connection?.saveData) return
    if (document.readyState !== 'complete') await new Promise((done) => addEventListener('load', done, { once: true, signal }))
    await new Promise((done) => (window.requestIdleCallback ?? setTimeout)(done))
    if (signal.aborted) return

    let visible = false
    let wake = () => {}
    await new Promise<void>((seen) => {
      const watch = new IntersectionObserver((entries) => {
        visible = entries.at(-1)!.isIntersecting
        if (visible) {
          seen()
          wake()
        }
      })
      watch.observe(box)
      signal.addEventListener('abort', () => watch.disconnect())
    })
    if (signal.aborted) return

    const tall = matchMedia(TALL).matches
    const rest = { x: tall ? 0.25 : 0.375, y: 0.4 }
    const passes = ['amb', 'lime', 'height', ...(tall ? ['k1', 'k3', 'k5'] : ['k1', 'k2', 'k3', 'k4', 'k5'])]
    lamp = await createSignLight(canvas, passes.map((p) => file(`${tall ? 'port' : 'land'}-${p}`)), rest)
    if (!lamp || signal.aborted) return stop()

    const light: Light = { x: 0, y: rest.y, on: 0, key: 0, amb: 0.5 }
    const fit = () => {
      const [x, y] = getComputedStyle(box.querySelector('img')!).objectPosition.split(' ').map((n) => parseFloat(n) / 100)
      lamp!.resize(x!, y!)
      lamp!.draw(light)
    }
    box.append(canvas)
    const size = new ResizeObserver(fit)
    size.observe(box)
    signal.addEventListener('abort', () => size.disconnect())
    canvas.addEventListener('webglcontextlost', stop, { signal })
    fit()
    await canvas.animate({ opacity: [0, 1] }, { duration: 600, easing: 'ease' }).finished

    const began = performance.now()
    let target = rest
    let last = began
    let frame = 0
    wake = () => {
      frame ||= requestAnimationFrame(tick)
    }
    function tick(now: number) {
      frame = 0
      if (signal.aborted || !visible) return
      const ms = Math.max(0, now - began)
      if (ms < SWITCH_ON) {
        const eased = 1 - (1 - ms / SWITCH_ON) ** 3
        Object.assign(light, { x: rest.x * eased, on: lime(ms), key: eased, amb: 0.5 + 0.3 * eased })
      } else {
        const step = 1 - Math.exp(-Math.min(now - last, 32) / 120)
        light.x += (target.x - light.x) * step
        light.y += (target.y - light.y) * step
        Object.assign(light, { on: 1, key: 1, amb: 0.8 })
      }
      last = now
      lamp!.draw(light)
      if (ms < SWITCH_ON || Math.abs(target.x - light.x) + Math.abs(target.y - light.y) > 0.001) wake()
    }
    const aim = (x: number, y: number) => {
      target = { x, y }
      wake()
    }
    wake()

    const hero = box.closest('section')!
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const follow = (e: PointerEvent) => {
        const r = hero.getBoundingClientRect()
        aim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
      }
      hero.addEventListener('pointermove', follow, { signal })
      hero.addEventListener('pointerleave', () => aim(rest.x, rest.y), { signal })
    } else {
      // The hero opens the page, so the scroll distance is how far the picture has left the screen.
      const pass = () => aim(rest.x + (1 - rest.x) * Math.min(1, scrollY / box.offsetHeight), rest.y)
      addEventListener('scroll', pass, { passive: true, signal })
    }
  }

  start().catch(stop) // a pass that fails to load leaves the poster
  return stop
}

/** The lit sign. The poster is always there first; the live light is an extra on top of it. */
export function Sign() {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let stop = liveLight(box.current!)
    const again = () => {
      stop()
      stop = liveLight(box.current!)
    }
    const queries = [matchMedia(TALL), matchMedia(STILL)]
    for (const q of queries) q.addEventListener('change', again)
    return () => {
      for (const q of queries) q.removeEventListener('change', again)
      stop()
    }
  }, [])

  return (
    <div className="sign" ref={box}>
      <picture>
        <source media={TALL} srcSet={file('port-poster')} width={960} height={800} />
        <img src={file('land-poster')} width={1600} height={1000} alt={site.signAlt} fetchPriority="high" />
      </picture>
    </div>
  )
}

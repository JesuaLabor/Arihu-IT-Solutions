import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Home from './Home'

// jsdom has no matchMedia. Matching everything means reduced motion, so the sign stays a picture.
beforeEach(() => vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true })))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function renderHome(status: number, body: unknown) {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  )
  await act(() => new Promise((settled) => setTimeout(settled, 20)))
  return fetchMock
}

it('shows the first free time in the hero and in the booking band, from one request', async () => {
  const fetchMock = await renderHome(200, [{ start: '2026-12-28T01:00:00Z' }, { start: '2026-12-29T01:00:00Z' }])
  expect(screen.getByRole('link', { name: /^Next free time: .*28/ })).toHaveAttribute('href', '/book')
  expect(screen.getByRole('link', { name: /^Next free 30-minute consultation: .*28.* Book$/ })).toHaveAttribute('href', '/book')
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('drops a passed time on coming back to the tab, and asks again', async () => {
  const fetchMock = await renderHome(200, [{ start: '2026-12-28T01:00:00Z' }])
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-28T02:00:00Z'))
  let answer!: (r: Response) => void
  fetchMock.mockReturnValue(new Promise<Response>((r) => (answer = r)))

  await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(screen.queryByText(/^Next free/)).toBeNull()

  await act(async () => {
    answer(new Response(JSON.stringify([{ start: '2026-12-29T01:00:00Z' }]), { headers: { 'Content-Type': 'application/json' } }))
    await new Promise((settled) => setTimeout(settled, 20))
  })
  expect(screen.getByRole('link', { name: /^Next free time: .*29/ })).toBeInTheDocument()
})

it.each([
  ['nothing is free', 200, []],
  ['the request fails', 500, {}],
])('still offers a consultation when %s', async (_, status, body) => {
  await renderHome(status, body)
  expect(screen.queryByText(/^Next free/)).toBeNull()
  expect(screen.getByRole('heading', { name: 'Book a free 30-minute consultation.' })).toBeInTheDocument()
})

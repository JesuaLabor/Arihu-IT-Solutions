import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import Book from './Book'

const res = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

afterEach(() => vi.unstubAllGlobals())

it('preselects the topic, and on 409 shows a message, refetches slots and keeps typed details', async () => {
  let slotCalls = 0
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/slots/') {
      slotCalls++
      return res(200, slotCalls === 1 ? [{ start: '2026-12-28T01:00:00Z' }, { start: '2026-12-28T01:30:00Z' }] : [{ start: '2026-12-28T01:30:00Z' }])
    }
    return res(409, { detail: 'This slot was just booked. Please pick another time.' })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter initialEntries={['/book?topic=tabulation_demo']}>
      <Book />
    </MemoryRouter>,
  )
  const u = userEvent.setup()
  await u.click((await screen.findAllByRole('button', { name: /AM|PM|:/ }))[0]!)
  expect(screen.getByLabelText(/^Topic/)).toHaveValue('tabulation_demo')
  await u.type(screen.getByLabelText(/^Name/), 'Ana Cruz')
  await u.type(screen.getByLabelText(/^Email/), 'ana@example.com')
  await u.click(screen.getByRole('checkbox'))
  await u.click(screen.getByRole('button', { name: 'Confirm booking' }))
  expect(await screen.findByText(/just taken/)).toBeInTheDocument()
  expect(slotCalls).toBe(2)
  await u.click(await screen.findByRole('button', { name: /AM|PM|:/ }))
  expect(screen.getByLabelText(/^Name/)).toHaveValue('Ana Cruz')
})

const SLOT = '2026-12-28T01:00:00Z'
const renderBook = (url = '/book') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Book />
    </MemoryRouter>,
  )

it.each([
  ['Standard', 'Package: Standard'],
  ['Platinum', ''],
])('with package=%s in the link the notes start as "%s"', async (name, notes) => {
  vi.stubGlobal('fetch', vi.fn(() => res(200, [{ start: SLOT }])))
  renderBook(`/book?topic=tabulation&package=${name}`)
  await userEvent.click(await screen.findByRole('button', { name: /AM|PM|:/ }))
  expect(screen.getByLabelText(/^Notes/)).toHaveValue(notes)
})

async function fillAndSubmit() {
  const u = userEvent.setup()
  await u.click(await screen.findByRole('button', { name: /AM|PM|:/ }))
  await u.type(screen.getByLabelText(/^Name/), 'Ana Cruz')
  await u.type(screen.getByLabelText(/^Email/), 'ana@example.com')
  await u.selectOptions(screen.getByLabelText(/^Topic/), 'cloud')
  await u.click(screen.getByRole('checkbox'))
  await u.click(screen.getByRole('button', { name: 'Confirm booking' }))
  return u
}

it('posts the exact start string and shows the confirmation', async () => {
  const fetchMock = vi.fn((url: string) => (url === '/api/slots/' ? res(200, [{ start: SLOT }]) : res(201, { id: 1, start: SLOT })))
  vi.stubGlobal('fetch', fetchMock)
  renderBook()
  await fillAndSubmit()
  expect(await screen.findByText(/You are booked/)).toBeInTheDocument()
  const call = fetchMock.mock.calls.find((c) => c[0] === '/api/bookings/') as unknown as [string, RequestInit]
  expect(JSON.parse(call[1].body as string)).toMatchObject({ start: SLOT, topic: 'cloud', website: '' })
})

it('shows try-again-later on 429 and keeps the form', async () => {
  vi.stubGlobal('fetch', vi.fn((url: string) => (url === '/api/slots/' ? res(200, [{ start: SLOT }]) : res(429, { detail: 'throttled' }))))
  renderBook()
  await fillAndSubmit()
  expect(await screen.findByText(/try again later/i)).toBeInTheDocument()
  expect(screen.getByLabelText(/^Name/)).toHaveValue('Ana Cruz')
})

it('treats a 400 on start like a taken slot', async () => {
  vi.stubGlobal('fetch', vi.fn((url: string) => (url === '/api/slots/' ? res(200, [{ start: SLOT }]) : res(400, { start: ['This time is not available.'] }))))
  renderBook()
  await fillAndSubmit()
  expect(await screen.findByText(/no longer available/)).toBeInTheDocument()
})

it('announces field errors with a summary', async () => {
  vi.stubGlobal('fetch', vi.fn(() => res(200, [{ start: SLOT }])))
  renderBook()
  const u = userEvent.setup()
  await u.click(await screen.findByRole('button', { name: /AM|PM|:/ }))
  await u.click(screen.getByRole('button', { name: 'Confirm booking' }))
  expect(await screen.findByText(/Please fix 4 fields below/)).toBeInTheDocument()
})

it('shows loading, then an error with retry', async () => {
  let calls = 0
  vi.stubGlobal('fetch', vi.fn(() => (++calls === 1 ? res(500, {}) : res(200, [{ start: SLOT }]))))
  renderBook()
  expect(screen.getByText(/Loading available times/)).toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('group', { name: 'Choose a day' })).toBeInTheDocument()
})

it('shows an empty state pointing to /contact', async () => {
  vi.stubGlobal('fetch', vi.fn(() => res(200, [])))
  renderBook()
  expect(await screen.findByRole('link', { name: 'send us a message' })).toHaveAttribute('href', '/contact')
})

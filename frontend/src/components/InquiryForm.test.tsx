import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InquiryForm } from './InquiryForm'

const setup = (kind: 'contact' | 'quote' = 'contact') =>
  render(
    <MemoryRouter>
      <InquiryForm kind={kind} />
    </MemoryRouter>,
  )

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

async function fillValid() {
  const u = userEvent.setup()
  await u.type(screen.getByLabelText(/^Name/), 'Ana Cruz')
  await u.type(screen.getByLabelText(/^Email/), 'ana@example.com')
  await u.type(screen.getByLabelText(/^Message/), 'Hello there')
  await u.click(screen.getByRole('checkbox'))
  return u
}

afterEach(() => vi.unstubAllGlobals())

describe('InquiryForm', () => {
  it('shows inline client errors and does not call the API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(screen.getByText('Please enter your name.')).toBeInTheDocument()
    expect(screen.getByText('Please enter your email.')).toBeInTheDocument()
    expect(screen.getByText('Please enter a message.')).toBeInTheDocument()
    expect(screen.getByText('You must agree to the privacy notice.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name/)).toBeInvalid()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects over-length and malformed values like the serializer', async () => {
    setup()
    const u = userEvent.setup()
    await u.type(screen.getByLabelText(/^Email/), 'not-an-email')
    await u.type(screen.getByLabelText(/^Phone/), 'x'.repeat(31))
    await u.click(screen.getByRole('button', { name: 'Send message' }))
    expect(screen.getByText('Please enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText('Phone must be at most 30 characters.')).toBeInTheDocument()
  })

  it('shows server field errors inline', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json(400, { email: ['Enter a valid email address.'] })))
    setup()
    const u = await fillValid()
    await u.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Ana Cruz')
  })

  it('shows a try-again-later message on 429', async () => {
    vi.stubGlobal('fetch', vi.fn(() => json(429, { detail: 'Request was throttled.' })))
    setup()
    const u = await fillValid()
    await u.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByText(/try again later/i)).toBeInTheDocument()
  })

  it('posts JSON with an empty honeypot, then shows success', async () => {
    const fetchMock = vi.fn(() => json(201, { id: 1 }))
    vi.stubGlobal('fetch', fetchMock)
    setup('quote')
    const u = await fillValid()
    await u.selectOptions(screen.getByLabelText(/^Budget/), 'under_50k')
    await u.click(screen.getByRole('button', { name: 'Request quote' }))
    expect(await screen.findByText(/Thank you/)).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/inquiries/')
    expect(JSON.parse(init.body as string)).toMatchObject({ kind: 'quote', budget: 'under_50k', website: '', consent: true, project: '' })
  })

  it('keeps the honeypot out of the accessibility tree and tab order', () => {
    const { container } = setup()
    const hp = container.querySelector('input[name="website"]')!
    expect(hp).toHaveAttribute('tabindex', '-1')
    expect(hp.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(screen.queryByLabelText(/website/i)).toBeNull()
  })
})

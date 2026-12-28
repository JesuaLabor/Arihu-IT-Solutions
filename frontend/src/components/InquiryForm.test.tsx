import { fireEvent, render, screen } from '@testing-library/react'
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

  describe('about an event', () => {
    /** Fills in a tabulation quote; `sent` is what the server got. */
    async function openEvent() {
      const fetchMock = vi.fn((_url: string, _init: RequestInit) => json(201, { id: 1 }))
      vi.stubGlobal('fetch', fetchMock)
      setup('quote')
      const u = userEvent.setup()
      await u.selectOptions(screen.getByLabelText(/^Service/), 'tabulation')
      await u.type(screen.getByLabelText('Name'), 'Ana Cruz')
      await u.type(screen.getByLabelText('Email'), 'ana@example.com')
      await u.click(screen.getByRole('checkbox'))
      const send = () => u.click(screen.getByRole('button', { name: 'Request quote' }))
      return { u, send, fetchMock, sent: () => JSON.parse(fetchMock.mock.calls[0]![1].body as string) as Record<string, unknown> }
    }
    const date = (value: string) => fireEvent.change(screen.getByLabelText('Event date'), { target: { value } })

    it('asks for the event instead of a budget, and needs only its date', async () => {
      const t = await openEvent()
      expect(screen.queryByLabelText(/^Budget/)).toBeNull()
      expect(screen.getByRole('group', { name: 'Your event' })).toHaveAccessibleDescription(/best guess/)
      await t.send()
      expect(screen.getByText('Please fix 1 field below.')).toBeInTheDocument()
      expect(screen.getByText('Please choose the event date.')).toBeInTheDocument()
      date('2020-01-31')
      await t.send()
      expect(screen.getByText('Please choose a date that has not passed.')).toBeInTheDocument()
      expect(t.fetchMock).not.toHaveBeenCalled()
      date('2099-02-14')
      await t.send()
      expect(await screen.findByText(/We received your quote request/)).toBeInTheDocument()
      expect(t.sent()).toMatchObject({ service: 'tabulation', package: '', event_date: '2099-02-14', venue: '', message: '' })
    })

    it('sends every detail, trimmed, and no budget chosen before', async () => {
      const t = await openEvent()
      await t.u.selectOptions(screen.getByLabelText(/^Service/), 'cloud')
      await t.u.selectOptions(screen.getByLabelText(/^Budget/), 'over_500k')
      await t.u.selectOptions(screen.getByLabelText(/^Service/), 'tabulation')
      await t.u.selectOptions(screen.getByLabelText(/^Package/), 'Standard, ₱8,000+')
      date('2099-02-14')
      await t.u.type(screen.getByLabelText(/^Venue/), ' Municipal gym ')
      await t.u.type(screen.getByLabelText(/^Contestants/), '10 to 15')
      await t.u.type(screen.getByLabelText(/^Judges/), '5')
      await t.u.type(screen.getByLabelText(/^Rounds/), '3')
      await t.send()
      await screen.findByText(/Thank you/)
      expect(t.sent()).toMatchObject({ budget: '', package: 'standard', event_date: '2099-02-14', venue: 'Municipal gym', contestants: '10 to 15', judges: '5', rounds: '3' })
    })

    it('leaves the event out, and needs a message, once another service is chosen', async () => {
      const t = await openEvent()
      date('2099-02-14')
      await t.u.selectOptions(screen.getByLabelText(/^Service/), 'cloud')
      await t.send()
      expect(screen.getByText('Please enter a message.')).toBeInTheDocument()
      await t.u.type(screen.getByLabelText('Message'), 'Hello')
      await t.send()
      await screen.findByText(/Thank you/)
      expect(t.sent()).toMatchObject({ service: 'cloud', message: 'Hello' })
      expect(t.sent()).not.toHaveProperty('event_date')
      expect(t.sent()).not.toHaveProperty('package')
    })
  })

  it('keeps the honeypot out of the accessibility tree and tab order', () => {
    const { container } = setup()
    const hp = container.querySelector('input[name="website"]')!
    expect(hp).toHaveAttribute('tabindex', '-1')
    expect(hp.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(screen.queryByLabelText(/website/i)).toBeNull()
  })
})

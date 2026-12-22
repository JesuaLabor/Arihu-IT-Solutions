import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChatWidget } from './ChatWidget'

const setup = () =>
  render(
    <MemoryRouter>
      <ChatWidget />
    </MemoryRouter>,
  )

function sse(chunks: string[]) {
  const enc = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((x) => c.enqueue(enc.encode(x)))
      c.close()
    },
  })
  return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }))
}

async function ask(text: string) {
  const u = userEvent.setup()
  await u.click(screen.getByRole('button', { name: 'Chat with us' }))
  await u.type(screen.getByLabelText('Your message'), text)
  await u.click(screen.getByRole('button', { name: 'Send' }))
  return u
}

afterEach(() => vi.unstubAllGlobals())

describe('ChatWidget', () => {
  it('moves focus into the panel, and Esc closes and restores focus', async () => {
    setup()
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Chat with us' }))
    expect(screen.getByLabelText('Your message')).toHaveFocus()
    await u.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Chat with us' })).toHaveFocus()
  })

  it('streams chunks split mid-frame into the live region and sends history without the greeting', async () => {
    const fetchMock = vi.fn(() => sse(['data: "Yes, we of', 'fer"\n\ndata: " tabulation."\n\n', 'event: done\ndata: {}\n\n']))
    vi.stubGlobal('fetch', fetchMock)
    setup()
    await ask('Do you do pageants?')
    expect(await screen.findByText('Yes, we offer tabulation.')).toBeInTheDocument()
    expect(screen.getByRole('log')).toHaveAttribute('aria-live', 'polite')
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ messages: [{ role: 'user', content: 'Do you do pageants?' }] })
    expect(init.headers).not.toHaveProperty('Accept')
  })

  it('shows the offline message with a contact link on 503', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ detail: 'x' }), { status: 503, headers: { 'Content-Type': 'application/json' } }))))
    setup()
    await ask('hi')
    expect(await screen.findByText(/Chat is unavailable right now/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'contact form' })).toHaveAttribute('href', '/contact')
  })

  it('shows a generic error when the stream ends without done', async () => {
    vi.stubGlobal('fetch', vi.fn(() => sse(['data: "partial"\n\n'])))
    setup()
    await ask('hi')
    expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument()
  })

  it('shows a generic error on a mid-stream error frame', async () => {
    vi.stubGlobal('fetch', vi.fn(() => sse(['data: "Par', 'tial"\n\nevent: error\ndata: {"detail":"x"}\n\n'])))
    setup()
    await ask('hi')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Something went wrong/)
  })

  it('aborts the request on unmount', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: RequestInit) => {
        signal = init.signal as AbortSignal
        return new Promise(() => {})
      }),
    )
    const { unmount } = setup()
    await ask('hi')
    unmount()
    expect(signal?.aborted).toBe(true)
  })
})

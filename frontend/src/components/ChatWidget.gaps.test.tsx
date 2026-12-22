import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChatWidget } from './ChatWidget'

afterEach(() => vi.unstubAllGlobals())

async function ask(text: string) {
  const u = userEvent.setup()
  render(
    <MemoryRouter>
      <ChatWidget />
    </MemoryRouter>,
  )
  await u.click(screen.getByRole('button', { name: 'Chat with us' }))
  await u.type(screen.getByLabelText('Your message'), text)
  await u.click(screen.getByRole('button', { name: 'Send' }))
  return u
}

describe('ChatWidget gaps', () => {
  it('shows the try-again-later message on 429', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ detail: 'throttled' }), { status: 429, headers: { 'Content-Type': 'application/json' } }))))
    await ask('hi')
    expect(await screen.findByText(/try again later/)).toBeInTheDocument()
  })

  it('aborts the in-flight request when the panel is closed', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: RequestInit) => {
        signal = init.signal as AbortSignal
        return new Promise<Response>(() => {}) // never resolves
      }),
    )
    const u = await ask('hi')
    expect(signal?.aborted).toBe(false)
    await u.click(screen.getByRole('button', { name: 'Close chat' }))
    expect(signal?.aborted).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('aborts on Escape too', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', vi.fn((_u: string, init: RequestInit) => ((signal = init.signal as AbortSignal), new Promise<Response>(() => {}))))
    const u = await ask('hi')
    await u.keyboard('{Escape}')
    expect(signal?.aborted).toBe(true)
  })
})

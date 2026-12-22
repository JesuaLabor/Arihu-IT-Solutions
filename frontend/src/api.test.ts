import { describe, expect, it } from 'vitest'
import { createSseParser, trimHistory, type ChatMessage, type SseEvent } from './api'

const wire =
  'data: "Yes, we offer"\n\ndata: " \\u20b1 pageant."\n\nevent: done\ndata: {}\n\n'

describe('createSseParser', () => {
  it.each([1, 2, 3, 7, 13, wire.length])('parses frames split every %i chars', (n) => {
    const out: SseEvent[] = []
    const p = createSseParser((e) => out.push(e))
    for (let i = 0; i < wire.length; i += n) p.push(wire.slice(i, i + n))
    expect(out).toEqual([
      { event: 'message', data: 'Yes, we offer' },
      { event: 'message', data: ' ₱ pageant.' },
      { event: 'done', data: {} },
    ])
  })

  it.each([1, 2, 5, 100])('handles CRLF separators split every %i chars', (n) => {
    const out: SseEvent[] = []
    const p = createSseParser((e) => out.push(e))
    const w = 'event: error\r\ndata: {"detail":"x"}\r\n\r\n'
    for (let i = 0; i < w.length; i += n) p.push(w.slice(i, i + n))
    expect(out).toEqual([{ event: 'error', data: { detail: 'x' } }])
  })
})

describe('trimHistory', () => {
  const m = (role: ChatMessage['role'], len: number): ChatMessage => ({ role, content: 'x'.repeat(len) })

  it('keeps the last 10 messages', () => {
    const h = Array.from({ length: 14 }, (_, i) => m(i % 2 ? 'assistant' : 'user', 1))
    expect(trimHistory(h)).toHaveLength(10)
  })

  it('drops the oldest until the total is within 12000 chars and starts with a user turn', () => {
    const h = [m('user', 100), m('assistant', 5000), m('user', 100), m('assistant', 5000), m('user', 100)]
    const t = trimHistory(h)
    expect(t.reduce((n, x) => n + x.content.length, 0)).toBeLessThanOrEqual(12000)
    expect(t[0]!.role).toBe('user')
    expect(t[t.length - 1]).toBe(h[4])
  })

  it('clamps assistant messages to 5000 chars', () => {
    const t = trimHistory([m('user', 10), m('assistant', 9000), m('user', 10)])
    expect(t[1]!.content).toHaveLength(5000)
  })

  it('never empties the list', () => {
    expect(trimHistory([m('user', 1000)])).toHaveLength(1)
  })
})

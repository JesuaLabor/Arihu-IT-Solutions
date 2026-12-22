import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { ChatError, streamChat, type ChatFailure, type ChatMessage } from '../api'
import { chat } from '../content'

export function ChatWidget() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<ChatFailure | null>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (open) field.current?.focus()
    else if (wasOpen.current) launcher.current?.focus()
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    log.current?.scrollTo?.({ top: log.current.scrollHeight })
  }, [messages, failure])

  useEffect(() => () => abort.current?.abort(), [])

  function close() {
    abort.current?.abort()
    setBusy(false)
    setMessages((m) => m.filter((x) => x.content))
    setOpen(false)
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    const history: ChatMessage[] = [...messages.filter((m) => m.content), { role: 'user', content: text }]
    setMessages([...history, { role: 'assistant', content: '' }])
    setInput('')
    field.current?.focus() // keep focus inside the panel so Esc still works while Send is disabled
    setFailure(null)
    setBusy(true)
    const ac = new AbortController()
    abort.current = ac
    try {
      await streamChat(
        history,
        (d) =>
          setMessages((m) => {
            const last = m[m.length - 1]
            return last ? [...m.slice(0, -1), { ...last, content: last.content + d }] : m
          }),
        ac.signal,
      )
    } catch (err) {
      if (ac.signal.aborted) return
      setFailure(err instanceof ChatError ? err.kind : 'error')
      setMessages((m) => m.filter((x) => x.content))
    }
    if (!ac.signal.aborted) setBusy(false)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }

  if (!open)
    return (
      <button ref={launcher} className="chat-launcher" aria-expanded="false" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Chat with us
      </button>
    )

  return (
    <dialog open className="chat-panel" aria-label="Chat assistant" onKeyDown={onKeyDown}>
      <div className="chat-head">
        <span>Ask Arihu</span>
        <button type="button" onClick={close} aria-label="Close chat">
          ×
        </button>
      </div>
      <div className="chat-log" ref={log} role="log" aria-live="polite" aria-label="Conversation">
        <div className="msg msg-assistant">{chat.greeting}</div>
        {messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>
            {m.role === 'user' && <span className="visually-hidden">You: </span>}
            {m.content}
          </div>
        ))}
      </div>
      {failure && (
          <div className="msg msg-assistant chat-alert" role="alert">
            {failure === 'throttled' ? (
              chat.throttled
            ) : (
              <>
                {failure === 'offline' ? chat.offline : chat.error} Please use the <Link to="/contact" onClick={() => setOpen(false)}>contact form</Link>.
              </>
            )}
          </div>
        )}
      <form className="chat-form" onSubmit={send}>
        <label className="visually-hidden" htmlFor="chat-input">
          Your message
        </label>
        <input id="chat-input" ref={field} value={input} maxLength={1000} autoComplete="off" onChange={(e) => setInput(e.target.value)} />
        <button className="btn" type="submit" disabled={busy}>
          Send
        </button>
      </form>
    </dialog>
  )
}

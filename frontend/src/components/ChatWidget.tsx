import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { ChatError, streamChat, type ChatFailure, type ChatMessage } from '../api'
import { chat } from '../content'
import { Icon } from './Icon'
import { Emblem } from './Logo'

// jsdom has no matchMedia
const touch = () => window.matchMedia?.('(pointer: coarse)').matches

export function ChatWidget() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<ChatFailure | null>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    // on touch the field would raise the keyboard over the greeting and the quick replies
    if (open) (touch() ? body : field).current?.focus()
    else if (wasOpen.current) launcher.current?.focus()
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    // not before the first message: on a short screen it would scroll the greeting away
    if (messages.length) body.current?.scrollTo?.({ top: body.current.scrollHeight })
  }, [open, messages, failure])

  useEffect(() => () => abort.current?.abort(), [])

  function close() {
    abort.current?.abort()
    setBusy(false)
    setMessages((m) => m.filter((x) => x.content))
    setOpen(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setInput('') // here, not in send: a quick reply must not wipe a typed draft
    field.current?.focus() // Send is about to be disabled: keep focus inside the panel
    send(text)
  }

  async function send(text: string) {
    const history: ChatMessage[] = [...messages.filter((m) => m.content), { role: 'user', content: text }]
    setMessages([...history, { role: 'assistant', content: '' }])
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

  return (
    <>
      {open && (
        <dialog open className="chat-panel" aria-label={`${chat.name}, chat assistant`} onKeyDown={onKeyDown}>
          <div className="chat-head">
            <Avatar />
            <span className="chat-name">{chat.name}</span>
            <button type="button" className="icon-btn" onClick={close} aria-label="Close chat">
              <Icon name="close" />
            </button>
          </div>
          {/* focusable, so the keyboard can scroll it */}
          {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
          <div className="chat-body" ref={body} tabIndex={0} role="group" aria-label="Chat messages">
            <div className="chat-log" role="log" aria-live="polite" aria-label="Conversation">
              <div className="chat-greeting">
                <Avatar />
                {chat.greetings.map((g) => (
                  <div key={g} className="msg msg-assistant">
                    {g}
                  </div>
                ))}
              </div>
              {messages.map((m, i) => (
                <div key={i} className={`msg msg-${m.role}`}>
                  {m.role === 'user' && <span className="visually-hidden">You: </span>}
                  {m.content ||
                    (busy && (
                      <span className="chat-dots" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    ))}
                </div>
              ))}
            </div>
            {messages.length === 0 && (
              <div className="chat-replies">
                {chat.replies.map((r) =>
                  'to' in r ? (
                    <Link key={r.label} to={r.to} onClick={close}>
                      {r.label}
                    </Link>
                  ) : (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => {
                        ;(touch() ? body : field).current?.focus() // the pill is about to disappear
                        send(r.send)
                      }}
                    >
                      {r.label}
                    </button>
                  ),
                )}
              </div>
            )}
            {failure && (
              <div className="msg msg-assistant chat-alert" role="alert">
                {failure === 'throttled' ? (
                  chat.throttled
                ) : (
                  <>
                    {failure === 'offline' ? chat.offline : chat.error} Please use the{' '}
                    <Link to="/contact" onClick={close}>
                      contact form
                    </Link>
                    .
                  </>
                )}
              </div>
            )}
          </div>
          <form className="chat-form" onSubmit={submit}>
            <label className="visually-hidden" htmlFor="chat-input">
              Your message
            </label>
            <input id="chat-input" ref={field} value={input} placeholder={chat.placeholder} maxLength={1000} autoComplete="off" onChange={(e) => setInput(e.target.value)} />
            <button className="icon-btn chat-send" type="submit" disabled={busy} aria-label="Send">
              <Icon name="send" />
            </button>
          </form>
        </dialog>
      )}
      <button
        ref={launcher}
        type="button"
        className="chat-launcher"
        aria-label={chat.launcher}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={onKeyDown}
      >
        <Emblem />
        <span className="chat-tip" aria-hidden="true">
          {chat.launcher}
        </span>
      </button>
    </>
  )
}

const Avatar = () => (
  <span className="chat-avatar">
    <Emblem />
  </span>
)

export type ServiceKey = 'managed_it' | 'cloud' | 'software' | 'cybersecurity' | 'tabulation' | 'other'
export type BudgetKey = 'under_50k' | '50k_200k' | '200k_500k' | 'over_500k' | 'not_sure'
export type TopicKey = ServiceKey | 'tabulation_demo'
export type PackageKey = 'basic' | 'standard' | 'premium'
export type MeetingKey = 'phone' | 'video'

/** The event of a tabulation quote. The counts are text, so "10 to 15" is a valid answer. */
export interface EventDetails {
  package: PackageKey | ''
  /** YYYY-MM-DD */
  event_date: string
  venue: string
  contestants: string
  judges: string
  rounds: string
}

/** Event details go with a tabulation quote only. */
export interface InquiryPayload extends Partial<EventDetails> {
  kind: 'contact' | 'quote'
  name: string
  email: string
  phone: string
  company: string
  service: ServiceKey | ''
  budget: BudgetKey | ''
  message: string
  consent: boolean
  website: string
  /** Slug of the project that prompted the message, or "". */
  project: string
}

export interface BookingPayload {
  start: string
  name: string
  email: string
  phone: string
  company: string
  meeting: MeetingKey
  topic: TopicKey
  notes: string
  consent: boolean
  website: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface Project {
  id: number
  slug: string
  title: string
  service: ServiceKey
  summary: string
  /** Path on this origin. */
  image: string
  image_alt: string
  client: string
  year: number | null
  link: string
}

/** The story parts are "" when empty. */
export interface ProjectDetail extends Project {
  problem: string
  solution: string
  result: string
}

export class ApiError extends Error {
  status: number
  /** First server message per field, from a 400 body. */
  fields: Record<string, string>
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

async function readError(res: Response): Promise<ApiError> {
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    // 5xx may be an HTML page from nginx
  }
  const fields: Record<string, string> = {}
  let detail = ''
  if (body && typeof body === 'object') {
    for (const [k, v] of Object.entries(body)) {
      if (k === 'detail' && typeof v === 'string') detail = v
      else if (Array.isArray(v) && typeof v[0] === 'string') fields[k] = v[0]
    }
  }
  return new ApiError(res.status, detail || `Request failed (${res.status})`, fields)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, init)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(0, 'Network error')
  }
  if (!res.ok) throw await readError(res)
  return (await res.json()) as T
}

const postJson = <T>(path: string, body: unknown, signal?: AbortSignal) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })

export const getSlots = (signal?: AbortSignal) =>
  request<{ start: string }[]>('/api/slots/', { signal }).then((s) => s.map((x) => x.start))

export const getProjects = (signal?: AbortSignal) => request<Project[]>('/api/projects/', { signal })

/** A slug comes from the address bar: anything else is not found, rather than a path to another endpoint. */
export const getProject = (slug: string, signal?: AbortSignal) =>
  /^[-\w]+$/.test(slug)
    ? request<ProjectDetail>(`/api/projects/${slug}/`, { signal })
    : Promise.reject(new ApiError(404, 'Not found'))

export const postInquiry = (p: InquiryPayload) => postJson<{ id: number }>('/api/inquiries/', p)

/** `emailed` is false when the booking is saved but its confirmation could not be sent. */
export const postBooking = (p: BookingPayload) =>
  postJson<{ id: number; start: string; emailed: boolean }>('/api/bookings/', p)

// ---- SSE ----

export interface SseEvent {
  event: string
  data: unknown
}

/** Incremental SSE parser: feed decoded text in any chunking; frames end at a blank line. */
export function createSseParser(onEvent: (e: SseEvent) => void) {
  let buf = ''
  const emit = (frame: string) => {
    let event = 'message'
    const data: string[] = []
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
    }
    if (!data.length) return
    try {
      onEvent({ event, data: JSON.parse(data.join('\n')) })
    } catch {
      onEvent({ event: 'error', data: null })
    }
  }
  return {
    push(text: string) {
      buf = (buf + text).replace(/\r\n/g, '\n') // a lone trailing \r waits for its \n
      let i: number
      while ((i = buf.indexOf('\n\n')) !== -1) {
        emit(buf.slice(0, i))
        buf = buf.slice(i + 2)
      }
    },
  }
}

export type ChatFailure = 'offline' | 'throttled' | 'invalid' | 'error'
export class ChatError extends Error {
  kind: ChatFailure
  constructor(kind: ChatFailure) {
    super(kind)
    this.kind = kind
  }
}

/** Last 10 messages, then drop the oldest until total content is within 12000 chars (api.md section 7). */
export function trimHistory(history: ChatMessage[]): ChatMessage[] {
  // Non-Claude providers can write replies over the server's 5000-char cap for assistant turns.
  const h = history.map((m) => (m.role === 'assistant' ? { ...m, content: m.content.slice(0, 5000) } : m)).slice(-10)
  const total = () => h.reduce((n, m) => n + m.content.length, 0)
  while (h.length > 1 && total() > 12000) h.shift()
  while (h.length > 1 && h[0]!.role === 'assistant') h.shift()
  return h
}

/** Streams a reply; resolves on `done`, throws ChatError otherwise. */
export async function streamChat(
  history: ChatMessage[],
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response
  try {
    res = await fetch('/api/chat/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: trimHistory(history) }),
      signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ChatError('error')
  }
  const type = res.headers.get('content-type') ?? ''
  if (!res.ok || !type.startsWith('text/event-stream') || !res.body) {
    throw new ChatError(
      res.status === 503 ? 'offline' : res.status === 429 ? 'throttled' : res.status === 400 ? 'invalid' : 'error',
    )
  }
  let finished = false
  let failed = false
  let replied = false
  const parser = createSseParser(({ event, data }) => {
    if (event === 'done') finished = true
    else if (event === 'error') failed = true
    else if (typeof data === 'string') {
      if (data) replied = true
      onDelta(data)
    }
  })
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parser.push(decoder.decode(value, { stream: true }))
      if (failed) break
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ChatError('error')
  }
  if (failed || !finished || !replied) throw new ChatError('error')
}

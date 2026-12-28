import type { EventDetails } from './api'

export type Errors = Record<string, string>

// Caps mirror the backend serializers (docs/api.md sections 4 and 6).
export const caps = { name: 100, email: 254, phone: 30, company: 150, message: 5000, notes: 2000, venue: 200, contestants: 30, judges: 30, rounds: 30 }

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface PersonValues {
  name: string
  email: string
  phone: string
  company: string
  consent: boolean
}

export function validatePerson(v: PersonValues): Errors {
  const e: Errors = {}
  const name = v.name.trim()
  const email = v.email.trim()
  if (!name) e.name = 'Please enter your name.'
  else if (name.length > caps.name) e.name = `Name must be at most ${caps.name} characters.`
  if (!email) e.email = 'Please enter your email.'
  else if (!emailRe.test(email)) e.email = 'Please enter a valid email address.'
  else if (email.length > caps.email) e.email = `Email must be at most ${caps.email} characters.`
  if (v.phone.trim().length > caps.phone) e.phone = `Phone must be at most ${caps.phone} characters.`
  if (v.company.trim().length > caps.company) e.company = `Company must be at most ${caps.company} characters.`
  if (!v.consent) e.consent = 'You must agree to the privacy notice.'
  return e
}

export function validateText(text: string, field: 'message' | 'notes', required: boolean): string | undefined {
  const t = text.trim()
  if (required && !t) return 'Please enter a message.'
  if (t.length > caps[field]) return `Must be at most ${caps[field]} characters.`
}

/** Today in the Philippines, where the events are, as YYYY-MM-DD (the Swedish format). */
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila' }).format(new Date())

export function validateEvent(v: EventDetails): Errors {
  const e: Errors = {}
  if (!v.event_date) e.event_date = 'Please choose the event date.'
  else if (v.event_date < today()) e.event_date = 'Please choose a date that has not passed.'
  for (const k of ['venue', 'contestants', 'judges', 'rounds'] as const)
    if (v[k].trim().length > caps[k]) e[k] = `Must be at most ${caps[k]} characters.`
  return e
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { getSlots, postBooking, type MeetingKey, type TopicKey } from '../api'
import { AreaField, Consent, ErrorSummary, Honeypot, SelectField, TextField } from '../components/Fields'
import { Meta } from '../components/Meta'
import { browserZone, SlotPicker } from '../components/SlotPicker'
import { useSubmit } from '../components/useSubmit'
import { meetingOptions, topicOptions } from '../content'
import { validatePerson, validateText, type Errors } from '../validation'

const fullTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' })
const fieldNames = ['name', 'email', 'meeting', 'phone', 'company', 'topic', 'notes', 'consent']

export default function Book() {
  const [params] = useSearchParams()
  const topicParam = params.get('topic')
  const [slots, setSlots] = useState<string[] | null>(null) // kept while refetching so the picker keeps its state
  const [loadError, setLoadError] = useState(false)
  const [slot, setSlot] = useState<string | null>(null)
  const [done, setDone] = useState<{ start: string; emailed: boolean } | null>(null)
  const [notice, setNotice] = useState('')
  const [v, setV] = useState({
    name: '', email: '', meeting: '', phone: '', company: '', notes: '', consent: false, website: '',
    topic: topicOptions.some((t) => t.key === topicParam) ? (topicParam as string) : '',
  })
  const { status, errors, setErrors, general, setGeneral, run } = useSubmit(fieldNames)
  const set = <K extends keyof typeof v>(k: K) => (x: (typeof v)[K]) => setV((p) => ({ ...p, [k]: x }))
  const noticeBox = useRef<HTMLDivElement>(null)
  const doneBox = useRef<HTMLDivElement>(null)
  const inflight = useRef<AbortController | null>(null)

  // A newer request aborts the older one, so a slow stale response cannot overwrite fresh slots.
  const fetchSlots = useCallback(() => {
    inflight.current?.abort()
    const ac = new AbortController()
    inflight.current = ac
    setLoadError(false)
    getSlots(ac.signal).then(setSlots, (e) => {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setLoadError(true)
    })
  }, [])

  useEffect(() => {
    fetchSlots()
    return () => inflight.current?.abort()
  }, [fetchSlots])

  useEffect(() => {
    if (notice) noticeBox.current?.focus()
  }, [notice])
  useEffect(() => {
    if (done) doneBox.current?.focus()
  }, [done])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!slot || status === 'submitting') return
    const errs: Errors = validatePerson(v)
    if (!v.meeting) errs.meeting = 'Please choose a phone or video call.'
    if (v.meeting === 'phone' && !v.phone.trim()) errs.phone = 'Please enter a phone number, so we can call you.'
    if (!v.topic) errs.topic = 'Please choose a topic.'
    const n = validateText(v.notes, 'notes', false)
    if (n) errs.notes = n
    setErrors(errs)
    setGeneral('')
    setNotice('')
    if (Object.keys(errs).length) return
    const r = await run(
      () =>
        postBooking({
          start: slot, name: v.name.trim(), email: v.email.trim(), meeting: v.meeting as MeetingKey, phone: v.phone.trim(), company: v.company.trim(),
          topic: v.topic as TopicKey, notes: v.notes.trim(), consent: v.consent, website: v.website,
        }),
      (err) => {
        // 409: taken. 400 on start: expired or no longer offered. Same recovery.
        if (err.status !== 409 && !(err.status === 400 && err.fields.start)) return false
        setNotice(
          err.status === 409
            ? 'That slot was just taken. Please pick another time; your details are kept.'
            : 'That time is no longer available. Please pick another time; your details are kept.',
        )
        setSlot(null)
        fetchSlots()
        return true
      },
    )
    if (r) setDone(r)
  }

  return (
    <div className="chapter split on-auto">
      <Meta title="Book a consultation | Arihu IT Solutions" description="Book a free 30-minute consultation with Arihu IT Solutions." />
      <h1>Book a consultation</h1>
      {done ? (
        <div className="alert alert-ok" role="status" tabIndex={-1} ref={doneBox}>
          <p>
            <strong>You are booked.</strong> {fullTime.format(new Date(done.start))} ({browserZone()}).
          </p>
          <p>{meetingOptions.find((m) => m.key === v.meeting)?.next}</p>
          {done.emailed ? (
            <p>We sent a confirmation to your email. To change the time or cancel, reply to it.</p>
          ) : (
            <p>
              We could not send you a confirmation email, so please note the time. To change it or cancel, <Link to="/contact">send us a message</Link>.
            </p>
          )}
        </div>
      ) : (
        <section className="booking">
          <h2>1. Pick a time</h2>
          {notice && (
            <div className="alert alert-error" role="alert" tabIndex={-1} ref={noticeBox}>
              {notice}
            </div>
          )}
          {slots === null && !loadError && <p role="status">Loading available times…</p>}
          {loadError && (
            <div className="alert alert-error" role="alert">
              <p>We could not load available times.</p>
              <button className="btn" onClick={fetchSlots}>
                Try again
              </button>
            </div>
          )}
          {slots?.length === 0 && (
            <p>
              No times are available right now. Please <Link to="/contact">send us a message</Link> instead.
            </p>
          )}
          {slots && slots.length > 0 && <SlotPicker slots={slots} selected={slot} onSelect={setSlot} />}

          {slot && (
            <>
              <h2>2. Your details</h2>
              <p>
                Selected time: <strong>{fullTime.format(new Date(slot))}</strong> ({browserZone()})
              </p>
              <form className="form" onSubmit={onSubmit} noValidate aria-label="Booking details">
                <ErrorSummary errors={errors} fields={fieldNames} general={general} />
                <TextField label="Name" required value={v.name} onChange={set('name')} error={errors.name} autoComplete="name" />
                <TextField label="Email" required type="email" value={v.email} onChange={set('email')} error={errors.email} autoComplete="email" />
                <SelectField label="How should we meet?" required value={v.meeting} onChange={set('meeting')} options={meetingOptions} placeholder="Choose phone or video" error={errors.meeting} />
                <TextField label="Phone" required={v.meeting === 'phone'} type="tel" value={v.phone} onChange={set('phone')} error={errors.phone} autoComplete="tel" />
                <TextField label="Company, school or organization" value={v.company} onChange={set('company')} error={errors.company} autoComplete="organization" />
                <SelectField label="Topic" required value={v.topic} onChange={set('topic')} options={topicOptions} placeholder="Choose a topic" error={errors.topic} />
                <AreaField label="Notes" value={v.notes} onChange={set('notes')} error={errors.notes} />
                <Honeypot value={v.website} onChange={set('website')} />
                <Consent checked={v.consent} onChange={set('consent')} error={errors.consent} />
                <div>
                  <button className="btn" type="submit" disabled={status === 'submitting'}>
                    {status === 'submitting' ? 'Booking…' : 'Confirm booking'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      )}
    </div>
  )
}

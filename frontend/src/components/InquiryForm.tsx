import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { postInquiry, type BudgetKey, type EventDetails, type Project, type ServiceKey } from '../api'
import { budgetOptions, eventForm, projectPage, serviceOptions, tabulation } from '../content'
import { today, validateEvent, validatePerson, validateText, type Errors } from '../validation'
import { AreaField, Consent, ErrorSummary, Honeypot, SelectField, TextField } from './Fields'
import { useSubmit } from './useSubmit'

const noEvent: EventDetails = { package: '', event_date: '', venue: '', contestants: '', judges: '', rounds: '' }
const eventNames = Object.keys(noEvent) as (keyof EventDetails)[]
const fieldNames = ['name', 'email', 'phone', 'company', 'service', 'budget', ...eventNames, 'message', 'consent']
const empty = { name: '', email: '', phone: '', company: '', service: '', budget: '', ...noEvent, message: '', consent: false, website: '' }
// only where the price starts: a phone cuts off the full range
const packageOptions = tabulation.packages.map((p) => ({ key: p.key, label: `${p.name}, ${p.price.split(' ')[0]}+` }))

/** What a link has already chosen. */
export type Start = Pick<typeof empty, 'service' | 'package'>

export function InquiryForm({ kind, project, start }: { kind: 'contact' | 'quote'; project?: Project; start?: Start }) {
  const [v, setV] = useState({ ...empty, ...start })
  const { status, setStatus, errors, setErrors, general, setGeneral, run } = useSubmit(fieldNames)
  const okBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (status === 'success') okBox.current?.focus()
  }, [status])
  const set = <K extends keyof typeof empty>(k: K) => (x: (typeof empty)[K]) => setV((p) => ({ ...p, [k]: x }))
  const busy = status === 'submitting'
  // an event is quoted from its details, anything else from the message
  const isEvent = kind === 'quote' && v.service === 'tabulation'
  const hint = useId()
  // removed by the visitor, or already sent: it does not come back
  const [dropped, setDropped] = useState(false)
  const about = dropped ? undefined : project
  const form = useRef<HTMLFormElement>(null)
  // a starting point only, filled in once when the project arrives: what the visitor has typed or chosen stays
  const [started, setStarted] = useState(false)
  if (about && !started) {
    setStarted(true)
    setV((p) => ({ ...p, service: p.service || about.service, message: p.message || projectPage.message(about.title) }))
  }

  function remove() {
    if (!about) return
    setV((p) => (p.message === projectPage.message(about.title) ? { ...p, message: '' } : p))
    setDropped(true)
    form.current?.querySelector('input')?.focus() // the button is about to go
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const errs: Errors = { ...validatePerson(v), ...(isEvent && validateEvent(v)) }
    const m = validateText(v.message, 'message', !isEvent)
    if (m) errs.message = m
    setErrors(errs)
    setGeneral('')
    if (Object.keys(errs).length) return
    const ok = await run(() =>
      postInquiry({
        kind,
        name: v.name.trim(),
        email: v.email.trim(),
        phone: v.phone.trim(),
        company: v.company.trim(),
        service: v.service as ServiceKey | '',
        budget: kind === 'quote' && !isEvent ? (v.budget as BudgetKey | '') : '',
        ...(isEvent && Object.fromEntries(eventNames.map((k) => [k, v[k].trim()]))),
        message: v.message.trim(),
        consent: v.consent,
        website: v.website,
        project: about?.slug ?? '',
      }),
    )
    if (ok) {
      setDropped(true) // also ignores a project that is still loading
      setV(empty)
    }
  }

  if (status === 'success')
    return (
      <div className="alert alert-ok" role="status" tabIndex={-1} ref={okBox}>
        <p>
          <strong>Thank you.</strong> We received your {kind === 'quote' ? 'quote request' : 'message'} and will reply by email.
        </p>
        <button className="btn" onClick={() => setStatus('idle')}>
          Send another
        </button>
      </div>
    )

  return (
    <form ref={form} className="form" onSubmit={onSubmit} noValidate aria-label={kind === 'quote' ? 'Request a quote' : 'Send a message'}>
      <ErrorSummary errors={errors} fields={fieldNames} general={general} />
      {about && (
        <div className="about-project">
          <p>{projectPage.about(about.title)}</p>
          <button type="button" className="btn btn-sm" aria-label={projectPage.removeLabel(about.title)} onClick={remove}>
            {projectPage.remove}
          </button>
        </div>
      )}
      <TextField label="Name" required value={v.name} onChange={set('name')} error={errors.name} autoComplete="name" />
      <TextField label="Email" required type="email" value={v.email} onChange={set('email')} error={errors.email} autoComplete="email" />
      <TextField label="Phone" type="tel" value={v.phone} onChange={set('phone')} error={errors.phone} autoComplete="tel" />
      <TextField label="Company, school or organization" value={v.company} onChange={set('company')} error={errors.company} autoComplete="organization" />
      <SelectField label="Service" value={v.service} onChange={set('service')} options={serviceOptions} placeholder="Choose a service" error={errors.service} />
      {kind === 'quote' && !isEvent && (
        <SelectField label="Budget" value={v.budget} onChange={set('budget')} options={budgetOptions} placeholder="Choose a range" error={errors.budget} />
      )}
      {isEvent && (
        <fieldset className="event" aria-describedby={hint}>
          <legend>{eventForm.title}</legend>
          <p className="small" id={hint}>
            {eventForm.hint}
          </p>
          <SelectField label="Package" value={v.package} onChange={(x) => set('package')(x as EventDetails['package'])} options={packageOptions} placeholder="Not sure yet" error={errors.package} />
          <TextField label="Event date" required type="date" min={today()} value={v.event_date} onChange={set('event_date')} error={errors.event_date} />
          <TextField label="Venue" value={v.venue} onChange={set('venue')} error={errors.venue} />
          <div className="counts">
            <TextField label="Contestants" value={v.contestants} onChange={set('contestants')} error={errors.contestants} />
            <TextField label="Judges" value={v.judges} onChange={set('judges')} error={errors.judges} />
            <TextField label="Rounds" value={v.rounds} onChange={set('rounds')} error={errors.rounds} />
          </div>
        </fieldset>
      )}
      <AreaField label="Message" required={!isEvent} value={v.message} onChange={set('message')} error={errors.message} />
      <Honeypot value={v.website} onChange={set('website')} />
      <Consent checked={v.consent} onChange={set('consent')} error={errors.consent} />
      <div>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Sending…' : kind === 'quote' ? 'Request quote' : 'Send message'}
        </button>
      </div>
    </form>
  )
}

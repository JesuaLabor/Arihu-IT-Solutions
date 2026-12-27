import { useEffect, useRef, useState, type FormEvent } from 'react'
import { postInquiry, type BudgetKey, type Project, type ServiceKey } from '../api'
import { budgetOptions, projectPage, serviceOptions } from '../content'
import { validatePerson, validateText, type Errors } from '../validation'
import { AreaField, Consent, ErrorSummary, Honeypot, SelectField, TextField } from './Fields'
import { useSubmit } from './useSubmit'

const fieldNames = ['name', 'email', 'phone', 'company', 'service', 'budget', 'message', 'consent']
const empty = { name: '', email: '', phone: '', company: '', service: '', budget: '', message: '', consent: false, website: '' }

export function InquiryForm({ kind, project }: { kind: 'contact' | 'quote'; project?: Project }) {
  const [v, setV] = useState(empty)
  const { status, setStatus, errors, setErrors, general, setGeneral, run } = useSubmit(fieldNames)
  const okBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (status === 'success') okBox.current?.focus()
  }, [status])
  const set = <K extends keyof typeof empty>(k: K) => (x: (typeof empty)[K]) => setV((p) => ({ ...p, [k]: x }))
  const busy = status === 'submitting'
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
    const errs: Errors = validatePerson(v)
    const m = validateText(v.message, 'message', true)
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
        budget: kind === 'quote' ? (v.budget as BudgetKey | '') : '',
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
      {kind === 'quote' && (
        <SelectField label="Budget" value={v.budget} onChange={set('budget')} options={budgetOptions} placeholder="Choose a range" error={errors.budget} />
      )}
      <AreaField label="Message" required value={v.message} onChange={set('message')} error={errors.message} />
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

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { postInquiry, type BudgetKey, type ServiceKey } from '../api'
import { budgetOptions, serviceOptions } from '../content'
import { validatePerson, validateText, type Errors } from '../validation'
import { AreaField, Consent, ErrorSummary, Honeypot, SelectField, TextField } from './Fields'
import { useSubmit } from './useSubmit'

const fieldNames = ['name', 'email', 'phone', 'company', 'service', 'budget', 'message', 'consent']
const empty = { name: '', email: '', phone: '', company: '', service: '', budget: '', message: '', consent: false, website: '' }

export function InquiryForm({ kind }: { kind: 'contact' | 'quote' }) {
  const [v, setV] = useState(empty)
  const { status, setStatus, errors, setErrors, general, setGeneral, run } = useSubmit(fieldNames)
  const okBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (status === 'success') okBox.current?.focus()
  }, [status])
  const set = <K extends keyof typeof empty>(k: K) => (x: (typeof empty)[K]) => setV((p) => ({ ...p, [k]: x }))
  const busy = status === 'submitting'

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
      }),
    )
    if (ok) setV(empty)
  }

  if (status === 'success')
    return (
      <div className="alert alert-ok" role="status" tabIndex={-1} ref={okBox}>
        <p>
          <strong>Thank you.</strong> We received your {kind === 'quote' ? 'quote request' : 'message'} and will reply by email.
        </p>
        <button className="btn btn-outline" onClick={() => setStatus('idle')}>
          Send another
        </button>
      </div>
    )

  return (
    <form className="form" onSubmit={onSubmit} noValidate aria-label={kind === 'quote' ? 'Request a quote' : 'Send a message'}>
      <ErrorSummary errors={errors} fields={fieldNames} general={general} />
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

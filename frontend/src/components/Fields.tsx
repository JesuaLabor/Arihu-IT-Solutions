import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { consentText } from '../content'

interface Common {
  label: string
  error?: string
  required?: boolean
}

type Control = (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; required?: boolean }) => ReactNode

function Field({ label, error, required, children }: Common & { children: Control }) {
  const id = useId()
  const errId = `${id}-err`
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required ? '' : ' (optional)'}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': error ? errId : undefined, required })}
      {error && (
        <p className="field-error" id={errId}>
          {error}
        </p>
      )}
    </div>
  )
}

export function TextField(
  p: Common & { value: string; onChange: (v: string) => void; type?: string; min?: string; autoComplete?: string },
) {
  return (
    <Field {...p}>
      {(a) => <input {...a} type={p.type ?? 'text'} min={p.min} autoComplete={p.autoComplete} value={p.value} onChange={(e) => p.onChange(e.target.value)} />}
    </Field>
  )
}

export function AreaField(p: Common & { value: string; onChange: (v: string) => void }) {
  return <Field {...p}>{(a) => <textarea {...a} value={p.value} onChange={(e) => p.onChange(e.target.value)} />}</Field>
}

export function SelectField(
  p: Common & { value: string; onChange: (v: string) => void; options: { key: string; label: string }[]; placeholder?: string },
) {
  return (
    <Field {...p}>
      {(a) => (
        <select {...a} value={p.value} onChange={(e) => p.onChange(e.target.value)}>
          {p.placeholder !== undefined && <option value="">{p.placeholder}</option>}
          {p.options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

export function Consent({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  const id = useId()
  return (
    <div className="field">
      <div className="check">
        <input id={id} type="checkbox" checked={checked} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} onChange={(e) => onChange(e.target.checked)} />
        <label htmlFor={id}>
          {consentText} <Link to="/privacy">privacy notice</Link>.
        </label>
      </div>
      {error && (
        <p className="field-error" id={`${id}-err`}>
          {error}
        </p>
      )}
    </div>
  )
}

/** Bot trap: unreachable by keyboard and hidden from assistive tech and sight. */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="hp" aria-hidden="true">
      <input name="website" type="text" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** Live summary; counts only fields that render an inline error. */
export function ErrorSummary({ errors, fields, general }: { errors: Record<string, string>; fields: string[]; general: string }) {
  const n = fields.filter((f) => errors[f]).length
  return (
    <div aria-live="polite" role="status">
      {n > 0 && <p className="alert alert-error">Please fix {n === 1 ? '1 field' : `${n} fields`} below.</p>}
      {general && <p className="alert alert-error">{general}</p>}
    </div>
  )
}

import { job, type JobStep } from '../content'

/** The same sample job in every step, each time further along. */
export function JobCard({ step }: { step: JobStep }) {
  return (
    <div className="job-card" data-ui>
      <p>
        <b>{job.card}</b> {job.event}
      </p>
      <p className="job-status">
        <span>{step.status.label}</span> {step.status.value && <span>{step.status.value}</span>}
      </p>
      {step.lines && (
        <dl>
          {step.lines.map((l) => (
            <div key={l.label}>
              <dt>{l.label}</dt>
              <dd>{l.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {step.done && (
        <ul>
          {step.done.map((d) => (
            <li key={d}>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" role="img" aria-label="Done:">
                <path d="m5 10.5 3.5 3.5L15 7" />
              </svg>
              {d}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

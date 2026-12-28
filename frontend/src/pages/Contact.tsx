import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { getProject, type ProjectDetail } from '../api'
import { Details } from '../components/Details'
import { InquiryForm, type Start } from '../components/InquiryForm'
import { Meta } from '../components/Meta'
import { contactAside, filled, serviceOptions, site, tabulation } from '../content'

const tabs = [
  { id: 'contact', label: 'Message' },
  { id: 'quote', label: 'Quote' },
] as const

export default function Contact() {
  // ?project=<slug> comes from a project's page: the quote form is about it
  // Read once: a later visit to plain /contact must not drop the reference and leave its text
  const [params] = useSearchParams()
  const [slug] = useState(() => params.get('project'))
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>(slug ? 'quote' : 'contact')
  // ?service= and ?package= come from the price list: a starting point for the quote form, read once as well
  const [start] = useState<Start>(() => ({
    service: serviceOptions.find((s) => s.key === params.get('service'))?.key ?? '',
    package: tabulation.packages.find((p) => p.key === params.get('package'))?.key ?? '',
  }))
  // ?form=quote comes from the chat and the price list: keyed by the visit, so asking again selects the tab again
  // A later hash link (the skip link) is also a new key, but not a new request
  const { key, hash } = useLocation()
  const [seen, setSeen] = useState<string>()
  if (params.get('form') === 'quote' && seen !== key && !(seen && hash)) {
    setSeen(key)
    setTab('quote')
  }
  const [project, setProject] = useState<ProjectDetail>()
  useEffect(() => {
    if (!slug) return
    const ac = new AbortController()
    // if it cannot be loaded, the form simply works without it
    getProject(slug, ac.signal).then(setProject, () => {})
    return () => ac.abort()
  }, [slug])
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const details = filled(site.contact)

  function onKey(e: KeyboardEvent, i: number) {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null
    if (next === null) return
    e.preventDefault()
    const j = (next + tabs.length) % tabs.length
    setTab(tabs[j]!.id)
    refs.current[j]?.focus()
  }

  return (
    <div className="chapter split on-auto">
      <Meta title="Contact | Arihu IT Solutions" description="Send Arihu IT Solutions a message or request a quote." />
      <h1>Contact us</h1>
      <div className="contact-grid">
        <section>
          <div role="tablist" aria-label="Type of inquiry" className="tabs">
            {tabs.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => {
                  refs.current[i] = el
                }}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => onKey(e, i)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tabs.map((t) => (
            <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={tab !== t.id}>
              <InquiryForm kind={t.id} project={t.id === 'quote' && project?.slug === slug ? project : undefined} start={t.id === 'quote' ? start : undefined} />
            </div>
          ))}
        </section>
        <aside className="on-anthracite" aria-label={details.length ? contactAside.detailsTitle : contactAside.nextTitle}>
          {details.length > 0 && (
            <>
              <h2>{contactAside.detailsTitle}</h2>
              <Details items={details} />
            </>
          )}
          <h2>{contactAside.nextTitle}</h2>
          <ol>
            {contactAside.next.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  )
}

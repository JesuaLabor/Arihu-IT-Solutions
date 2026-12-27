import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { getProjects, type Project } from '../api'
import { Arrow } from '../components/Arrow'
import { Meta } from '../components/Meta'
import { projects as text, serviceOptions } from '../content'

/** "Cloud and infrastructure for Barangay San Isidro, 2026", leaving out what is missing. */
function about({ service, client, year }: Project) {
  const kind = serviceOptions.find((s) => s.key === service && s.key !== 'other')?.label
  const what = client ? `${kind ? `${kind} for` : 'For'} ${client}` : kind
  return [what, year].filter(Boolean).join(', ')
}

/** The link comes from a form: anything but a web address is left out. */
function webAddress(link: string) {
  // no URL.canParse: it throws on Safari 16, which the build still targets
  try {
    const url = new URL(link)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

function Tile({ project: p, first }: { project: Project; first: boolean }) {
  // only the loaded picture knows its size; until then the styles keep it out of sight
  const [shape, setShape] = useState<'tall' | 'wide'>()
  const line = about(p)
  const url = webAddress(p.link)
  const visit = url && text.visit(url.hostname.replace(/^www\./, ''))
  return (
    <li>
      <img
        src={p.image}
        alt={p.image_alt}
        loading={first ? 'eager' : 'lazy'}
        className={shape}
        onLoad={({ currentTarget: img }) => setShape(img.naturalHeight >= img.naturalWidth ? 'tall' : 'wide')}
      />
      <div className={first ? 'on-lime' : 'on-anthracite'}>
        <h2>{p.title}</h2>
        {line && <p className="small">{line}</p>}
        <p className="summary">{p.summary}</p>
        {url && (
          <a href={url.href} className="text-link" aria-label={`${visit}, ${p.title}`}>
            {visit}
            <Arrow />
          </a>
        )}
      </div>
    </li>
  )
}

export default function Projects() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [failed, setFailed] = useState(false)
  const inflight = useRef<AbortController | null>(null)

  const load = useCallback(() => {
    inflight.current?.abort()
    const ac = new AbortController()
    inflight.current = ac
    getProjects(ac.signal).then(setProjects, (e) => {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setFailed(true)
    })
  }, [])

  useEffect(() => {
    load()
    return () => inflight.current?.abort()
  }, [load])

  return (
    <div className="chapter projects on-obsidian">
      <Meta title="Projects | Arihu IT Solutions" description={text.text} />
      <header>
        <h1>{text.title}</h1>
        {/* unseen but in place until there are projects, so nothing jumps; with none, gone */}
        {projects?.length !== 0 && <p style={{ visibility: projects ? undefined : 'hidden' }}>{text.text}</p>}
      </header>
      {projects === null && !failed && (
        <p className="wall-wait" role="status">
          {text.loading}
        </p>
      )}
      {failed && (
        <div className="alert alert-error" role="alert">
          <p>{text.error}</p>
          <button
            className="btn"
            onClick={() => {
              setFailed(false)
              load()
            }}
          >
            {text.retry}
          </button>
        </div>
      )}
      {projects?.length === 0 && (
        <p className="statement wall-none">
          {text.none.start}
          <Link to="/services">{text.none.services}</Link>
          {text.none.or}
          <Link to="/contact">{text.none.contact}</Link>.
        </p>
      )}
      {projects && projects.length > 0 && (
        <ul className="wall">
          {projects.map((p, i) => (
            <Tile key={p.id} project={p} first={i === 0} />
          ))}
        </ul>
      )}
    </div>
  )
}

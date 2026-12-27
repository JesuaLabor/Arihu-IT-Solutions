import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, getProject, type ProjectDetail } from '../api'
import { Arrow } from '../components/Arrow'
import { Meta } from '../components/Meta'
import { projectPage, projects as text } from '../content'
import { about, webAddress } from '../project'
import NotFound from './NotFound'

const parts = ['problem', 'solution', 'result'] as const

function View({ slug }: { slug: string }) {
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [failed, setFailed] = useState<'error' | 'missing'>()
  const inflight = useRef<AbortController | null>(null)
  // only the loaded picture knows its size: a tall one leaves room for the summary beside it
  const [tall, setTall] = useState(false)

  const load = useCallback(() => {
    inflight.current?.abort()
    const ac = new AbortController()
    inflight.current = ac
    getProject(slug, ac.signal).then(setProject, (e) => {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setFailed(e instanceof ApiError && e.status === 404 ? 'missing' : 'error')
    })
  }, [slug])

  useEffect(() => {
    load()
    return () => inflight.current?.abort()
  }, [load])

  if (failed === 'missing') return <NotFound />

  const line = project && about(project)
  const url = project && webAddress(project.link)
  const story = project ? parts.filter((part) => project[part]) : []

  return (
    <div className="chapter projects project on-obsidian">
      <Meta
        title={`${project?.title ?? text.title} | Arihu IT Solutions`}
        description={project?.summary.replace(/\s+/g, ' ') ?? text.text}
      />
      <header>
        <h1>{project?.title ?? text.title}</h1>
        {line && <p>{line}</p>}
      </header>
      {!project && !failed && (
        <p className="wall-wait" role="status">
          {text.loadingOne}
        </p>
      )}
      {failed && (
        <div className="alert alert-error" role="alert">
          <p>{text.errorOne}</p>
          <button
            className="btn"
            onClick={() => {
              setFailed(undefined)
              load()
            }}
          >
            {text.retry}
          </button>
        </div>
      )}
      {project && (
        <div className="project-wall">
          <div className={tall ? 'project-picture tall' : 'project-picture'}>
            <img
              src={project.image}
              alt={project.image_alt}
              onLoad={({ currentTarget: img }) => setTall(img.naturalHeight > img.naturalWidth * 1.2)}
            />
          </div>
          <div className="project-summary on-anthracite">
            <p className="statement">{project.summary}</p>
            {url && (
              <a href={url.href} className="text-link">
                {text.visit(url.hostname.replace(/^www\./, ''))}
                <Arrow />
              </a>
            )}
          </div>
          {story.length > 0 && (
            <div className="project-story">
              {story.map((part) => (
                <section key={part} className="on-anthracite">
                  <h2>{projectPage[part]}</h2>
                  <p>{project[part]}</p>
                </section>
              ))}
            </div>
          )}
          <Link to={`/contact?project=${project.slug}`} className="project-ask on-lime">
            {projectPage.ask}
            <Arrow />
          </Link>
          <Link to="/projects" className="project-all on-anthracite">
            {projectPage.all}
          </Link>
        </div>
      )}
    </div>
  )
}

export default function Project() {
  const { slug = '' } = useParams()
  return <View key={slug} slug={slug} />
}

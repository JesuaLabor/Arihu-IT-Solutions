import { Meta } from '../components/Meta'
import { Todo } from '../components/Todo'
import { about } from '../content'

export default function About() {
  return (
    <div className="container">
      <Meta title="About | Arihu IT Solutions" description="About Arihu IT Solutions, a Philippine IT company serving schools, barangays, LGUs and small businesses." />
      <div className="page-head">
        <h1>{about.title}</h1>
      </div>
      <div className="prose section-tight">
        {about.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <dl>
          {about.facts.map((f) => (
            <div key={f.label} style={{ marginBottom: '0.75rem' }}>
              <dt style={{ fontWeight: 500 }}>{f.label}</dt>
              <dd style={{ margin: 0 }}>
                <Todo>{f.value}</Todo>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

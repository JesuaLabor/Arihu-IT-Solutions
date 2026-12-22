import { Meta } from '../components/Meta'
import { privacy } from '../content'

export default function Privacy() {
  return (
    <div className="container">
      <Meta title="Privacy notice | Arihu IT Solutions" description="What personal data Arihu IT Solutions collects through this website, why, and who receives it." />
      <div className="page-head">
        <h1>{privacy.title}</h1>
      </div>
      <div className="prose section-tight">
        <p>{privacy.intro}</p>
        {privacy.sections.map((s) => (
          <section key={s.heading}>
            <h2>{s.heading}</h2>
            <p>{s.text}</p>
          </section>
        ))}
      </div>
    </div>
  )
}

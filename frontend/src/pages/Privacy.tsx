import { Meta } from '../components/Meta'
import { privacy } from '../content'

export default function Privacy() {
  return (
    <div className="chapter split on-auto">
      <Meta title="Privacy notice | Arihu IT Solutions" description="What personal data Arihu IT Solutions collects through this website, why, and who receives it." />
      <h1>{privacy.title}</h1>
      <div className="prose">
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

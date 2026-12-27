import landPoster from '../assets/sign/land-poster.webp'
import { Details } from '../components/Details'
import { Meta } from '../components/Meta'
import { about, filled, site } from '../content'

export default function About() {
  const [first, ...rest] = about.paragraphs
  const facts = filled(about.facts)
  return (
    <>
      <Meta title="About | Arihu IT Solutions" description="About Arihu IT Solutions, a Philippine IT company serving schools, barangays, LGUs and small businesses." />
      <div className="about-top on-obsidian">
        <h1>{about.title}</h1>
        <img src={landPoster} width={1600} height={1000} alt={site.signAlt} />
      </div>
      <div className="chapter on-offwhite">
        <div className="intro">
          <p className="statement">{first}</p>
          <div className="prose">
            {rest.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
        {facts.length > 0 && <Details items={facts} />}
      </div>
      <section className="chapter split on-lime" aria-labelledby="why">
        <h2 id="why" className="display">
          {about.whyTitle}
        </h2>
        <ul className="why">
          {about.why.map((w) => (
            <li key={w.title}>
              <h3 className="title">{w.title}</h3>
              <p>{w.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

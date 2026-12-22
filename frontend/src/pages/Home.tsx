import { Link } from 'react-router'
import { Emblem } from '../components/Logo'
import { Meta } from '../components/Meta'
import { home, services, tabulation } from '../content'

export default function Home() {
  return (
    <>
      <Meta
        title="Arihu IT Solutions | Managed IT, software and tabulation"
        description="Arihu IT Solutions: managed IT, cloud, custom software, cybersecurity and real-time pageant tabulation for schools, barangays and LGUs."
      />
      <section className="hero dark">
        <div className="hex-bg" aria-hidden="true" />
        <div className="container hero-grid">
          <div>
            <p className="eyebrow">Arihu IT Solutions</p>
            <h1>{home.heroTitle}</h1>
            <p>{home.heroText}</p>
            <div className="actions">
              <Link to="/book" className="btn">
                Book a consultation
              </Link>
              <Link to="/services" className="btn btn-outline">
                See our services
              </Link>
            </div>
          </div>
          <Emblem className="hero-emblem" />
        </div>
      </section>

      <section className="section container" aria-labelledby="svc">
        <h2 id="svc">What we do</h2>
        <div className="grid grid-2">
          {[...services, { key: 'tabulation', title: tabulation.title, text: 'Real-time pageant tabulation from ₱3,000 per event.' }].map((s) => (
            <article className="card" key={s.key}>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
        <p style={{ marginTop: '1rem' }}>
          <Link to="/services">All services and pricing</Link>
        </p>
      </section>

      <section className="section container" aria-labelledby="why">
        <h2 id="why">Why Arihu</h2>
        <div className="grid grid-3">
          {home.why.map((w) => (
            <article className="card" key={w.title}>
              <h3>{w.title}</h3>
              <p>{w.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section container" aria-labelledby="proc">
        <h2 id="proc">How it works</h2>
        <ol className="grid grid-4" style={{ listStyle: 'none', padding: 0 }}>
          {home.process.map((p, i) => (
            <li className="card" key={p.title}>
              <span className="step-num" aria-hidden="true">{i + 1}</span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="band section dark">
        <div className="container">
          <h2>{home.ctaTitle}</h2>
          <p>{home.ctaText}</p>
          <div className="actions">
            <Link to="/book" className="btn">
              Book a consultation
            </Link>
            <Link to="/contact" className="btn btn-outline">
              Send a message
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

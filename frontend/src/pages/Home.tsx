import { Link } from 'react-router'
import { Arrow } from '../components/Arrow'
import { JobCard } from '../components/JobCard'
import { JudgeDemo } from '../components/JudgeDemo'
import { Meta } from '../components/Meta'
import { PriceTiles } from '../components/PriceTiles'
import { ServiceRows } from '../components/ServiceRows'
import { Sign } from '../components/Sign'
import { useNextSlot } from '../components/useNextSlot'
import { consultation, demo, home, job, prices, servicesMore, tabulation } from '../content'

// The visitor's own time zone, like the Book page.
const shortTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const longTime = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export default function Home() {
  const next = useNextSlot()
  const free = next ? new Date(next) : null
  return (
    <>
      <Meta
        title="Arihu IT Solutions | Managed IT, software and tabulation"
        description="Arihu IT Solutions: managed IT, cloud, custom software, cybersecurity and real-time pageant tabulation for schools, barangays and LGUs."
      />
      <section className="hero on-obsidian">
        <div className="hero-view">
          <Sign />
          <div className="hero-text">
            <h1>
              {home.title[0]} <br />
              {home.title[1]}
            </h1>
            <div>
              <p>{home.text}</p>
              <div className="hero-action">
                <Link to="/book" className="btn">
                  {home.book}
                </Link>
                {free && (
                  <Link to="/book" className="next-free">
                    {home.nextFree} <span>{shortTime.format(free)}</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
        <nav className="swatches" aria-label="On this page">
          {home.chapters.map((c) => (
            <a key={c.href} href={c.href} className={c.ground}>
              <span>{c.label}</span>
            </a>
          ))}
        </nav>
      </section>

      <section id="tabulation" className="chapter on-lime" aria-labelledby="tabulation-title">
        <h2 id="tabulation-title" className="display">
          {demo.title}
        </h2>
        <div className="intro">
          <p className="statement">{demo.statement}</p>
          <p>{demo.text}</p>
        </div>
        <JudgeDemo />
        <p className="actions">
          <Link to={tabulation.demoHref} className="btn">
            {tabulation.demoCta}
          </Link>
          <a href="#prices" className="text-link">
            {demo.prices}
          </a>
        </p>
      </section>

      <section id="services" className="chapter split on-offwhite" aria-labelledby="services-title">
        <h2 id="services-title" className="display">
          {home.chapters[1]!.label}
        </h2>
        <div>
          <ServiceRows heading="h3" />
          <Link to="/services" className="text-link">
            {servicesMore}
          </Link>
        </div>
      </section>

      <section id="how" className="how on-anthracite" aria-labelledby="how-title">
        <h2 id="how-title">{job.title}</h2>
        <ol>
          {job.steps.map((s) => (
            <li key={s.clause}>
              <JobCard step={s} />
              <div>
                <p className="statement">{s.clause}</p>
                <p className="small">{s.note}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="prices" className="chapter on-white" aria-labelledby="prices-title">
        <PriceTiles>
          <h2 id="prices-title" className="display">
            {prices.title[0]} <br />
            {prices.title[1]}
          </h2>
        </PriceTiles>
        <div className="price-notes">
          <p>{tabulation.priceNote}</p>
          <p>{prices.rest}</p>
          <Link to="/services#tabulation" className="text-link">
            {prices.more}
          </Link>
        </div>
      </section>

      <section id="book">
        <Link to="/book" className="book on-obsidian">
          <h2>{free ? consultation.next : consultation.any}</h2>
          <Arrow />
          {free && <p>{longTime.format(free)}.</p>}
          <span className="book-word">{consultation.word}</span>
        </Link>
      </section>
    </>
  )
}

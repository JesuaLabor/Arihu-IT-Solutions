import { Link } from 'react-router'
import { Meta } from '../components/Meta'
import { services, tabulation as t } from '../content'

export default function Services() {
  return (
    <div className="container">
      <Meta
        title="Services | Arihu IT Solutions"
        description="Managed IT, cloud, custom software, cybersecurity and Tabulation Solutions packages and add-ons."
      />
      <div className="page-head">
        <h1>Services</h1>
      </div>
      <section className="section-tight grid grid-2" aria-label="IT services">
        {services.map((s) => (
          <article className="card" key={s.key}>
            <h2 style={{ fontSize: '1.25rem' }}>{s.title}</h2>
            <p>{s.text}</p>
          </article>
        ))}
      </section>

      <section className="section" aria-labelledby="tab">
        <h2 id="tab">{t.title}</h2>
        <p className="prose">{t.intro}</p>
        <h3>{t.includedTitle}</h3>
        <ul>
          {t.included.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <div className="grid grid-3" style={{ margin: '1.5rem 0 0.5rem' }}>
          {t.packages.map((p) => (
            <article className="card" key={p.name}>
              <h3>{p.name}</h3>
              <p className="price">{p.price}</p>
              <p className="muted">{p.bestFor}</p>
              <p>{p.includes}</p>
            </article>
          ))}
        </div>
        <p className="muted">{t.priceNote}</p>

        <h3>{t.addOnsTitle}</h3>
        <table>
          <thead>
            <tr>
              <th scope="col">Add-on</th>
              <th scope="col">Price</th>
            </tr>
          </thead>
          <tbody>
            {t.addOns.map((a) => (
              <tr key={a.name}>
                <td>{a.name}</td>
                <td>{a.price}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3 style={{ marginTop: '1.5rem' }}>{t.bookingTitle}</h3>
        <ol>
          {t.bookingSteps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <div className="actions">
          <Link to={t.demoHref} className="btn">
            {t.demoCta}
          </Link>
        </div>
      </section>
    </div>
  )
}

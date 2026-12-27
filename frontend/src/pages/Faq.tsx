import { Link } from 'react-router'
import { Meta } from '../components/Meta'
import { faq } from '../content'

export default function Faq() {
  return (
    <div className="chapter split on-offwhite">
      <Meta title="FAQ | Arihu IT Solutions" description="Answers about Arihu IT Solutions: services, pageant tabulation prices, payment, consultations and your data." />
      <h1>{faq.title}</h1>
      <div className="prose">
        {faq.items.map((f) => (
          <section key={f.id} id={f.id}>
            <h2>{f.q}</h2>
            <p>{f.a}</p>
            <p>
              <Link className="text-link" to={f.link.to}>{f.link.label}</Link>
            </p>
          </section>
        ))}
      </div>
    </div>
  )
}

import { Link } from 'react-router'
import { Meta } from '../components/Meta'
import { PriceTiles } from '../components/PriceTiles'
import { ServiceRows } from '../components/ServiceRows'
import { tabulation as t } from '../content'

export default function Services() {
  return (
    <>
      <Meta
        title="Services | Arihu IT Solutions"
        description="Managed IT, cloud, custom software, cybersecurity and Tabulation Solutions packages and add-ons."
      />
      <div className="chapter split on-offwhite">
        <h1>Services</h1>
        <ServiceRows heading="h2" anchors />
      </div>

      <section id="tabulation" aria-labelledby="tabulation-title">
        <div className="chapter on-lime">
          <h2 id="tabulation-title" className="display">
            {t.title}
          </h2>
          <div className="intro">
            <p className="statement">{t.statement}</p>
            <p>{t.text}</p>
          </div>
          <Link to={t.demoHref} className="btn">
            {t.demoCta}
          </Link>
        </div>

        <div className="chapter on-white">
          <PriceTiles>
            <h3 className="title">{t.includedTitle}</h3>
            <ul>
              {t.included.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </PriceTiles>
          <p className="price-notes">{t.priceNote}</p>
          <div className="split add-ons">
            <h3 className="title">{t.addOnsTitle}</h3>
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
          </div>
        </div>

        <div className="chapter split on-anthracite">
          <h3 className="title">{t.bookingTitle}</h3>
          <div>
            <ol className="terms">
              {t.bookingSteps.map((s) => (
                <li key={s} className="statement">
                  {s}
                </li>
              ))}
            </ol>
            <p className="actions">
              <Link to={t.quoteHref} className="btn">
                {t.quoteCta}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  )
}

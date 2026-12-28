import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { tabulation } from '../content'

/** The three packages as bars that step up from one base line. The children take the space above the two shorter bars. */
export function PriceTiles({ children }: { children: ReactNode }) {
  return (
    <div className="price-tiles">
      <div className="price-tiles-head">{children}</div>
      {tabulation.packages.map((p) => (
        <article key={p.name} className={`price-tile ${p.ground}`}>
          <h3>{p.name}</h3>
          <p className="price">{p.price}</p>
          <p className="small">{p.bestFor}</p>
          <ul>
            {p.includes.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
          <Link to={`${tabulation.quoteHref}&package=${p.key}`}>{tabulation.packageCta(p.name)}</Link>
        </article>
      ))}
    </div>
  )
}

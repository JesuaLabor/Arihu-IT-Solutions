import { Link } from 'react-router'
import { nav, site } from '../content'
import { Logo } from './Logo'

export function Footer() {
  const c = site.contact
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p>{site.tagline}</p>
          </div>
          <nav aria-label="Footer">
            <h2>Explore</h2>
            <ul>
              {nav.map((n) => (
                <li key={n.to}>
                  <Link to={n.to}>{n.label}</Link>
                </li>
              ))}
              <li>
                <Link to="/book">Book a consultation</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
            </ul>
          </nav>
          <div>
            <h2>Contact</h2>
            <ul>
              <li>{c.phone}</li>
              <li>{c.email}</li>
              <li>{c.address}</li>
              <li>{c.facebook}</li>
            </ul>
          </div>
        </div>
        <p className="footer-small">© {new Date().getFullYear()} Arihu IT Solutions</p>
      </div>
    </footer>
  )
}

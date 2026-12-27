import { Link } from 'react-router'
import { filled, footer, home, nav, site } from '../content'
import { Arrow } from './Arrow'
import { Details } from './Details'
import { Logo } from './Logo'

export function Footer() {
  const contact = filled(site.contact)
  return (
    <footer className="site-footer on-obsidian">
      <div className="footer-logo on-anthracite">
        <Logo />
      </div>
      <Link to="/contact" className="footer-message on-lime">
        {footer.message}
        <Arrow />
      </Link>
      <nav aria-label="Footer" className="on-anthracite">
        <ul>
          {[...nav, { to: '/book', label: home.book }, { to: '/privacy', label: footer.privacy }].map((n) => (
            <li key={n.to}>
              <Link to={n.to}>{n.label}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {contact.length > 0 && (
        <div className="on-anthracite">
          <Details items={contact} />
        </div>
      )}
      <div className="on-anthracite">
        <p>{site.tagline}</p>
        <p className="small">
          © {new Date().getFullYear()} {site.name}
        </p>
      </div>
    </footer>
  )
}

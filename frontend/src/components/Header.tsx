import { Link, NavLink } from 'react-router'
import { nav } from '../content'
import { Logo } from './Logo'

export function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="logo-link">
          <Logo />
        </Link>
        <nav aria-label="Main">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <Link to="/book" className="btn btn-sm" aria-label="Book a consultation">
          <span>
            Book<span className="long"> a consultation</span>
          </span>
        </Link>
      </div>
    </header>
  )
}

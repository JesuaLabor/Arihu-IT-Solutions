import { useEffect, useRef } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { nav } from '../content'
import { Logo } from './Logo'

export function Header() {
  const menu = useRef<HTMLElement>(null)
  const { key } = useLocation()
  useEffect(() => menu.current?.hidePopover?.(), [key])
  // The sheet is a phone layout: left open in a window that grows, it lies over the logo.
  useEffect(() => {
    const wide = window.matchMedia?.('(min-width: 48rem)') // jsdom has none
    const close = () => menu.current?.hidePopover?.()
    wide?.addEventListener('change', close)
    return () => wide?.removeEventListener('change', close)
  }, [])

  return (
    <header className="site-header on-obsidian">
      <Link to="/" className="logo-link">
        <Logo />
      </Link>
      {/* On a phone the links open as a sheet; on wider screens the same nav is always there. */}
      <button type="button" className="menu-btn" popoverTarget="site-nav">
        Menu
      </button>
      <nav id="site-nav" popover="auto" ref={menu} aria-label="Main">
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
    </header>
  )
}

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { getProjects, type Project } from '../api'
import { home, nav, projectsMenu, searchText, services, servicesMenu } from '../content'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import { Search } from './Search'

interface Row {
  to: string
  icon: IconName
  title: string
  text: string
}

const wide = () => window.matchMedia?.('(min-width: 64rem)') // jsdom has none

/** On wide screens a button that opens a card; in the phone menu a heading with the same rows below it. */
function Dropdown({ label, to, rows, open, setOpen, children }: { label: string; to: string; rows: Row[]; open: boolean; setOpen: (open: boolean) => void; children: ReactNode }) {
  const id = useId()
  const hovered = useRef(false)
  const here = useLocation().pathname.startsWith(to)
  const hover = (over: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !wide()?.matches) return
    hovered.current = over
    setOpen(over)
  }
  return (
    <div className="drop" onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
      {/* The mouse has already opened it by hovering: a click must not shut it again. */}
      <button type="button" className={here ? 'here' : undefined} aria-expanded={open} aria-controls={id} onClick={() => setOpen(hovered.current || !open)}>
        {label}
        <Icon name="chevron" />
      </button>
      <NavLink to={to}>{label}</NavLink>
      <div id={id} className="drop-panel">
        <div className="drop-box">
          {rows.length > 0 && (
            <ul className="drop-rows">
              {rows.map((r) => (
                <li key={r.to}>
                  <Link to={r.to}>
                    <span className="drop-icon">
                      <Icon name={r.icon} />
                    </span>
                    <span>
                      <strong>{r.title}</strong> <small>{r.text}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}

export function Header() {
  const menu = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const asked = useRef(false)
  const [open, setOpen] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const { key } = useLocation()
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setOpen('')
  }
  useEffect(() => menu.current?.hidePopover?.(), [key])
  useEffect(() => {
    const read = () => setScrolled(window.scrollY > 10)
    read()
    window.addEventListener('scroll', read, { passive: true })
    return () => window.removeEventListener('scroll', read)
  }, [])
  // The phone menu fills the screen: left open in a window that grows, it lies over the page.
  useEffect(() => {
    const query = wide()
    const close = () => menu.current?.hidePopover?.()
    query?.addEventListener('change', close)
    return () => query?.removeEventListener('change', close)
  }, [])
  useEffect(() => {
    if (!open) return
    const trigger = () => menu.current?.querySelector<HTMLElement>('[aria-expanded="true"]')
    const inside = (e: Event) => !!trigger()?.parentElement?.contains(e.target as Node)
    const outside = (e: Event) => !inside(e) && setOpen('')
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (trigger()?.parentElement?.contains(document.activeElement)) trigger()?.focus()
      setOpen('')
    }
    document.addEventListener('focusin', outside)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('focusin', outside)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  /** Projects are extra here: without them the menu and the search still work, and the next opening asks again. */
  function loadProjects() {
    if (asked.current) return
    asked.current = true
    getProjects().then(setProjects, () => {
      asked.current = false
    })
  }

  function openSearch() {
    loadProjects()
    if (menuOpen) {
      menu.current?.hidePopover?.()
      menuButton.current?.focus() // the dialog gives the focus back to what had it
    }
    dialog.current?.showModal()
  }

  const drop = (to: string) => ({
    open: open === to,
    setOpen: (on: boolean) => {
      loadProjects()
      setOpen(on ? to : '')
    },
  })

  return (
    <header className={`site-header on-obsidian${scrolled && !menuOpen ? ' floating' : ''}`}>
      <div className="bar">
        <Link to="/" className="logo-link">
          <Logo />
        </Link>
        {/* On smaller screens the links open as a full-screen menu; on wide ones the same nav is always there. */}
        <nav
          id="site-nav"
          popover="auto"
          ref={menu}
          aria-label="Main"
          onBeforeToggle={(e) => {
            setMenuOpen(e.newState === 'open')
            if (e.newState === 'open') loadProjects()
          }}
        >
          {nav.map((n) =>
            n.to === '/services' ? (
              <Dropdown key={n.to} {...n} {...drop(n.to)} rows={services.map((s) => ({ to: `/services#${s.key}`, icon: s.key, title: s.title, text: s.text }))}>
                <p className="drop-foot">
                  {servicesMenu.ask} <Link to="/services">{servicesMenu.all}</Link>
                </p>
              </Dropdown>
            ) : n.to === '/projects' ? (
              <Dropdown key={n.to} {...n} {...drop(n.to)} rows={projects.slice(0, 4).map((p) => ({ to: `/projects/${p.slug}`, icon: p.service, title: p.title, text: p.summary }))}>
                <ul className="drop-side">
                  {projectsMenu.map((l) => (
                    <li key={l.to}>
                      <Link to={l.to}>
                        <Icon name={l.icon} />
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Dropdown>
            ) : (
              <NavLink key={n.to} to={n.to}>
                {n.label}
              </NavLink>
            ),
          )}
          {menuOpen && (
            <div className="nav-foot">
              <button type="button" className="btn btn-sm btn-quiet" aria-haspopup="dialog" onClick={openSearch}>
                {searchText.open}
                <Icon name="search" />
              </button>
              <Link to="/book" className="btn btn-sm">
                {home.book}
                <Icon name="calendar" />
              </Link>
            </div>
          )}
        </nav>
        <button type="button" className="icon-btn btn-quiet" aria-label={searchText.open} aria-haspopup="dialog" onClick={openSearch}>
          <Icon name="search" />
        </button>
        {!menuOpen && (
          <Link to="/book" className="btn btn-sm" aria-label={home.book}>
            <span>
              Book<span className="long"> a consultation</span>
            </span>
            <Icon name="calendar" />
          </Link>
        )}
        <button type="button" ref={menuButton} className="icon-btn menu-btn" aria-label="Menu" popoverTarget="site-nav">
          <svg className="icon" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M3 8h18" />
            <path d="M3 16h18" />
          </svg>
        </button>
      </div>
      <Search dialog={dialog} projects={projects} />
    </header>
  )
}

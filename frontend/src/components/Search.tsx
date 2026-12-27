import { useState, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Project } from '../api'
import { searchText as t } from '../content'
import { search } from '../search'
import { Icon } from './Icon'

/** Opened with showModal(), which brings the focus in, keeps it there and gives it back. */
export function Search({ dialog, projects }: { dialog: RefObject<HTMLDialogElement | null>; projects: Project[] }) {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const typed = query.trim()
  const results = search(typed, projects)
  const close = () => dialog.current?.close()

  return (
    <dialog
      ref={dialog}
      className="search"
      aria-label={t.label}
      closedby="any" // a click beside it closes it; browsers without this keep Esc and the button
      onClose={() => setQuery('')}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (!typed || !results[0]) return
          close()
          navigate(results[0].to)
        }}
      >
        <input type="text" enterKeyHint="search" aria-label={t.label} placeholder={t.placeholder} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="icon-btn" aria-label={t.close} onClick={close}>
          <Icon name="close" />
        </button>
      </form>
      <p className="visually-hidden" role="status">
        {typed && t.count(results.length)}
      </p>
      {results.length ? (
        <ul>
          {results.map((r) => (
            <li key={r.to}>
              <Link to={r.to} onClick={close}>
                <strong>{r.title}</strong>
                {r.text && <span>{r.text}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="search-none">
          {t.none}{' '}
          <Link to="/contact" onClick={close}>
            {t.contact}
          </Link>
        </p>
      )}
    </dialog>
  )
}

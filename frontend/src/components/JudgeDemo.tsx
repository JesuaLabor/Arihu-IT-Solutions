import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { judgeDemo as text } from '../content'
import { add, average, candidates, criteria, rank, type Sheet, type Standing } from '../scoring'
import './judge-demo.css'

const start = candidates.map((c) => c.you)
const maximum = add(criteria.map((c) => c.max))

function fact({ tie, place, gap }: Standing) {
  if (tie) return tie === 'tied' ? text.tied : text.settled
  return place === 1 ? text.leads(average(gap)) : text.behind(average(gap))
}

export function JudgeDemo() {
  const id = useId()
  const [sheets, setSheets] = useState(start)
  const [current, setCurrent] = useState(0)
  const [news, setNews] = useState('')

  const sheet = sheets[current]!
  const standings = rank(candidates.map((c, i) => [...c.judges, sheets[i]!]))
  const rows = candidates.map((c, i) => ({ name: c.name, ...standings[i]! }))
  const leaders = rows.filter((r) => r.place === 1)
  const first = leaders.map((r) => r.name).join(' and ')
  const message = (leaders.length > 1 ? text.shared : text.first)(first, average(leaders[0]!.total))

  // Every score change restarts the wait, so a drag is announced once, with the total it ends on.
  const announced = useRef(first)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (first !== announced.current) setNews(message)
      announced.current = first
    }, 600)
    return () => clearTimeout(timer)
  }, [sheets, first, message])

  function score(next: Sheet[]) {
    setSheets(next)
    setNews('')
  }

  return (
    <div className="judge-demo">
      <section className="jd-sheet" data-ui>
        <h3>{text.sheet}</h3>
        <div className="jd-candidates" role="group" aria-label={text.choose}>
          {candidates.map((c, i) => (
            <button key={c.name} type="button" aria-pressed={i === current} onClick={() => setCurrent(i)}>
              {c.name} <span>{add(sheets[i]!)}</span>
            </button>
          ))}
        </div>
        <div className="jd-scores" role="group" aria-label={text.scoresFor(candidates[current]!.name)}>
          {criteria.map((c, j) => (
            <div key={c.label} className="jd-score" style={{ '--at': sheet[j]! / c.max } as CSSProperties}>
              <label htmlFor={`${id}-${j}`}>{c.label}</label>
              <span>
                <strong>{sheet[j]}</strong> {text.of(c.max)}
              </span>
              <input
                id={`${id}-${j}`}
                type="range"
                max={c.max}
                value={sheet[j]}
                aria-valuetext={`${sheet[j]} ${text.of(c.max)}`}
                onChange={(e) => score(sheets.map((s, i) => (i === current ? s.map((v, k) => (k === j ? e.target.valueAsNumber : v)) : s)))}
              />
            </div>
          ))}
        </div>
        <p className="jd-sum">
          {text.yourScore} <strong>{add(sheet)}</strong> {text.of(maximum)}
        </p>
        <button type="button" onClick={() => score(start)}>
          {text.reset}
        </button>
      </section>

      <section className="jd-board" data-ui>
        <h3>{text.board}</h3>
        <p>{text.live}</p>
        <ul>
          {rows.map((r, i) => (
            <li key={r.name} className={r.place === 1 ? 'jd-first' : undefined} style={{ '--shift': r.slot - i } as CSSProperties}>
              <span className="jd-place">{text.places[r.place - 1]}</span>
              <span className="jd-name">{r.name}</span>
              <span className="jd-fact">{fact(r)}</span>
              <span className="jd-total">{average(r.total)}</span>
            </li>
          ))}
        </ul>
        <p className="jd-note">{text.note}</p>
        <p className="jd-news" role="status">
          {news}
        </p>
      </section>
    </div>
  )
}

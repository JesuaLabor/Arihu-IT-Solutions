import { useState } from 'react'

interface Props {
  slots: string[]
  selected: string | null
  onSelect: (start: string) => void
}

const dayKey = new Intl.DateTimeFormat('en-CA') // YYYY-MM-DD in the browser's time zone
const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
const chipWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const chipDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
export { browserZone }

export function groupByDay(slots: string[]) {
  const days = new Map<string, { key: string; date: Date; slots: string[] }>()
  for (const s of slots) {
    const d = new Date(s)
    const key = dayKey.format(d)
    const day = days.get(key) ?? { key, date: d, slots: [] }
    day.slots.push(s)
    days.set(key, day)
  }
  return [...days.values()]
}

export function SlotPicker({ slots, selected, onSelect }: Props) {
  const days = groupByDay(slots)
  const [chosen, setChosen] = useState<string | null>(null)
  // The user's picked day wins, else the selected slot's day, else the first day.
  const day =
    days.find((d) => d.key === chosen) ?? days.find((d) => selected && d.slots.includes(selected)) ?? days[0]
  if (!day) return null
  return (
    <div>
      <p className="muted">Times are shown in your time zone: {browserZone()}.</p>
      <div role="group" aria-label="Choose a day" className="day-chips">
        {days.map((d) => (
          <button key={d.key} type="button" className="day-chip" aria-pressed={d.key === day.key} onClick={() => setChosen(d.key)}>
            <span>
              {chipWeekday.format(d.date)} {chipDate.format(d.date)}
            </span>
            <small>{d.slots.length} free</small>
          </button>
        ))}
      </div>
      <section className="slot-day" aria-labelledby="slot-day-title">
        <h3 id="slot-day-title">{dayLabel.format(day.date)}</h3>
        <ul className="slot-list">
          {day.slots.map((s) => (
            <li key={s}>
              <button type="button" className="slot-btn" aria-pressed={selected === s} onClick={() => onSelect(s)}>
                {timeLabel.format(new Date(s))}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

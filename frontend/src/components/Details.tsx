import type { Detail } from '../content'

/** Label and value pairs. A TODO value only gets here in development, where it is highlighted. */
export function Details({ items }: { items: Detail[] }) {
  return (
    <dl className="details">
      {items.map((d) => (
        <div key={d.label}>
          <dt>{d.label}</dt>
          <dd>{d.value.startsWith('TODO') ? <mark>{d.value}</mark> : d.value}</dd>
        </div>
      ))}
    </dl>
  )
}

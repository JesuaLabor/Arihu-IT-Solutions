import { services } from '../content'

const pictures = import.meta.glob<string>('../assets/services/*.webp', { eager: true, import: 'default' })

/** The five services. `anchors` gives each row its key as id; tabulation has a section of its own to link to. */
export function ServiceRows({ heading: Heading, anchors }: { heading: 'h2' | 'h3'; anchors?: boolean }) {
  return (
    <ul className="service-rows">
      {services.map((s) => (
        <li key={s.key} id={anchors && s.key !== 'tabulation' ? s.key : undefined}>
          <div>
            <Heading>{s.title}</Heading>
            <p>{s.text}</p>
          </div>
          <img src={pictures[`../assets/services/${s.key}.webp`]} width={1000} height={750} alt="" loading="lazy" />
        </li>
      ))}
    </ul>
  )
}

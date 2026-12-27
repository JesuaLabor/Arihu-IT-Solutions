import type { Project } from './api'
import { faq, home, nav, footer, services, tabulation } from './content'

export interface Entry {
  title: string
  text: string
  to: string
}

const packages = tabulation.packages.map((p) => `${p.name}: ${p.price}`).join(', ')

const pages: Entry[] = [...nav, { to: '/book', label: home.book }, { to: '/privacy', label: footer.privacy }].map((n) => ({ title: n.label, text: '', to: n.to }))

const site: Entry[] = [
  ...pages,
  ...services.map((s) => ({ title: s.title, text: s.key === 'tabulation' ? `${s.text} ${packages}` : s.text, to: `/services#${s.key}` })),
  ...faq.items.map((f) => ({ title: f.q, text: f.a, to: `/faq#${f.id}` })),
]

/** Entries that hold every typed word, those with it in the title first. Nothing typed: the pages. */
export function search(query: string, projects: Project[]): Entry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return pages
  const all = [...site, ...projects.map((p) => ({ title: p.title, text: p.summary, to: `/projects/${p.slug}` }))]
  const holds = (s: string) => words.every((w) => s.toLowerCase().includes(w))
  const found = all.filter((e) => holds(`${e.title} ${e.text}`))
  return [...found.filter((e) => holds(e.title)), ...found.filter((e) => !holds(e.title))]
}

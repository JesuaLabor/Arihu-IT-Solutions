import type { Project } from './api'
import { serviceOptions } from './content'

/** "Cloud and infrastructure for Barangay San Isidro, 2026", leaving out what is missing. */
export function about({ service, client, year }: Project) {
  const kind = serviceOptions.find((s) => s.key === service && s.key !== 'other')?.label
  const what = client ? `${kind ? `${kind} for` : 'For'} ${client}` : kind
  return [what, year].filter(Boolean).join(', ')
}

/** The link comes from a form: anything but a web address is left out. */
export function webAddress(link: string) {
  // no URL.canParse: it throws on Safari 16, which the build still targets
  try {
    const url = new URL(link)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

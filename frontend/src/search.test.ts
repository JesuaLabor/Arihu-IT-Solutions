import { expect, it } from 'vitest'
import type { Project } from './api'
import { search } from './search'

const project = { slug: 'records-system', title: 'Records system', summary: 'Paper files, now on one screen.' } as Project
const to = (query: string) => search(query, [project]).map((e) => e.to)

it('lists the pages until something is typed', () => {
  expect(to('  ')).toEqual(['/services', '/projects', '/about', '/contact', '/faq', '/book', '/privacy'])
})

it('finds services, answers and projects, in any case and word order', () => {
  expect(to('CLOUD')[0]).toBe('/services#cloud')
  expect(to('payment down')).toContain('/faq#reserve')
  expect(to('screen paper')).toEqual(['/projects/records-system'])
  expect(to('premium')).toContain('/services#tabulation')
  expect(to('no such thing')).toEqual([])
})

it('puts matches in the title first', () => {
  expect(to('tabulation')[0]).toBe('/services#tabulation')
})

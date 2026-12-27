import { afterEach, expect, it, vi } from 'vitest'
import { filled } from './content'

afterEach(() => vi.unstubAllEnvs())

it('keeps unfinished details off the built site and shows them in development', () => {
  const phone = { label: 'Phone', value: 'TODO: phone number' }
  const email = { label: 'Email', value: 'hello@example.com' }
  vi.stubEnv('DEV', false)
  expect(filled([phone, email])).toEqual([email])
  vi.stubEnv('DEV', true)
  expect(filled([phone, email, { label: 'Facebook', value: '' }])).toEqual([phone, email])
})

import { render, screen, waitForElementToBeRemoved } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { Project } from '../api'
import { projects as text } from '../content'
import Projects from './Projects'

afterEach(() => vi.unstubAllGlobals())

const project = (id: number, over: Partial<Project> = {}): Project => ({
  id, slug: `project-${id}`, title: `Project ${id}`, service: 'cloud', summary: 'What we did.', image: `/media/projects/${id}.webp`, image_alt: `Picture ${id}`, client: '', year: null, link: '', ...over,
})
const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

function open(status: number, body: unknown) {
  const fetchMock = vi.fn(() => answer(status, body))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter>
      <Projects />
    </MemoryRouter>,
  )
  return fetchMock
}

it.each<[string, Partial<Project>, string | undefined]>([
  ['all parts', { client: 'Barangay San Isidro', year: 2026 }, 'Cloud and infrastructure for Barangay San Isidro, 2026'],
  ['no client', { year: 2026 }, 'Cloud and infrastructure, 2026'],
  ['other with a client', { service: 'other', client: 'a school', year: 2025 }, 'For a school, 2025'],
  ['other without a client', { service: 'other', year: 2025 }, '2025'],
  ['only a year', { service: 'other', year: 2024 }, '2024'],
  ['nothing', { service: 'other' }, undefined],
])('says what the job was: %s', async (_, over, line) => {
  open(200, [project(1, over)])
  const title = await screen.findByRole('heading', { name: 'Project 1' })
  // the line, when there is one, stands between the title and the summary
  expect(title.nextElementSibling?.textContent).toBe(line ?? 'What we did.')
})

it('lists the projects in the order given and links only to web addresses', async () => {
  open(200, [
    project(2, { link: 'https://www.example.com/work' }),
    project(1, { link: 'javascript:alert(1)' }),
    project(3, { link: 'example.org' }),
  ])
  expect((await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent)).toEqual(['Project 2', 'Project 1', 'Project 3'])
  expect(screen.getByRole('img', { name: 'Picture 2' })).toHaveAttribute('src', '/media/projects/2.webp')
  for (const id of [1, 2, 3]) expect(screen.getByRole('link', { name: `Project ${id}` })).toHaveAttribute('href', `/projects/project-${id}`)
  // one link to each project's page, and only the web address leads out
  const links = screen.getAllByRole('link').filter((l) => !l.getAttribute('href')!.startsWith('/'))
  expect(links).toHaveLength(1)
  expect(links[0]).toHaveAccessibleName('Visit example.com, Project 2')
  expect(links[0]).toHaveAttribute('href', 'https://www.example.com/work')
})

it('renders where URL.canParse is missing (Safari 16)', async () => {
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { canParse: undefined }))
  open(200, [project(1, { link: 'https://example.com' }), project(2, { link: 'not an address' })])
  expect(await screen.findByRole('link', { name: 'Visit example.com, Project 1' })).toBeInTheDocument()
  expect(screen.getAllByRole('link')).toHaveLength(3) // two titles, one address
})

it.each([
  ['shown with projects', 200, [project(1)], ''],
  ['gone without any', 200, [], null],
  ['unseen after a failure', 500, {}, 'hidden'],
])('the sentence about finished work is unseen while loading, then %s', async (_, status, body, after) => {
  open(status, body)
  expect(screen.getByText(text.text)).not.toBeVisible()
  await waitForElementToBeRemoved(() => screen.queryByRole('status'))
  expect(screen.queryByText(text.text)?.style.visibility ?? null).toBe(after)
})

it('says so when there are no projects, and points onwards', async () => {
  open(200, [])
  expect(screen.getByRole('status')).toHaveTextContent('Loading projects')
  expect(await screen.findByRole('link', { name: 'see what we do' })).toHaveAttribute('href', '/services')
  expect(screen.getByRole('link', { name: 'send us a message' })).toHaveAttribute('href', '/contact')
  expect(screen.queryByRole('status')).toBeNull()
})

it('offers "Try again" after a failure, and then shows the projects', async () => {
  const fetchMock = open(500, {})
  expect(await screen.findByRole('alert')).toHaveTextContent('We could not load the projects.')
  fetchMock.mockImplementation(() => answer(200, [project(1)]))
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Project 1' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
})

import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { ProjectDetail } from '../api'
import Project from './Project'

afterEach(() => vi.unstubAllGlobals())

const project = (over: Partial<ProjectDetail> = {}): ProjectDetail => ({
  id: 1, slug: 'records', title: 'Records system', service: 'software', summary: 'What we did.\nAnd more.', image: '/media/projects/1.webp',
  image_alt: 'A screen', client: 'a school', year: 2026, link: '', problem: '', solution: '', result: '', ...over,
})
const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))

function open(status: number, body: unknown, path = '/projects/records') {
  const fetchMock = vi.fn((_url: string) => answer(status, body))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/projects/:slug" element={<Project />} />
      </Routes>
    </MemoryRouter>,
  )
  return fetchMock
}

it('shows the project, its story, its link and the way onwards', async () => {
  const fetchMock = open(200, project({ link: 'https://www.example.com/x', problem: 'Paper.\nLost.', solution: 'A system.', result: 'Found.' }))
  expect(screen.getByRole('status')).toHaveTextContent('Loading project')
  expect(await screen.findByRole('heading', { level: 1, name: 'Records system' })).toBeInTheDocument()
  expect(fetchMock.mock.calls[0]![0]).toBe('/api/projects/records/')
  expect(screen.getByText('Custom software development for a school, 2026')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'A screen' })).toHaveAttribute('src', '/media/projects/1.webp')
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['The problem', 'What we built', 'The result'])
  expect(screen.getByRole('link', { name: 'Visit example.com' })).toHaveAttribute('href', 'https://www.example.com/x')
  expect(screen.getByRole('link', { name: 'Ask for something like this' })).toHaveAttribute('href', '/contact?project=records')
  expect(screen.getByRole('link', { name: 'All projects' })).toHaveAttribute('href', '/projects')
  expect(document.title).toBe('Records system | Arihu IT Solutions')
  expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content', 'What we did. And more.')
})

it.each<[Partial<ProjectDetail>, string[]]>([
  [{}, []],
  [{ solution: 'A system.' }, ['What we built']],
  [{ problem: 'Paper.', result: 'Found.' }, ['The problem', 'The result']],
])('leaves out the empty parts of the story: %o', async (over, headings) => {
  open(200, project({ link: 'javascript:alert(1)', ...over }))
  await screen.findByRole('heading', { level: 1 })
  expect(screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(headings)
  expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/contact?project=records', '/projects'])
})

it('shows "page not found" for an unknown or hidden project', async () => {
  open(404, { detail: 'No Project matches the given query.' })
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('never asks for an address that is not a slug', async () => {
  const fetchMock = open(200, [], '/projects/a.b')
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('offers "Try again" after a failure', async () => {
  const fetchMock = open(500, {})
  expect(await screen.findByRole('alert')).toHaveTextContent('We could not load the project.')
  fetchMock.mockImplementation(() => answer(200, project()))
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'Records system' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('never shows one project at the address of another, however late its answer', async () => {
  const waiting: Record<string, (r: Response) => void> = {}
  vi.stubGlobal('fetch', vi.fn((url: string) => new Promise<Response>((done) => (waiting[url] = done))))
  render(
    <MemoryRouter initialEntries={['/projects/a']}>
      <Link to="/projects/b">to b</Link>
      <Link to="/projects/c">to c</Link>
      <Routes>
        <Route path="/projects/:slug" element={<Project />} />
      </Routes>
    </MemoryRouter>,
  )
  const arrive = (slug: string) =>
    act(async () => waiting[`/api/projects/${slug}/`]!(await answer(200, project({ slug, title: `Project ${slug}` }))))
  const heading = () => screen.getByRole('heading', { level: 1 })

  await arrive('a')
  expect(heading()).toHaveTextContent('Project a')
  await userEvent.click(screen.getByRole('link', { name: 'to b' }))
  expect(screen.queryByText('Project a')).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: 'to c' }))
  await arrive('b')
  expect(screen.queryByText('Project b')).toBeNull()
  await arrive('c')
  expect(heading()).toHaveTextContent('Project c')
})

it('marks a tall picture once it has loaded', async () => {
  open(200, project())
  const img = await screen.findByRole('img', { name: 'A screen' })
  expect(img.parentElement).not.toHaveClass('tall')
  Object.defineProperties(img, { naturalWidth: { value: 1000 }, naturalHeight: { value: 2000 } })
  fireEvent.load(img)
  expect(img.parentElement).toHaveClass('tall')
})

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import Contact from './Contact'

afterEach(() => vi.unstubAllGlobals())

it('keeps typed input when switching tabs', async () => {
  render(
    <MemoryRouter>
      <Contact />
    </MemoryRouter>,
  )
  const u = userEvent.setup()
  await u.type(within(screen.getByRole('tabpanel')).getByLabelText(/^Name/), 'Ana')
  await u.click(screen.getByRole('tab', { name: 'Quote' }))
  expect(screen.getByRole('tab', { name: 'Quote' })).toHaveAttribute('aria-selected', 'true')
  await u.click(screen.getByRole('tab', { name: 'Message' }))
  expect(within(screen.getByRole('tabpanel')).getByLabelText(/^Name/)).toHaveValue('Ana')
})

it('selects the Quote tab on every ?form=quote visit, but not on a later hash link', async () => {
  render(
    <MemoryRouter>
      <Link to="/contact?form=quote">Ask for a quote</Link>
      <Link to="/contact?form=quote#main">Skip</Link>
      <Contact />
    </MemoryRouter>,
  )
  const u = userEvent.setup()
  const selected = (name: string) => expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
  const name = () => within(screen.getByRole('tabpanel')).getByLabelText(/^Name/)
  selected('Message')
  await u.type(name(), 'Ana')
  await u.click(screen.getByRole('link', { name: 'Ask for a quote' }))
  selected('Quote')
  await u.click(screen.getByRole('tab', { name: 'Message' }))
  await u.click(screen.getByRole('link', { name: 'Skip' }))
  selected('Message')
  await u.click(screen.getByRole('link', { name: 'Ask for a quote' }))
  selected('Quote')
  await u.click(screen.getByRole('tab', { name: 'Message' }))
  expect(name()).toHaveValue('Ana')
})

it.each([
  ['service=tabulation&package=standard', 'tabulation', 'standard'],
  ['service=tabulation', 'tabulation', ''],
  ['service=tabulation&package=platinum', 'tabulation', ''],
  ['service=nonsense&package=standard', '', null],
])('starts the quote form from the price list: %s', (query, service, chosen) => {
  render(
    <MemoryRouter initialEntries={[`/contact?form=quote&${query}`]}>
      <Contact />
    </MemoryRouter>,
  )
  const form = within(screen.getByRole('tabpanel'))
  expect(screen.getByRole('tab', { name: 'Quote' })).toHaveAttribute('aria-selected', 'true')
  expect(form.getByLabelText(/^Service/)).toHaveValue(service)
  if (chosen === null) expect(form.queryByLabelText(/^Package/)).toBeNull()
  else expect(form.getByLabelText(/^Package/)).toHaveValue(chosen)
})

const START = 'I saw "Records system" and would like something similar. '
const records = { id: 1, slug: 'records', title: 'Records system', service: 'software' }
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Contact opened from a project's page; `arrive` delivers the project when the test says so. */
function openFor(slug = 'records', status = 200, post = 201) {
  let arrive = () => {}
  const fetchMock = vi.fn((url: string, _init?: RequestInit) =>
    url === '/api/inquiries/'
      ? Promise.resolve(json(post, { id: 1 }))
      : new Promise<Response>((done) => (arrive = () => done(json(status, records)))),
  )
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter initialEntries={[`/contact?project=${slug}`]}>
      <Link to="/contact">Menu</Link>
      <Contact />
    </MemoryRouter>,
  )
  const form = () => within(screen.getByRole('tabpanel'))
  const u = userEvent.setup()
  return {
    u,
    form,
    fetchMock,
    arrive: () => act(async () => arrive()),
    async send(button = 'Request quote') {
      await u.type(form().getByLabelText(/^Name/), 'Ana')
      await u.type(form().getByLabelText(/^Email/), 'ana@example.com')
      await u.click(form().getByRole('checkbox'))
      await u.click(form().getByRole('button', { name: button }))
    },
    payload: () => JSON.parse(fetchMock.mock.calls.find((c) => c[0] === '/api/inquiries/')![1]!.body as string),
  }
}

it('opens the quote form about the project and sends its slug', async () => {
  const t = openFor()
  expect(screen.getByRole('tab', { name: 'Quote' })).toHaveAttribute('aria-selected', 'true')
  await t.arrive()
  expect(t.form().getByText('About: Records system')).toBeInTheDocument()
  expect(t.form().getByLabelText(/^Service/)).toHaveValue('software')
  expect(t.form().getByLabelText(/^Message/)).toHaveValue(START)
  await t.send()
  expect(t.payload()).toMatchObject({ kind: 'quote', project: 'records', service: 'software' })
  // sent: the next request is a blank one
  await t.u.click(await screen.findByRole('button', { name: 'Send another' }))
  expect(screen.queryByText('About: Records system')).toBeNull()
  expect(t.form().getByLabelText(/^Message/)).toHaveValue('')
})

it('never overwrites what was typed before the project arrived', async () => {
  const t = openFor()
  await t.u.type(t.form().getByLabelText(/^Message/), 'My own words')
  await t.u.selectOptions(t.form().getByLabelText(/^Service/), 'cloud')
  await t.arrive()
  expect(t.form().getByLabelText(/^Message/)).toHaveValue('My own words')
  expect(t.form().getByLabelText(/^Service/)).toHaveValue('cloud')
  expect(t.form().getByText('About: Records system')).toBeInTheDocument()
})

it.each([
  ['the untouched first sentence goes too', '', ''],
  ['an edited message stays', 'More.', `${START}More.`],
])('can remove the project: %s', async (_, typed, left) => {
  const t = openFor()
  await t.arrive()
  if (typed) await t.u.type(t.form().getByLabelText(/^Message/), typed)
  await t.u.click(screen.getByRole('button', { name: 'Remove Records system from this request' }))
  expect(screen.queryByText('About: Records system')).toBeNull()
  expect(t.form().getByLabelText(/^Message/)).toHaveValue(left)
  expect(t.form().getByLabelText(/^Name/)).toHaveFocus()
  if (!left) await t.u.type(t.form().getByLabelText(/^Message/), 'Hello')
  await t.send()
  expect(t.payload()).toMatchObject({ project: '' })
})

it('keeps the reference when the menu leads to plain /contact', async () => {
  const t = openFor()
  await t.arrive()
  await t.u.click(screen.getByRole('link', { name: 'Menu' }))
  expect(t.form().getByText('About: Records system')).toBeInTheDocument()
  expect(t.form().getByLabelText(/^Message/)).toHaveValue(START)
  await t.send()
  expect(t.payload()).toMatchObject({ project: 'records' })
})

it('works as normal when the project cannot be loaded', async () => {
  const t = openFor('gone', 404)
  await t.arrive()
  expect(screen.queryByText(/^About:/)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  await t.u.type(t.form().getByLabelText(/^Message/), 'Hello')
  await t.send()
  expect(t.payload()).toMatchObject({ kind: 'quote', project: '' })
})

it('leaves the message form alone', async () => {
  const t = openFor()
  await t.arrive()
  await t.u.click(screen.getByRole('tab', { name: 'Message' }))
  expect(t.form().queryByText('About: Records system')).toBeNull()
  expect(t.form().getByLabelText(/^Message/)).toHaveValue('')
  await t.u.type(t.form().getByLabelText(/^Message/), 'Hi')
  await t.send('Send message')
  expect(t.payload()).toMatchObject({ kind: 'contact', project: '' })
})

it('keeps the reference when sending fails', async () => {
  const t = openFor('records', 200, 429)
  await t.arrive()
  await t.send()
  expect(await screen.findByText(/try again later/i)).toBeInTheDocument()
  expect(screen.getByText('About: Records system')).toBeInTheDocument()
})

it('ignores a project that arrives after the message was sent', async () => {
  const t = openFor()
  await t.u.type(t.form().getByLabelText(/^Message/), 'Quick one')
  await t.send()
  await t.arrive()
  await t.u.click(await screen.findByRole('button', { name: 'Send another' }))
  expect(screen.queryByText(/^About:/)).toBeNull()
  expect(t.form().getByLabelText(/^Message/)).toHaveValue('')
  expect(t.payload()).toMatchObject({ project: '' })
})

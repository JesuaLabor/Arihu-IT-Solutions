import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import Contact from './Contact'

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

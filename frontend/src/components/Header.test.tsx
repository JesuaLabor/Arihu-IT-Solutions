import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import { Header } from './Header'

it('names the CTA "Book a consultation"', () => {
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'Book a consultation' })).toHaveAttribute('href', '/book')
})

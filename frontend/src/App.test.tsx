import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { AppRoutes } from './App'

afterEach(() => vi.unstubAllGlobals())

it('scrolls to the linked section, and to the top of any other page', async () => {
  const scrolledTo: unknown[] = []
  Element.prototype.scrollIntoView = function () {
    scrolledTo.push(this.id)
  }
  vi.stubGlobal('scrollTo', (...at: unknown[]) => scrolledTo.push(at))
  render(
    <MemoryRouter initialEntries={['/services#tabulation']}>
      <AppRoutes />
    </MemoryRouter>,
  )
  const about = screen.getAllByRole('link', { name: 'About' })[0]!
  await userEvent.click(about)
  await userEvent.click(about) // the same link again, after the visitor has scrolled away
  expect(scrolledTo).toEqual(['tabulation', [0, 0], [0, 0]])
})

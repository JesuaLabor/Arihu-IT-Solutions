import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SlotPicker } from './SlotPicker'

// TZ is pinned to UTC by `npm test`.
const slots = ['2026-12-28T01:00:00Z', '2026-12-28T01:30:00Z', '2026-12-29T01:00:00Z']
const times = () => within(screen.getByRole('list')).getAllByRole('button')

describe('SlotPicker', () => {
  it('shows day chips with counts, first day preselected, and only that day times', () => {
    render(<SlotPicker slots={slots} selected={null} onSelect={() => {}} />)
    const chips = within(screen.getByRole('group', { name: 'Choose a day' })).getAllByRole('button')
    expect(chips).toHaveLength(2)
    expect(chips[0]).toHaveTextContent('2 free')
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true')
    expect(times()).toHaveLength(2)
    expect(screen.getByText(/Times are shown in your time zone/)).toBeInTheDocument()
  })

  it('switches day via chip', async () => {
    render(<SlotPicker slots={slots} selected={null} onSelect={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /1 free/ }))
    expect(times()).toHaveLength(1)
  })

  it('selects a slot and marks it pressed', async () => {
    const onSelect = vi.fn()
    const { rerender } = render(<SlotPicker slots={slots} selected={null} onSelect={onSelect} />)
    await userEvent.click(times()[1]!)
    expect(onSelect).toHaveBeenCalledWith(slots[1])
    rerender(<SlotPicker slots={slots} selected={slots[1]!} onSelect={onSelect} />)
    expect(times()[1]).toHaveAttribute('aria-pressed', 'true')
  })
})

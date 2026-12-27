import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { JudgeDemo } from './JudgeDemo'

const board = () => within(screen.getByRole('list')).getAllByRole('listitem').map((row) => row.textContent)
const score = (criterion: string, value: number) => fireEvent.change(screen.getByRole('slider', { name: criterion }), { target: { value } })

afterEach(() => vi.useRealTimers())

it('reranks as the fifth judge scores, announces the new first place once settled, and resets', async () => {
  render(<JudgeDemo />)
  const start = [
    '2ndPoblaciontie settled by question and answer88.60',
    '1stSan Isidrotie settled by question and answer88.60',
    '3rdSanta Cruz0.60 behind88.00',
    '4thSan Roque0.80 behind87.80',
  ]
  expect(board()).toEqual(start)

  score('Question and answer', 27)
  expect(screen.getByRole('slider', { name: 'Question and answer' })).toHaveAttribute('aria-valuetext', '27 of 30')
  expect(board()).toEqual(['1stPoblacionleads by 0.2088.80', '2ndSan Isidro0.20 behind88.60', '3rdSanta Cruz0.80 behind88.00', '4thSan Roque1.00 behind87.80'])

  // Still dragging: only the total it ends on is announced.
  score('Question and answer', 28)
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  expect(await screen.findByText('Poblacion is now first with 89.00')).toBe(screen.getByRole('status'))

  await userEvent.click(screen.getByRole('button', { name: 'Reset scores' }))
  expect(board()).toEqual(start)
})

it('waits for a pause between two scores, and announces a shared first place as shared', () => {
  vi.useFakeTimers()
  render(<JudgeDemo />)
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }))

  score('Question and answer', 27)
  wait(500)
  pick('San Roque')
  score('Talent', 28) // changes neither the leader nor the leading total
  wait(500)
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  wait(100)
  expect(screen.getByRole('status')).toHaveTextContent('Poblacion is now first with 88.80')

  pick('Poblacion')
  score('Question and answer', 30)
  pick('San Isidro')
  score('Beauty and poise', 40)
  score('Question and answer', 24)
  score('Talent', 28)
  wait(600)
  expect(screen.getByRole('status')).toHaveTextContent('Poblacion and San Isidro are tied for first with 89.40')
})

import { describe, expect, it } from 'vitest'
import { average, candidates, rank, type Sheet } from './scoring'

/** The board from the top row down, with some of the fifth judge's sheets replaced. */
function board(yours: Record<string, Sheet> = {}) {
  const standings = rank(candidates.map((c) => [...c.judges, yours[c.name] ?? c.you]))
  return candidates
    .map((c, i) => ({ name: c.name, ...standings[i]! }))
    .sort((a, b) => a.slot - b.slot)
    .map((s) => [s.place, s.name, average(s.total), s.tie, average(s.gap)])
}

describe('rank', () => {
  it('starts on a tie at 88.60 that question and answer settles', () => {
    expect(board()).toEqual([
      [1, 'San Isidro', '88.60', 'settled', '0.00'],
      [2, 'Poblacion', '88.60', 'settled', '0.00'],
      [3, 'Santa Cruz', '88.00', null, '0.60'],
      [4, 'San Roque', '87.80', null, '0.80'],
    ])
  })

  it.each([[[36, 26, 26]], [[35, 27, 26]], [[35, 26, 27]]])('puts Poblacion first with one more point: %j', (sheet) => {
    expect(board({ Poblacion: sheet }).slice(0, 2)).toEqual([
      [1, 'Poblacion', '88.80', null, '0.20'],
      [2, 'San Isidro', '88.60', null, '0.20'],
    ])
  })

  // Averaged per criterion as floats, these two totals are 89.39999999999999 and 89.4.
  it('shares first place on a full tie, compared in whole points', () => {
    expect(board({ Poblacion: [35, 30, 26], 'San Isidro': [40, 24, 28] })).toEqual([
      [1, 'Poblacion', '89.40', 'tied', '0.00'],
      [1, 'San Isidro', '89.40', 'tied', '0.00'],
      [3, 'Santa Cruz', '88.00', null, '1.40'],
      [4, 'San Roque', '87.80', null, '1.60'],
    ])
  })

  it('settles a tie below first place the same way', () => {
    expect(board({ 'Santa Cruz': [35, 25, 26] }).slice(2)).toEqual([
      [3, 'San Roque', '87.80', 'settled', '0.80'],
      [4, 'Santa Cruz', '87.80', 'settled', '0.80'],
    ])
  })
})

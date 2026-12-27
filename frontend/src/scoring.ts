// Sample pageant for the fifth-judge demo, ranked by the rules of the real product.

/** One judge's points for one candidate, in the order of `criteria`. */
export type Sheet = number[]

export const criteria = [
  { label: 'Beauty and poise', max: 40 },
  { label: 'Question and answer', max: 30 },
  { label: 'Talent', max: 30 },
]
const tieBreaker = 1 // Question and answer

export const candidates: { name: string; judges: Sheet[]; you: Sheet }[] = [
  { name: 'Poblacion', judges: [[36, 26, 27], [35, 27, 26], [37, 26, 27], [36, 25, 28]], you: [35, 26, 26] },
  { name: 'San Isidro', judges: [[35, 28, 26], [36, 27, 27], [34, 28, 26], [36, 27, 25]], you: [35, 27, 26] },
  { name: 'Santa Cruz', judges: [[37, 25, 26], [36, 26, 25], [38, 24, 27], [37, 26, 26]], you: [36, 25, 26] },
  { name: 'San Roque', judges: [[34, 26, 28], [35, 25, 29], [33, 26, 28], [35, 26, 27]], you: [34, 26, 27] },
]

export interface Standing {
  /** All judges' points added up. Whole numbers, so equal means equal; show it with `average`. */
  total: number
  /** 1 is first. A full tie shares it. */
  place: number
  /** Row on the board, from 0. Never shared. */
  slot: number
  tie: 'tied' | 'settled' | null
  /** Points behind first place or, for first place, its lead. */
  gap: number
}

export const add = (points: number[]) => points.reduce((sum, p) => sum + p, 0)

export const average = (points: number) => (points / 5).toFixed(2) // five judges

/** Ranks candidates, each given as its judges' sheets. The result keeps the order it was given. */
export function rank(entries: Sheet[][]): Standing[] {
  const sums = entries.map((sheets) => ({ total: add(sheets.flat()), qa: add(sheets.map((s) => s[tieBreaker]!)) }))
  const board = [...sums].sort((a, b) => b.total - a.total || b.qa - a.qa)
  return sums.map((me) => {
    const level = board.filter((o) => o.total === me.total)
    const tied = level.filter((o) => o.qa === me.qa)
    return {
      total: me.total,
      place: board.indexOf(tied[0]!) + 1,
      slot: board.indexOf(me),
      tie: tied.length > 1 ? 'tied' : level.length > 1 ? 'settled' : null,
      gap: Math.abs(me.total - board[me === board[0] ? 1 : 0]!.total),
    }
  })
}

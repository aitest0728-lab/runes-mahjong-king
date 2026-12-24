import type { RoomKind, Settings } from '@rmk/protocol'

/** A player's record, as the database adds it up. */
export interface PlayerCard {
  name: string
  icon: string
  joined: string | null
  matches: number
  /** How often they came 1st, 2nd, 3rd and 4th. */
  places: [number, number, number, number]
  hands: number
  wins: number
  selfDraws: number
  dealIns: number
  bestFaan: number
  /** How many wins included each type of 糊. */
  patterns: Record<string, number>
  runes: Record<string, number>
  /** The ladders they have played on. `best` is the highest they have been. */
  ranks: Partial<Record<Settings['mode'], { points: number; best: number; matches: number }>>
  recent: { kind?: RoomKind; /** Only for ranked matches. */ lp?: number | null; mode: Settings['mode']; length: Settings['length']; place: number; points: number; endedAt: string }[]
}
export const EMPTY_CARD: PlayerCard = { name: '', icon: 'A1', joined: null, matches: 0, places: [0, 0, 0, 0], hands: 0, wins: 0, selfDraws: 0, dealIns: 0, bestFaan: 0, patterns: {}, runes: {}, ranks: {}, recent: [] }

const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null)
export function summary(c: PlayerCard) {
  return {
    winRate: rate(c.wins, c.hands),
    firstRate: rate(c.places[0], c.matches),
    selfDrawRate: rate(c.selfDraws, c.wins),
    dealInRate: rate(c.dealIns, c.hands),
    averagePlace: rate(c.places.reduce((sum, n, i) => sum + n * (i + 1), 0), c.matches),
  }
}
export const percent = (value: number | null): string => (value === null ? '—' : `${Math.round(value * 100)}%`)
export const top = (counts: Record<string, number>, most: number): [string, number][] =>
  Object.entries(counts).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).slice(0, most)

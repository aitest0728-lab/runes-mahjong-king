import { createMatch, newSeat } from '../src/match.ts'
import type { MatchState } from '../src/match.ts'
import type { RuneId } from '../src/runes.ts'
import { kindOf } from '../src/tiles.ts'
import type { Kind, TileId } from '../src/tiles.ts'
import { k } from './util.ts'

export const SEED = [1, 2, 3, 4]

interface TableOptions {
  wall?: string; wallEnd?: string; wallSize?: number; min?: number
  /** Leave the table at the very start of a hand (天糊 and 地糊 are possible). */
  start?: boolean
  /** Runes by seat, such as ['A1 B1', '', '', '']. Switches Rune mode on. */
  runes?: [string, string, string, string]
  /** Extra flower kinds by seat; everyone already has one that is not their own. */
  flowers?: number[][]
}

/**
 * A table with chosen hands (seat 0 deals and needs 14 tiles, its last tile is the drawn one).
 * `wall` lists the next tiles to be drawn, `wallEnd` the replacement end; the rest are hidden between them.
 */
export function table(hands: [string, string, string, string], opts: TableOptions = {}): MatchState {
  const state = createMatch({ seed: SEED, length: 'east', minFaan: opts.min ?? 1, style: 'full' })
  if (opts.runes) state.config = { ...state.config, mode: 'rune' }
  const pool = new Set<TileId>(Array.from({ length: 144 }, (_, i) => i))
  const take = (kind: Kind): TileId => {
    for (const id of pool) if (kindOf(id) === kind) { pool.delete(id); return id }
    throw new Error(`no tile left of kind ${kind}`)
  }
  hands.forEach((text, seat) => {
    state.seats[seat] = {
      ...newSeat(), hand: k(text).map(take), flowers: [take(34 + ((seat + 1) % 4)), ...(opts.flowers?.[seat] ?? []).map(take)],
      runes: (opts.runes?.[seat] ?? '').split(' ').filter(Boolean) as RuneId[],
    }
  })
  const front = k(opts.wall ?? '').map(take)
  const back = k(opts.wallEnd ?? '').map(take)
  const middle = [...pool].filter((id) => id < 136)
  const size = opts.wallSize ?? 60
  state.wall = [...front, ...middle.slice(0, Math.max(0, size - front.length - back.length)), ...back].slice(0, Math.max(size, 0))
  state.phase = { type: 'turn', seat: 0, drawn: state.seats[0].hand.at(-1)!, source: opts.start ? 'deal' : 'wall' }
  state.discardCount = opts.start ? 0 : 20
  return state
}

export const tileIn = (state: MatchState, seat: number, text: string): TileId => {
  const id = state.seats[seat].hand.find((t) => kindOf(t) === k(text)[0])
  if (id === undefined) throw new Error(`seat ${seat} has no ${text}`)
  return id
}
export const JUNK = ['147d 258b 369c ESWN', '258d 369b 147c ESWN', '369d 147b 258c ESWN'] as const

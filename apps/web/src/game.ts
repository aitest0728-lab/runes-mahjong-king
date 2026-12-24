import { chooseAction, SEATS, viewFor } from '@rmk/engine'
import type { Action, MatchState, PlayerView, RuneId, Seat, TileId } from '@rmk/engine'

/** The next bot action, or null while the table waits for the human. */
export function nextBotAction(state: MatchState, human: Seat): Action | null {
  for (const seat of SEATS) {
    if (seat === human) continue
    const view = viewFor(state, seat)
    if (view.actions.length > 0) return chooseAction(view)
  }
  return null
}

export function sortForDisplay(hand: TileId[], drawn: TileId | null): { sorted: TileId[]; drawn: TileId | null } {
  return { sorted: hand.filter((t) => t !== drawn).sort((a, b) => a - b), drawn }
}

/** Keeps the newest rune of each type (A, B, C, D). Only test links ever hold more than one. */
export const onePerType = (runes: readonly RuneId[]): RuneId[] => runes.filter((rune, i) => !runes.slice(i + 1).some((later) => later[0] === rune[0]))

/** Rune plays made from a rune card on your own turn, and the rune each belongs to. */
const CARD_PLAYS: Partial<Record<Action['type'], RuneId>> = {
  swap: 'B3', reveal: 'B6', redraw: 'C5', ban: 'C6', siu: 'C7', emigrate: 'D3', freeze: 'D4', carousel: 'D6',
}
export const isRuneCard = (action: Action): RuneId | null => CARD_PLAYS[action.type] ?? null

/** What happens if the human does not answer in time. `after` is in milliseconds. */
export interface Asking { flowers: boolean; grab: boolean }
export function autoAnswer(view: PlayerView, ask: Asking): { action: Action; after: number } | null {
  const { actions, phase, me: human } = view
  if (actions.length === 0) return null
  const pass: Action = { type: 'pass', seat: human }
  switch (phase.type) {
    case 'pick': {
      const rune = phase.offer[0]
      return { action: { type: 'pick', seat: human, rune, ...(rune === 'C1' && { target: ((human + 1) % 4) as Seat }) }, after: 20_000 }
    }
    case 'steal': return { action: pass, after: 10_000 }
    case 'refuse': return { action: pass, after: 5_000 }
    case 'beforeDraw': return { action: pass, after: ask.flowers ? 8_000 : 0 }
    // Only 遲了悔改 or 阿修攞 is on offer: do not hold the table up for long.
    case 'claim': {
      const has = (type: Action['type']) => actions.some((a) => a.type === type)
      if (!actions.every((a) => ['undo', 'snatch', 'pass'].includes(a.type))) return null
      if (has('undo')) return { action: pass, after: 3_000 }
      return { action: pass, after: ask.grab ? 5_000 : 0 }
    }
    default: return null
  }
}

import type { Action, GameEvent, HandResult, PlayerView, PublicPhase, SeatAction } from './match.ts'
import type { Seat } from './tiles.ts'

/*
 * Every screen draws its own player at the bottom, as seat 0. These functions turn
 * what the table says (real seats) into what a player sees, and answers back again.
 */

const seatFor = (seat: Seat, me: Seat): Seat => ((seat - me + 4) % 4) as Seat
const optional = (seat: Seat | null | undefined, me: Seat) => (seat === null || seat === undefined ? seat : seatFor(seat, me))
const list = <T>(items: readonly T[], me: Seat): T[] => items.map((_, i) => items[(i + me) % 4])

export function turnView(view: PlayerView): PlayerView {
  const { me } = view
  return {
    ...view,
    me: 0,
    actions: view.actions.map((a) => moveAction(a, (seat) => seatFor(seat, me)) as SeatAction),
    seats: list(view.seats, me).map((p) => ({ ...p, target: optional(p.target, me) ?? null })),
    dealer: seatFor(view.dealer, me),
    bans: view.bans.map((b) => ({ ...b, by: seatFor(b.by, me) })),
    phase: turnPhase(view.phase, me),
  }
}

function turnPhase(phase: PublicPhase, me: Seat): PublicPhase {
  switch (phase.type) {
    case 'pick': return { ...phase, picked: list(phase.picked, me) }
    case 'steal': return phase
    case 'turn': case 'flowerPick': case 'peeked': return { ...phase, seat: seatFor(phase.seat, me) }
    case 'claim': return { ...phase, from: seatFor(phase.from, me) }
    case 'refuse': return { ...phase, from: seatFor(phase.from, me), by: seatFor(phase.by, me) }
    case 'beforeDraw': return { ...phase, next: seatFor(phase.next, me) }
    case 'give': return { ...phase, by: seatFor(phase.by, me) }
    case 'handOver': return { ...phase, result: turnResult(phase.result, me) }
    case 'matchOver': return { ...phase, places: list(phase.places, me) }
  }
}

function turnResult(result: HandResult, me: Seat): HandResult {
  const change = list(result.change, me)
  if (result.type === 'draw') return { ...result, change }
  return {
    ...result, change, winner: seatFor(result.winner, me), discarder: optional(result.discarder, me) ?? null,
    ...(result.adjustments && { adjustments: result.adjustments.map((a) => ({ ...a, seat: seatFor(a.seat, me) })) }),
    ...(result.comeback !== undefined && { comeback: seatFor(result.comeback, me) }),
  }
}

export function turnEvents(events: readonly GameEvent[], me: Seat): GameEvent[] {
  return events.map((e): GameEvent => {
    switch (e.type) {
      case 'deal': return e
      case 'handOver': return { ...e, result: turnResult(e.result, me) }
      case 'matchOver': return { ...e, places: list(e.places, me) }
      case 'rune': return { ...e, seat: seatFor(e.seat, me), ...(e.target !== undefined && { target: seatFor(e.target, me) }) }
      default: return { ...e, seat: seatFor(e.seat, me) }
    }
  })
}

/** From my screen's seats back to the table's. */
export const turnAction = (action: Action, me: Seat): Action => moveAction(action, (seat) => ((seat + me) % 4) as Seat)

function moveAction(action: Action, move: (seat: Seat) => Seat): Action {
  if (action.type === 'next' || action.type === 'close') return action
  const seat = move(action.seat)
  if (action.type === 'pick' && action.target !== undefined) return { ...action, seat, target: move(action.target) }
  if (action.type === 'takeFlower') return { ...action, seat, from: move(action.from) }
  return { ...action, seat }
}

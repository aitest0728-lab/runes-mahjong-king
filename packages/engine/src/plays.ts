import { draw, finish, openClaims, pull, receiveFlower, startTurn, transfer, undoClaim } from './flow.ts'
import { payout } from './points.ts'
import { randomFrom } from './random.ts'
import {
  after, CAROUSEL_FAAN, CAROUSEL_PASS, encoreLeft, FREEZE_TURNS, has, matchUsesLeft, SEATS, spend, synergy, unlocked, usesLeft,
} from './state.ts'
import type { GameEvent, MatchState, PhaseOf, SeatAction, Suit, UseKey } from './state.ts'
import { kindOf } from './tiles.ts'
import type { Seat, TileId } from './tiles.ts'

/** Rune buttons a player may press on their own turn. */
export function runePlays(s: MatchState, seat: Seat, phase: PhaseOf<'turn'>): SeatAction[] {
  const me = s.seats[seat]
  const list: SeatAction[] = []
  if (s.undo?.seat === seat && s.undo.kind === 'claim') list.push({ type: 'undo', seat })
  if (me.runes.length === 0) return list

  const dealer = seat === s.dealer
  const drawn = phase.drawn !== null
  const free = unlocked(me).length
  const fresh = me.discardsMade === 0
  const passport = synergy(me, 'world') === 4
  const opponents = SEATS.filter((x) => x !== seat)

  if (has(me, 'A6') && phase.afterPong && (!s.firm || (s.firm.left === 1 && encoreLeft(me)))) list.push({ type: 'firm', seat })
  if (has(me, 'B3') && drawn && fresh && usesLeft(me, 'B3', dealer ? 3 : passport ? 1 : 0)) {
    const across = s.seats[after(seat, 2)]
    if (across.frozen === 0 && unlocked(across).length >= 3 && free >= 3) list.push({ type: 'swap', seat, tiles: [] })
  }
  if (has(me, 'B6') && fresh && free >= 3 && (usesLeft(me, 'B6', 1) || encoreLeft(me))) list.push({ type: 'reveal', seat, tiles: [] })
  if (has(me, 'C5') && drawn && usesLeft(me, 'C5', 1) && s.wall.length > 0 && (phase.source === 'wall' || phase.source === 'kong')) list.push({ type: 'redraw', seat })
  if (has(me, 'C6') && fresh && ((dealer && usesLeft(me, 'C6', 1)) || encoreLeft(me))) for (const suit of [0, 1, 2] as Suit[]) list.push({ type: 'ban', seat, suit })
  if (has(me, 'C7') && drawn && matchUsesLeft(me, 'C7', 1)) list.push({ type: 'siu', seat })
  if (has(me, 'D3') && drawn && usesLeft(me, 'D3', dealer || passport ? 1 : 0) && s.wall.length >= 3 && free >= 3
    && opponents.every((x) => s.seats[x].frozen === 0)) list.push({ type: 'emigrate', seat, tiles: [] })
  if (has(me, 'D4') && usesLeft(me, 'D4', 1)) list.push({ type: 'freeze', seat })
  if (has(me, 'D6') && drawn && (matchUsesLeft(me, 'D6', 1) || encoreLeft(me)) && opponents.some((x) => s.seats[x].frozen === 0)) list.push({ type: 'carousel', seat, score: 0 })
  return list
}

/** Spends a use, or the one Encore if the normal limit is already reached. */
function spendOrEncore(s: MatchState, seat: Seat, key: UseKey, withinLimit: boolean) {
  if (!withinLimit) spend(s.seats[seat], 'encore')
  spend(s.seats[seat], key)
}

/** Returns false if the action is not a rune play. */
export function playRune(s: MatchState, phase: PhaseOf<'turn'>, action: SeatAction, events: GameEvent[]): boolean {
  const { seat } = action
  const me = s.seats[seat]
  switch (action.type) {
    case 'undo':
      undoClaim(s, events)
      return true
    case 'firm':
      if (s.firm) spend(me, 'encore')
      else spend(me, 'A6')
      s.firm = { seat, left: (s.firm?.left ?? 0) + 1 }
      events.push({ type: 'rune', seat, rune: 'A6' })
      return true
    case 'swap': {
      spend(me, 'B3')
      const to = after(seat, 2)
      s.phase = { type: 'give', by: seat, reason: 'swap', sent: action.tiles, asked: [to], given: [null, null, null, null] }
      events.push({ type: 'rune', seat, rune: 'B3', target: to })
      return true
    }
    case 'reveal':
      spendOrEncore(s, seat, 'B6', usesLeft(me, 'B6', 1))
      me.locked = [...me.locked, ...action.tiles]
      events.push({ type: 'rune', seat, rune: 'B6' })
      return true
    case 'redraw':
      spend(me, 'C5')
      me.hand = me.hand.filter((t) => t !== phase.drawn)
      s.wall.push(phase.drawn!)
      events.push({ type: 'rune', seat, rune: 'C5' })
      draw(s, seat, events)
      return true
    case 'ban':
      spendOrEncore(s, seat, 'C6', seat === s.dealer && usesLeft(me, 'C6', 1))
      s.bans.push({ by: seat, suit: action.suit })
      events.push({ type: 'rune', seat, rune: 'C6', suit: action.suit })
      return true
    case 'siu':
      spend(me, 'C7')
      events.push({ type: 'rune', seat, rune: 'C7' })
      finish(s, seat, null, null, { faan: 4, patterns: [{ id: 'C7', faan: 4 }] }, events)
      return true
    case 'emigrate': {
      spend(me, 'D3')
      const asked = [1, 2, 3].map((i) => after(seat, i))
      me.hand = me.hand.filter((t) => !action.tiles.includes(t))
      asked.forEach((x, i) => s.seats[x].hand.push(action.tiles[i]))
      s.phase = { type: 'give', by: seat, reason: 'emigrate', sent: action.tiles, asked, given: [null, null, null, null] }
      events.push({ type: 'rune', seat, rune: 'D3' })
      return true
    }
    case 'freeze':
      spend(me, 'D4')
      me.frozen = FREEZE_TURNS
      events.push({ type: 'rune', seat, rune: 'D4' })
      return true
    case 'carousel':
      spendOrEncore(s, seat, 'D6', matchUsesLeft(me, 'D6', 1))
      ride(s, seat, action.score, events)
      return true
    default:
      return false
  }
}

function ride(s: MatchState, seat: Seat, score: number, events: GameEvent[]) {
  if (score < CAROUSEL_PASS) { events.push({ type: 'rune', seat, rune: 'D6', amount: 0 }); return }
  const drawing = SEATS.filter((x) => x !== seat && s.seats[x].frozen === 0)
  const random = randomFrom(s.config.seed, 9000 + s.handNo * 16 + seat * 4 + (s.seats[seat].usedMatch.D6 ?? 0))
  const target = drawing[Math.floor(random() * drawing.length)]
  const price = payout({ faan: CAROUSEL_FAAN, winner: seat, discarder: target, style: 'full' })[seat]
  events.push({ type: 'rune', seat, rune: 'D6', target, amount: transfer(s, target, seat, price) })
}

/** 美國麻雀俠 and 歐洲麻雀: runs once every asked player has chosen. */
export function answerGive(s: MatchState, phase: PhaseOf<'give'>, seat: Seat, tiles: TileId[], events: GameEvent[]) {
  phase.given[seat] = tiles
  if (phase.asked.some((x) => phase.given[x] === null)) return
  const { by, sent } = phase
  const me = s.seats[by]
  for (const x of phase.asked) {
    const p = s.seats[x]
    p.hand = p.hand.filter((t) => !phase.given[x]!.includes(t))
    if (phase.reason === 'swap') p.hand.push(...sent)
    p.hand.sort((a, b) => a - b)
  }
  if (phase.reason === 'swap') {
    const received = phase.given[phase.asked[0]]!
    me.hand = [...me.hand.filter((t) => !sent.includes(t)), ...received]
    return startTurn(s, by, received.at(-1)!, 'swap')
  }
  for (const x of phase.asked) s.wall.push(...phase.given[x]!)
  let last: TileId | null = null
  for (let i = 0; i < 3; i++) {
    last = pull(s, by, false, events)
    if (last === null) return
  }
  startTurn(s, by, last, 'wall')
}

export function takeFlower(s: MatchState, phase: PhaseOf<'flowerPick'>, action: SeatAction, events: GameEvent[]) {
  const { seat, tile } = phase
  if (action.type === 'takeFlower') {
    const victim = s.seats[action.from]
    victim.flowers = victim.flowers.filter((t) => t !== action.tile)
    victim.late = victim.late.filter((t) => t !== action.tile)
    spend(s.seats[seat], 'B2')
    events.push({ type: 'rune', seat, rune: 'B2', target: action.from })
    if (receiveFlower(s, seat, action.tile, events)) return
  }
  openClaims(s, seat, tile, 'discard', events)
}

export function peek(s: MatchState, phase: PhaseOf<'beforeDraw'>, action: SeatAction, events: GameEvent[]) {
  const { seat } = action
  if (action.type !== 'peek') {
    phase.asking = phase.asking.filter((x) => x !== seat)
    if (phase.asking.length === 0) draw(s, phase.next, events)
    return
  }
  const me = s.seats[seat]
  me.flowers = me.flowers.filter((t) => t !== action.flower)
  me.late = me.late.filter((t) => t !== action.flower)
  s.spent.push(action.flower)
  spend(me, 'A2')
  events.push({ type: 'rune', seat, rune: 'A2' })
  s.phase = { type: 'peeked', seat, next: phase.next, count: Math.min(synergy(me, 'flowers') === 4 ? 2 : 1, s.wall.length) }
}

export function answerPeek(s: MatchState, phase: PhaseOf<'peeked'>, action: SeatAction, events: GameEvent[]) {
  if (action.type !== 'take') return draw(s, phase.next, events)
  // Put the chosen tile on top, so it is drawn like any other (flowers included).
  s.wall = [action.tile, ...s.wall.filter((t) => t !== action.tile)]
  draw(s, phase.seat, events)
}

export const tileKindsMatch = (a: TileId, b: TileId) => kindOf(a) === kindOf(b)

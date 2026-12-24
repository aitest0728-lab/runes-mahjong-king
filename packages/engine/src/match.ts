import {
  answerClaim, answerSteal, declareKong, discard, finish, finishPicks, flowerScore, nextHand, nobodyClaims, offerFor, ownWin, startTerm, takeDiscard,
} from './flow.ts'
import { answerGive, answerPeek, peek, playRune, runePlays, takeFlower, tileKindsMatch } from './plays.ts'
import type { RuneId, RuneType } from './runes.ts'
import { cloneState, newSeat, SEATS, seatWind, unlocked } from './state.ts'
import type { Action, ClaimSource, DrawSource, GameEvent, HandResult, MatchConfig, MatchState, SeatAction, Suit, TableMeld, Uses } from './state.ts'
import { kindOf } from './tiles.ts'
import type { Seat, TileId } from './tiles.ts'

export * from './state.ts'

export function createMatch(config: MatchConfig): MatchState {
  const state: MatchState = {
    config, seats: SEATS.map(newSeat), wall: [], spent: [], dealer: 0, stolenFrom: null, dealerTerm: 0, roundWind: 0, handNo: 0,
    discardCount: 0, lastDiscard: null, lastWinner: null, bans: [], firm: null, undo: null,
    phase: { type: 'turn', seat: 0, drawn: null, source: 'deal' },
  }
  startTerm(state, [])
  return state
}

/** Every action a seat may take right now. */
export function legalActions(s: MatchState, seat: Seat): SeatAction[] {
  const { phase } = s
  const me = s.seats[seat]
  const pass: SeatAction = { type: 'pass', seat }
  switch (phase.type) {
    case 'claim': return phase.answers[seat] ? [] : phase.options[seat]
    case 'turn': return phase.seat === seat ? turnActions(s, seat) : []
    case 'pick': {
      if (phase.picks[seat]) return []
      const picks = phase.offers[seat].map((rune): SeatAction => ({ type: 'pick', seat, rune }))
      return phase.rerolled[seat] ? picks : [...picks, { type: 'reroll', seat }]
    }
    case 'steal': return phase.candidates.includes(seat) && phase.answers[seat] === null ? [{ type: 'steal', seat }, pass] : []
    case 'refuse': return phase.from === seat ? [{ type: 'refuse', seat }, pass] : []
    case 'flowerPick': {
      if (phase.seat !== seat) return []
      const takes = SEATS.filter((x) => x !== seat && s.seats[x].frozen === 0)
        .flatMap((from) => s.seats[from].flowers.map((tile): SeatAction => ({ type: 'takeFlower', seat, from, tile })))
      return [...takes, pass]
    }
    case 'beforeDraw': return phase.asking[0] === seat ? [...me.flowers.map((flower): SeatAction => ({ type: 'peek', seat, flower })), pass] : []
    case 'peeked': return phase.seat === seat ? [...s.wall.slice(0, phase.count).map((tile): SeatAction => ({ type: 'take', seat, tile })), pass] : []
    case 'give': return phase.asked.includes(seat) && phase.given[seat] === null ? [{ type: 'give', seat, tiles: [] }] : []
    default: return []
  }
}

function turnActions(s: MatchState, seat: Seat): SeatAction[] {
  const { phase } = s
  if (phase.type !== 'turn') return []
  const me = s.seats[seat]
  const actions: SeatAction[] = unlocked(me).map((tile) => ({ type: 'discard', seat, tile }))
  if (phase.drawn !== null) {
    if (ownWin(s, seat)) actions.push({ type: 'win', seat })
    if (me.flowers.length >= 7) actions.push({ type: 'flowerWin', seat })
    if (s.wall.length > 0) {
      for (const kind of new Set(me.hand.map(kindOf))) {
        const copies = me.hand.filter((t) => kindOf(t) === kind).length
        if (copies === 4 || me.melds.some((m) => m.type === 'pong' && m.kind === kind)) actions.push({ type: 'kong', seat, kind })
      }
    }
  }
  return [...actions, ...runePlays(s, seat, phase)]
}

/** Applies one action and returns a new state. Throws if the action is not allowed. */
export function apply(state: MatchState, action: Action): { state: MatchState; events: GameEvent[] } {
  const s = cloneState(state)
  const events: GameEvent[] = []
  if (action.type === 'next') {
    if (s.phase.type !== 'handOver') throw new Error('The hand is not over')
    nextHand(s, s.phase.result, events)
    return { state: s, events }
  }
  if (action.type === 'close') {
    const { phase } = s
    if (phase.type !== 'claim' || phase.options.some((o) => o.length > 0)) throw new Error('This claim window is still open')
    nobodyClaims(s, phase.from, phase.next, phase.tile, phase.source, events)
    return { state: s, events }
  }
  const offered = legalActions(s, action.seat).find((a) => sameAction(s, a, action))
  if (!offered) throw new Error(`Illegal action: ${JSON.stringify(action)}`)
  perform(s, action.type === 'chow' ? offered : action, state, events)
  return { state: s, events }
}

/** Checks a player's action against one the table offered. */
function sameAction(s: MatchState, offered: SeatAction, a: SeatAction): boolean {
  if (offered.type !== a.type) return false
  switch (a.type) {
    case 'discard': case 'take': case 'snatch': return a.tile === (offered as typeof a).tile
    case 'takeFlower': return a.tile === (offered as typeof a).tile && a.from === (offered as typeof a).from
    case 'peek': return a.flower === (offered as typeof a).flower
    case 'kong': return a.kind === (offered as typeof a).kind
    case 'ban': return a.suit === (offered as typeof a).suit
    case 'chow': return a.tiles.every((t, i) => tileKindsMatch(t, (offered as typeof a).tiles[i]))
    case 'pick': return a.rune === (offered as typeof a).rune && (a.rune !== 'C1' || (a.target !== undefined && SEATS.includes(a.target) && a.target !== a.seat))
    case 'carousel': return a.score >= 0 && a.score <= 100
    case 'swap': return validTiles(s, a.seat, a.tiles, 3)
    case 'reveal': return validTiles(s, a.seat, a.tiles, 2)
    case 'emigrate': return validTiles(s, a.seat, a.tiles, 3)
    case 'give': return validTiles(s, a.seat, a.tiles, s.phase.type === 'give' && s.phase.reason === 'swap' ? 3 : 1)
    default: return true
  }
}
function validTiles(s: MatchState, seat: Seat, tiles: TileId[], count: number): boolean {
  const free = unlocked(s.seats[seat])
  return tiles.length === count && new Set(tiles).size === count && tiles.every((t) => free.includes(t))
}

function perform(s: MatchState, action: SeatAction, before: MatchState, events: GameEvent[]) {
  const { phase } = s
  const { seat } = action
  switch (phase.type) {
    case 'claim': return answerClaim(s, phase, action, before, events)
    case 'steal': return answerSteal(s, phase, seat, action.type === 'steal', events)
    case 'flowerPick': return takeFlower(s, phase, action, events)
    case 'beforeDraw': return peek(s, phase, action, events)
    case 'peeked': return answerPeek(s, phase, action, events)
    case 'give': return answerGive(s, phase, seat, (action as { tiles: TileId[] }).tiles, events)
    case 'refuse':
      if (action.type !== 'refuse') return takeDiscard(s, phase.from, phase.tile, phase.claim, before, events)
      events.push({ type: 'rune', seat, rune: 'C3', target: phase.claim.seat })
      return nobodyClaims(s, phase.from, phase.next, phase.tile, 'discard', events)
    case 'pick':
      if (action.type === 'reroll') {
        phase.rerolled[seat] = true
        phase.offers[seat] = offerFor(s, seat, phase.runeType, phase.offers[seat])
      } else if (action.type === 'pick') {
        phase.picks[seat] = action.rune
        phase.targets[seat] = action.rune === 'C1' ? action.target! : null
        if (phase.picks.every((p) => p !== null)) finishPicks(s, phase, events)
      }
      return
    case 'turn':
      if (playRune(s, phase, action, events)) return
      if (action.type === 'discard') return discard(s, seat, action.tile, before, events)
      if (action.type === 'kong') { s.undo = null; return declareKong(s, seat, action.kind!, events) }
      if (action.type === 'flowerWin') return finish(s, seat, null, null, flowerScore(s, seat), events)
      if (action.type === 'win') return finish(s, seat, null, phase.drawn, ownWin(s, seat)!, events)
  }
  throw new Error('Unexpected action')
}

// ---------------------------------------------------------------- views

export interface PublicSeat {
  points: number
  handCount: number
  melds: TableMeld[]
  flowers: TileId[]
  late: TileId[]
  discards: TileId[]
  wind: number
  runes: RuneId[]
  target: Seat | null
  frozen: number
  /** Tiles shown by 仙女座事故 that are still in hand. */
  shown: TileId[]
}
export type PublicPhase =
  | { type: 'pick'; runeType: RuneType; offer: RuneId[]; canReroll: boolean; picked: boolean[] }
  | { type: 'steal' }
  | { type: 'turn'; seat: Seat; source: DrawSource }
  | { type: 'claim'; from: Seat; tile: TileId; source: ClaimSource }
  | { type: 'refuse'; from: Seat; by: Seat; tile: TileId }
  | { type: 'flowerPick'; seat: Seat }
  | { type: 'beforeDraw'; next: Seat }
  | { type: 'peeked'; seat: Seat; tiles?: TileId[] }
  | { type: 'give'; by: Seat; reason: 'swap' | 'emigrate' }
  | { type: 'handOver'; result: HandResult; winningHand: TileId[] | null }
  | { type: 'matchOver'; places: number[] }

export interface PlayerView {
  me: Seat
  hand: TileId[]
  /** The tile I just drew, if it is my turn. */
  drawn: TileId | null
  actions: SeatAction[]
  seats: PublicSeat[]
  wallCount: number
  dealer: Seat
  stolen: boolean
  dealerTerm: number
  terms: number
  roundWind: number
  handNo: number
  minFaan: number
  mode: 'normal' | 'rune'
  bans: { by: Seat; suit: Suit }[]
  /** My own rune uses, this hand and this match. */
  used: Uses
  usedMatch: Uses
  wonLast: boolean
  phase: PublicPhase
}

/** Everything one player may know. Nothing else should ever be sent to them. */
export function viewFor(s: MatchState, me: Seat): PlayerView {
  const mine = s.seats[me]
  return {
    me,
    hand: mine.hand,
    drawn: s.phase.type === 'turn' && s.phase.seat === me ? s.phase.drawn : null,
    actions: legalActions(s, me),
    seats: s.seats.map((p, i) => ({
      points: p.points, handCount: p.hand.length, melds: p.melds, flowers: p.flowers, late: p.late, discards: p.discards, wind: seatWind(s.dealer, i as Seat),
      runes: p.runes, target: p.target, frozen: p.frozen, shown: p.locked.filter((t) => p.hand.includes(t)),
    })),
    wallCount: s.wall.length,
    dealer: s.dealer, stolen: s.stolenFrom !== null, dealerTerm: s.dealerTerm, terms: s.config.length === 'east' ? 4 : 8,
    roundWind: s.roundWind, handNo: s.handNo, minFaan: s.config.minFaan, mode: s.config.mode ?? 'normal',
    bans: s.bans, used: mine.used, usedMatch: mine.usedMatch, wonLast: s.lastWinner === me,
    phase: publicPhase(s, me),
  }
}

function publicPhase(s: MatchState, me: Seat): PublicPhase {
  const { phase } = s
  switch (phase.type) {
    case 'pick': return { type: 'pick', runeType: phase.runeType, offer: phase.offers[me], canReroll: !phase.rerolled[me], picked: phase.picks.map((p) => p !== null) }
    case 'steal': return { type: 'steal' }
    case 'turn': return { type: 'turn', seat: phase.seat, source: phase.source }
    case 'claim': return { type: 'claim', from: phase.from, tile: phase.tile, source: phase.source }
    case 'refuse': return { type: 'refuse', from: phase.from, by: phase.claim.seat, tile: phase.tile }
    case 'flowerPick': return { type: 'flowerPick', seat: phase.seat }
    case 'beforeDraw': return { type: 'beforeDraw', next: phase.next }
    case 'peeked': return { type: 'peeked', seat: phase.seat, ...(phase.seat === me && { tiles: s.wall.slice(0, phase.count) }) }
    case 'give': return { type: 'give', by: phase.by, reason: phase.reason }
    case 'handOver': return { ...phase, winningHand: phase.result.type === 'win' ? s.seats[phase.result.winner].hand : null }
    case 'matchOver': return phase
  }
}

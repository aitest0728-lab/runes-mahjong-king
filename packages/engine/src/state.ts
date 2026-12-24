import type { PaymentStyle } from './points.ts'
import { synergyLevel } from './runes.ts'
import type { RuneId, RuneType, SynergyId } from './runes.ts'
import type { Score } from './score.ts'
import type { Kind, Meld, Seat, TileId } from './tiles.ts'

export const START_POINTS = 500
export const SEATS: readonly Seat[] = [0, 1, 2, 3]
export const B5_PAYMENT = 42
export const CAROUSEL_FAAN = 6
export const CAROUSEL_PASS = 60
export const FREEZE_TURNS = 5

export interface MatchConfig {
  seed: number[]
  length: 'east' | 'half'
  minFaan: number
  style: PaymentStyle
  mode?: 'normal' | 'rune'
  /** Online tables open a claim window after every discard, so that nobody learns who could claim. */
  holdClaims?: boolean
}

export interface TableMeld extends Meld { tiles: TileId[]; claimed: TileId | null; from: Seat | null }

/** Things counted against a limit. `steal` is 搶莊, `encore` is 安歌. */
export type UseKey = RuneId | 'steal' | 'encore'
export type Uses = Partial<Record<UseKey, number>>

export interface SeatState {
  points: number
  hand: TileId[]
  melds: TableMeld[]
  flowers: TileId[]
  discards: TileId[]
  runes: RuneId[]
  /** 指老虎's chosen opponent. */
  target: Seat | null
  /** Rune uses this hand and this match. */
  used: Uses
  usedMatch: Uses
  /** Tiles shown by 仙女座事故. */
  locked: TileId[]
  /** Turns left to skip with Market停. */
  frozen: number
  /** Flowers received after the deal. */
  late: TileId[]
  hadFlower: boolean
  /** 出銃 so far this 圈. */
  dealIns: number
  discardsMade: number
}

export type Suit = 0 | 1 | 2

export type Action =
  | { type: 'discard'; seat: Seat; tile: TileId }
  | { type: 'kong'; seat: Seat; kind?: Kind }
  | { type: 'win' | 'flowerWin' | 'pong' | 'pass'; seat: Seat }
  | { type: 'chow'; seat: Seat; tiles: [TileId, TileId]; across?: boolean }
  | { type: 'pick'; seat: Seat; rune: RuneId; target?: Seat }
  | { type: 'reroll' | 'steal' | 'refuse' | 'undo' | 'firm' | 'redraw' | 'siu' | 'freeze'; seat: Seat }
  | { type: 'peek'; seat: Seat; flower: TileId }
  | { type: 'take'; seat: Seat; tile: TileId }
  | { type: 'takeFlower'; seat: Seat; from: Seat; tile: TileId }
  | { type: 'snatch'; seat: Seat; tile: TileId }
  | { type: 'ban'; seat: Seat; suit: Suit }
  | { type: 'carousel'; seat: Seat; score: number }
  /** Offered with an empty `tiles`; the player fills in their choice. */
  | { type: 'swap' | 'give' | 'reveal' | 'emigrate'; seat: Seat; tiles: TileId[] }
  /** From the table itself: deal the next hand, or close a claim window nobody can answer. */
  | { type: 'next' }
  | { type: 'close' }
export type SeatAction = Exclude<Action, { type: 'next' | 'close' }>

/** A rune that lowered what was paid: 超陰鼠, 指老虎 or 花遮. */
export interface Adjustment { rune: RuneId; seat: Seat; from: number; to: number; tiles?: TileId[] }

export type HandResult =
  | { type: 'draw'; change: number[] }
  | {
    type: 'win'; winner: Seat; discarder: Seat | null; winTile: TileId | null; score: Score; change: number[]
    /** 番 actually paid, after the adjustments. */
    paidFaan?: number
    adjustments?: Adjustment[]
    /** Set when 連敗節奏 paid out. */
    comeback?: Seat
  }

export type ClaimSource = 'discard' | 'addedKong' | 'concealedKong'
export type DrawSource = 'deal' | 'wall' | 'kong' | 'swap' | 'claim'

export type Phase =
  | { type: 'pick'; runeType: RuneType; offers: RuneId[][]; shown: RuneId[][]; rerolled: boolean[]; picks: (RuneId | null)[]; targets: (Seat | null)[] }
  | { type: 'steal'; candidates: Seat[]; answers: (boolean | null)[] }
  | { type: 'turn'; seat: Seat; drawn: TileId | null; source: DrawSource; afterPong?: boolean }
  | { type: 'claim'; from: Seat; next: Seat; tile: TileId; source: ClaimSource; options: SeatAction[][]; answers: (SeatAction | null)[] }
  | { type: 'refuse'; from: Seat; next: Seat; tile: TileId; claim: SeatAction }
  | { type: 'flowerPick'; seat: Seat; tile: TileId }
  | { type: 'beforeDraw'; next: Seat; asking: Seat[] }
  | { type: 'peeked'; seat: Seat; next: Seat; count: number }
  | { type: 'give'; by: Seat; reason: 'swap' | 'emigrate'; sent: TileId[]; asked: Seat[]; given: (TileId[] | null)[] }
  | { type: 'handOver'; result: HandResult }
  | { type: 'matchOver'; places: number[] }
export type PhaseOf<T extends Phase['type']> = Extract<Phase, { type: T }>

export interface MatchState {
  config: MatchConfig
  seats: SeatState[]
  wall: TileId[]
  /** Flowers used up by 花心蘿蔔. */
  spent: TileId[]
  dealer: Seat
  /** The real dealer while someone else holds the seat through 搶莊. */
  stolenFrom: Seat | null
  dealerTerm: number
  roundWind: number
  handNo: number
  discardCount: number
  lastDiscard: { seat: Seat; kind: Kind } | null
  lastWinner: Seat | null
  /** Suits banned by 甕中之鱉 this hand. */
  bans: { by: Seat; suit: Suit }[]
  /** Extra draw-and-discard actions earned with FB愛. */
  firm: { seat: Seat; left: number } | null
  /** What 遲了悔改 would go back to. */
  undo: { seat: Seat; kind: 'discard' | 'claim'; before: MatchState } | null
  phase: Phase
}

export type GameEvent =
  | { type: 'deal' }
  | { type: 'draw'; seat: Seat }
  | { type: 'flower'; seat: Seat; tile: TileId }
  | { type: 'discard'; seat: Seat; tile: TileId }
  | { type: 'chow' | 'pong' | 'kong'; seat: Seat }
  | { type: 'rune'; seat: Seat; rune: RuneId | 'steal'; target?: Seat; amount?: number; suit?: Suit }
  | { type: 'handOver'; result: HandResult }
  | { type: 'matchOver'; places: number[] }

export function newSeat(): SeatState {
  return { points: START_POINTS, runes: [], target: null, usedMatch: {}, dealIns: 0, ...freshHand() }
}
export const freshHand = () => ({
  hand: [] as TileId[], melds: [] as TableMeld[], flowers: [] as TileId[], discards: [] as TileId[],
  used: {} as Uses, locked: [] as TileId[], frozen: 0, late: [] as TileId[], hadFlower: false, discardsMade: 0,
})

export function cloneState(s: MatchState): MatchState {
  return {
    ...s,
    seats: s.seats.map((p) => ({
      ...p, hand: p.hand.slice(), melds: p.melds.slice(), flowers: p.flowers.slice(), discards: p.discards.slice(),
      locked: p.locked.slice(), late: p.late.slice(), used: { ...p.used }, usedMatch: { ...p.usedMatch },
    })),
    wall: s.wall.slice(), spent: s.spent.slice(), bans: s.bans.slice(), firm: s.firm && { ...s.firm }, phase: clonePhase(s.phase),
  }
}
function clonePhase(phase: Phase): Phase {
  switch (phase.type) {
    case 'claim': return { ...phase, answers: phase.answers.slice() }
    case 'pick': return { ...phase, offers: phase.offers.slice(), shown: phase.shown.slice(), rerolled: phase.rerolled.slice(), picks: phase.picks.slice(), targets: phase.targets.slice() }
    case 'steal': return { ...phase, answers: phase.answers.slice() }
    case 'beforeDraw': return { ...phase, asking: phase.asking.slice() }
    case 'give': return { ...phase, given: phase.given.slice() }
    default: return { ...phase }
  }
}

export const after = (seat: Seat, steps = 1): Seat => ((seat + steps) % 4) as Seat
export const turnsFrom = (from: Seat, seat: Seat): number => (seat - from + 4) % 4
export const seatWind = (dealer: Seat, seat: Seat): number => turnsFrom(dealer, seat)

export const has = (p: SeatState, rune: RuneId): boolean => p.runes.includes(rune)
export const synergy = (p: SeatState, id: SynergyId): 0 | 3 | 4 => synergyLevel(p.runes, id)
export const unlocked = (p: SeatState): TileId[] => (p.locked.length === 0 ? p.hand : p.hand.filter((t) => !p.locked.includes(t)))

/** Flowers held, with 花花世界 counting late ones twice. */
export function flowerCount(p: SeatState): number {
  return p.flowers.length + (synergy(p, 'flowers') ? p.flowers.filter((f) => p.late.includes(f)).length : 0)
}

const usedOf = (p: SeatState, key: UseKey) => p.used[key] ?? 0
const matchUses = (p: SeatState, key: UseKey) => p.usedMatch[key] ?? 0
export const usesLeft = (p: SeatState, key: UseKey, limit: number): boolean => usedOf(p, key) < limit
export const matchUsesLeft = (p: SeatState, key: UseKey, limit: number): boolean => matchUses(p, key) < limit
export const encoreLeft = (p: SeatState): boolean => synergy(p, 'songs') === 4 && matchUses(p, 'encore') === 0
export function spend(p: SeatState, key: UseKey) {
  p.used[key] = usedOf(p, key) + 1
  p.usedMatch[key] = matchUses(p, key) + 1
}

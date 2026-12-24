import type { GameEvent, PlayerView, RuneId, SeatAction } from '@rmk/engine'

export interface Settings {
  mode: 'normal' | 'rune'
  length: 'east' | 'half'
  minFaan: 1 | 3 | 5
  style: 'full' | 'half'
  /** Fill empty seats with bots. */
  bots: boolean
  turnSeconds: 10 | 15 | 30 | 60
}
export const DEFAULT_SETTINGS: Settings = { mode: 'rune', length: 'east', minFaan: 3, style: 'full', bots: true, turnSeconds: 15 }

export type RoomKind = 'friends' | 'normal'

/** From a player to the room. */
export type ClientMessage =
  | { t: 'settings'; settings: Settings }
  | { t: 'start' }
  | { t: 'act'; seq: number; action: SeatAction }
  /** Ready for the next hand. */
  | { t: 'ready' }
  /** Starting the 旋轉木馬 ride, which needs more time than a turn. */
  | { t: 'ride' }
  /** Back to the lobby after a match. */
  | { t: 'again' }
  | { t: 'leave' }

export type RoomError = 'full' | 'started' | 'host-only' | 'need-four' | 'stale' | 'illegal' | 'bad-message' | 'not-in-room'

export interface SeatInfo { /** For looking up their profile. Null for bots. */ id: string | null; name: string; icon: string; bot: boolean; connected: boolean; ready: boolean }
export interface RoomInfo {
  code: string
  kind: RoomKind
  settings: Settings
  status: 'lobby' | 'playing' | 'done'
  host: number
  you: number
  seats: (SeatInfo | null)[]
}
export interface GameInfo { seq: number; view: PlayerView; events: GameEvent[]; /** Milliseconds I have left, or null when I have nothing to do. */ left: number | null }

/** From the room to a player. Everything they may know, and nothing else. */
export type ServerMessage =
  | { t: 'state'; room: RoomInfo; game: GameInfo | null }
  | { t: 'error'; error: RoomError }
  /** From the queue: a table is ready. */
  | { t: 'matched'; code: string }
  | { t: 'waiting'; players: number; botsIn: number }

export interface MatchReport {
  code: string
  kind: RoomKind
  mode: Settings['mode']
  length: Settings['length']
  startedAt: number
  endedAt: number
  players: ({ seat: number; userId: string | null; points: number; place: number; runes: RuneId[] } & Tally)[]
}

/** What a player did in one match, for their profile. */
export interface Tally {
  hands: number
  wins: number
  selfDraws: number
  /** 出銃 */
  dealIns: number
  bestFaan: number
  /** How many times each type of 糊 was part of a win. */
  patterns: Record<string, number>
}
export const newTally = (): Tally => ({ hands: 0, wins: 0, selfDraws: 0, dealIns: 0, bestFaan: 0, patterns: {} })

const has = <T>(list: readonly T[], value: unknown): value is T => list.includes(value as T)
export function validSettings(s: unknown): s is Settings {
  if (typeof s !== 'object' || s === null) return false
  const x = s as Record<string, unknown>
  return has(['normal', 'rune'], x.mode) && has(['east', 'half'], x.length) && has([1, 3, 5], x.minFaan) && has(['full', 'half'], x.style)
    && typeof x.bots === 'boolean' && has([10, 15, 30, 60], x.turnSeconds)
}

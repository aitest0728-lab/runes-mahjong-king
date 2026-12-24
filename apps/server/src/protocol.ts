import type { GameEvent, PlayerView, RuneId, SeatAction } from '@rmk/engine'

export interface Settings {
  mode: 'normal' | 'rune'
  length: 'east' | 'half'
  minFaan: 1 | 3 | 5
  style: 'full' | 'half'
  /** Fill empty seats with bots. */
  bots: boolean
  /** Never more than 20. Each player also gets SPARE_TIME once a hand. */
  turnSeconds: 10 | 15 | 20
}
export const DEFAULT_SETTINGS: Settings = { mode: 'rune', length: 'east', minFaan: 3, style: 'full', bots: true, turnSeconds: 20 }

/** Extra milliseconds each player has per hand, used only when a turn runs over. */
export const SPARE_TIME = 5_000
/** Milliseconds to answer, for everything except an ordinary turn. */
export const ANSWER_LIMITS: Record<string, number> = { pick: 21_000, steal: 10_000, claim: 8_000, refuse: 6_000, beforeDraw: 8_000, peeked: 10_000, flowerPick: 10_000, give: 20_000 }

/** How many preset chat lines there are. Only their numbers are ever sent, so nobody can send free text. */
export const CHAT_COUNT = 32
/** Milliseconds between two lines from one player. */
export const CHAT_WAIT = 3_000

export type RoomKind = 'friends' | 'normal' | 'ranked'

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
  /** One of the preset chat lines, by number. */
  | { t: 'say'; line: number }

export type RoomError = 'full' | 'started' | 'host-only' | 'need-four' | 'stale' | 'illegal' | 'bad-message' | 'not-in-room'
  /** Ranked: somebody never sat down, so the table was cancelled. */
  | 'no-show'

export interface SeatInfo { /** For looking up their profile. Null for bots. */ id: string | null; name: string; icon: string; bot: boolean; connected: boolean; ready: boolean }
export interface RoomInfo {
  code: string
  kind: RoomKind
  settings: Settings
  status: 'lobby' | 'playing' | 'done'
  host: number
  you: number
  seats: (SeatInfo | null)[]
  /** After a ranked match: where each seat stood on the ladder, before and after. */
  ranked: RankMove[] | null
}
export interface RankMove { seat: number; before: number; after: number }
export interface GameInfo { seq: number; view: PlayerView; events: GameEvent[]; /** Milliseconds I have left, or null when I have nothing to do. */ left: number | null; /** How much of that is spare time, used only after the turn's own time. */ spare: number }

/** From the room to a player. Everything they may know, and nothing else. */
export type ServerMessage =
  | { t: 'state'; room: RoomInfo; game: GameInfo | null }
  | { t: 'error'; error: RoomError }
  /** Someone said a preset line. */
  | { t: 'said'; seat: number; line: number }
  /** From the queue: a table is ready. */
  | { t: 'matched'; code: string }
  | { t: 'waiting'; players: number; /** Null in ranked, where bots never fill in. */ botsIn: number | null }

export interface MatchReport {
  code: string
  kind: RoomKind
  mode: Settings['mode']
  length: Settings['length']
  startedAt: number
  endedAt: number
  players: ({ seat: number; userId: string | null; points: number; place: number; runes: RuneId[]; /** A person who was away when the match ended. */ absent: boolean } & Tally)[]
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
    && typeof x.bots === 'boolean' && has([10, 15, 20], x.turnSeconds)
}

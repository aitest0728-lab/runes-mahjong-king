/**
 * Tile kinds: 0-8 筒, 9-17 索, 18-26 萬, 27-30 東南西北, 31-33 中發白,
 * 34-37 春夏秋冬, 38-41 梅蘭菊竹.
 * Tile ids: 0-135 are four copies of each playing kind, 136-143 the flowers.
 */
export type Kind = number
export type TileId = number
export type Seat = 0 | 1 | 2 | 3

export type MeldType = 'chow' | 'pong' | 'kong'
/** `kind` is the lowest tile of a chow, or the repeated tile. */
export interface Meld { type: MeldType; kind: Kind; concealed: boolean }

export const PLAY_KINDS = 34
export const TILE_COUNT = 144
export const EAST = 27
export const RED = 31

export const kindOf = (id: TileId): Kind => (id < 136 ? id >> 2 : id - 102)
export const isFlower = (id: TileId): boolean => id >= 136
export const isHonour = (kind: Kind): boolean => kind >= EAST
export const isTerminal = (kind: Kind): boolean => kind < EAST && (kind % 9 === 0 || kind % 9 === 8)
export const suitOf = (kind: Kind): number => (kind < EAST ? Math.floor(kind / 9) : 3)

export function meldKinds(m: Meld): Kind[] {
  if (m.type === 'chow') return [m.kind, m.kind + 1, m.kind + 2]
  return Array<Kind>(m.type === 'kong' ? 4 : 3).fill(m.kind)
}

export function countKinds(kinds: Iterable<Kind>): number[] {
  const counts = Array<number>(PLAY_KINDS).fill(0)
  for (const kind of kinds) counts[kind]++
  return counts
}

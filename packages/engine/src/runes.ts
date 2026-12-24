import { EAST, isTerminal } from './tiles.ts'
import type { Kind, Seat } from './tiles.ts'

export type RuneType = 'A' | 'B' | 'C' | 'D'
export const RUNE_TYPES: readonly RuneType[] = ['A', 'B', 'C', 'D']

export const RUNES = {
  A1: '跟尾狗', A2: '花心蘿蔔', A3: '日本麻雀', A4: '上和你', A5: '二四六', A6: 'FB愛', A7: '柒少陣',
  B1: '為食貓', B2: '河北採花', B3: '美國麻雀俠', B4: '遲了悔改', B5: '連敗節奏', B6: '仙女座事故',
  C1: '指老虎', C2: '花遮', C3: '印度麻雀', C4: '阿修攞', C5: '不了', C6: '甕中之鱉', C7: 'SIUUUUU',
  D1: '超陰鼠', D2: '小野六花', D3: '歐洲麻雀', D4: 'Market停', D5: '白搭牌', D6: '旋轉木馬', D7: '我要挑你機',
} as const
export type RuneId = keyof typeof RUNES
export const RUNE_IDS = Object.keys(RUNES) as RuneId[]

export type SynergyId = 'animals' | 'flowers' | 'world' | 'trio' | 'songs'
export const SYNERGIES: Record<SynergyId, { name: string; runes: RuneId[] }> = {
  animals: { name: '動物大都會', runes: ['A1', 'B1', 'C1', 'D1'] },
  flowers: { name: '花花世界', runes: ['A2', 'B2', 'C2', 'D2'] },
  world: { name: '世界巡迴', runes: ['A3', 'B3', 'C3', 'D3'] },
  trio: { name: 'The man the boy and him', runes: ['A4', 'B4', 'C4', 'D4'] },
  songs: { name: '歌謠祭', runes: ['A6', 'B6', 'C6', 'D6'] },
}
export const SYNERGY_IDS = Object.keys(SYNERGIES) as SynergyId[]

/** 0 when inactive, otherwise 3 or 4. */
export function synergyLevel(runes: readonly RuneId[], id: SynergyId): 0 | 3 | 4 {
  let held = 0
  for (const rune of SYNERGIES[id].runes) if (runes.includes(rune)) held++
  return held >= 4 ? 4 : held === 3 ? 3 : 0
}

const DEALER_RUNES: readonly RuneId[] = ['B3', 'C6', 'D3', 'D5']
interface OfferContext { seat: Seat; term: number; terms: number; runes: readonly RuneId[]; stealLeft: boolean }

/** Dealer-only runes are kept from players who could never use them. */
export function offerable(rune: RuneId, { seat, term, terms, runes, stealLeft }: OfferContext): boolean {
  if (!DEALER_RUNES.includes(rune)) return true
  for (let t = term; t < terms; t++) if (t % 4 === seat) return true
  const holds = (...wanted: RuneId[]) => wanted.every((r) => runes.includes(r))
  if (rune === 'C6') return holds('A6', 'B6')
  if (rune === 'D3') return holds('A3', 'B3', 'C3')
  if (rune === 'D5') return stealLeft && synergyLevel(runes, 'songs') > 0
  return false
}

/** 番 that depend only on which tiles are in the winning hand. */
export function tileBonus(runes: readonly RuneId[], kinds: readonly Kind[]): { id: RuneId; faan: number }[] {
  const lines: { id: RuneId; faan: number }[] = []
  if (runes.includes('A3') && !kinds.some(isTerminal)) lines.push({ id: 'A3', faan: synergyLevel(runes, 'world') ? 2 : 1 })
  if (runes.includes('A5')) {
    const count = (rank: number) => kinds.filter((kind) => kind < EAST && kind % 9 === rank - 1).length
    const sets = Math.min(count(2), count(4), count(6))
    if (sets > 0) lines.push({ id: 'A5', faan: sets })
  }
  return lines
}

/** 超陰鼠: neighbours wrap around within a suit, the winds and the dragons. */
export function areNeighbours(a: Kind, b: Kind): boolean {
  const ring = (kind: Kind) => (kind < 27 ? [Math.floor(kind / 9) * 9, 9] : kind < 31 ? [27, 4] : [31, 3])
  const [start, size] = ring(a)
  if (b < start || b >= start + size) return false
  const gap = (a - b + size) % size
  return gap === 1 || gap === size - 1
}

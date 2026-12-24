import { EAST } from './tiles.ts'
import type { Meld } from './tiles.ts'

/**
 * How many tiles a hand still needs, using a small table per suit:
 * table[m * 2 + p] = fewest missing tiles to hold m sets and p pairs in that suit.
 */
type GroupTable = Uint8Array
const FAR = 99
const caches = { chows: new Map<number, GroupTable>(), pongs: new Map<number, GroupTable>(), honours: new Map<number, GroupTable>() }

function groupTable(counts: number[], start: number, length: number, chows: boolean): GroupTable {
  const cache = length === 7 ? caches.honours : chows ? caches.chows : caches.pongs
  let key = 0
  for (let i = 0; i < length; i++) key = key * 5 + counts[start + i]
  let table = cache.get(key)
  if (!table) {
    table = buildTable(counts.slice(start, start + length), chows)
    cache.set(key, table)
  }
  return table
}

/** Walks the ranks in order, remembering chows begun one and two ranks ago. */
function buildTable(counts: number[], chows: boolean): GroupTable {
  let layer = new Map<number, number>([[0, 0]])
  const last = counts.length - 1
  counts.forEach((have, rank) => {
    const next = new Map<number, number>()
    for (const [state, cost] of layer) {
      const twoAgo = Math.floor(state / 250)
      const oneAgo = Math.floor(state / 50) % 5
      const sets = Math.floor(state / 10) % 5
      const pairs = state % 10
      const maxNew = chows && rank <= last - 2 ? 4 - sets : 0
      for (let begun = 0; begun <= maxNew; begun++) {
        for (let pong = 0; pong <= 1; pong++) {
          if (sets + begun + pong > 4) continue
          for (let pair = 0; pair <= 1 - pairs; pair++) {
            const target = twoAgo + oneAgo + begun + pong * 3 + pair * 2
            if (target > 4) continue
            const to = oneAgo * 250 + begun * 50 + (sets + begun + pong) * 10 + pairs + pair
            const total = cost + Math.max(0, target - have)
            if (total < (next.get(to) ?? FAR)) next.set(to, total)
          }
        }
      }
    }
    layer = next
  })
  const table = new Uint8Array(10).fill(FAR)
  for (const [state, cost] of layer) {
    if (state >= 50) continue // a chow is still unfinished
    const slot = Math.floor(state / 10) * 2 + (state % 10)
    table[slot] = Math.min(table[slot], cost)
  }
  return table
}

export type Shape = 'any' | 'pongs' | { flush: number } | { without: number }

/** Tiles still needed to finish a standard hand (0 = complete). */
export function tilesNeeded(counts: number[], melds: number, shape: Shape = 'any'): number {
  const need = 4 - melds
  let total: number[] | Uint8Array | null = null
  for (let group = 0; group < 4; group++) {
    if (typeof shape === 'object' && group < 3 && ('flush' in shape ? group !== shape.flush : group === shape.without)) continue
    const table = group === 3 ? groupTable(counts, EAST, 7, false) : groupTable(counts, group * 9, 9, shape !== 'pongs')
    if (!total) { total = table; continue }
    const merged: number[] = Array(10).fill(FAR)
    for (let m = 0; m <= need; m++) {
      for (let n = 0; n + m <= need; n++) {
        const a0 = total[m * 2], a1 = total[m * 2 + 1], b0 = table[n * 2], b1 = table[n * 2 + 1]
        const slot = (m + n) * 2
        if (a0 + b0 < merged[slot]) merged[slot] = a0 + b0
        const paired = Math.min(a0 + b1, a1 + b0)
        if (paired < merged[slot + 1]) merged[slot + 1] = paired
      }
    }
    total = merged
  }
  return total![need * 2 + 1]
}

/** Tiles still needed for 柒少陣 (1 順子 + 1 triplet + 4 different pairs). */
export function smallNeeded(counts: number[], melds: readonly Meld[]): number {
  const chowMelds = melds.filter((m) => m.type === 'chow').length
  const pongMelds = melds.filter((m) => m.type === 'pong')
  if (chowMelds > 1 || pongMelds.length > 1 || chowMelds + pongMelds.length !== melds.length) return FAR
  const tripletKinds: number[] = []
  if (pongMelds.length === 0) for (let kind = 0; kind < 34; kind++) if (counts[kind] >= 1) tripletKinds.push(kind)
  if (tripletKinds.length === 0) tripletKinds.push(-1)
  const chowStarts: number[] = []
  if (chowMelds === 0) {
    for (let kind = 0; kind < EAST; kind++) if (kind % 9 <= 6 && counts[kind] + counts[kind + 1] + counts[kind + 2] > 0) chowStarts.push(kind)
  }
  if (chowStarts.length === 0) chowStarts.push(-1)

  let best = FAR
  const rest = counts.slice()
  for (const triplet of tripletKinds) {
    // With nothing to build a triplet on, turning a single into one costs 2.
    let tripletCost = pongMelds.length === 1 ? 0 : 2
    const keptTriplet = triplet >= 0 ? rest[triplet] : 0
    if (triplet >= 0) { tripletCost = Math.max(0, 3 - keptTriplet); rest[triplet] = Math.max(0, keptTriplet - 3) }
    const blocked = triplet >= 0 ? triplet : pongMelds[0]?.kind
    for (const chow of chowStarts) {
      let cost = tripletCost + (chow < 0 && chowMelds === 0 ? 3 : 0)
      const used: number[] = []
      if (chow >= 0) for (let kind = chow; kind < chow + 3; kind++) { if (rest[kind] > 0) { rest[kind]--; used.push(kind) } else cost++ }
      let pairs = 0
      let singles = 0
      for (let kind = 0; kind < 34; kind++) {
        if (rest[kind] >= 2) pairs++
        else if (rest[kind] === 1 && kind !== blocked) singles++
      }
      const missing = Math.max(0, 4 - pairs)
      cost += missing + Math.max(0, missing - singles)
      for (const kind of used) rest[kind]++
      if (cost < best) best = cost
    }
    if (triplet >= 0) rest[triplet] = keptTriplet
  }
  return best
}

import { smallNeeded, tilesNeeded } from './distance.ts'
import type { RuneId } from './runes.ts'
import { countKinds, EAST, isHonour, isTerminal, meldKinds, PLAY_KINDS, RED, suitOf } from './tiles.ts'
import type { Kind, Meld } from './tiles.ts'

export const MAX_FAAN = 10

export type PatternId =
  | 'allChows' | 'selfDraw' | 'concealed' | 'noFlowers' | 'seatFlower' | 'flowerSet' | 'dragon'
  | 'seatWind' | 'roundWind' | 'robKong' | 'lastTile' | 'kongDraw' | 'mixedTerminals' | 'allPongs'
  | 'halfFlush' | 'fullFlush' | 'smallDragons' | 'bigDragons' | 'smallWinds' | 'bigWinds'
  | 'allHonours' | 'allTerminals' | 'nineGates' | 'thirteenOrphans' | 'fourConcealedPongs'
  | 'fourKongs' | 'heavenly' | 'earthly' | 'sevenFlowers' | 'eightFlowers'

export interface Pattern { id: PatternId | RuneId; faan: number }
export interface Score { faan: number; patterns: Pattern[] }

/** 番 that runes add on top of a finished hand. 柒少陣 (A7) is a hand of its own, so it is not here. */
const RUNE_EXTRAS: ReadonlySet<string> = new Set<RuneId>(['A3', 'A5', 'B1', 'B6', 'D2'])

/** 番 of the hand itself, without rune extras. Only these count towards the minimum. */
export const handFaan = (score: Score): number =>
  Math.min(MAX_FAAN, score.patterns.reduce((sum, p) => sum + (RUNE_EXTRAS.has(p.id) ? 0 : p.faan), 0))

export interface WinContext {
  /** Tiles in hand including the winning tile, without exposed melds or flowers. */
  concealed: Kind[]
  melds: Meld[]
  flowers: Kind[]
  winTile: Kind
  selfDraw: boolean
  /** 0-3 for 東南西北. */
  seatWind: number
  roundWind: number
  robKong: boolean
  lastTile: boolean
  kongDraw: boolean
  heavenly: boolean
  earthly: boolean
  /** A flower was received this hand, even if it is gone now. */
  hadFlower?: boolean
  /** 柒少陣: 1 順子 + 4 pairs + 1 triplet also wins. */
  smallFormation?: boolean
  /** 白搭牌: 紅中 in hand stands for any other tile and never scores as 番子. */
  wildRed?: boolean
  /** Extra 番 that depend on the finished hand. */
  tileBonus?: (kinds: Kind[]) => Pattern[]
  /** Extra 番 already certain. */
  extra?: Pattern[]
  /** The hand's own 番 needed to win. With 白搭牌, a tile that reaches it beats one that only pays more. */
  minFaan?: number
}

interface HandSet { type: 'chow' | 'pong' | 'kong'; kind: Kind; hidden: boolean }
interface Reading { pair: Kind; sets: HandSet[]; /** Only in 柒少陣. */ morePairs?: Kind[] }

/** The best-scoring reading of a complete hand, or null if it is not complete. */
export function scoreHand(ctx: WinContext): Score | null {
  return ctx.wildRed && ctx.concealed.includes(RED) ? scoreWithWilds(ctx) : scoreExact(ctx)
}

function scoreExact(ctx: WinContext): Score | null {
  const counts = countKinds(ctx.concealed)
  if (ctx.melds.length === 0 && isThirteenOrphans(counts)) return limit('thirteenOrphans')

  let best: Score | null = null
  const found = readings(counts, ctx.melds)
  if (ctx.smallFormation) found.push(...smallReadings(counts, ctx.melds))
  for (const reading of found) {
    const score = scoreReading(reading, counts, ctx)
    if (!best || score.faan > best.faan) best = score
  }
  if (!best || best.faan === MAX_FAAN) return best
  const bonus = [...(ctx.tileBonus?.([...ctx.concealed, ...ctx.melds.flatMap(meldKinds)]) ?? []), ...(ctx.extra ?? [])]
  return addLines(best, bonus)
}

export function addLines(score: Score, lines: Pattern[]): Score {
  if (lines.length === 0) return score
  const faan = lines.reduce((sum, line) => sum + line.faan, score.faan)
  return { faan: Math.min(faan, MAX_FAAN), patterns: [...score.patterns, ...lines] }
}

/** Tries every useful tile for each 紅中 and keeps the best result. */
function scoreWithWilds(ctx: WinContext): Score | null {
  const fixed = ctx.concealed.filter((kind) => kind !== RED)
  const wilds = ctx.concealed.length - fixed.length
  const counts = countKinds(fixed)
  if (ctx.melds.length === 0 && ctx.concealed.length === 14) {
    const orphans = fixed.every((kind) => isHonour(kind) || isTerminal(kind))
    if (orphans && fixed.length - new Set(fixed).size <= 1) return limit('thirteenOrphans')
  }
  let best: Score | null = null
  const valid = (score: Score) => handFaan(score) >= (ctx.minFaan ?? 0)
  const better = (a: Score, b: Score) => (valid(a) === valid(b) ? a.faan > b.faan : valid(a))
  const winTile = ctx.winTile === RED ? -1 : ctx.winTile
  const search = (needed: (counts: number[]) => number, left: number, from: Kind, chosen: Kind[]) => {
    if (needed(counts) !== left) return
    if (left === 0) {
      const score = scoreExact({ ...ctx, winTile, concealed: [...fixed, ...chosen] })
      if (score && (!best || better(score, best))) best = score
      return
    }
    for (let kind = from; kind < PLAY_KINDS; kind++) {
      if (kind === RED || counts[kind] >= 4) continue
      counts[kind]++
      search(needed, left - 1, kind, [...chosen, kind])
      counts[kind]--
    }
  }
  search((c) => tilesNeeded(c, ctx.melds.length), wilds, 0, [])
  if (ctx.smallFormation) search((c) => smallNeeded(c, ctx.melds), wilds, 0, [])
  return best
}

/** Every way to read the hand as 1 順子 + 1 triplet + 4 different pairs. */
function smallReadings(counts: number[], melds: Meld[]): Reading[] {
  if (smallNeeded(counts, melds) !== 0) return []
  const found: Reading[] = []
  const exposed: HandSet[] = melds.map((m) => ({ type: m.type, kind: m.kind, hidden: false }))
  const chows = exposed.some((s) => s.type === 'chow') ? [-1] : Array.from({ length: EAST }, (_, k) => k).filter((k) => k % 9 <= 6)
  const triplets = exposed.some((s) => s.type === 'pong') ? [-1] : Array.from({ length: PLAY_KINDS }, (_, k) => k)
  for (const chow of chows) for (const triplet of triplets) {
    const rest = counts.slice()
    const sets = [...exposed]
    if (chow >= 0) { for (const step of [0, 1, 2]) rest[chow + step]--; sets.push({ type: 'chow', kind: chow, hidden: true }) }
    if (triplet >= 0) { rest[triplet] -= 3; sets.push({ type: 'pong', kind: triplet, hidden: true }) }
    if (rest.some((n) => n !== 0 && n !== 2)) continue
    const pairs = rest.flatMap((n, kind) => (n === 2 ? [kind] : []))
    if (pairs.length === 4) found.push({ pair: pairs[0], morePairs: pairs.slice(1), sets })
  }
  return found
}

/** 花糊: 7 flowers is an optional win, 8 an automatic one. */
export function scoreFlowers(count: number): Score | null {
  if (count >= 8) return limit('eightFlowers')
  if (count === 7) return { faan: 3, patterns: [{ id: 'sevenFlowers', faan: 3 }] }
  return null
}

export function isThirteenOrphans(counts: number[]): boolean {
  let total = 0
  for (let kind = 0; kind < PLAY_KINDS; kind++) {
    const wanted = isHonour(kind) || isTerminal(kind)
    if (wanted !== counts[kind] > 0) return false
    total += counts[kind]
  }
  return total === 14
}

const limit = (id: PatternId): Score => ({ faan: MAX_FAAN, patterns: [{ id, faan: MAX_FAAN }] })

function readings(counts: number[], melds: Meld[]): Reading[] {
  const exposed: HandSet[] = melds.map((m) => ({ type: m.type, kind: m.kind, hidden: m.concealed }))
  const need = 4 - melds.length
  const found: Reading[] = []
  const rest = counts.slice()

  const search = (from: Kind, sets: HandSet[], pair: Kind) => {
    let kind = from
    while (kind < PLAY_KINDS && rest[kind] === 0) kind++
    if (kind === PLAY_KINDS) {
      if (sets.length === need) found.push({ pair, sets: [...exposed, ...sets] })
      return
    }
    if (sets.length === need) return
    if (rest[kind] >= 3) {
      rest[kind] -= 3
      search(kind, [...sets, { type: 'pong', kind, hidden: true }], pair)
      rest[kind] += 3
    }
    if (kind < EAST && kind % 9 <= 6 && rest[kind + 1] > 0 && rest[kind + 2] > 0) {
      rest[kind]--, rest[kind + 1]--, rest[kind + 2]--
      search(kind, [...sets, { type: 'chow', kind, hidden: true }], pair)
      rest[kind]++, rest[kind + 1]++, rest[kind + 2]++
    }
  }

  for (let pair = 0; pair < PLAY_KINDS; pair++) {
    if (rest[pair] < 2) continue
    rest[pair] -= 2
    search(0, [], pair)
    rest[pair] += 2
  }
  return found
}

function scoreReading({ pair, sets, morePairs }: Reading, counts: number[], ctx: WinContext): Score {
  const chows = sets.filter((s) => s.type === 'chow')
  const triplets = sets.filter((s) => s.type !== 'chow')
  const kinds = [pair, ...(morePairs ?? []), ...sets.map((s) => s.kind)]
  const suits = new Set(kinds.filter((x) => !isHonour(x)).map(suitOf))
  const hasHonours = kinds.some(isHonour)
  const closed = ctx.melds.every((m) => m.concealed)
  const onlyPongs = chows.length === 0 && !morePairs
  const winds = triplets.filter((s) => s.kind >= EAST && s.kind < RED).length
  const dragons = triplets.filter((s) => s.kind >= RED && !(ctx.wildRed && s.kind === RED)).length

  // A triplet finished by someone else's discard is not concealed. If the tile
  // could also have finished the pair, that reading is preferred.
  const hiddenTriplets = triplets.filter(
    (s) => s.hidden && (ctx.selfDraw || s.type === 'kong' || s.kind !== ctx.winTile || pair === ctx.winTile),
  ).length

  if (ctx.heavenly) return limit('heavenly')
  if (ctx.earthly) return limit('earthly')
  if (winds === 4) return limit('bigWinds')
  if (suits.size === 0) return limit('allHonours')
  if (onlyPongs && kinds.every(isTerminal)) return limit('allTerminals')
  if (triplets.filter((s) => s.type === 'kong').length === 4) return limit('fourKongs')
  if (hiddenTriplets === 4) return limit('fourConcealedPongs')
  if (ctx.melds.length === 0 && suits.size === 1 && !hasHonours && isNineGates(counts, suitOf(pair))) return limit('nineGates')

  const patterns: Pattern[] = []
  const add = (id: Pattern['id'], faan: number) => { if (faan > 0) patterns.push({ id, faan }) }

  const smallWinds = winds === 3 && pair >= EAST && pair < RED
  const smallDragons = dragons === 2 && pair >= RED && !morePairs
  if (dragons === 3) add('bigDragons', 8)
  else if (smallDragons) add('smallDragons', 5)
  else add('dragon', dragons)
  if (smallWinds) add('smallWinds', 6)
  else {
    add('seatWind', triplets.some((s) => s.kind === EAST + ctx.seatWind) ? 1 : 0)
    add('roundWind', triplets.some((s) => s.kind === EAST + ctx.roundWind) ? 1 : 0)
  }

  if (suits.size === 1) hasHonours ? add('halfFlush', 3) : add('fullFlush', 7)
  if (onlyPongs) add('allPongs', 3)
  if (chows.length === 4) add('allChows', 1)
  if (onlyPongs && kinds.every((x) => isHonour(x) || isTerminal(x))) add('mixedTerminals', 1)
  if (morePairs) add('A7', closed ? 4 : 3)
  else if (closed) add('concealed', 1)
  if (ctx.selfDraw) add('selfDraw', 1)
  if (ctx.kongDraw) add('kongDraw', 1)
  if (ctx.robKong) add('robKong', 1)
  if (ctx.lastTile) add('lastTile', 1)

  if (ctx.flowers.length === 0 && !ctx.hadFlower) add('noFlowers', 1)
  let ownFlowers = 0
  let fullSets = 0
  for (const first of [34, 38]) {
    const group = ctx.flowers.filter((f) => f >= first && f < first + 4)
    if (group.length === 4) fullSets++
    else if (group.includes(first + ctx.seatWind)) ownFlowers++
  }
  add('flowerSet', fullSets * 2)
  add('seatFlower', ownFlowers)

  const total = patterns.reduce((sum, p) => sum + p.faan, 0)
  return { faan: Math.min(total, MAX_FAAN), patterns }
}

function isNineGates(counts: number[], suit: number): boolean {
  for (let rank = 0; rank < 9; rank++) {
    if (counts[suit * 9 + rank] < (rank === 0 || rank === 8 ? 3 : 1)) return false
  }
  return true
}

/**
 * Plays bot matches across CPU workers. Usage: npm run simulate -- [matches] [seed] [rune]
 * In rune mode every rune is picked at random, so win rates compare the runes and not the bots' taste.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { apply, chooseAction, createMatch, legalActions, SEATS, viewFor } from '../src/index.ts'
import { SYNERGY_IDS, synergyLevel } from '../src/index.ts'
import type { MatchState, Seat, SeatAction } from '../src/index.ts'

interface Tally { matches: number; hands: number; draws: number; selfDraws: number; steps: number; faan: number[]; patterns: Record<string, number>; firsts: number[]; problems: string[]; runes: Record<string, RuneTally> }
/** `expected` is how often the same seats win on average, since dealer runes go to later seats. */
interface RuneTally { held: number; firsts: number[]; seats: number[]; points: number; uses: number }
const empty = (): Tally => ({ matches: 0, hands: 0, draws: 0, selfDraws: 0, steps: 0, faan: Array(11).fill(0), patterns: {}, firsts: [0, 0, 0, 0], problems: [], runes: {} })

function check(s: MatchState): string | null {
  const points = s.seats.reduce((sum, p) => sum + p.points, 0)
  for (const p of s.seats) if (p.runes.length > 4 || new Set(p.runes.map((r) => r[0])).size !== p.runes.length) return `runes ${p.runes}`
  if (points !== 2000) return `points total ${points}`
  const tiles = [...s.wall, ...s.spent, ...s.seats.flatMap((p) => [...p.hand, ...p.flowers, ...p.discards, ...p.melds.flatMap((m) => m.tiles)])]
  if (tiles.length !== 144 || new Set(tiles).size !== 144) return `tiles: ${tiles.length}, unique ${new Set(tiles).size}`
  return null
}

function randomPick(s: MatchState, seat: Seat, salt: number): SeatAction {
  const picks = legalActions(s, seat).filter((a) => a.type === 'pick')
  const pick = picks[(Math.imul(salt * 4 + seat + 1, 2654435761) >>> 16) % picks.length]
  return pick.rune === 'C1' ? { ...pick, target: ((seat + 1 + (salt % 3)) % 4) as Seat } : pick
}

function recordRunes(s: MatchState, places: number[], tally: Tally) {
  SEATS.forEach((seat) => {
    const p = s.seats[seat]
    const keys: string[] = [...p.runes]
    for (const id of SYNERGY_IDS) { const level = synergyLevel(p.runes, id); if (level) keys.push(`${id} ${level}`) }
    for (const key of keys) {
      const r = (tally.runes[key] ??= { held: 0, firsts: [0, 0, 0, 0], seats: [0, 0, 0, 0], points: 0, uses: 0 })
      r.held++
      r.seats[seat]++
      if (places[seat] === 1) r.firsts[seat]++
      r.points += p.points - 500
      r.uses += p.usedMatch[key as 'A1'] ?? 0
    }
  })
}

function play(index: number, seed: number, mode: 'normal' | 'rune', tally: Tally) {
  let s = createMatch({ seed: [seed, index, 77, 2026], length: 'east', minFaan: 3, style: 'full', mode })
  try {
    for (let step = 0; s.phase.type !== 'matchOver'; step++) {
      if (step > 50_000) throw new Error('match never ended')
      tally.steps++
      if (s.phase.type === 'handOver') {
        const { result } = s.phase
        const problem = check(s)
        if (problem) throw new Error(problem)
        tally.hands++
        if (result.type === 'draw') tally.draws++
        else {
          if (result.discarder === null) tally.selfDraws++
          if (result.score.faan < 3) throw new Error(`won with ${result.score.faan}`)
          tally.faan[result.score.faan]++
          for (const p of result.score.patterns) tally.patterns[p.id] = (tally.patterns[p.id] ?? 0) + 1
        }
        s = apply(s, { type: 'next' }).state
        continue
      }
      const seat = SEATS.find((x) => legalActions(s, x).length > 0)
      if (seat === undefined) throw new Error('nobody can act')
      s = apply(s, s.phase.type === 'pick' ? randomPick(s, seat, index * 5 + s.dealerTerm) : chooseAction(viewFor(s, seat))).state
    }
    recordRunes(s, s.phase.places, tally)
    tally.firsts[s.phase.places.indexOf(1)]++
  } catch (error) {
    tally.problems.push(`match ${index}: ${(error as Error).message}`)
  }
  tally.matches++
}

if (isMainThread) {
  const total = Number(process.argv[2] ?? 10_000)
  const seed = Number(process.argv[3] ?? 1)
  const mode = process.argv[4] === 'rune' ? 'rune' : 'normal'
  const workers = Math.max(1, Math.min(availableParallelism() - 4, 14))
  const started = Date.now()
  const parts = await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<Tally>((resolve, reject) => {
    new Worker(new URL(import.meta.url), { workerData: { w, workers, total, seed, mode } }).once('message', resolve).once('error', reject)
  })))
  const sum = empty()
  for (const t of parts) {
    for (const key of ['matches', 'hands', 'draws', 'selfDraws', 'steps'] as const) sum[key] += t[key]
    t.faan.forEach((n, i) => { sum.faan[i] += n })
    t.firsts.forEach((n, i) => { sum.firsts[i] += n })
    for (const [id, n] of Object.entries(t.patterns)) sum.patterns[id] = (sum.patterns[id] ?? 0) + n
    sum.problems.push(...t.problems)
    for (const [key, r] of Object.entries(t.runes)) {
      const all = (sum.runes[key] ??= { held: 0, firsts: [0, 0, 0, 0], seats: [0, 0, 0, 0], points: 0, uses: 0 })
      all.held += r.held; all.points += r.points; all.uses += r.uses
      r.seats.forEach((n, i) => { all.seats[i] += n; all.firsts[i] += r.firsts[i] })
    }
  }
  const pct = (n: number) => `${((100 * n) / sum.hands).toFixed(1)}%`
  console.log(`${sum.matches} matches, ${sum.hands} hands, ${sum.steps} actions in ${((Date.now() - started) / 1000).toFixed(1)}s on ${workers} workers`)
  console.log(`流局 ${pct(sum.draws)}, 自摸 ${pct(sum.selfDraws)}, first places by seat ${sum.firsts.join(' / ')}`)
  console.log('wins by 番:', sum.faan.map((n, i) => `${i}:${n}`).slice(3).join('  '))
  console.log('patterns:', Object.entries(sum.patterns).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${id} ${n}`).join(', '))
  if (mode === 'rune') {
    console.log('\nrune        matches  1st place  adjusted  avg points  uses/match   (adjusted: 25% is even)')
    const rows = Object.entries(sum.runes).map(([key, r]) => {
      const expected = r.seats.reduce((x, n, i) => x + (n * sum.firsts[i]) / sum.matches, 0) / r.held
      const rate = r.firsts.reduce((a, b) => a + b) / r.held
      return { key, r, rate, adjusted: 0.25 + rate - expected }
    }).sort((a, b) => b.adjusted - a.adjusted)
    for (const { key, r, rate, adjusted } of rows) {
      const flag = r.held < 200 ? ' (few matches)' : adjusted > 0.32 ? '  << too strong' : adjusted < 0.19 ? '  << too weak' : ''
      console.log(`${key.padEnd(10)} ${String(r.held).padStart(8)} ${(100 * rate).toFixed(1).padStart(9)}% ${(100 * adjusted).toFixed(1).padStart(8)}% ${(r.points / r.held).toFixed(1).padStart(11)} ${(r.uses / r.held).toFixed(2).padStart(11)}${flag}`)
    }
  }
  console.log(`problems: ${sum.problems.length}`)
  sum.problems.slice(0, 10).forEach((p) => console.log(' ', p))
  if (sum.problems.length > 0) process.exitCode = 1
} else {
  const { w, workers, total, seed, mode } = workerData as { w: number; workers: number; total: number; seed: number; mode: 'normal' | 'rune' }
  const tally = empty()
  for (let i = w; i < total; i += workers) play(i, seed, mode, tally)
  parentPort!.postMessage(tally)
}

import { describe, expect, test } from 'vitest'
import { chooseAction } from '../src/bot.ts'
import { apply, createMatch, legalActions, SEATS, viewFor } from '../src/match.ts'
import type { Action, GameEvent, MatchState } from '../src/match.ts'
import { turnAction, turnEvents, turnView } from '../src/turn.ts'
import { table, tileIn } from './table.ts'

const QUIET: [string, string, string, string] = ['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c NNSW']
const held = (s: MatchState): MatchState => ({ ...s, config: { ...s.config, holdClaims: true } })

describe('a table that hides who can claim', () => {
  test('opens a claim window even when nobody can claim, until the table closes it', () => {
    let s = held(table(QUIET))
    s = apply(s, { type: 'discard', seat: 0, tile: tileIn(s, 0, 'E') }).state
    expect(s.phase.type).toBe('claim')
    expect(SEATS.every((x) => legalActions(s, x).length === 0)).toBe(true)
    s = apply(s, { type: 'close' }).state
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
  })
  test('other players cannot tell whether somebody may claim', () => {
    const quiet = held(table(QUIET))
    const claimable = held(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c EESW'].map((h, i) => (i === 0 ? h.replace('EEWWN', 'EWWNN') : h)) as typeof QUIET))
    const phases = [quiet, claimable].map((s) => viewFor(apply(s, { type: 'discard', seat: 0, tile: tileIn(s, 0, 'E') }).state, 1).phase)
    expect(Object.keys(phases[0])).toEqual(Object.keys(phases[1]))
    expect(phases.map((p) => p.type)).toEqual(['claim', 'claim'])
  })
  test('the table cannot close a window while someone may still answer', () => {
    let s = held(table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '55d 147b 258c GGBB', '18d 159b 159c NNSW 9d']))
    s = apply(s, { type: 'discard', seat: 0, tile: tileIn(s, 0, '5d') }).state
    expect(() => apply(s, { type: 'close' })).toThrow()
  })
  test('practice tables are unchanged', () => {
    const s = table(QUIET)
    expect(apply(s, { type: 'discard', seat: 0, tile: tileIn(s, 0, 'E') }).state.phase.type).toBe('turn')
    expect(() => apply(s, { type: 'close' })).toThrow()
  })
})

describe('turning a view so that I sit at seat 0', () => {
  /** Plays a rune match with every seat seen turned, checking that nothing is lost on the way. */
  test('a whole match can be played through turned views alone', () => {
    let s = createMatch({ seed: [4, 4, 4, 4], length: 'east', minFaan: 3, style: 'full', mode: 'rune', holdClaims: true })
    for (let step = 0; s.phase.type !== 'matchOver'; step++) {
      if (step > 20000) throw new Error('stuck')
      if (s.phase.type === 'handOver') { s = apply(s, { type: 'next' }).state; continue }
      const seat = SEATS.find((x) => legalActions(s, x).length > 0)
      if (seat === undefined) { s = apply(s, { type: 'close' }).state; continue }
      const mine = turnView(viewFor(s, seat))
      expect(mine.me).toBe(0)
      s = apply(s, turnAction(chooseAction(mine), seat)).state
    }
    expect(s.seats.reduce((n, p) => n + p.points, 0)).toBe(2000)
  })
  test('seats, dealer, phase and points all move together', () => {
    const s = createMatch({ seed: [1, 2, 3, 4], length: 'east', minFaan: 3, style: 'full' })
    s.seats.forEach((p, i) => { p.points = 100 * i })
    const v = turnView(viewFor(s, 2))
    expect(v.seats.map((p) => p.points)).toEqual([200, 300, 0, 100])
    expect(v.dealer).toBe(2)
    expect(v.phase).toMatchObject({ type: 'turn', seat: 2 })
    expect(v.seats[0].wind).toBe(2)
  })
  test('results and events are turned too', () => {
    const result = { type: 'win', winner: 1, discarder: 3, winTile: 4, score: { faan: 3, patterns: [] }, change: [0, 8, 0, -8], comeback: 3, adjustments: [{ rune: 'C2', seat: 3, from: 4, to: 3 }] } as const
    const events = [{ type: 'rune', seat: 1, rune: 'A1', target: 0 }, { type: 'discard', seat: 3, tile: 9 }, { type: 'handOver', result }, { type: 'matchOver', places: [4, 1, 2, 3] }, { type: 'deal' }] as unknown as GameEvent[]
    expect(turnEvents(events, 1)).toEqual([
      { type: 'rune', seat: 0, rune: 'A1', target: 3 },
      { type: 'discard', seat: 2, tile: 9 },
      { type: 'handOver', result: { ...result, winner: 0, discarder: 2, change: [8, 0, -8, 0], comeback: 2, adjustments: [{ rune: 'C2', seat: 2, from: 4, to: 3 }] } },
      { type: 'matchOver', places: [1, 2, 3, 4] },
      { type: 'deal' },
    ])
  })
  test('actions turn back to real seats, including the ones they point at', () => {
    expect(turnAction({ type: 'pick', seat: 0, rune: 'C1', target: 1 } as Action, 3)).toEqual({ type: 'pick', seat: 3, rune: 'C1', target: 0 })
    expect(turnAction({ type: 'takeFlower', seat: 0, from: 2, tile: 140 } as Action, 1)).toEqual({ type: 'takeFlower', seat: 1, from: 3, tile: 140 })
    expect(turnAction({ type: 'next' }, 2)).toEqual({ type: 'next' })
  })
})

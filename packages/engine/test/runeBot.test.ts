import { describe, expect, test } from 'vitest'
import { chooseAction } from '../src/bot.ts'
import { apply, createMatch, legalActions, SEATS, viewFor } from '../src/match.ts'
import type { MatchState } from '../src/match.ts'
import { kindOf } from '../src/tiles.ts'
import { JUNK, table, tileIn } from './table.ts'
import { k } from './util.ts'

const step = (s: MatchState) => {
  if (s.phase.type === 'handOver') return apply(s, { type: 'next' }).state
  const seat = SEATS.find((x) => legalActions(s, x).length > 0)!
  return apply(s, chooseAction(viewFor(s, seat))).state
}

describe('rune bot', () => {
  test('finishes rune matches of both lengths with points intact', () => {
    for (const [length, seed] of [['east', 1], ['east', 2], ['half', 3]] as const) {
      let s = createMatch({ seed: [seed, 1, 1, 1], length, minFaan: 3, style: 'full', mode: 'rune' })
      for (let i = 0; s.phase.type !== 'matchOver'; i++) {
        if (i > 20000) throw new Error('stuck')
        s = step(s)
      }
      expect(s.seats.reduce((sum, p) => sum + p.points, 0)).toBe(2000)
    }
  })
  test('picks the rune that builds its synergy', () => {
    const s = createMatch({ seed: [1, 1, 1, 1], length: 'east', minFaan: 3, style: 'full', mode: 'rune' })
    s.seats[0].runes = ['A2', 'B2']
    s.phase = { ...s.phase, runeType: 'C', offers: [['C5', 'C2', 'C3'], [], [], []] } as any
    expect(chooseAction(viewFor(s, 0))).toEqual({ type: 'pick', seat: 0, rune: 'C2' })
  })
  test('gives 指老虎 a legal target', () => {
    const s = createMatch({ seed: [1, 1, 1, 1], length: 'east', minFaan: 3, style: 'full', mode: 'rune' })
    s.phase = { ...s.phase, runeType: 'C', offers: [['C1'], [], [], []] } as any
    expect(() => apply(s, chooseAction(viewFor(s, 0)))).not.toThrow()
  })
  test('gives away its least useful tiles', () => {
    let s = table(['147d 258b 369c ESWNR', '258d 369b 147c ESWN', '123d 456d 789d 99d B W', '159d 159b 159c SSNN'], { runes: ['B3', '', '', ''] })
    s = apply(s, { type: 'swap', seat: 0, tiles: s.seats[0].hand.slice(0, 3) }).state
    const action = chooseAction(viewFor(s, 2))
    expect(action.type).toBe('give')
    expect((action as any).tiles.map(kindOf)).toEqual(expect.arrayContaining(k('BW')))
  })
  test('never discards a locked tile', () => {
    const s = table(['123d 456d 789d 99d 23d N', ...JUNK], { runes: ['B6', '', '', ''] })
    s.seats[0].locked = [tileIn(s, 0, 'N'), tileIn(s, 0, '1d')]
    s.seats[0].used.B6 = 1
    expect(() => apply(s, chooseAction(viewFor(s, 0)))).not.toThrow()
  })
})

import { describe, expect, test } from 'vitest'
import { apply, createMatch, legalActions, viewFor } from '../src/match.ts'
import type { Action, MatchState } from '../src/match.ts'
import { offerable, RUNES, SYNERGIES, synergyLevel } from '../src/runes.ts'
import type { RuneId } from '../src/runes.ts'
import { handFaan, scoreHand } from '../src/score.ts'
import type { Score } from '../src/score.ts'
import { kindOf } from '../src/tiles.ts'
import type { Seat } from '../src/tiles.ts'
import { SEED, table, tileIn } from './table.ts'
import { chow, ctx, k, pong } from './util.ts'

const run = (s: MatchState, ...actions: Action[]) => actions.reduce((state, a) => apply(state, a).state, s)
const drop = (s: MatchState, seat: Seat, t: string) => run(s, { type: 'discard', seat, tile: tileIn(s, seat, t) })
const types = (s: MatchState, seat: Seat) => [...new Set(legalActions(s, seat).map((a) => a.type))].sort()
const points = (s: MatchState) => s.seats.map((p) => p.points)
const kinds = (tiles: number[]) => tiles.map(kindOf)
const ids = (s: MatchState, seat: Seat, ...texts: string[]) => texts.map((t) => tileIn(s, seat, t))
const result = (s: MatchState) => (s.phase as any).result
const passAll = (s: MatchState) => {
  while (s.phase.type === 'claim') {
    const seat = ([0, 1, 2, 3] as const).find((x) => legalActions(s, x).length > 0)!
    s = run(s, { type: 'pass', seat })
  }
  return s
}
const faanOf = (s: MatchState, id: string) => result(s).score.patterns.find((p: any) => p.id === id)?.faan

const DEALER = '147d 258b 369c EEWW 9b'
const QUIET = '14d 147c SSRR 2b G 36d'
const READY = '456d 789d 222c 55c 78b' // waits on 6b 9b, worth 1番 concealed on a discard
const FOURTH = '159d 15b 159c NNSW 6c'
type Runes = [string, string, string, string]
/** Seat 0 is about to discard 9b, which seat 2 can win on. */
const dealIn = (runes: Runes, opts: Parameters<typeof table>[1] = {}) => table([DEALER, QUIET, READY, FOURTH], { runes, ...opts })
const winOn9b = (s: MatchState) => run(drop(s, 0, '9b'), { type: 'win', seat: 2 })

describe('rune list', () => {
  test('27 runes: 7 A, 6 B, 7 C, 7 D, and no B7', () => {
    const all = Object.keys(RUNES)
    expect(all).toHaveLength(27)
    expect('ABCD'.split('').map((t) => all.filter((r) => r[0] === t).length)).toEqual([7, 6, 7, 7])
    expect(all).not.toContain('B7')
  })
  test('synergies need 3 different runes, then 4', () => {
    expect(SYNERGIES.animals.runes).toEqual(['A1', 'B1', 'C1', 'D1'])
    expect(SYNERGIES.songs.runes).toEqual(['A6', 'B6', 'C6', 'D6'])
    expect(synergyLevel(['A1', 'B1'], 'animals')).toBe(0)
    expect(synergyLevel(['A1', 'B1', 'D1'], 'animals')).toBe(3)
    expect(synergyLevel(['A1', 'B1', 'C1', 'D1'], 'animals')).toBe(4)
  })
})

describe('picking', () => {
  const rune = (length: 'east' | 'half' = 'east') => createMatch({ seed: SEED, length, minFaan: 3, style: 'full', mode: 'rune' })
  const pickAll = (s: MatchState) => {
    for (const seat of [0, 1, 2, 3] as const) {
      const choice = legalActions(s, seat).find((a) => a.type === 'pick')!
      s = run(s, (choice as any).rune === 'C1' ? { ...choice, target: ((seat + 1) % 4) as Seat } as Action : choice)
    }
    return s
  }
  const endTerm = (s: MatchState) => {
    s = structuredClone(s)
    s.phase = { type: 'handOver', result: { type: 'draw', change: [0, 0, 0, 0] } }
    s = run(s, { type: 'next' })
    while (s.phase.type === 'steal') s = run(s, { type: 'pass', seat: ([0, 1, 2, 3] as const).find((x) => legalActions(s, x).length > 0)! })
    return s
  }
  test('a match opens with three different A runes each', () => {
    const s = rune()
    expect(s.phase.type).toBe('pick')
    for (const offer of (s.phase as any).offers) {
      expect(new Set(offer).size).toBe(3)
      expect(offer.every((r: string) => r[0] === 'A')).toBe(true)
    }
  })
  test('the deal waits for all four picks, then everyone sees them', () => {
    const s = pickAll(rune())
    expect(s.phase.type).toBe('turn')
    expect(viewFor(s, 0).seats.map((p) => p.runes.length)).toEqual([1, 1, 1, 1])
  })
  test('offers and early picks stay private', () => {
    let s = rune()
    s = run(s, legalActions(s, 1).find((a) => a.type === 'pick')!)
    const view = viewFor(s, 0)
    expect(view.phase).toEqual({ type: 'pick', runeType: 'A', offer: (s.phase as any).offers[0], canReroll: true, picked: [false, true, false, false] })
    expect(view.seats[1].runes).toEqual([])
  })
  test('one reroll gives three runes, new ones where possible', () => {
    let s = rune()
    const first: RuneId[] = (s.phase as any).offers[0]
    s = run(s, { type: 'reroll', seat: 0 })
    const second: RuneId[] = (s.phase as any).offers[0]
    expect(new Set(second).size).toBe(3)
    expect(second.some((r) => first.includes(r))).toBe(false)
    expect(types(s, 0)).toEqual(['pick'])
  })
  test('東風 picks A, B, C, D at each new dealer; 半莊 every second dealer', () => {
    for (const length of ['east', 'half'] as const) {
      let s = pickAll(rune(length))
      const seen = ['A']
      for (let term = 1; term < (length === 'east' ? 4 : 8); term++) {
        s = endTerm(s)
        if (s.phase.type === 'pick') { seen.push(s.phase.runeType); s = pickAll(s) } else seen.push('-')
      }
      expect(seen.join('')).toBe(length === 'east' ? 'ABCD' : 'A-B-C-D-')
      expect(s.seats.every((p) => p.runes.length === 4)).toBe(true)
    }
  })
  test('連莊 brings no new pick', () => {
    let s = structuredClone(pickAll(rune()))
    s.phase = { type: 'handOver', result: { type: 'win', winner: 0, discarder: null, winTile: null, score: { faan: 3, patterns: [] }, change: [0, 0, 0, 0], adjustments: [] } }
    expect(run(s, { type: 'next' }).phase.type).toBe('turn')
  })
  test('指老虎 needs an opponent as its target', () => {
    let s = structuredClone(rune())
    ;(s.phase as any).offers[0] = ['C1', 'C2', 'C3']
    expect(() => run(s, { type: 'pick', seat: 0, rune: 'C1' })).toThrow()
    expect(() => run(s, { type: 'pick', seat: 0, rune: 'C1', target: 0 })).toThrow()
    s = run(s, { type: 'pick', seat: 0, rune: 'C1', target: 2 })
    for (const seat of [1, 2, 3] as const) s = run(s, legalActions(s, seat)[0])
    expect(s.seats[0].target).toBe(2)
  })
})

describe('no dead runes', () => {
  const can = (rune: RuneId, seat: Seat, term: number, held: RuneId[] = [], terms = 4) => offerable(rune, { seat, term, terms, runes: held, stealLeft: true })
  test('dealer runes are offered only to players who still have to deal', () => {
    expect(can('B3', 0, 1)).toBe(false)
    expect(can('B3', 1, 1)).toBe(true)
    expect(can('C6', 1, 2)).toBe(false)
    expect(can('D5', 3, 3)).toBe(true)
    expect(can('D3', 2, 3)).toBe(false)
  })
  test('半莊 gives everyone a second deal', () => {
    expect(can('B3', 0, 2, [], 8)).toBe(true)
    expect(can('D5', 1, 6, [], 8)).toBe(false)
  })
  test('the three exceptions', () => {
    expect(can('C6', 0, 2, ['A6', 'B6'])).toBe(true)
    expect(can('D3', 0, 3, ['A3', 'B3', 'C3'])).toBe(true)
    expect(can('D5', 0, 3, ['A6', 'B6', 'C6'])).toBe(true)
  })
  test('other runes are always offered', () => expect(can('A1', 0, 3)).toBe(true))
})

describe('A runes', () => {
  const follow = (runes: Runes) => table(['147d 258b 369c EEWWN', QUIET, '258d 147b 258c GGBB', '39d 159b 159c NNSWS'], { runes, wall: '9b' })
  test('A1 跟尾狗: repeating 上家 pays 2 points', () => expect(points(drop(drop(follow(['', 'A1', '', '']), 0, '4d'), 1, '4d'))).toEqual([498, 502, 500, 500]))
  test('A1 pays twice a hand at most', () => {
    const s = follow(['', 'A1', '', ''])
    s.seats[1].used.A1 = 2
    expect(points(drop(drop(s, 0, '4d'), 1, '4d'))).toEqual([500, 500, 500, 500])
  })
  test('A1 only counts the discard right before, from 上家', () => {
    const s = drop(follow(['', '', '', 'A1']), 0, '4d')
    s.seats[3].hand.push(s.seats[1].hand.splice(s.seats[1].hand.findIndex((t) => kindOf(t) === 3), 1)[0])
    s.phase = { type: 'turn', seat: 3, drawn: s.seats[3].hand.at(-1)!, source: 'wall' }
    expect(points(drop(s, 3, '4d'))).toEqual([500, 500, 500, 500])
  })

  const peekTable = (runes: Runes = ['', '', 'A2', '']) => drop(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', READY, '13d 159b 159c NNSW 6c'], { runes, wall: '9b 4c' }), 0, 'E')
  test('A2 花心蘿蔔: spends a flower, sees the next tile, and only the user sees it', () => {
    let s = peekTable()
    expect(types(s, 2)).toEqual(['pass', 'peek'])
    s = run(s, { type: 'peek', seat: 2, flower: s.seats[2].flowers[0] })
    expect(s.seats[2].flowers).toEqual([])
    expect(kinds((viewFor(s, 2).phase as any).tiles)).toEqual(k('9b'))
    expect((viewFor(s, 1).phase as any).tiles).toBeUndefined()
  })
  test('A2 taking the tile gives that player the turn, and play goes on from there', () => {
    let s = peekTable()
    s = run(s, { type: 'peek', seat: 2, flower: s.seats[2].flowers[0] })
    s = run(s, { type: 'take', seat: 2, tile: (viewFor(s, 2).phase as any).tiles[0] })
    expect(types(s, 2)).toContain('win')
    expect(passAll(drop(s, 2, '4d')).phase).toMatchObject({ type: 'turn', seat: 3 })
  })
  test('A2 leaving the tile lets the original player draw it', () => {
    let s = peekTable()
    s = run(s, { type: 'peek', seat: 2, flower: s.seats[2].flowers[0] }, { type: 'pass', seat: 2 })
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
    expect(kindOf(s.seats[1].hand.at(-1)!)).toBe(k('9b')[0])
  })

  const noEnds = '456d 678d 222c 55c 78b'
  const simple = (runes: Runes) => run(drop(table(['147d 258b 369c EEWW 6b', QUIET, noEnds, FOURTH], { runes }), 0, '6b'), { type: 'win', seat: 2 })
  test('A3 日本麻雀: +1 without 1s and 9s', () => expect(faanOf(simple(['', '', 'A3', '']), 'A3')).toBe(1))
  test('A3 gives nothing when a 9 is in the hand', () => expect(faanOf(winOn9b(dealIn(['', '', 'A3', ''])), 'A3')).toBeUndefined())
  test('A3 allows honours', () => {
    const s = run(drop(table(['147d 258b 369c EEWW 6b', QUIET, '456d 678d NNN 55c 78b', '159d 15b 159c SSW 6c R'], { runes: ['', '', 'A3', ''] }), 0, '6b'), { type: 'win', seat: 2 })
    expect(faanOf(s, 'A3')).toBe(1)
  })

  const across = (runes: Runes) => table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '46d 147b 258c GGBB E', '18d 159b 159c NNSW 9d'], { runes })
  test('A4 上和你: 上 from 對家, once a hand', () => {
    let s = drop(across(['', '', 'A4', '']), 0, '5d')
    expect(types(s, 2)).toEqual(['chow', 'pass'])
    s = run(s, legalActions(s, 2).find((a) => a.type === 'chow')!)
    expect(s.phase).toMatchObject({ type: 'turn', seat: 2, drawn: null })
    const again = across(['', '', 'A4', ''])
    again.seats[2].used.A4 = 1
    expect(types(drop(again, 0, '5d'), 2)).toEqual([])
  })
  test('A4 without the rune there is no 上 from 對家', () => expect(types(drop(across(['', '', '', '']), 0, '5d'), 2)).toEqual([]))
  test('A4 下家 has priority', () => {
    let s = drop(table(['147d 258b 369c EEWW 5d', '67d 147c SSRR 2b G 89c', '46d 147b 258c GGBB E', '18d 159b 159c NNSW 9d'], { runes: ['', '', 'A4', ''] }), 0, '5d')
    s = run(s, legalActions(s, 2).find((a) => a.type === 'chow')!)
    s = run(s, legalActions(s, 1).find((a) => a.type === 'chow')!)
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
  })

  test('A5 二四六: +1 for each set of 2, 4 and 6 in any suits', () => {
    const s = run(drop(table(['147d 258b 369c EEWW 9b', QUIET.replace('2b', '3b'), '222d 444b 666c 55c 78b', '159d 15b 159c NNSW 1c'], { runes: ['', '', 'A5', ''] }), 0, '9b'), { type: 'win', seat: 2 })
    expect(faanOf(s, 'A5')).toBe(3)
  })
  test('A5 one set', () => expect(faanOf(winOn9b(dealIn(['', '', 'A5', ''])), 'A5')).toBe(1))

  const fb = (runes: Runes) => run(drop(table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '55d 147b 258c GGBB', '18d 159b 159c NNSW 9d'], { runes, wall: '3d 3c' }), 0, '5d'), { type: 'pong', seat: 2 })
  test('A6 FB愛: after 碰 and a discard, draw and discard again', () => {
    let s = fb(['', '', 'A6', ''])
    expect(types(s, 2)).toContain('firm')
    s = run(s, { type: 'firm', seat: 2 })
    s = passAll(drop(s, 2, '1b'))
    expect(s.phase).toMatchObject({ type: 'turn', seat: 2 })
    expect(passAll(drop(s, 2, '4b')).phase).toMatchObject({ type: 'turn', seat: 3 })
  })
  test('A6 is optional', () => expect(passAll(drop(fb(['', '', 'A6', '']), 2, '1b')).phase).toMatchObject({ type: 'turn', seat: 3 }))
  test('A6 the extra action is lost if the discard is claimed', () => {
    let s = drop(table(['147d 258b 369c EEWW 5d', '14d 147c SSRR GG 8c', '55d 147b 258c GBB 9c', '18d 159b 159c NNSW 9d'], { runes: ['', '', 'A6', ''] }), 0, '5d')
    s = drop(run(s, { type: 'pong', seat: 2 }, { type: 'firm', seat: 2 }), 2, 'G')
    s = drop(run(s, { type: 'pong', seat: 1 }), 1, '8c')
    expect(passAll(s).phase).toMatchObject({ type: 'turn', seat: 2 })
    expect(passAll(drop(passAll(s), 2, '1b')).phase).toMatchObject({ type: 'turn', seat: 3 })
  })

  const small = '123d 44d 55b 77c EE 222b'
  test('A7 柒少陣: 4番 concealed, 3番 open', () => {
    expect(scoreHand(ctx(small))).toBeNull()
    expect(scoreHand(ctx(small, { smallFormation: true }))).toMatchObject({ faan: 4, patterns: [{ id: 'A7', faan: 4 }] })
    expect(scoreHand(ctx('44d 55b 77c EE 222b', { smallFormation: true, melds: [chow('1d')] }))).toMatchObject({ faan: 3, patterns: [{ id: 'A7', faan: 3 }] })
    expect(scoreHand(ctx('123d 44d 55b 77c EE', { smallFormation: true, melds: [pong('2b')] }))).toMatchObject({ faan: 3 })
  })
  test('A7 other add-ons stack', () => expect(scoreHand(ctx(small, { smallFormation: true, selfDraw: true }))!.faan).toBe(5))
  test('A7 works at the table', () => {
    const s = drop(table(['147d 258b 369c EEWW 9b', '147d 147c SSRR 2b G 6d', '123d 88d 55b 77c 9b NNN', '159d 15b 159c GGSW 6c'], { runes: ['', '', 'A7', ''] }), 0, '9b')
    expect(types(s, 2)).toContain('win')
  })
})

describe('B runes', () => {
  test('B1 為食貓: +2 after winning the previous hand', () => {
    const s = dealIn(['', '', 'B1', ''])
    s.lastWinner = 2
    expect(faanOf(winOn9b(s), 'B1')).toBe(2)
    expect(faanOf(winOn9b(dealIn(['', '', 'B1', ''])), 'B1')).toBeUndefined()
  })
  const north = (runes: Runes) => table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes })
  test('B2 河北採花: discarding 北 may take a flower', () => {
    let s = drop(north(['B2', '', '', '']), 0, 'N')
    const flower = s.seats[1].flowers[0]
    expect(types(s, 0)).toEqual(['pass', 'takeFlower'])
    s = run(s, { type: 'takeFlower', seat: 0, from: 1, tile: flower })
    expect(s.seats[0].flowers).toContain(flower)
    expect(s.seats[1].flowers).toEqual([])
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
  })
  test('B3 美國麻雀俠: the dealer swaps three tiles with 對家, up to three times', () => {
    let s = north(['B3', '', '', ''])
    const mine = ids(s, 0, '1d', '4d', '7d')
    const theirs = ids(s, 2, 'G', 'B', '1b')
    s = run(s, { type: 'swap', seat: 0, tiles: mine })
    expect(types(s, 2)).toEqual(['give'])
    s = run(s, { type: 'give', seat: 2, tiles: theirs })
    expect(s.seats[0].hand).toEqual(expect.arrayContaining(theirs))
    expect(s.seats[2].hand).toEqual(expect.arrayContaining(mine))
    expect(s.seats.map((p) => p.hand.length)).toEqual([14, 13, 13, 13])
    s.seats[0].used.B3 = 3
    expect(types(s, 0)).not.toContain('swap')
  })
  test('B3 is only for the dealer, before the first discard', () => {
    const s = north(['B3', '', '', ''])
    s.seats[0].discardsMade = 1
    expect(types(s, 0)).not.toContain('swap')
    const other = drop(north(['', 'B3', '', '']), 0, 'N')
    expect(types(other, 1)).not.toContain('swap')
  })
  test('B4 遲了悔改: takes back a discard, once a match', () => {
    let s = north(['B4', '', '', ''])
    s = drop(s, 0, 'N')
    expect(types(s, 0)).toEqual(['pass', 'undo'])
    s = run(s, { type: 'undo', seat: 0 })
    expect(s.phase).toMatchObject({ type: 'turn', seat: 0 })
    expect(s.seats[0].hand).toHaveLength(14)
    expect(drop(s, 0, 'N').phase).toMatchObject({ type: 'turn', seat: 1 })
  })
  test('B4 cannot take back a discard someone has won on', () => {
    const s = run(drop(dealIn(['B4', '', '', '']), 0, '9b'), { type: 'win', seat: 2 })
    expect(s.phase.type).toBe('handOver')
  })
  test('B4 takes back a 碰, and play goes on as if passed', () => {
    let s = drop(table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '55d 147b 258c GGBB', '18d 159b 159c NNSW 9d'], { runes: ['', '', 'B4', ''] }), 0, '5d')
    s = run(s, { type: 'pong', seat: 2 })
    s = run(s, { type: 'undo', seat: 2 })
    expect(s.seats[2].melds).toEqual([])
    expect(s.seats[2].hand).toHaveLength(12)
    expect(kinds(s.seats[0].discards)).toEqual(k('5d'))
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
    expect(s.seats[2].usedMatch.B4).toBe(1)
  })
  test('B5 連敗節奏: the third 出銃 of a 圈 collects 42 from each opponent, once', () => {
    const s = dealIn(['B5', '', '', ''])
    s.seats[0].dealIns = 2
    const end = winOn9b(s)
    expect(points(end)).toEqual([500 - 2 + 126, 458, 500 + 2 - 42, 458])
    s.seats[0].usedMatch.B5 = 1
    expect(points(winOn9b(s))).toEqual([498, 500, 502, 500])
  })
  test('B5 a third 出銃 before the pick pays on the next one', () => {
    const s = dealIn(['B5', '', '', ''])
    s.seats[0].dealIns = 3
    expect(points(winOn9b(s))[0]).toBe(624)
  })
  test('B6 仙女座事故: two shown tiles are locked and a win adds 1', () => {
    let s = table([`${READY} 9b`, QUIET, '369d 147b 38c GGBB E', FOURTH], { runes: ['B6', '', '', ''] })
    const shown = ids(s, 0, '4d', '5d')
    s = run(s, { type: 'reveal', seat: 0, tiles: shown })
    expect(viewFor(s, 1).seats[0].shown).toEqual(shown)
    expect(() => run(s, { type: 'discard', seat: 0, tile: shown[0] })).toThrow()
    expect(faanOf(run(s, { type: 'win', seat: 0 }), 'B6')).toBe(1)
  })
  test('B6 is gone after the first discard', () => {
    const s = north(['B6', '', '', ''])
    s.seats[0].discardsMade = 1
    expect(types(s, 0)).not.toContain('reveal')
  })
  test('B6 never leaves a player with nothing to discard', () => {
    const s = table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '55d 14b', '18d 159b 159c NNSW 9d'], { runes: ['', '', 'B6', ''] })
    s.seats[2].locked = ids(s, 2, '1b', '4b')
    expect(types(drop(s, 0, '5d'), 2)).toEqual([])
  })
})

describe('C runes', () => {
  // 清一色 + 門前清 for seat 2 on 9b: 8番.
  const flush = (runes: Runes, opts = {}) => table([DEALER, '14d 147c SSRR 3d G 36d', '11b 234b 555b 678b 78b', '159d 159c NNSW 6c RG'], { runes, ...opts })
  const winFlush = (s: MatchState) => run(drop(s, 0, '9b'), { type: 'win', seat: 2 })
  test('C1 指老虎: 出銃 to the target counts half the 番', () => {
    const s = flush(['C1', '', '', ''])
    s.seats[0].target = 2
    expect(result(winFlush(s)).paidFaan).toBe(4)
    s.seats[0].target = 1
    expect(result(winFlush(s)).paidFaan).toBe(8)
  })
  test('C2 花遮: each flower cuts 1番, never below 1', () => {
    expect(result(winFlush(flush(['C2', '', '', ''], { flowers: [[38, 39], [], [], []] }))).paidFaan).toBe(5)
    expect(result(winOn9b(dealIn(['C2', '', '', '']))).paidFaan).toBe(1)
  })
  const claimed = (runes: Runes) => run(drop(table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '55d 147b 258c GGBB', '18d 159b 159c NNSW 9d'], { runes }), 0, '5d'), { type: 'pong', seat: 2 })
  test('C3 印度麻雀: refuses the first 上 or 碰 of a hand', () => {
    let s = claimed(['C3', '', '', ''])
    expect(types(s, 0)).toEqual(['pass', 'refuse'])
    s = run(s, { type: 'refuse', seat: 0 })
    expect(s.seats[2].melds).toEqual([])
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
  })
  test('C3 letting it go completes the claim', () => expect(run(claimed(['C3', '', '', '']), { type: 'pass', seat: 0 }).seats[2].melds).toHaveLength(1))
  test('C3 only asks the first time', () => {
    const s = table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '55d 147b 258c GGBB', '18d 159b 159c NNSW 9d'], { runes: ['C3', '', '', ''] })
    s.seats[0].used.C3 = 1
    expect(run(drop(s, 0, '5d'), { type: 'pong', seat: 2 }).phase).toMatchObject({ type: 'turn', seat: 2 })
  })
  test('C4 阿修攞: takes the discard and leaves one of your tiles in its place', () => {
    let s = drop(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', '', '', 'C4'] }), 0, 'N')
    const mine = tileIn(s, 3, '1d')
    s = run(s, { type: 'snatch', seat: 3, tile: mine })
    expect(kinds(s.seats[3].hand)).toContain(k('N')[0])
    expect(s.seats[3].hand).toHaveLength(13)
    expect(s.seats[0].discards).toEqual([])
    expect(s.seats[3].discards).toEqual([mine])
    expect(passAll(s).phase).toMatchObject({ type: 'turn', seat: 1 })
  })
  test('C4 the new tile is your own 出銃', () => {
    let s = drop(table(['147d 258b 369c EEWWN', QUIET, READY, '159d 19b 159c SSW R 8c'], { runes: ['', '', '', 'C4'] }), 0, 'N')
    s = run(s, { type: 'snatch', seat: 3, tile: tileIn(s, 3, '9b') }, { type: 'win', seat: 2 })
    expect(result(s)).toMatchObject({ winner: 2, discarder: 3 })
  })
  test('C4 食糊 on the original tile comes first', () => {
    let s = drop(dealIn(['', '', '', 'C4']), 0, '9b')
    s = run(s, { type: 'snatch', seat: 3, tile: tileIn(s, 3, '1d') }, { type: 'win', seat: 2 })
    expect(result(s)).toMatchObject({ winner: 2, discarder: 0 })
  })
  test('C5 不了: puts the drawn tile at the end of the wall and draws again', () => {
    let s = drop(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', 'C5', '', ''], wall: '8c 7c' }), 0, 'N')
    s = run(s, { type: 'redraw', seat: 1 })
    expect(kindOf(s.wall.at(-1)!)).toBe(k('8c')[0])
    expect(kindOf(s.seats[1].hand.at(-1)!)).toBe(k('7c')[0])
    expect(types(s, 1)).not.toContain('redraw')
  })
  test('C6 甕中之鱉: opponents cannot win with any tile of the banned suit', () => {
    for (const [suit, wins] of [[0, false], [1, false], [2, false]] as const) {
      const s = run(dealIn(['C6', '', '', '']), { type: 'ban', seat: 0, suit })
      expect(types(drop(s, 0, '9b'), 2).includes('win')).toBe(wins)
    }
    const s = run(flush(['C6', '', '', '']), { type: 'ban', seat: 0, suit: 0 })
    expect(types(drop(s, 0, '9b'), 2)).toContain('win')
  })
  test('C6 is only for the dealer', () => expect(types(drop(dealIn(['', 'C6', '', '']), 0, 'E'), 1)).not.toContain('ban'))
  test('C7 SIUUUUU: ends the hand as a flat 4番 自摸, once a match', () => {
    const s = dealIn(['C7', '', '', ''])
    const end = run(s, { type: 'siu', seat: 0 })
    expect(points(end)).toEqual([524, 492, 492, 492])
    expect(result(end)).toMatchObject({ winner: 0, discarder: null, score: { faan: 4, patterns: [{ id: 'C7', faan: 4 }] } })
    expect(run(end, { type: 'next' })).toMatchObject({ dealer: 0, dealerTerm: 0 })
    s.seats[0].usedMatch.C7 = 1
    expect(types(s, 0)).not.toContain('siu')
  })
})

describe('D runes', () => {
  test('D1 超陰鼠: a neighbour among the last two tiles costs the winner 1番', () => {
    const withMouse = (end: string) => result(run(drop(table(['147d 258b 369c EEWW 9b', '14d 147c SSRR 2b G 36d', READY, FOURTH], { runes: ['', 'D1', '', ''], wallEnd: end, min: 1, flowers: [[], [], [40], []] }), 0, '9b'), { type: 'win', seat: 2 }))
    expect(withMouse('3c 8b').paidFaan).toBe(1)
    expect(withMouse('3c 1b').paidFaan).toBe(1) // 9 and 1 are neighbours
    expect(withMouse('3c 4c').paidFaan).toBe(2)
  })
  test('D1 does not touch your own win, and needs two wall tiles', () => {
    expect(result(winOn9b(dealIn(['', '', 'D1', ''], { wallEnd: '3c 8b', flowers: [[], [], [40], []] }))).paidFaan).toBe(2)
    const s = dealIn(['', 'D1', '', ''], { flowers: [[], [], [40], []] })
    s.wall = s.wall.slice(0, 1)
    expect(result(winOn9b(s)).paidFaan).toBe(2)
  })
  test('D2 小野六花: +7 with six flowers', () => {
    const s = dealIn(['', '', 'D2', ''], { flowers: [[], [], [38, 39, 40, 41], []] })
    expect(faanOf(winOn9b(s), 'D2')).toBeUndefined()
    s.seats[2].flowers.push(...s.seats[3].flowers.splice(0))
    expect(faanOf(winOn9b(s), 'D2')).toBe(7)
  })
  const north = (runes: Runes, wall = '') => table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes, wall })
  test('D3 歐洲麻雀: gives three tiles away, each opponent returns one, and you draw three', () => {
    let s = north(['D3', '', '', ''], '8d 8c 7c')
    const wall = s.wall.length
    const sent = ids(s, 0, 'E', 'W', 'N')
    s = run(s, { type: 'emigrate', seat: 0, tiles: sent })
    expect(s.seats[2].hand).toContain(sent[1])
    expect([1, 2, 3].map((x) => types(s, x as Seat))).toEqual([['give'], ['give'], ['give']])
    for (const seat of [1, 2, 3] as const) s = run(s, { type: 'give', seat, tiles: [s.seats[seat].hand[0]] })
    expect(s.seats.map((p) => p.hand.length)).toEqual([14, 13, 13, 13])
    expect(kinds(s.seats[0].hand.slice(-3))).toEqual(k('8d 8c 7c'))
    expect(s.wall).toHaveLength(wall)
    expect(types(s, 0)).not.toContain('emigrate')
  })
  test('D4 Market停: skips five turns, still wins on discards, and does not pay 自摸', () => {
    let s = north(['D4', '', '', ''])
    s = run(s, { type: 'freeze', seat: 0 })
    s = drop(s, 0, 'N')
    expect(s.seats[0].frozen).toBe(5)
    s.phase = { type: 'turn', seat: 3, drawn: s.seats[3].hand[0], source: 'wall' }
    s = passAll(run(s, { type: 'discard', seat: 3, tile: s.seats[3].hand[0] }))
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
    expect(s.seats[0].frozen).toBe(4)
  })
  test('D4 a frozen player does not pay for 自摸', () => {
    const s = dealIn(['', 'C7', '', ''])
    s.seats[3].frozen = 3
    s.phase = { type: 'turn', seat: 1, drawn: s.seats[1].hand[0], source: 'wall' }
    expect(points(run(s, { type: 'siu', seat: 1 }))).toEqual([492, 516, 492, 500])
  })
  test('D4 a frozen player can win but not claim', () => {
    const s = dealIn(['', '', '', ''])
    s.seats[2].frozen = 2
    expect(types(drop(s, 0, '9b'), 2)).toEqual(['pass', 'win'])
  })
  test('D5 白搭牌: 紅中 is wild for the dealer', () => {
    const hand = '123b 456d 78d R 222c 55c'
    expect(types(table([hand, QUIET, '369d 147b 38c GGBB E', FOURTH], { runes: ['D5', '', '', ''] }), 0)).toContain('win')
    expect(types(table([hand, QUIET, '369d 147b 38c GGBB E', FOURTH], { runes: ['', '', '', ''] }), 0)).not.toContain('win')
  })
  test('D5 紅中 is never 番子, and only the dealer has the wild', () => {
    const triple = scoreHand(ctx('123b 456d 789d RRR 5c 5c'.replace('5c 5c', '55c'), { wildRed: true, melds: [] }))!
    expect(triple.patterns.some((p) => p.id === 'dragon')).toBe(false)
    const s = drop(table(['147d 258b 369c EEWW 9b', '14d 147c SSRR 2b G 36d', '456d 789d 22c R 55c 78b', FOURTH], { runes: ['', '', 'D5', ''] }), 0, '9b')
    expect(types(s, 2)).toEqual([])
  })
  test('D6 旋轉木馬: a pass makes one opponent pay 32, a fail pays nothing', () => {
    const s = dealIn(['D6', '', '', ''])
    const won = run(s, { type: 'carousel', seat: 0, score: 60 })
    expect(won.seats[0].points).toBe(532)
    expect(points(won).slice(1).sort()).toEqual([468, 500, 500])
    expect(types(won, 0)).not.toContain('carousel')
    expect(points(run(s, { type: 'carousel', seat: 0, score: 59 }))).toEqual([500, 500, 500, 500])
  })
  test('D7 我要挑你機: double against the dealer, triple as dealer', () => {
    expect(points(winOn9b(dealIn(['', '', 'D7', ''])))).toEqual([496, 500, 504, 500])
    const dealerWins = run(table([`${READY} 9b`, QUIET, '369d 147b 38c GGBB E', FOURTH], { runes: ['D7', '', '', ''] }), { type: 'win', seat: 0 })
    expect(points(dealerWins)).toEqual([500 + 18, 494, 494, 494]) // 2番 自摸 is 2 each, tripled
    expect(points(winOn9b(dealIn(['D7', '', '', ''])))).toEqual([498, 500, 502, 500])
  })
  test('D7 losing to the dealer is doubled, and two multipliers do not stack', () => {
    const lose = (runes: Runes) => {
      const s = table([`${READY} E`, '14d 147c SSRR 2b G 39b', '369d 147b 38c GGBB W', FOURTH], { runes })
      s.phase = { type: 'turn', seat: 1, drawn: s.seats[1].hand.at(-1)!, source: 'wall' }
      s.seats[0].hand = s.seats[0].hand.filter((t) => kindOf(t) !== 27)
      return points(run(drop(s, 1, '9b'), { type: 'win', seat: 0 }))
    }
    expect(lose(['', 'D7', '', ''])).toEqual([504, 496, 500, 500])
    expect(lose(['D7', 'D7', '', ''])).toEqual([506, 494, 500, 500])
  })
})

describe('synergies', () => {
  test('動物大都會 (3): 跟尾狗 collects 4 points', () => {
    const s = table(['147d 258b 369c EEWWN', QUIET, '258d 147b 258c GGBB', '39d 159b 159c NNSWS'], { runes: ['', 'A1 B1 D1', '', ''], wall: '9b' })
    expect(points(drop(drop(s, 0, '4d'), 1, '4d'))).toEqual([496, 504, 500, 500])
  })
  test('動物大都會 (4): 指老虎 covers every opponent', () => {
    const s = dealIn(['A1 B1 C1 D1', '', '', ''], { flowers: [[], [], [40], []] })
    s.seats[0].target = 1
    expect(result(winOn9b(s)).paidFaan).toBe(1) // 2番 halved
  })
  test('花花世界 (3): flowers received after the deal count twice', () => {
    const s = dealIn(['', '', 'A2 B2 D2', ''], { flowers: [[], [], [38, 39, 40], []] })
    expect(faanOf(winOn9b(s), 'D2')).toBeUndefined()
    s.seats[2].late = s.seats[2].flowers.slice(0, 2)
    expect(faanOf(winOn9b(s), 'D2')).toBe(7)
  })
  test('花花世界 (3): a drawn flower is marked as late', () => {
    const s = table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', '', '', ''] })
    s.wall.unshift(143)
    expect(viewFor(drop(s, 0, 'N'), 0).seats[1].late).toEqual([143])
  })
  test('花花世界 (4): 花心蘿蔔 shows two tiles', () => {
    let s = drop(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', '', 'A2 B2 C2 D2', ''], wall: '8d 8c' }), 0, 'N')
    s = run(s, { type: 'peek', seat: 2, flower: s.seats[2].flowers[0] })
    const [first, second] = (viewFor(s, 2).phase as any).tiles
    expect(kinds([first, second])).toEqual(k('8d 8c'))
    s = run(s, { type: 'take', seat: 2, tile: second })
    expect(s.wall[0]).toBe(first)
  })
  test('世界巡迴 (3): 日本麻雀 gives 2', () => {
    const s = run(drop(table(['147d 258b 369c EEWW 6b', QUIET, '456d 678d 222c 55c 78b', FOURTH], { runes: ['', '', 'A3 B3 C3', ''] }), 0, '6b'), { type: 'win', seat: 2 })
    expect(faanOf(s, 'A3')).toBe(2)
  })
  test('世界巡迴 (4): 美國麻雀俠 and 歐洲麻雀 work without the dealer seat', () => {
    const s = drop(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', 'A3 B3 C3 D3', '', ''] }), 0, 'N')
    expect(types(s, 1)).toEqual(expect.arrayContaining(['swap', 'emigrate']))
  })
  test('The man the boy and him (3): 上和你 twice a hand, 遲了悔改 twice a match', () => {
    const s = table(['147d 258b 369c EEWW 5d', '14d 147c SSRR 2b G 89c', '46d 147b 258c GGBB E', '18d 159b 159c NNSW 9d'], { runes: ['A4 B4 D4', '', 'A4 B4 C4', ''] })
    s.seats[2].used.A4 = 1
    s.seats[0].usedMatch.B4 = 1
    const after = drop(s, 0, '5d')
    expect(types(after, 2)).toContain('chow')
    expect(types(after, 0)).toContain('undo')
  })
  test('The man the boy and him (4): 阿修攞 twice a hand', () => {
    const go = (runes: string) => {
      const s = table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', '', '', runes] })
      s.seats[3].used.C4 = 1
      return types(drop(s, 0, 'N'), 3)
    }
    expect(go('A4 B4 C4')).not.toContain('snatch')
    expect(go('A4 B4 C4 D4')).toContain('snatch')
  })

  const ended = (runes: Runes) => {
    const s = dealIn(runes)
    s.phase = { type: 'handOver', result: { type: 'draw', change: [0, 0, 0, 0] } }
    s.dealerTerm = 2
    s.dealer = 2
    for (const p of s.seats) p.runes = [...p.runes]
    s.config = { ...s.config, length: 'half' }
    return run(s, { type: 'next' })
  }
  test('歌謠祭 (3): 搶莊 for one hand, then the original dealer resumes', () => {
    let s = ended(['', 'A6 B6 C6', '', ''])
    expect(s.phase.type).toBe('steal')
    expect(types(s, 1)).toEqual(['pass', 'steal'])
    s = run(s, { type: 'steal', seat: 1 })
    expect(s).toMatchObject({ dealer: 1, dealerTerm: 3 })
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
    s.phase = { type: 'handOver', result: { type: 'win', winner: 1, discarder: null, winTile: null, score: { faan: 3, patterns: [] }, change: [0, 0, 0, 0], adjustments: [] } }
    s = run(s, { type: 'next' })
    expect(s).toMatchObject({ dealer: 3, dealerTerm: 3 })
    expect(s.phase.type).toBe('turn')
  })
  test('歌謠祭 (3): with two 搶莊, the first after the dealer gets it and the other keeps theirs', () => {
    let s = ended(['A6 B6 C6', 'A6 B6 C6', '', ''])
    s = run(s, { type: 'steal', seat: 1 }, { type: 'steal', seat: 0 })
    expect(s.dealer).toBe(0)
    expect(s.seats[1].usedMatch.steal ?? 0).toBe(0)
  })
  test('歌謠祭 (4): Encore reuses one song rune, once', () => {
    const s = dealIn(['A6 B6 C6 D6', '', '', ''])
    s.seats[0].usedMatch.D6 = 1
    s.seats[0].used.B6 = 1
    expect(types(s, 0)).toEqual(expect.arrayContaining(['carousel', 'reveal']))
    const after = run(s, { type: 'carousel', seat: 0, score: 0 })
    expect(types(after, 0)).not.toContain('carousel')
    expect(types(after, 0)).not.toContain('reveal')
  })
  test('歌謠祭 (4): Encore bans a suit without dealing', () => {
    const s = drop(table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c SSWR'], { runes: ['', 'A6 B6 C6 D6', '', ''] }), 0, 'N')
    expect(types(s, 1)).toContain('ban')
  })
})

describe('scoring order and interactions', () => {
  test('the worked example: 7 → 6 → 3 → 2番', () => {
    const s = table([DEALER, '14d 147c SSRR 3d G 36d', '11b 234b 555b 678b 78b', '159d 159c NNSW 6c RG'], { runes: ['C1 C2', 'D1', '', ''], wallEnd: '3c 8b' })
    const open = ids(s, 2, '2b', '3b', '4b')
    s.seats[2].hand = s.seats[2].hand.filter((t) => !open.includes(t))
    s.seats[2].melds = [{ ...chow('2b'), tiles: open, claimed: open[0], from: 1 }]
    s.seats[0].target = 2
    const end = winOn9b(s)
    expect(result(end).score.faan).toBe(7)
    expect(result(end).adjustments.map((a: any) => [a.rune, a.from, a.to])).toEqual([['D1', 7, 6], ['C1', 6, 3], ['C2', 3, 2]])
    expect(points(end)).toEqual([496, 500, 504, 500])
  })
  test('swaps and emigration wait while a needed opponent is frozen', () => {
    const s = dealIn(['B3 D3', '', '', ''])
    s.seats[2].frozen = 1
    expect(types(s, 0)).not.toContain('swap')
    expect(types(s, 0)).not.toContain('emigrate')
  })
  test('旋轉木馬 skips frozen opponents but always finds a payer', () => {
    const s = dealIn(['D6', '', '', ''])
    s.seats[1].frozen = s.seats[2].frozen = 2
    expect(points(run(s, { type: 'carousel', seat: 0, score: 100 }))).toEqual([532, 500, 500, 468])
  })
  test('every mid-hand payment keeps the total at 2,000', () => {
    const s = run(dealIn(['D6 D7', '', '', '']), { type: 'carousel', seat: 0, score: 100 })
    expect(points(s).reduce((a, b) => a + b)).toBe(2000)
    expect(s.seats[0].points).toBe(596)
  })
  test('runes do nothing in Normal mode', () => {
    const s = createMatch({ seed: SEED, length: 'east', minFaan: 3, style: 'full' })
    expect(s.phase.type).toBe('turn')
  })
})

describe('rune 番 are extra: the hand itself must reach the minimum', () => {
  const six = [38, 39, 40, 41]
  const cases: [string, () => MatchState][] = [
    ['A5', () => dealIn(['', '', 'A5', ''])],
    ['B1', () => { const s = dealIn(['', '', 'B1', '']); s.lastWinner = 2; return s }],
    ['D2', () => { const s = dealIn(['', '', 'D2', ''], { flowers: [[], [], six, []] }); s.seats[2].flowers.push(...s.seats[3].flowers.splice(0)); return s }],
  ]
  test.each(cases)('%s cannot lift a hand to the minimum, but still pays on top', (rune, make) => {
    const won = winOn9b(make())
    const { score } = (won.phase as { result: { score: Score } }).result
    const hand = handFaan(score)
    expect(faanOf(won, rune)).toBeGreaterThan(0)
    expect(score.faan).toBeGreaterThan(hand)
    const at = (minFaan: number) => { const s = make(); s.config = { ...s.config, minFaan }; return types(drop(s, 0, '9b'), 2) }
    expect(at(hand)).toContain('win')
    expect(at(hand + 1)).not.toContain('win')
  })
  test('柒少陣 is a hand of its own, so its 番 count', () => {
    expect(handFaan(scoreHand(ctx(small7, { smallFormation: true }))!)).toBe(4)
  })
  test('白搭牌 picks a tile that makes the hand valid, even if another tile would pay more', () => {
    const hand = (minFaan: number) => scoreHand(ctx('123d 123d 456d EE 99d R', {
      wildRed: true, minFaan, tileBonus: (kinds) => (kinds.filter((x) => x === 8).length === 3 ? [{ id: 'A5', faan: 5 }] : []),
    }))!
    const rich = hand(0)
    expect(rich.patterns.some((p) => p.id === 'A5')).toBe(true)
    const valid = hand(handFaan(rich) + 1)
    expect(valid.patterns.some((p) => p.id === 'A5')).toBe(false)
    expect(handFaan(valid)).toBeGreaterThan(handFaan(rich))
  })
})
const small7 = '123d 44d 55b 77c EE 222b'

import { describe, expect, test } from 'vitest'
import { apply, createMatch, legalActions, viewFor } from '../src/match.ts'
import type { Action, MatchState } from '../src/match.ts'
import { isFlower, kindOf } from '../src/tiles.ts'
import { JUNK, SEED, table, tileIn } from './table.ts'
import { k } from './util.ts'

const run = (s: MatchState, ...actions: Action[]) => actions.reduce((state, a) => apply(state, a).state, s)
const discard = (s: MatchState, seat: 0 | 1 | 2 | 3, t: string): Action => ({ type: 'discard', seat, tile: tileIn(s, seat, t) })
const types = (s: MatchState, seat: 0 | 1 | 2 | 3) => [...new Set(legalActions(s, seat).map((a) => a.type))].sort()
const allTiles = (s: MatchState) => [...s.wall, ...s.seats.flatMap((p) => [...p.hand, ...p.flowers, ...p.discards, ...p.melds.flatMap((m) => m.tiles)])]
const create = (length: 'east' | 'half' = 'east') => createMatch({ seed: SEED, length, minFaan: 3, style: 'full' })

describe('deal', () => {
  test('dealer holds 14, the others 13, no flowers in hand', () => {
    const s = create()
    expect(s.seats.map((p) => p.hand.length)).toEqual([14, 13, 13, 13])
    expect(s.seats.some((p) => p.hand.some(isFlower))).toBe(false)
  })
  test('all 144 tiles are present exactly once', () => expect(new Set(allTiles(create())).size).toBe(144))
  test('everyone starts on 500', () => expect(create().seats.map((p) => p.points)).toEqual([500, 500, 500, 500]))
  test('the same seed gives the same deal, another seed does not', () => {
    expect(create()).toEqual(create())
    expect(createMatch({ seed: [9, 9, 9, 9], length: 'east', minFaan: 3, style: 'full' }).wall).not.toEqual(create().wall)
  })
})

describe('turns', () => {
  test('an unclaimed discard passes the turn, and the next player draws from the front', () => {
    let s = table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c NNSW'], { wall: '9b' })
    s = run(s, discard(s, 0, 'E'))
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1 })
    expect(kindOf(s.seats[1].hand.at(-1)!)).toBe(k('9b')[0])
  })
  test('a drawn flower is set aside and replaced from the end of the wall', () => {
    let s = table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c NNSW'], { wallEnd: '8d' })
    s.wall.unshift(143)
    s = run(s, discard(s, 0, 'E'))
    expect(s.seats[1].flowers).toContain(143)
    expect(kindOf(s.seats[1].hand.at(-1)!)).toBe(k('8d')[0])
  })
  test('illegal actions are refused', () => {
    const s = create()
    expect(() => apply(s, { type: 'discard', seat: 1, tile: s.seats[1].hand[0] })).toThrow()
    expect(() => apply(s, { type: 'discard', seat: 0, tile: s.seats[1].hand[0] })).toThrow()
    expect(() => apply(s, { type: 'win', seat: 2 })).toThrow()
  })
  test('apply does not change the state it is given', () => {
    const s = create()
    const before = structuredClone(s)
    apply(s, { type: 'discard', seat: 0, tile: s.seats[0].hand[0] })
    expect(s).toEqual(before)
  })
})

describe('claims', () => {
  const claimTable = () => table(['147d 258b 369c EEWW 5d', '46d 369b 147c SSRR 9b', '55d 147b 258c GGBB', '159d 159b 159c NNSW'])
  test('only 下家 may 上', () => {
    let s = table(['147d 258b 369c EEWW 5d', '46d 369b 147c SSRR 9b', '46d 147b 258c GGBB E', '159d 159b 159c NNSW'])
    s = run(s, discard(s, 0, '5d'))
    expect(types(s, 1)).toEqual(['chow', 'pass'])
    expect(types(s, 2)).toEqual([])
  })
  test('上 takes the tile and gives the turn without a draw', () => {
    let s = claimTable()
    s = run(s, discard(s, 0, '5d'), { type: 'pass', seat: 2 })
    const chow = legalActions(s, 1).find((a) => a.type === 'chow')!
    s = run(s, chow)
    expect(s.phase).toMatchObject({ type: 'turn', seat: 1, drawn: null })
    expect(s.seats[1].melds[0]).toMatchObject({ type: 'chow', kind: k('4d')[0], concealed: false })
    expect(s.seats[1].hand).toHaveLength(11)
    expect(s.seats[0].discards).toHaveLength(0)
    expect(types(s, 1)).toEqual(['discard'])
  })
  test('碰 beats 上, even when 上 answers first', () => {
    let s = claimTable()
    s = run(s, discard(s, 0, '5d'))
    s = run(s, legalActions(s, 1).find((a) => a.type === 'chow')!)
    expect(s.phase.type).toBe('claim')
    s = run(s, { type: 'pong', seat: 2 })
    expect(s.phase).toMatchObject({ type: 'turn', seat: 2 })
    expect(s.seats[1].melds).toHaveLength(0)
  })
  test('明槓 draws a replacement from the end', () => {
    let s = table(['147d 258b 369c EEWW 5d', '369b 147c SSRR 9b 1d 9c', '555d 147b 258c GGBB', '169d 159b 159c NNSW'], { wallEnd: '3b' })
    s = run(s, discard(s, 0, '5d'), { type: 'kong', seat: 2 })
    expect(s.seats[2].melds[0]).toMatchObject({ type: 'kong', concealed: false })
    expect(s.phase).toMatchObject({ type: 'turn', seat: 2, source: 'kong' })
    expect(kindOf(s.seats[2].hand.at(-1)!)).toBe(k('3b')[0])
  })
})

describe('winning', () => {
  const ready = '456d 789d 222c 55c 78b' // waits on 6b 9b
  test('食糊 beats 碰, and the discarder pays', () => {
    let s = table(['147d 258b 369c EEWW 9b', '99b 14d 147c SSRR 2b G', ready, '159d 15b 159c NNSW 6c'])
    s = run(s, discard(s, 0, '9b'))
    s = run(s, { type: 'pong', seat: 1 }, { type: 'win', seat: 2 })
    expect(s.phase).toMatchObject({ type: 'handOver', result: { type: 'win', winner: 2, discarder: 0, score: { faan: 1 } } })
    expect(s.seats.map((p) => p.points)).toEqual([498, 500, 502, 500])
  })
  test('截糊: the first winner in turn order takes it', () => {
    let s = table(['147d 258b 369c EEWW 9b', '123d 456c 888d RR 78b', ready, '159d 15b 159c NNSW 6c'])
    s = run(s, discard(s, 0, '9b'), { type: 'win', seat: 2 })
    expect(s.phase.type).toBe('claim')
    s = run(s, { type: 'win', seat: 1 })
    expect(s.phase).toMatchObject({ result: { winner: 1 } })
  })
  test('a hand under the minimum cannot win', () => {
    let s = table(['147d 258b 369c EEWW 9b', '14d 147c SSRR 2b G 36d W', ready, '159d 15b 159c NNSW 6c'], { min: 3 })
    s = run(s, discard(s, 0, '9b'))
    expect(types(s, 2)).toEqual([])
  })
  test('自摸 is paid by all three', () => {
    let s = table(['147d 258b 369c EEWWN', ready, '14d 147b 258c GGBB R', '159d 15b 159c NNSS 6c'], { wall: '9b' })
    s = run(s, discard(s, 0, 'E'), { type: 'win', seat: 1 })
    expect(s.phase).toMatchObject({ result: { discarder: null, score: { faan: 2 } } })
    expect(s.seats.map((p) => p.points)).toEqual([498, 506, 498, 498])
  })
  test('天糊 on the dealt hand', () => {
    const s = run(table(['456d 789d 222c 55c 789b', ...JUNK], { start: true }), { type: 'win', seat: 0 })
    expect(s.phase).toMatchObject({ result: { score: { patterns: [{ id: 'heavenly' }] } } })
  })
  test('地糊 on the first discard', () => {
    let s = table(['147d 258b 369c EEWW 9b', '14d 147c SSRR 2b G 36d W', ready, '159d 15b 159c NNSW 6c'], { start: true })
    s = run(s, discard(s, 0, '9b'))
    expect(legalActions(s, 2)).toContainEqual({ type: 'win', seat: 2 })
    s = run(s, { type: 'win', seat: 2 })
    expect(s.phase).toMatchObject({ result: { score: { patterns: [{ id: 'earthly' }] } } })
  })
  test('搶槓 takes the tile from a 加槓', () => {
    let s = table(['147d 258b 369c EEWW 9b', '14d 147c SSRR 2b G 36d W', ready, '159d 15b 159c NNSW 6c'])
    const nines = [27 * 0 + 17 * 4, 17 * 4 + 1, 17 * 4 + 2, 17 * 4 + 3].filter((t) => !s.seats[0].hand.includes(t))
    s.wall = s.wall.filter((t) => !nines.includes(t))
    s.seats[0].melds = [{ type: 'pong', kind: 17, concealed: false, tiles: nines, claimed: nines[0], from: 1 }]
    s.seats[0].hand = s.seats[0].hand.slice(3)
    s = run(s, { type: 'kong', seat: 0, kind: 17 })
    expect(types(s, 2)).toEqual(['pass', 'win'])
    s = run(s, { type: 'win', seat: 2 })
    expect(s.phase).toMatchObject({ result: { winner: 2, discarder: 0 } })
    expect((s.phase as any).result.score.patterns).toContainEqual({ id: 'robKong', faan: 1 })
  })
  test('an ordinary hand cannot rob a 暗槓, 十三么 can', () => {
    const orphans = '19d 19b 19c ESWN RG 1d'
    const kongHand = 'BBBB 258b 369c 147d W'
    let s = run(table([kongHand, '456d 789d 222c 78b 44c', orphans, '159d 15b 159c NNSW 6c']), { type: 'kong', seat: 0, kind: 33 })
    expect(types(s, 1)).toEqual([])
    expect(types(s, 2)).toEqual(['pass', 'win'])
  })
  test('the last discard can be won but not claimed', () => {
    let s = table(['147d 258b 369c EEWW 9b', '99b 14d 147c SSRR 2b G', ready, '159d 15b 159c NNSW 6c'], { wallSize: 0 })
    s = run(s, discard(s, 0, '9b'))
    expect(types(s, 1)).toEqual([])
    s = run(s, { type: 'win', seat: 2 })
    expect((s.phase as any).result.score.patterns).toContainEqual({ id: 'lastTile', faan: 1 })
  })
  test('7 flowers may be declared, 8 win at once', () => {
    let s = table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c NNSW'])
    s.seats[0].flowers = [136, 137, 138, 139, 140, 141, 142]
    expect(types(s, 0)).toContain('flowerWin')
    const seven = run(s, { type: 'flowerWin', seat: 0 })
    expect(seven.phase).toMatchObject({ result: { winner: 0, score: { faan: 3 } } })
    s.seats[1].flowers = [136, 137, 138, 139, 140, 141, 142]
    s.seats[0].flowers = []
    s.wall.unshift(143)
    expect(run(s, discard(s, 0, 'E')).phase).toMatchObject({ result: { winner: 1, score: { faan: 10 } } })
  })
})

describe('dealer and match length', () => {
  const finish = (s: MatchState, winner: number | null) => {
    s = structuredClone(s)
    s.phase = { type: 'handOver', result: winner === null
      ? { type: 'draw', change: [0, 0, 0, 0] }
      : { type: 'win', winner: winner as 0, discarder: null, winTile: null, score: { faan: 3, patterns: [] }, change: [0, 0, 0, 0] } }
    return run(s, { type: 'next' })
  }
  test('a dealer win keeps the dealer', () => expect(finish(create(), 0)).toMatchObject({ dealer: 0, dealerTerm: 0, handNo: 1 }))
  test('another winner passes the dealer', () => expect(finish(create(), 2)).toMatchObject({ dealer: 1, dealerTerm: 1 }))
  test('流局 passes the dealer', () => expect(finish(create(), null)).toMatchObject({ dealer: 1, dealerTerm: 1 }))
  test('an empty wall is 流局', () => {
    let s = table(['147d 258b 369c EEWWN', '258d 369b 147c SSRR', '369d 147b 258c GGBB', '159d 159b 159c NNSW'], { wallSize: 0 })
    s = run(s, discard(s, 0, 'E'))
    expect(s.phase).toMatchObject({ type: 'handOver', result: { type: 'draw' } })
  })
  test('東風 ends after four dealers, 半莊 after eight', () => {
    for (const [length, terms] of [['east', 4], ['half', 8]] as const) {
      let s = create(length)
      for (let i = 1; i < terms; i++) s = finish(s, null)
      expect(s.phase.type).toBe('turn')
      expect(s.roundWind).toBe(length === 'east' ? 0 : 1)
      expect(finish(s, null).phase.type).toBe('matchOver')
    }
  })
  test('ties rank by earlier dealer', () => {
    const s = create()
    s.dealerTerm = 3
    s.dealer = 3
    ;[400, 600, 500, 500].forEach((p, i) => { s.seats[i].points = p })
    expect(finish(s, null).phase).toMatchObject({ type: 'matchOver', places: [4, 1, 2, 3] })
  })
})

describe('what a player may see', () => {
  test('other hands, the wall and the seed are not in the view', () => {
    const s = create()
    const text = JSON.stringify(viewFor(s, 1))
    const view = viewFor(s, 1)
    expect(view.hand).toEqual(s.seats[1].hand)
    expect(view.seats.map((p) => p.handCount)).toEqual([14, 13, 13, 13])
    expect(view.wallCount).toBe(s.wall.length)
    expect(text).not.toContain('"seed"')
    expect(text).not.toContain('"wall"')
    expect(view.seats.some((p) => 'hand' in p)).toBe(false)
    expect((view.phase as any).drawn).toBeUndefined()
  })
  test('a claim window does not show who can claim', () => {
    let s = table(['147d 258b 369c EEWW 5d', '369b 147c SSRR 9b 1d 9c', '55d 147b 258c GGBB', '159d 159b 159c NNSW'])
    s = run(s, discard(s, 0, '5d'))
    expect(viewFor(s, 1).actions).toEqual([])
    expect(viewFor(s, 1).phase).toEqual({ type: 'claim', from: 0, tile: s.seats[0].discards.at(-1), source: 'discard' })
    expect(viewFor(s, 2).actions).toContainEqual({ type: 'pong', seat: 2 })
  })
})

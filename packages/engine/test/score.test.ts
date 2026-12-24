import { describe, expect, test } from 'vitest'
import { scoreFlowers, scoreHand } from '../src/score.ts'
import { payout } from '../src/points.ts'
import { chow, ctx, kong, pong } from './util.ts'

const ids = (c: Parameters<typeof scoreHand>[0]) =>
  Object.fromEntries((scoreHand(c)?.patterns ?? []).map((p) => [p.id, p.faan]))
const open = [chow('1b')]

describe('shape', () => {
  test('an incomplete hand scores nothing', () => expect(scoreHand(ctx('123d 456d 789d 12b 44c 5c'))).toBeNull())
  test('seven pairs is not a winning hand', () => expect(scoreHand(ctx('1133d 5577b 99c EE SS'))).toBeNull())
  test('2-4-6 is not a chow', () => expect(scoreHand(ctx('246d 123b 456b 789c 55c'))).toBeNull())
})

describe('one-番 patterns', () => {
  test('平糊 with four chows', () => expect(ids(ctx('456d 789d 234c 55c', { melds: open }))).toEqual({ allChows: 1 }))
  test('a hand mixing chows and pongs is worth 0', () => expect(scoreHand(ctx('456d 789d 222c 55c', { melds: open }))).toMatchObject({ faan: 0 }))
  test('自摸', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, selfDraw: true }))).toEqual({ selfDraw: 1 }))
  test('門前清', () => expect(ids(ctx('123b 456d 789d 222c 55c'))).toEqual({ concealed: 1 }))
  test('門前清 survives a concealed kong', () => expect(ids(ctx('456d 789d 123b 55c', { melds: [kong('2c', true)] }))).toEqual({ concealed: 1 }))
  test('無花', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, flowers: [] }))).toEqual({ noFlowers: 1 }))
  test('each flower of your seat', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, flowers: [36, 40] }))).toEqual({ seatFlower: 2 }))
  test('three dragon types', () => {
    for (const d of ['R', 'G', 'B']) expect(ids(ctx(`456d 789d ${d}${d}${d} 55c`, { melds: open }))).toEqual({ dragon: 1 })
  })
  test('seat wind', () => expect(ids(ctx('456d 789d WWW 55c', { melds: open }))).toEqual({ seatWind: 1 }))
  test('round wind', () => expect(ids(ctx('456d 789d EEE 55c', { melds: open }))).toEqual({ roundWind: 1 }))
  test('a double wind counts twice', () => expect(scoreHand(ctx('456d 789d EEE 55c', { melds: open, seatWind: 0, flowers: [35] }))!.faan).toBe(2))
  test('other winds count nothing', () => expect(ids(ctx('456d 789d NNN 55c', { melds: open }))).toEqual({}))
  test('搶槓', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, robKong: true }))).toEqual({ robKong: 1 }))
  test('海底撈月', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, lastTile: true }))).toEqual({ lastTile: 1 }))
  test('槓上開花 adds to 自摸', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, selfDraw: true, kongDraw: true }))).toEqual({ selfDraw: 1, kongDraw: 1 }))
  test('花么九 stacks with 對對糊', () => expect(ids(ctx('999b NNN 11c', { melds: [pong('1d'), pong('9d')], win: '1c' }))).toEqual({ allPongs: 3, mixedTerminals: 1 }))
})

describe('two to eight 番', () => {
  test('一台花 includes its seat flower', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, flowers: [34, 35, 36, 37] }))).toEqual({ flowerSet: 2 }))
  test('一台花 plus the seat flower of the other set', () => expect(ids(ctx('456d 789d 222c 55c', { melds: open, flowers: [34, 35, 36, 37, 40] }))).toEqual({ flowerSet: 2, seatFlower: 1 }))
  test('對對糊', () => expect(ids(ctx('222b 333c 55c', { melds: [pong('4d'), pong('7d')] }))).toEqual({ allPongs: 3 }))
  test('混一色', () => expect(ids(ctx('123d 456d 999d NN', { melds: [chow('6d')] }))).toEqual({ halfFlush: 3 }))
  test('小三元 includes its dragons', () => expect(ids(ctx('GGG 123d 456b RR', { melds: [pong('B')] }))).toEqual({ smallDragons: 5 }))
  test('小四喜 includes its winds', () => expect(ids(ctx('SSS WWW 456b NN', { melds: [pong('E')] }))).toMatchObject({ smallWinds: 6, halfFlush: 3 }))
  test('小四喜 does not add 番子', () => {
    const p = ids(ctx('SSS WWW 456b NN', { melds: [pong('E')] }))
    expect(p.seatWind ?? p.roundWind).toBeUndefined()
  })
  test('清一色', () => expect(ids(ctx('123d 456d 999d 55d', { melds: [chow('6d')] }))).toEqual({ fullFlush: 7 }))
  test('大三元 includes its dragons', () => expect(ids(ctx('GGG RRR 456b 11c', { melds: [pong('B')] }))).toEqual({ bigDragons: 8 }))
})

describe('ten-番 hands', () => {
  const ten = (c: Parameters<typeof scoreHand>[0], id: string) => expect(scoreHand(c)).toMatchObject({ faan: 10, patterns: [{ id }] })
  test('大四喜', () => ten(ctx('SSS WWW 55b', { melds: [pong('E'), pong('N')] }), 'bigWinds'))
  test('字一色', () => ten(ctx('SSS RRR GG', { melds: [pong('E'), pong('N')] }), 'allHonours'))
  test('清么九', () => ten(ctx('111d 999d 11c', { melds: [pong('1b'), pong('9b')] }), 'allTerminals'))
  test('九子連環', () => ten(ctx('1112345678999d 5d'), 'nineGates'))
  test('九子連環 needs a concealed hand', () => expect(ids(ctx('99945678 5 5d'.replace(/ /g, ''), { melds: [pong('1d')] })).nineGates).toBeUndefined())
  test('十三么', () => ten(ctx('19d 19b 19c ESWN RGB 9c'), 'thirteenOrphans'))
  test('四暗刻 by 自摸', () => ten(ctx('111d 333b 555c 777c 99b', { selfDraw: true, win: '1d' }), 'fourConcealedPongs'))
  test('四暗刻 on a discard that completes the pair', () => ten(ctx('111d 333b 555c 777c 99b', { win: '9b' }), 'fourConcealedPongs'))
  test('a discard that completes a triplet is not 四暗刻', () => expect(ids(ctx('111d 333b 555c 777c 99b', { win: '1d' }))).toEqual({ allPongs: 3, concealed: 1 }))
  test('十八羅漢', () => ten(ctx('55c', { melds: [kong('1d'), kong('2b'), kong('3c'), kong('E')] }), 'fourKongs'))
  test('天糊', () => ten(ctx('123b 456d 789d 222c 55c', { heavenly: true, selfDraw: true }), 'heavenly'))
  test('地糊', () => ten(ctx('123b 456d 789d 222c 55c', { earthly: true }), 'earthly'))
})

describe('totals', () => {
  test('stacking stops at 10', () => expect(scoreHand(ctx('111d 222d 99d', { melds: [pong('4d'), pong('6d')], selfDraw: true }))!.faan).toBe(10))
  test('the best reading is used: 111222333 as pongs', () => expect(ids(ctx('111d 222d 333d 55c', { melds: [pong('7b')] }))).toEqual({ allPongs: 3 }))
  test('7 flowers score 3', () => expect(scoreFlowers(7)).toEqual({ faan: 3, patterns: [{ id: 'sevenFlowers', faan: 3 }] }))
  test('8 flowers score 10', () => expect(scoreFlowers(8)!.faan).toBe(10))
  test('6 flowers are not a win', () => expect(scoreFlowers(6)).toBeNull())
})

describe('points', () => {
  test('全銃: the discarder pays the table', () => {
    const table = [2, 4, 8, 16, 24, 32, 48, 64, 96, 128]
    table.forEach((pts, i) => expect(payout({ faan: i + 1, winner: 0, discarder: 2, style: 'full' })).toEqual([pts, 0, -pts, 0]))
  })
  test('自摸: each opponent pays half', () => expect(payout({ faan: 10, winner: 1, discarder: null, style: 'full' })).toEqual([-64, 192, -64, -64]))
  test('半銃: half, quarter, quarter', () => expect(payout({ faan: 3, winner: 0, discarder: 1, style: 'half' })).toEqual([8, -4, -2, -2]))
})

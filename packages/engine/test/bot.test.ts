import { describe, expect, test } from 'vitest'
import { chooseAction } from '../src/bot.ts'
import { tilesNeeded } from '../src/distance.ts'
import { apply, createMatch, viewFor } from '../src/match.ts'
import { countKinds, kindOf } from '../src/tiles.ts'
import { JUNK, table, tileIn } from './table.ts'
import { k } from './util.ts'

const need = (text: string, melds = 0) => tilesNeeded(countKinds(k(text)), melds)

describe('tilesNeeded', () => {
  test('a complete hand needs 0', () => expect(need('123d 456d 789d 222c 55c')).toBe(0))
  test('a ready hand needs 1', () => expect(need('123d 456d 789d 22c 55c')).toBe(1))
  test('melds count as finished sets', () => expect(need('123d 5c', 3)).toBe(1))
  test('honours do not form chows', () => expect(need('123d 456d 789d ESW 55c')).toBe(2))
  test('five copies are never assumed', () => expect(need('1111d', 3)).toBe(2))
  test('scattered tiles need 9 at most from three pairs of neighbours', () => expect(need('147d 258b 369c ESWN')).toBe(9))
})

describe('bot', () => {
  test('takes a legal win', () => {
    const s = table(['456d 789d 222c 55c 789b', ...JUNK])
    expect(chooseAction(viewFor(s, 0))).toEqual({ type: 'win', seat: 0 })
  })
  test('throws a loose honour before breaking a nearly finished 清一色', () => {
    const s = table(['123d 456d 789d 99d 23d N', ...JUNK])
    expect(chooseAction(viewFor(s, 0))).toEqual({ type: 'discard', seat: 0, tile: tileIn(s, 0, 'N') })
  })
  test('plays a whole match using only its own view', () => {
    let s = createMatch({ seed: [5, 6, 7, 8], length: 'east', minFaan: 3, style: 'full' })
    for (let step = 0; s.phase.type !== 'matchOver'; step++) {
      if (step > 20000) throw new Error('match did not finish')
      if (s.phase.type === 'handOver') { s = apply(s, { type: 'next' }).state; continue }
      const seat = ([0, 1, 2, 3] as const).find((x) => viewFor(s, x).actions.length > 0)!
      s = apply(s, chooseAction(viewFor(s, seat))).state
    }
    expect(s.seats.reduce((sum, p) => sum + p.points, 0)).toBe(2000)
    expect(s.seats.every((p) => p.hand.every((t) => kindOf(t) < 34))).toBe(true)
  })
})

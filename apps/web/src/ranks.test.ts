import { describe, expect, test } from 'vitest'
import { rankName, rankOf, signed, TIERS } from './ranks.ts'

describe('ranks', () => {
  test('everyone starts at 鐵 IV with 0 LP', () => expect(rankOf(0)).toEqual({ tier: 0, division: 4, lp: 0 }))
  test('100 LP is a division, and four divisions are a tier', () => {
    expect(rankOf(99)).toEqual({ tier: 0, division: 4, lp: 99 })
    expect(rankOf(100)).toEqual({ tier: 0, division: 3, lp: 0 })
    expect(rankOf(399)).toEqual({ tier: 0, division: 1, lp: 99 })
    expect(rankOf(400)).toEqual({ tier: 1, division: 4, lp: 0 })
    expect(rankOf(2799)).toEqual({ tier: 6, division: 1, lp: 99 })
  })
  test('大師, 宗師 and 菁英 have LP only, from 0, 200 and 500', () => {
    expect(rankOf(2800)).toEqual({ tier: 7, division: null, lp: 0 })
    expect(rankOf(2999)).toEqual({ tier: 7, division: null, lp: 199 })
    expect(rankOf(3000)).toEqual({ tier: 8, division: null, lp: 200 })
    expect(rankOf(3300)).toEqual({ tier: 9, division: null, lp: 500 })
  })
  test('names in both languages', () => {
    expect(TIERS).toHaveLength(10)
    expect(rankName(845, 'zh')).toBe('銀 IV')
    expect(rankName(845, 'en')).toBe('Silver IV')
    expect(rankName(3400, 'zh')).toBe('菁英')
  })
  test('changes show their sign', () => expect([signed(30), signed(-25), signed(0)]).toEqual(['+30', '−25', '±0']))
})

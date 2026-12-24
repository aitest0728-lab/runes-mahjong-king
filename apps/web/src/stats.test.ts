import { describe, expect, test } from 'vitest'
import { EMPTY_CARD, percent, summary, top } from './stats.ts'

const card = { ...EMPTY_CARD, name: '阿明', matches: 8, places: [3, 2, 2, 1] as [number, number, number, number], hands: 60, wins: 15, selfDraws: 6, dealIns: 9, bestFaan: 8, patterns: { concealed: 9, allPongs: 4, fullFlush: 1, selfDraw: 6, B1: 2 } }

describe('a player in numbers', () => {
  test('win rate is hands won out of hands played, first rate is matches won', () => {
    expect(summary(card)).toEqual({ winRate: 0.25, firstRate: 0.375, selfDrawRate: 0.4, dealInRate: 0.15, averagePlace: 2.125 })
  })
  test('someone who has not played has no rates, rather than 0%', () => {
    expect(summary(EMPTY_CARD)).toEqual({ winRate: null, firstRate: null, selfDrawRate: null, dealInRate: null, averagePlace: null })
    expect(percent(null)).toBe('—')
  })
  test('percentages are whole numbers', () => {
    expect(percent(0.375)).toBe('38%')
    expect(percent(0)).toBe('0%')
    expect(percent(1)).toBe('100%')
  })
  test('types of 糊 are listed most frequent first, with ties in a steady order', () => {
    expect(top(card.patterns, 3)).toEqual([['concealed', 9], ['selfDraw', 6], ['allPongs', 4]])
    expect(top({ b: 1, a: 1 }, 5)).toEqual([['a', 1], ['b', 1]])
    expect(top({}, 5)).toEqual([])
  })
})

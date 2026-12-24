import { describe, expect, test } from 'vitest'
import { apply, createMatch, SEATS, viewFor } from '@rmk/engine'
import { nextBotAction, sortForDisplay } from './game.ts'
import { DOTS, BAMBOO } from './tileLayouts.ts'

const create = () => createMatch({ seed: [1, 2, 3, 4], length: 'east', minFaan: 3, style: 'full' })

describe('nextBotAction', () => {
  test('waits when it is the human turn', () => expect(nextBotAction(create(), 0)).toBeNull())
  test('acts for a bot when it is the bot turn', () => expect(nextBotAction(create(), 2)).toMatchObject({ type: 'discard', seat: 0 }))
  test('a match can be finished with the human only ever answering legally', () => {
    let s = create()
    let steps = 0
    while (s.phase.type !== 'matchOver') {
      if (++steps > 20000) throw new Error('stuck')
      if (s.phase.type === 'handOver') { s = apply(s, { type: 'next' }).state; continue }
      const mine = viewFor(s, 0).actions
      s = apply(s, nextBotAction(s, 0) ?? mine.find((a) => a.type === 'pass') ?? mine[0]).state
    }
    expect(SEATS.reduce<number>((sum, x) => sum + s.seats[x].points, 0)).toBe(2000)
  })
})

test('sortForDisplay keeps the drawn tile apart, on the right', () => {
  expect(sortForDisplay([40, 3, 90, 12], 3)).toEqual({ sorted: [12, 40, 90], drawn: 3 })
  expect(sortForDisplay([40, 3], null)).toEqual({ sorted: [3, 40], drawn: null })
})

test('筒 and 索 tiles draw exactly as many marks as their number', () => {
  DOTS.forEach((marks, i) => expect(marks).toHaveLength(i + 1))
  BAMBOO.forEach((marks, i) => expect(marks).toHaveLength(i + 1))
})

import { expect, test } from 'vitest'
import { PracticeClock } from './clock.ts'

const turn = (key: string, hand = 1) => ({ hand, key, type: 'turn' })
const idle = (hand = 1) => ({ hand, key: '', type: 'claim' })

test('a turn has 20 seconds plus 5 spare', () => {
  expect(new PracticeClock().update(turn('a'), 1000, false)).toEqual({ at: 26_000, spare: 5000 })
})
test('time over 20 seconds is taken from the spare seconds for the rest of the hand', () => {
  const clock = new PracticeClock()
  clock.update(turn('a'), 0, false)
  clock.update(idle(), 23_000, false)
  expect(clock.update(turn('b'), 30_000, false)).toEqual({ at: 52_000, spare: 2000 })
  clock.update(idle(), 40_000, false)
  expect(clock.update(turn('c'), 50_000, false)).toEqual({ at: 72_000, spare: 2000 })
})
test('a new hand gives the 5 seconds back', () => {
  const clock = new PracticeClock()
  clock.update(turn('a'), 0, false)
  clock.update(idle(), 25_000, false)
  expect(clock.update(turn('b'), 30_000, false)!.spare).toBe(0)
  clock.update(idle(), 31_000, false)
  expect(clock.update(turn('c', 2), 40_000, false)).toEqual({ at: 65_000, spare: 5000 })
})
test('the clock stops while a clip or a window is open', () => {
  const clock = new PracticeClock()
  clock.update(turn('a'), 0, false)
  expect(clock.update(turn('a'), 4000, true)).toBeNull()
  expect(clock.update(turn('a'), 14_000, false)).toEqual({ at: 35_000, spare: 5000 })
})
test('using a rune in a turn does not restart its clock', () => {
  const clock = new PracticeClock()
  clock.update(turn('a'), 0, false)
  expect(clock.update(turn('a'), 9000, false)!.at).toBe(25_000)
})
test('claims have their own shorter limit and no spare seconds', () => {
  expect(new PracticeClock().update({ hand: 1, key: 'x', type: 'claim' }, 0, false)).toEqual({ at: 8000, spare: 0 })
})

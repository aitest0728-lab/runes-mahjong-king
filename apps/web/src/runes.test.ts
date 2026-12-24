import { describe, expect, test } from 'vitest'
import { apply, createMatch, RUNE_IDS, SYNERGY_IDS, viewFor } from '@rmk/engine'
import type { MatchState } from '@rmk/engine'
import { autoAnswer, isRuneCard, onePerType } from './game.ts'
import { rideScore, RIDE_NOTES, RIDE_SECONDS } from './ride.ts'
import { renderToStaticMarkup } from 'react-dom/server'
import { RUNE_ART } from './RuneArt.tsx'
import { RUNE_TEXT, SYNERGY_TEXT } from './runeText.ts'

describe('rune text', () => {
  test('every rune and synergy is described in both languages', () => {
    for (const id of RUNE_IDS) for (const text of [...RUNE_TEXT[id].name, ...RUNE_TEXT[id].rule]) expect(text.length).toBeGreaterThan(0)
    for (const id of SYNERGY_IDS) for (const text of [...SYNERGY_TEXT[id].name, ...SYNERGY_TEXT[id].three, ...SYNERGY_TEXT[id].four]) expect(text.length).toBeGreaterThan(0)
  })
  test('every rune has its own animated picture, with no Chinese characters in it', () => {
    const drawings = RUNE_IDS.map((id) => renderToStaticMarkup(RUNE_ART[id]))
    expect(new Set(drawings).size).toBe(27)
    for (const svg of drawings) {
      expect(svg).toMatch(/class="[^"]*\bmove-/)
      expect(svg).not.toMatch(/\p{Script=Han}/u)
    }
  })
})

describe('旋轉木馬', () => {
  test('horses arrive on the beat of the song, inside the 15 seconds', () => {
    for (const note of RIDE_NOTES) expect(((note - 0.3) / 0.75) % 1).toBeCloseTo(0, 5)
    expect(Math.max(...RIDE_NOTES)).toBeLessThan(RIDE_SECONDS - 0.3)
  })
  test('hitting every note scores 100, none scores 0', () => {
    expect(rideScore(RIDE_NOTES)).toBe(100)
    expect(rideScore([])).toBe(0)
  })
  test('a tap must be close to a note', () => expect(rideScore(RIDE_NOTES.map((t) => t + 0.3))).toBe(0))
  test('extra taps cost points, so mashing fails', () => {
    expect(rideScore(Array.from({ length: RIDE_SECONDS * 10 }, (_, i) => i / 10))).toBeLessThan(60)
  })
  test('one tap counts for one note only', () => expect(rideScore([RIDE_NOTES[0], RIDE_NOTES[0]])).toBeLessThanOrEqual(Math.round(100 / RIDE_NOTES.length)))
})

test('a player holds one rune of each type, so four at most, even from a test link', () => {
  expect(onePerType(['B6', 'C6', 'A6', 'A2', 'B4'])).toEqual(['C6', 'A2', 'B4'])
  expect(onePerType(['A1', 'B1', 'C1', 'D1'])).toEqual(['A1', 'B1', 'C1', 'D1'])
})

describe('automatic answers', () => {
  const rune = () => createMatch({ seed: [1, 2, 3, 4], length: 'east', minFaan: 3, style: 'full', mode: 'rune' })
  test('running out of time to pick takes the first legal rune', () => {
    const s = rune()
    expect(() => apply(s, autoAnswer(viewFor(s, 0), { flowers: false, grab: true })!.action)).not.toThrow()
    expect(autoAnswer(viewFor(s, 0), { flowers: false, grab: true })!.after).toBe(20_000)
  })
  test('花心蘿蔔 only asks when it is switched on', () => {
    const s: MatchState = rune()
    s.seats[0].flowers = [140]
    s.phase = { type: 'beforeDraw', next: 1, asking: [0] }
    expect(autoAnswer(viewFor(s, 0), { flowers: false, grab: true })).toEqual({ action: { type: 'pass', seat: 0 }, after: 0 })
    expect(autoAnswer(viewFor(s, 0), { flowers: true, grab: true })!.after).toBe(8_000)
  })
  test('阿修攞 alone waits 5 seconds, or not at all when switched off', () => {
    const s = rune()
    s.phase = { type: 'claim', from: 1, next: 2, tile: 0, source: 'discard', answers: [null, null, null, null], options: [[{ type: 'snatch', seat: 0, tile: 9 }, { type: 'pass', seat: 0 }], [], [], []] }
    expect(autoAnswer(viewFor(s, 0), { flowers: false, grab: true })!.after).toBe(5_000)
    expect(autoAnswer(viewFor(s, 0), { flowers: false, grab: false })!.after).toBe(0)
    s.phase.options[0].push({ type: 'pong', seat: 0 })
    expect(autoAnswer(viewFor(s, 0), { flowers: false, grab: false })).toBeNull()
  })
  test('nothing is automatic on an ordinary turn', () => {
    const s = rune()
    s.phase = { type: 'turn', seat: 0, drawn: null, source: 'wall' }
    expect(autoAnswer(viewFor(s, 0), { flowers: false, grab: true })).toBeNull()
  })
  test('own-turn rune buttons live on the rune card, answers do not', () => {
    expect(isRuneCard({ type: 'siu', seat: 0 })).toBe('C7')
    expect(isRuneCard({ type: 'ban', seat: 0, suit: 1 })).toBe('C6')
    expect(isRuneCard({ type: 'pass', seat: 0 })).toBeNull()
  })
})

import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import type { GameEvent, RuneId } from '@rmk/engine'
import { clipIsOver, ClipWatch, fadedVolume, PORTRAITS, portraitFor, RUNE_CLIPS, SONG_CLIPS, songForEvent } from './clips.ts'

const used = (rune: RuneId, seat: 0 | 1 = 1) => ({ type: 'rune', seat, rune }) as Extract<GameEvent, { type: 'rune' }>

describe('rune clips', () => {
  const clip = RUNE_CLIPS.C7!
  test('SIUUUUU ends in the gap after "shi", before the next word at 2:36', () => {
    expect(clip).toMatchObject({ video: 'uVRp2NftiS4', start: 150 })
    expect(clip.start + clip.seconds).toBeGreaterThanOrEqual(155.7)
    expect(clip.start + clip.seconds).toBeLessThan(155.9)
  })
  test('咁撚FIRM keeps the whole shout, from 9:10.4 to the gap at 9:13', () => {
    const firm = RUNE_CLIPS.A6!
    expect(firm.video).toBe('RTJ2hfPg9dY')
    expect(firm.start).toBeLessThanOrEqual(550.4)
    expect(firm.start + firm.seconds).toBeGreaterThanOrEqual(553)
    expect(firm.start + firm.seconds).toBeLessThan(553.5)
  })
  test('FIRM and SIUUUUU are big moments, not songs: neither video is in the song list', () => {
    expect(Object.keys(RUNE_CLIPS).sort()).toEqual(['A6', 'C7'])
    const songs = Object.values(SONG_CLIPS).map((c) => c.video)
    for (const big of Object.values(RUNE_CLIPS)) {
      expect(songs).not.toContain(big.video)
      expect(big).not.toHaveProperty('pauses') // both take the big card, with no exceptions
    }
  })
  test('it keeps playing until the end of the moment', () => {
    expect(clipIsOver(clip, { waited: 3, position: 152 })).toBe(false)
    expect(clipIsOver(clip, { waited: 7, position: clip.start + clip.seconds })).toBe(true)
  })
  test('a video that never starts does not hold up the game', () => {
    expect(clipIsOver(clip, { waited: 4, position: null })).toBe(false)
    expect(clipIsOver(clip, { waited: 6, position: null })).toBe(true)
  })
  test('a phone that wants a tap first gets time for it', () => {
    expect(clipIsOver(clip, { waited: 11, position: null, blocked: true })).toBe(false)
    expect(clipIsOver(clip, { waited: 13, position: null, blocked: true })).toBe(true)
  })
  test('a song gets longer to load, because the game does not wait for it', () => {
    expect(clipIsOver(clip, { waited: 14, position: null, patient: true })).toBe(false)
    expect(clipIsOver(clip, { waited: 21, position: null, patient: true })).toBe(true)
    expect(clipIsOver(clip, { waited: 14, position: null, blocked: true, patient: true })).toBe(false)
  })
  test('a video that stalls is dropped too', () => expect(clipIsOver(clip, { waited: 16, position: 151 })).toBe(true))
})

describe('closing the card', () => {
  const song = { video: 'x', start: 94, seconds: 24, credit: '' }
  /** Runs the watch for some seconds in small steps, and says after how many it was over. */
  const run = (watch: ClipWatch, seconds: number, position: (t: number) => number | null, more = {}) => {
    for (let t = 0; t < seconds; t += 0.04) if (watch.tick(0.04, { position: position(t), ...more })) return t
    return null
  }
  test('closes when the chorus is over', () => expect(run(new ClipWatch(song, true), 60, (t) => 94 + t)).toBeCloseTo(24, 0))
  test('closes at once when YouTube says the video ended, even if its clock is short of the end', () => {
    const watch = new ClipWatch(song, true)
    expect(run(watch, 20, (t) => 94 + t)).toBeNull()
    expect(watch.tick(0.04, { position: 114, ended: true })).toBe(true)
  })
  test('closes a few seconds after the phone stops the video', () => {
    const watch = new ClipWatch(song, true)
    run(watch, 10, (t) => 94 + t)
    const closed = run(watch, 60, () => 104)!
    expect(closed).toBeGreaterThan(3)
    expect(closed).toBeLessThan(5)
  })
  test('a short pause to load more does not close it', () => {
    const watch = new ClipWatch(song, true)
    run(watch, 10, (t) => 94 + t)
    expect(run(watch, 2.5, () => 104)).toBeNull()
    expect(run(watch, 5, (t) => 104 + t)).toBeNull()
  })
  test('a slow start does not shorten the song', () => {
    const watch = new ClipWatch(song, true)
    expect(run(watch, 18, () => null)).toBeNull()
    expect(run(watch, 23, (t) => 94 + t)).toBeNull()
  })
})

describe('songs', () => {
  // First sung moment and last moment of each chorus, measured in the videos.
  const CHORUS = { A4: [148.7, 181.3], A6: [23, 46.2], B4: [70.5, 98.75], B6: [94.7, 117.6], C4: [40.1, 63.4], C6: [39, 58.2], D6: [56.3, 82.6] } as const
  test('every song rune plays their whole chorus, from before the first word to the end', () => {
    expect(Object.keys(SONG_CLIPS).sort()).toEqual(Object.keys(CHORUS))
    for (const [id, [first, last]] of Object.entries(CHORUS)) {
      const clip = SONG_CLIPS[id as RuneId]!
      expect(Number.isInteger(clip.start)).toBe(true) // YouTube only starts on whole seconds
      expect(clip.start).toBeLessThanOrEqual(first)
      expect(clip.start).toBeGreaterThan(first - 1)
      expect(clip.start + clip.seconds).toBeGreaterThanOrEqual(last)
      expect(clip.start + clip.seconds).toBeLessThan(last + 0.8)
    }
  })
  test('a song keeps its volume until the chorus is over, then fades', () => {
    const clip = SONG_CLIPS.D6!
    const end = clip.start + clip.seconds
    expect(fadedVolume(clip, end - 1, 55)).toBe(55)
    expect(fadedVolume(clip, end - 0.2, 55)).toBeLessThan(40)
    expect(fadedVolume(clip, end, 55)).toBe(0)
  })
  test('上和你, 遲了悔改, 阿修攞, 仙女座事故 and 甕中之鱉 play when used', () => {
    for (const id of ['A4', 'B4', 'B6', 'C4', 'C6'] as const) expect(songForEvent(used(id), 0)).toBe(id)
  })
  test('旋轉木馬 plays for other riders, since your own ride already has the music', () => {
    expect(songForEvent(used('D6', 1), 0)).toBe('D6')
    expect(songForEvent(used('D6', 0), 0)).toBeNull()
  })
  test('FB愛 plays its song when used, after the shout', () => expect(songForEvent(used('A6'), 0)).toBe('A6'))
  test('no code starts a song from a pick', () => {
    const table = readFileSync(new URL('./Table.tsx', import.meta.url), 'utf8')
    expect(table).not.toMatch(/songForPicks/)
  })
  test('runes without a song stay silent', () => expect(songForEvent(used('B3'), 0)).toBeNull())
})

describe('花姐 for 花遮', () => {
  const over = (runes: RuneId[]) => ({ type: 'handOver', result: { type: 'win', winner: 1, discarder: 0, winTile: 4, score: { faan: 5, patterns: [] }, change: [], adjustments: runes.map((rune) => ({ rune, seat: 0, from: 5, to: 4 })) } }) as unknown as GameEvent
  test('appears when 花遮 cuts a payment', () => expect(portraitFor([over(['D1', 'C2'])])).toBe('C2'))
  test('stays away when it did nothing', () => {
    expect(portraitFor([over(['C1'])])).toBeNull()
    expect(portraitFor([{ type: 'discard', seat: 0, tile: 1 }])).toBeNull()
  })
  test('shows only the part of the video with the name card', () => {
    const clip = PORTRAITS.C2!
    expect(clip.start).toBe(28)
    expect(clip.start + clip.seconds).toBeLessThan(32.5)
  })
})

import { describe, expect, test } from 'vitest'
import type { GameEvent } from '@rmk/engine'
import { DEFAULTS, onTableTap, onTileTap, readSettings } from './settings.ts'
import { soundsFor } from './sounds.ts'

describe('settings', () => {
  test('nothing saved gives the defaults', () => expect(readSettings(null)).toEqual(DEFAULTS))
  test('saved choices are kept', () => {
    const mine = { ...DEFAULTS, discard: 'single', songVolume: 0, musicVolume: 10, voice: false }
    expect(readSettings(JSON.stringify(mine))).toEqual(mine)
  })
  test('broken or strange saved data falls back to safe values', () => {
    expect(readSettings('{oops')).toEqual(DEFAULTS)
    expect(readSettings(JSON.stringify({ discard: 'triple', songVolume: 900, effectVolume: 'loud', tapTable: 1 }))).toEqual({ ...DEFAULTS, songVolume: 100 })
    expect(readSettings('null')).toEqual(DEFAULTS)
  })
})

describe('tapping a tile', () => {
  test('two taps: the first picks it, the second discards it', () => {
    expect(onTileTap('double', 7, null)).toBe('select')
    expect(onTileTap('double', 7, 7)).toBe('discard')
    expect(onTileTap('double', 8, 7)).toBe('select')
  })
  test('one tap discards at once', () => expect(onTileTap('single', 7, null)).toBe('discard'))
})

describe('tapping the table', () => {
  const ready = { on: true, drawn: 5, selected: null, actions: ['discard'], sinceTurn: 1000 }
  test('discards the drawn tile when switched on', () => expect(onTableTap(ready)).toBe('discard'))
  test('does nothing when switched off, or with nothing drawn', () => {
    expect(onTableTap({ ...ready, on: false })).toBe('nothing')
    expect(onTableTap({ ...ready, drawn: null })).toBe('nothing')
  })
  test('puts a picked tile back first', () => expect(onTableTap({ ...ready, selected: 9 })).toBe('deselect'))
  test('never throws away a win or a 槓', () => {
    for (const type of ['win', 'flowerWin', 'kong']) expect(onTableTap({ ...ready, actions: ['discard', type] })).toBe('nothing')
  })
  test('ignores a tap that lands just as the tile arrives', () => expect(onTableTap({ ...ready, sinceTurn: 200 })).toBe('nothing'))
  test('ignores a locked tile', () => expect(onTableTap({ ...ready, actions: [] })).toBe('nothing'))
})

describe('sounds', () => {
  const win = (winner: 0 | 1, discarder: 0 | 1 | 2 | null) => ({ type: 'handOver', result: { type: 'win', winner, discarder, winTile: 4, score: { faan: 3, patterns: [] }, change: [] } }) as GameEvent
  test('each move has its own sound', () => {
    expect(soundsFor([{ type: 'discard', seat: 1, tile: 3 }], 0)).toEqual(['discard'])
    for (const type of ['chow', 'pong', 'kong'] as const) expect(soundsFor([{ type, seat: 2 }], 0)).toEqual([type])
    expect(soundsFor([{ type: 'flower', seat: 2, tile: 140 }], 0)).toEqual(['flower'])
  })
  test('only my own draw is heard, and it marks my turn', () => {
    expect(soundsFor([{ type: 'draw', seat: 0 }], 0)).toEqual(['draw'])
    expect(soundsFor([{ type: 'draw', seat: 1 }], 0)).toEqual([])
  })
  test('食糊, 自摸, 出銃 and 流局 sound different', () => {
    expect(soundsFor([win(1, 2)], 0)).toEqual(['win'])
    expect(soundsFor([win(1, null)], 0)).toEqual(['selfWin'])
    expect(soundsFor([win(1, 0)], 0)).toEqual(['win', 'ouch'])
    expect(soundsFor([{ type: 'handOver', result: { type: 'draw', change: [0, 0, 0, 0] } }], 0)).toEqual(['drawnHand'])
  })
  test('a deal is one sound, not one per flower', () => {
    expect(soundsFor([{ type: 'deal' }, { type: 'flower', seat: 0, tile: 140 }, { type: 'flower', seat: 1, tile: 141 }], 0)).toEqual(['deal'])
  })
  test('runes with their own video stay quiet, others chime', () => {
    expect(soundsFor([{ type: 'rune', seat: 1, rune: 'B4' }], 0)).toEqual(['rune'])
    expect(soundsFor([{ type: 'rune', seat: 1, rune: 'C7' }], 0)).toEqual([])
  })
})

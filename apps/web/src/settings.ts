import type { TileId } from '@rmk/engine'

export interface Settings {
  /** 'double': tap to pick, tap again to discard. 'single': one tap discards. */
  discard: 'double' | 'single'
  /** Tapping empty table discards the tile just drawn. */
  tapTable: boolean
  /** Volumes from 0 (off) to 100. */
  songVolume: number
  clipVolume: number
  effectVolume: number
  /** The player's own songs. */
  musicVolume: number
  /** Speak 上, 碰, 槓 and 食糊 aloud. */
  voice: boolean
  /** Small numbers on the 筒 tiles. */
  numbers: boolean
}

export const DEFAULTS: Settings = { discard: 'double', tapTable: false, songVolume: 55, clipVolume: 75, effectVolume: 70, musicVolume: 35, voice: true, numbers: true }
const KEY = 'settings'

/** Reads saved settings, replacing anything missing or invalid with a default. */
export function readSettings(text: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {}
  try { saved = JSON.parse(text ?? '{}') ?? {} } catch { /* damaged data: use the defaults */ }
  const result: Settings = { ...DEFAULTS }
  if (saved.discard === 'single' || saved.discard === 'double') result.discard = saved.discard
  for (const key of ['songVolume', 'clipVolume', 'effectVolume', 'musicVolume'] as const) {
    const value = saved[key]
    if (typeof value === 'number' && Number.isFinite(value)) result[key] = Math.max(0, Math.min(100, Math.round(value)))
  }
  for (const key of ['tapTable', 'voice', 'numbers'] as const) {
    const value = saved[key]
    if (typeof value === 'boolean') result[key] = value
  }
  return result
}
export const loadSettings = (): Settings => { try { return readSettings(localStorage.getItem(KEY)) } catch { return DEFAULTS } }
export const saveSettings = (settings: Settings) => { try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* private browsing */ } }

export const onTileTap = (mode: Settings['discard'], tile: TileId, selected: TileId | null): 'select' | 'discard' =>
  mode === 'single' || selected === tile ? 'discard' : 'select'

/** A tap meant for something else must not throw a tile away. */
const TAP_GUARD = 350
interface TableTap { on: boolean; drawn: TileId | null; selected: TileId | null; actions: readonly string[]; /** Milliseconds since the tile was drawn. */ sinceTurn: number }

export function onTableTap({ on, drawn, selected, actions, sinceTurn }: TableTap): 'discard' | 'deselect' | 'nothing' {
  if (selected !== null) return 'deselect'
  if (!on || drawn === null || sinceTurn < TAP_GUARD || !actions.includes('discard')) return 'nothing'
  return actions.some((a) => a === 'win' || a === 'flowerWin' || a === 'kong') ? 'nothing' : 'discard'
}

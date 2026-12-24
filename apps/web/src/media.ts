import { createContext, useContext } from 'react'
import type { RuneId } from '@rmk/engine'
import { decodeSound } from './sounds.ts'

/** song: a chorus in the small card. clip: FIRM or SIUUUUU, big in the middle. card: 花姐's picture. */
export type MediaKind = 'song' | 'clip' | 'card'
const TYPES = { mp3: false, m4a: false, ogg: false, wav: false, mp4: true, webm: true } as const

/** Finds, for example, "song-B6.mp3" or "clip-C7.mp4" in a list of file names. */
export function findFile(names: readonly string[], kind: MediaKind, rune: RuneId): { path: string; video: boolean } | null {
  for (const path of names) {
    const [, base, type] = /^(.+)\.(\w+)$/.exec(path) ?? []
    if (base === `${kind}-${rune}` && type.toLowerCase() in TYPES) return { path, video: TYPES[type.toLowerCase() as keyof typeof TYPES] }
  }
  return null
}

export interface Loaded { url: string; video: boolean; /** Null for a silent video. */ sound: AudioBuffer | null }

/** The owner's own files. They are downloaded once, when a rune that needs them is on the table. */
export class MediaLibrary {
  private loads = new Map<string, Promise<Loaded>>()
  constructor(private names: readonly string[], private download: (path: string) => Promise<Blob>) {}

  get(kind: MediaKind, rune: RuneId): (() => Promise<Loaded>) | null {
    const file = findFile(this.names, kind, rune)
    if (!file) return null
    return () => {
      let load = this.loads.get(file.path)
      if (!load) {
        load = this.download(file.path).then(async (blob) => {
          const sound = await decodeSound(await blob.arrayBuffer())
          if (!sound && !file.video) throw new Error(`Cannot play ${file.path}`)
          return { url: URL.createObjectURL(blob), video: file.video, sound }
        })
        load.catch(() => this.loads.delete(file.path)) // so that it is tried again next time
        this.loads.set(file.path, load)
      }
      return load
    }
  }
  /** Gets everything these runes need, so it can start at once. */
  prepare(runes: readonly RuneId[]) {
    for (const rune of runes) for (const kind of ['song', 'clip', 'card'] as const) this.get(kind, rune)?.().catch(() => {})
  }
}
export const MediaContext = createContext(new MediaLibrary([], () => Promise.reject(new Error('No files'))))
export const useMedia = () => useContext(MediaContext)

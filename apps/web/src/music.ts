import { useEffect, useSyncExternalStore } from 'react'
import { deleteSong, listSongs, readSong, saveSong } from './musicStore.ts'
import type { SongInfo } from './musicStore.ts'
import { throughMixer } from './sounds.ts'
import type { TextKey } from './text.ts'

export interface MusicOutput { open: (url: string) => void; play: () => Promise<void>; pause: () => void; setVolume: (volume: number) => void }

/** Plays the player's own songs, one after another, during a match. */
export class MusicPlayer {
  current: string | null = null
  playing = false
  private tracks: readonly string[] = []
  private opened: string | null = null
  private broken = new Set<string>()
  private holds = new Set<string>()
  private volume = 0
  private match = false
  private preview = false
  private paused = false

  constructor(private out: MusicOutput, private load: (id: string) => Promise<string>, private changed: () => void = () => {}) {}

  setTracks(ids: readonly string[]) {
    this.tracks = ids
    if (this.current !== null && !ids.includes(this.current)) { this.stop(); this.current = this.opened = null }
    this.sync()
  }
  setMatch(on: boolean) { this.match = on; if (on) this.paused = false; this.sync() }
  setVolume(volume: number) { this.volume = volume; this.out.setVolume(volume); this.sync() }
  /** Something else is making music. It carries on when every hold has gone. */
  hold(why: string, on: boolean) { if (on) this.holds.add(why); else this.holds.delete(why); this.sync() }
  /** Plays this track, or pauses it if it is playing. */
  toggle(id: string) {
    if (this.playing && this.current === id) this.paused = true
    else { this.paused = false; this.preview = true; this.broken.delete(id); this.current = id }
    this.sync()
  }
  /** Settings have closed, so music carries on only in a match. */
  endPreview() { this.preview = false; this.sync() }
  next() {
    const usable = this.tracks.filter((id) => !this.broken.has(id))
    this.current = usable[(usable.indexOf(this.current ?? '') + 1) % usable.length] ?? null
    this.opened = null // so that a single track starts again
    this.playing = false
    this.sync()
  }

  /** Brings the sound in line with everything above. Also called on every tap, because phones may refuse until then. */
  sync() {
    const wanted = !this.paused && this.volume > 0 && this.holds.size === 0 && (this.match || this.preview)
    this.current ??= this.tracks.find((id) => !this.broken.has(id)) ?? null
    const id = this.current
    if (!wanted || id === null) return this.stop()
    if (this.opened !== id) {
      this.stop()
      this.opened = id
      this.load(id).then((url) => { if (this.opened === id) { this.out.open(url); this.ready = id; this.sync() } }, () => {
        this.broken.add(id)
        if (this.current === id) { this.current = this.opened = null; this.sync() }
      })
      return
    }
    if (this.ready !== id || this.playing) return
    this.playing = true
    this.changed()
    this.out.play().catch(() => { this.playing = false; this.changed() })
  }
  private ready: string | null = null
  private stop() {
    if (this.playing) this.out.pause()
    this.playing = false
    this.changed()
  }
}

// ---------------------------------------------------------------- adding files

const MOST = 20
const BIGGEST = 40e6
export const MUSIC_TYPES = '.mp3,.m4a,.aac,.wav,.ogg,.flac,audio/*'
export const songName = (file: string) => file.replace(/\.[^.]+$/, '')
/** What is wrong with a file, or null if it can be added. */
export function checkFile({ name, type, size }: Pick<File, 'name' | 'type' | 'size'>, already: number): TextKey | null {
  if (already >= MOST) return 'musicFull'
  if (!type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(name)) return 'musicBadFile'
  return size > BIGGEST ? 'musicTooBig' : null
}
/** Asks the browser whether it can really play this, since shop files may be locked. */
const canPlay = (file: Blob) => new Promise<boolean>((resolve) => {
  const url = URL.createObjectURL(file)
  const audio = new Audio()
  const done = (ok: boolean) => { window.clearTimeout(timer); audio.removeAttribute('src'); URL.revokeObjectURL(url); resolve(ok) }
  const timer = window.setTimeout(() => done(true), 6000)
  audio.onloadedmetadata = () => done(true)
  audio.onerror = () => done(false)
  audio.preload = 'metadata'
  audio.src = url
  audio.load()
})

// ---------------------------------------------------------------- the one player of this page

export interface MusicState { songs: SongInfo[]; current: string | null; playing: boolean }
let state: MusicState = { songs: [], current: null, playing: false }
const listeners = new Set<() => void>()
const update = (part: Partial<MusicState>) => { state = { ...state, ...part }; listeners.forEach((l) => l()) }

function speaker(): MusicOutput {
  const audio = typeof Audio === 'undefined' ? null : new Audio()
  let url = ''
  let level = 0
  // iPhones ignore an element's own volume, so the game's mixer sets it. The mixer exists only after the first tap.
  const setLevel = () => { const gain = audio && throughMixer(audio); if (gain) gain.gain.value = level / 100 }
  if (audio) audio.onended = () => music.next()
  return {
    open: (next) => { if (url) URL.revokeObjectURL(url); url = next; if (audio) audio.src = next },
    play: async () => { setLevel(); await audio!.play() },
    pause: () => audio?.pause(),
    setVolume: (volume) => { level = volume; setLevel() },
  }
}
export const music: MusicPlayer = new MusicPlayer(speaker(), async (id) => URL.createObjectURL(await readSong(id)), () => {
  if (state.current !== music.current || state.playing !== music.playing) update({ current: music.current, playing: music.playing })
})

async function refresh() {
  const songs = await listSongs()
  update({ songs })
  music.setTracks(songs.map((s) => s.id))
}
/** Saves files on this device. Returns the first problem, if any. */
export async function addSongs(files: readonly File[]): Promise<TextKey | null> {
  let problem: TextKey | null = null
  let count = state.songs.length
  for (const file of files) {
    let wrong = checkFile(file, count)
    if (!wrong && !(await canPlay(file))) wrong = 'musicBadFile'
    if (!wrong) try { await saveSong(songName(file.name), file); count++ } catch { wrong = 'musicNoRoom' }
    problem ??= wrong
  }
  // Asks the browser not to clear these when it needs space. It may say no.
  if (count > state.songs.length) void navigator.storage?.persist?.().catch(() => {})
  await refresh().catch(() => {})
  return problem
}
export async function removeSong(id: string) { await deleteSong(id).catch(() => {}); await refresh().catch(() => {}) }

export function useMusic(): MusicState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
}
/** Once, for the whole app: loads the list and follows the volume. */
export function useMusicBox(volume: number) {
  useEffect(() => { void refresh().catch(() => {}) }, [])
  useEffect(() => music.setVolume(volume), [volume])
  useEffect(() => {
    const onTap = () => music.sync()
    window.addEventListener('pointerup', onTap)
    return () => window.removeEventListener('pointerup', onTap)
  }, [])
}

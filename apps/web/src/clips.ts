import type { GameEvent, RuneId, Seat } from '@rmk/engine'

/** A moment in a YouTube video. The game plays the owner's own file instead when there is one (see media.ts). */
export interface Clip {
  video: string
  /** Whole seconds only, because that is all YouTube accepts. */
  start: number
  seconds: number
  credit: string
}

/* Change videos and times here; no other code needs to know. */

/** Big moments in the middle of the table, which waits a few seconds for them. */
export const RUNE_CLIPS: Partial<Record<RuneId, Clip>> = {
  // The shout begins at 550.4, and there is a gap at 553.2.
  A6: { video: 'RTJ2hfPg9dY', start: 550, seconds: 3.2, credit: 'JFFLive四方城精華 · 隆巴仔' },
  // "su~shi~" fades out at 155.7 and the next word starts at 156.0.
  C7: { video: 'uVRp2NftiS4', start: 150, seconds: 5.75, credit: 'JFFLive精華 · 隆巴仔' },
}

/** Whole choruses, played in a small card while the game goes on. */
export const SONG_CLIPS: Partial<Record<RuneId, Clip>> = {
  A4: { video: 'FM3JBhWyKVg', start: 148, seconds: 33.8, credit: '想和你 · 周殷廷' },
  A6: { video: 'xigp_04qQtY', start: 23, seconds: 23.6, credit: 'FB愛不完 · 床哥 × Novel Fergus' },
  B6: { video: 'KIII4bQLVh4', start: 94, seconds: 24, credit: '仙女座事故 · 陳健安 良少' },
  B4: { video: 'TnC9SodBq-8', start: 70, seconds: 29.2, credit: '遲了悔改 · 周殷廷' },
  C4: { video: 'jaq4PAAKNUM', start: 40, seconds: 23.8, credit: '阿修羅 · 周殷廷' },
  C6: { video: 'EtRvnD60fDA', start: 39, seconds: 19.6, credit: '甕中之鱉 · Endy Chow' },
  D6: { video: 'YjKifCk-RU0', start: 56, seconds: 27, credit: '旋轉木馬 · ICHIBAN GIRLS' },
}

/** Silent picture cards, shown through YouTube's player so that no photo is copied. */
export const PORTRAITS: Partial<Record<RuneId, Clip>> = {
  // 花遮 sounds like 花姐. The video's name card is on screen from 28.0 to 32.4.
  C2: { video: 'jDv5lMrSq7s', start: 28, seconds: 4.2, credit: '花姐 黃慧君 · TEDxHSUHK' },
}

/** The picture to show when a hand ends: only if that rune really lowered a payment. */
export function portraitFor(events: readonly GameEvent[]): RuneId | null {
  for (const e of events) {
    if (e.type !== 'handOver' || e.result.type !== 'win') continue
    const saver = e.result.adjustments?.find((a) => PORTRAITS[a.rune])
    if (saver) return saver.rune
  }
  return null
}

/** The song to play when a rune is used. Picking a rune is always silent. */
export function songForEvent({ rune, seat }: Extract<GameEvent, { type: 'rune' }>, human: Seat): RuneId | null {
  if (rune === 'steal' || !SONG_CLIPS[rune]) return null
  return rune === 'D6' && seat === human ? null : rune
}

const FADE = 0.4
/** Fades a song out over its last moments. */
export const fadedVolume = (clip: Clip, position: number, volume: number): number =>
  Math.round(volume * Math.max(0, Math.min(1, (clip.start + clip.seconds - position) / FADE)))

const START_LIMIT = 5
/** Longer when a phone wants a tap first. */
const TAP_LIMIT = 12
/** Songs play beside the game, so a slow phone may take this long to load one. */
const PATIENT_LIMIT = 20
const STALL_LIMIT = 9

/** `waited` is seconds since the card opened, `position` where the video is, or null before it plays. */
export function clipIsOver(clip: Clip, { waited, position, blocked = false, patient = false }: { waited: number; position: number | null; blocked?: boolean; patient?: boolean }): boolean {
  if (position === null) return waited > (patient ? PATIENT_LIMIT : blocked ? TAP_LIMIT : START_LIMIT)
  return position >= clip.start + clip.seconds || waited > clip.seconds + STALL_LIMIT
}

/** Seconds a video may stand still before its card closes. Phones sometimes stop a video by themselves. */
const STILL_LIMIT = 4

/** Decides when a clip's card should close. */
export class ClipWatch {
  private waited = 0
  private still = 0
  private last: number | null = null
  constructor(private clip: Clip, private patient: boolean) {}

  /** `step` is the seconds since the last call. Returns true when the card should close. */
  tick(step: number, { position, blocked = false, ended = false }: { position: number | null; blocked?: boolean; ended?: boolean }): boolean {
    if (position !== null && this.last === null) this.waited = 0 // loading time does not count against the clip
    this.waited += step
    this.still = position !== null && position === this.last ? this.still + step : 0
    this.last = position ?? this.last
    return ended || this.still > STILL_LIMIT || clipIsOver(this.clip, { waited: this.waited, position, blocked, patient: this.patient })
  }
}

import type { GameEvent, Seat } from '@rmk/engine'
import { RUNE_CLIPS } from './clips.ts'

export type Sound = 'deal' | 'draw' | 'discard' | 'flower' | 'chow' | 'pong' | 'kong' | 'win' | 'selfWin' | 'ouch' | 'drawnHand' | 'rune' | 'pick' | 'tap' | 'finish'

/** Which sounds a move makes, from one player's side of the table. */
export function soundsFor(events: readonly GameEvent[], me: Seat): Sound[] {
  if (events.some((e) => e.type === 'deal')) return ['deal']
  return events.flatMap((e): Sound[] => {
    switch (e.type) {
      case 'discard': case 'flower': case 'chow': case 'pong': case 'kong': return [e.type]
      case 'draw': return e.seat === me ? ['draw'] : []
      case 'rune': return e.rune !== 'steal' && RUNE_CLIPS[e.rune] ? [] : ['rune']
      case 'matchOver': return ['finish']
      case 'handOver':
        if (e.result.type === 'draw') return ['drawnHand']
        return [e.result.discarder === null ? 'selfWin' : 'win', ...(e.result.discarder === me ? ['ouch' as const] : [])]
      default: return []
    }
  })
}

// ---------------------------------------------------------------- playing them
// Every effect is made on the spot with Web Audio, so there are no sound files to license.

let context: AudioContext | null = null
let output: GainNode | null = null
let noise: AudioBuffer | null = null

/** Browsers allow sound only after a click, so this is called from one. */
export function wakeSound(): void {
  try {
    context ??= new AudioContext()
    if (!output) {
      output = context.createGain()
      output.connect(context.destination)
      noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    void context.resume()
  } catch { context = null }
}

/** Turns a sound or video file into something that can start instantly. Null if it has no sound. */
export async function decodeSound(bytes: ArrayBuffer): Promise<AudioBuffer | null> {
  try { return await (context ?? new OfflineAudioContext(2, 1, 44_100)).decodeAudioData(bytes) } catch { return null }
}

const mixed = new WeakMap<HTMLMediaElement, GainNode>()
/** Sends an audio element through the game's own output, and returns its volume control. Null before the first tap. */
export function throughMixer(element: HTMLMediaElement): GainNode | null {
  let gain = mixed.get(element) ?? null
  if (!gain && context) {
    gain = context.createGain()
    context.createMediaElementSource(element).connect(gain).connect(context.destination)
    mixed.set(element, gain)
  }
  return gain
}

export interface Playing { setVolume: (volume: number) => void; stop: () => void }
/** Plays a decoded file from `from` seconds in, through the same output the effects use, which one tap has already unlocked. */
export function playBuffer(sound: AudioBuffer, from: number, volume: number): Playing | null {
  wakeSound()
  if (!context) return null
  const source = context.createBufferSource()
  const gain = context.createGain()
  source.buffer = sound
  gain.gain.value = volume / 100
  source.connect(gain).connect(context.destination)
  source.start(0, from)
  return { setVolume: (v) => { gain.gain.value = v / 100 }, stop: () => { try { source.stop() } catch { /* already over */ } gain.disconnect() } }
}

/** A tile hitting the table: a sharp click with a short wooden knock under it. */
function clack(at: number, loud = 1, pitch = 1) {
  const c = context!
  const click = c.createBufferSource()
  click.buffer = noise
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 2700 * pitch * (0.93 + Math.random() * 0.14)
  band.Q.value = 1.6
  click.connect(band).connect(envelope(at, 0.9 * loud, 0.05))
  click.start(at, Math.random() * 0.3, 0.08)
  tone(at, 330 * pitch, 0.5 * loud, 0.07, 'triangle', 150 * pitch)
  tone(at, 1250 * pitch, 0.16 * loud, 0.035, 'sine')
}

function envelope(at: number, peak: number, length: number): GainNode {
  const gain = context!.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  gain.connect(output!)
  return gain
}

function tone(at: number, from: number, peak: number, length: number, type: OscillatorType = 'sine', to = from) {
  const wave = context!.createOscillator()
  wave.type = type
  wave.frequency.setValueAtTime(from, at)
  if (to !== from) wave.frequency.exponentialRampToValueAtTime(to, at + length)
  wave.connect(envelope(at, peak, length))
  wave.start(at)
  wave.stop(at + length + 0.02)
}
const tune = (at: number, notes: number[], gap: number, peak: number, length: number, type: OscillatorType = 'triangle') => notes.forEach((n, i) => tone(at + i * gap, n, peak, length, type))

const RECIPES: Record<Sound, (t: number) => void> = {
  discard: (t) => clack(t),
  draw: (t) => clack(t, 0.35, 1.35),
  tap: (t) => clack(t, 0.18, 1.7),
  deal: (t) => { for (let i = 0; i < 16; i++) clack(t + i * 0.045 + Math.random() * 0.02, 0.22 + Math.random() * 0.2, 0.85 + Math.random() * 0.5) },
  flower: (t) => tune(t, [1047, 1319, 1568], 0.06, 0.16, 0.35, 'sine'),
  chow: (t) => { clack(t, 0.9); clack(t + 0.09, 1) },
  pong: (t) => { clack(t, 1.1, 0.85); clack(t + 0.07, 1.1, 0.85); tone(t, 110, 0.6, 0.22, 'sine', 55) },
  kong: (t) => { for (let i = 0; i < 4; i++) clack(t + i * 0.07, 1.1, 0.8); tone(t + 0.21, 95, 0.8, 0.35, 'sine', 42) },
  win: (t) => { clack(t, 1.2, 0.8); tune(t + 0.08, [523, 659, 784, 1047], 0.1, 0.3, 0.5) },
  selfWin: (t) => { clack(t, 1.3, 0.75); tune(t + 0.08, [523, 659, 784, 1047, 1319, 1568], 0.085, 0.3, 0.6); tune(t + 0.62, [1047, 1319, 1568], 0, 0.18, 1) },
  ouch: (t) => tone(t + 0.55, 330, 0.3, 0.5, 'sawtooth', 110),
  drawnHand: (t) => tune(t, [440, 392, 330], 0.16, 0.22, 0.4),
  rune: (t) => { tone(t, 300, 0.14, 0.4, 'sine', 1500); tune(t + 0.12, [988, 1319, 1976], 0.07, 0.13, 0.5, 'sine') },
  pick: (t) => tune(t, [660, 990], 0.07, 0.2, 0.3),
  finish: (t) => tune(t, [523, 523, 523, 698, 880, 1047], 0.13, 0.28, 0.45),
}

export function playSound(sound: Sound, volume: number): void {
  if (!context || !output || volume <= 0) return
  output.gain.value = (volume / 100) ** 1.5
  RECIPES[sound](context.currentTime + 0.005)
}

// ---------------------------------------------------------------- spoken calls

const CALLS: Partial<Record<Sound, string>> = { chow: '上', pong: '碰', kong: '槓', win: '食糊', selfWin: '自摸' }

/** Says the call in Cantonese. Silent on devices without a Cantonese voice, rather than using the wrong language. */
export function speakCall(sound: Sound, volume: number): void {
  const text = CALLS[sound]
  if (text) speakLine(text, volume)
}
/** Reads Cantonese aloud with the device's own voice, if it has one. */
export function speakLine(text: string, volume: number): void {
  if (volume <= 0 || !('speechSynthesis' in window)) return
  const voice = speechSynthesis.getVoices().find((v) => /^(zh[-_]HK|yue)/i.test(v.lang))
  if (!voice) return
  const line = new SpeechSynthesisUtterance(text)
  Object.assign(line, { voice, lang: voice.lang, volume: volume / 100, rate: 1.25, pitch: 0.95 })
  speechSynthesis.cancel()
  speechSynthesis.speak(line)
}
export const hasCantoneseVoice = (): boolean => 'speechSynthesis' in window && speechSynthesis.getVoices().some((v) => /^(zh[-_]HK|yue)/i.test(v.lang))

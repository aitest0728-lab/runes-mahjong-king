import { ANSWER_LIMITS, DEFAULT_SETTINGS, SPARE_TIME } from '@rmk/protocol'

export interface Decision { hand: number; /** Changes when I have something new to decide, and is empty when I have nothing. */ key: string; /** The kind of moment, such as 'turn'. */ type: string }

/** Keeps my time in practice, with the same limits as the server. Times are in milliseconds. */
export class PracticeClock {
  private hand = -1
  private key = ''
  private type = ''
  private since = 0
  private spare = SPARE_TIME
  private pausedAt: number | null = null

  /** Returns when my time runs out, or null while there is nothing to decide or the clock is stopped. */
  update({ hand, key, type }: Decision, now: number, paused: boolean): { at: number; spare: number } | null {
    if (key !== this.key) {
      const turn = DEFAULT_SETTINGS.turnSeconds * 1000
      if (this.key && this.type === 'turn') this.spare = Math.max(0, this.spare - Math.max(0, (this.pausedAt ?? now) - this.since - turn))
      Object.assign(this, { key, type, since: now, pausedAt: null })
    }
    if (hand !== this.hand) { this.hand = hand; this.spare = SPARE_TIME }
    if (paused) { this.pausedAt ??= now; return null }
    if (this.pausedAt !== null) { this.since += now - this.pausedAt; this.pausedAt = null }
    if (!key) return null
    return type === 'turn'
      ? { at: this.since + DEFAULT_SETTINGS.turnSeconds * 1000 + this.spare, spare: this.spare }
      : { at: this.since + (ANSWER_LIMITS[type] ?? 10_000), spare: 0 }
  }
}

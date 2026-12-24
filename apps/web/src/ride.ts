/** The 旋轉木馬 rhythm game: tap as each horse reaches the ring. */
export const RIDE_SECONDS = 15
const WINDOW = 0.17
/** Beats of the 旋轉木馬 chorus: its lines are 3 seconds apart, starting 0.3 seconds into the clip. */
const beat = (n: number) => 0.3 + n * 0.75
/** Seconds at which a horse arrives, always on a beat. */
export const RIDE_NOTES: number[] = [2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19].map(beat)

export const hitNote = (tap: number, taken: ReadonlySet<number>): number => {
  let best = -1
  RIDE_NOTES.forEach((note, i) => {
    if (!taken.has(i) && Math.abs(note - tap) <= WINDOW && (best < 0 || Math.abs(note - tap) < Math.abs(RIDE_NOTES[best] - tap))) best = i
  })
  return best
}

/** 0 to 100. A tap that hits nothing cancels half a hit. */
export function rideScore(taps: readonly number[]): number {
  const taken = new Set<number>()
  let misses = 0
  for (const tap of taps) {
    const note = hitNote(tap, taken)
    if (note < 0) misses++
    else taken.add(note)
  }
  return Math.round((100 * Math.max(0, taken.size - misses / 2)) / RIDE_NOTES.length)
}

import type { Kind, Meld } from '../src/tiles.ts'
import type { WinContext } from '../src/score.ts'

const HONOUR: Record<string, Kind> = { E: 27, S: 28, W: 29, N: 30, R: 31, G: 32, B: 33 }

/** "123d 55c EEE" -> kinds. d=筒 b=索 c=萬, ESWN winds, R中 G發 B白. */
export function k(text: string): Kind[] {
  return text.split(/\s+/).filter(Boolean).flatMap((part) => {
    const suit = 'dbc'.indexOf(part.at(-1)!)
    if (suit >= 0) return [...part.slice(0, -1)].map((n) => suit * 9 + Number(n) - 1)
    return [...part].map((c) => HONOUR[c])
  })
}
export const pong = (t: string): Meld => ({ type: 'pong', kind: k(t)[0], concealed: false })
export const chow = (t: string): Meld => ({ type: 'chow', kind: k(t)[0], concealed: false })
export const kong = (t: string, concealed = false): Meld => ({ type: 'kong', kind: k(t)[0], concealed })

/** West seat in an East round, won on a discard, holding one flower that is not its own (春). */
export function ctx(hand: string, over: Partial<Omit<WinContext, 'winTile'>> & { win?: string } = {}): WinContext {
  const { win, ...rest } = over
  const concealed = k(hand)
  return {
    concealed, melds: [], flowers: [34], winTile: win ? k(win)[0] : concealed.at(-1)!,
    selfDraw: false, seatWind: 2, roundWind: 0, robKong: false, lastTile: false, kongDraw: false,
    heavenly: false, earthly: false, ...rest,
  }
}

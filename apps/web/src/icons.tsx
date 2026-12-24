import type { ReactNode } from 'react'
import type { RuneId } from '@rmk/engine'
import { RUNE_ART } from './RuneArt.tsx'

const K = '#2a1a33'
const line = { stroke: K, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const face = <><circle cx="18" cy="35" r="2" fill={K} /><circle cx="30" cy="35" r="2" fill={K} /><path d="M21 39C23 41 25 41 27 39" fill="none" {...line} /></>

/** 點心 and drinks, drawn for player icons. */
const TREATS: Record<string, ReactNode> = {
  siumai: <><path d="M9 26C7 42 14 50 24 50C34 50 41 42 39 26C33 31 15 31 9 26Z" fill="#ffd45e" {...line} /><ellipse cx="24" cy="25" rx="15" ry="7" fill="#e99a86" {...line} /><circle className="move-bob" cx="24" cy="21" r="4.5" fill="#ff7a2e" {...line} />{face}</>,
  pineapplebun: <><path d="M6 36C6 14 42 14 42 36C42 46 6 46 6 36Z" fill="#e8a54b" {...line} /><path d="M12 24L22 34M22 19L36 32M32 19L18 34M38 26L30 34" stroke="#b97324" strokeWidth="2" /><rect className="move-beat" x="16" y="8" width="16" height="7" rx="2" fill="#fff0a8" {...line} /><g transform="translate(0 4)">{face}</g></>,
  milktea: <><path d="M10 16H38L34 50H14Z" fill="#c98a5b" {...line} /><path d="M9 16H39" {...line} strokeWidth="4" /><path className="move-sway" style={{ transformOrigin: '30px 40px' }} d="M30 16L35 3" stroke="#ff5c9f" strokeWidth="4" strokeLinecap="round" />{face}</>,
  eggtart: <><path d="M6 28L12 46H36L42 28Z" fill="#e2a04a" {...line} /><ellipse cx="24" cy="27" rx="18" ry="9" fill="#ffe06b" {...line} /><path d="M13 32L16 46M24 36V46M35 32L32 46" {...line} strokeWidth="1.5" /><ellipse className="move-twinkle" cx="18" cy="24" rx="4" ry="1.6" fill="#fff" /></>,
}
const RUNE_ICONS: RuneId[] = ['A1', 'A2', 'A6', 'B1', 'B4', 'B5', 'B6', 'C1', 'C2', 'C6', 'C7', 'D1', 'D2', 'D3', 'D6', 'D7']
/** Twenty free icons. More unlock with ranks in stage 4. */
export const ICONS: string[] = [...Object.keys(TREATS), ...RUNE_ICONS]

export const PlayerIcon = ({ id, big }: { id: string; big?: boolean }) => (
  <span className={`player-icon rune ${big ? 'big' : ''}`} aria-hidden="true"><svg viewBox="0 0 48 56">{TREATS[id] ?? RUNE_ART[id as RuneId] ?? RUNE_ART.A1}</svg></span>
)

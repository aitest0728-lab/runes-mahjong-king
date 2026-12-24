import type { ReactNode } from 'react'

export type LobbyTile = 'ranked' | 'board' | 'quick' | 'room' | 'join' | 'practice' | 'stats' | 'book' | 'faan' | 'settings' | 'invite'

const RED = '#c8202f', GREEN = '#0c7a4b', BLUE = '#2451b5', INK = '#1d2b57', GOLD = '#f0a41c', PAPER = '#fffdf5'
const line = { stroke: INK, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const head = (x: number, y: number, colour: string) => <circle cx={x} cy={y} r="7" fill={colour} {...line} />

/** Drawn in the red, green and blue of real mahjong tiles. */
export const LOBBY_ART: Record<LobbyTile, ReactNode> = {
  ranked: <><path d="M12 6h40v22c0 16-9 25-20 30C21 53 12 44 12 28Z" fill={BLUE} {...line} /><path d="M18 12h28v16c0 11-6 18-14 22-8-4-14-11-14-22Z" fill={PAPER} {...line} /><path d="M23 33l-3-14 7 5 5-8 5 8 7-5-3 14Z" fill={GOLD} {...line} /><path d="M24 39h16" {...line} strokeWidth="4" /></>,
  board: <><path d="M4 34h18v24H4Z" fill={GREEN} {...line} /><path d="M22 18h20v40H22Z" fill={RED} {...line} /><path d="M42 40h18v18H42Z" fill={BLUE} {...line} /><path d="M32 24v12M28 28l4-4" fill="none" stroke={PAPER} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><path d="m32 3 1.800 3.700 4.100.6-3 2.900.7 4L32 12.300l-3.600 1.900.7-4-3-2.900 4.100-.6Z" fill={GOLD} {...line} strokeWidth="1.500" /></>,
  quick: <path d="M37 4 13 36h15l-5 24 28-35H34Z" fill={RED} {...line} />,
  room: <><rect x="17" y="17" width="30" height="30" rx="6" fill={GREEN} {...line} />{head(32, 10, RED)}{head(54, 32, BLUE)}{head(32, 54, GOLD)}{head(10, 32, PAPER)}<rect x="27" y="25" width="10" height="14" rx="2" fill={PAPER} {...line} /></>,
  join: <><circle cx="21" cy="24" r="14" fill={GOLD} {...line} /><circle cx="21" cy="24" r="5" fill={PAPER} {...line} /><path d="m31 34 24 24M46 49l7-7M39 42l6-6" fill="none" {...line} strokeWidth="5" /></>,
  practice: <><path d="M32 14V6" {...line} /><circle cx="32" cy="6" r="3.5" fill={RED} {...line} /><rect x="11" y="14" width="42" height="33" rx="10" fill={BLUE} {...line} /><rect x="17" y="21" width="30" height="17" rx="7" fill={PAPER} {...line} /><circle cx="26" cy="29" r="3" fill={INK} /><circle cx="38" cy="29" r="3" fill={INK} /><path d="M6 27v9M58 27v9M22 47v9h20v-9" fill="none" {...line} /></>,
  stats: <><path d="M18 8h28v16c0 11-6 17-14 17s-14-6-14-17Z" fill={GOLD} {...line} /><path d="M18 13H8c0 11 4 16 12 17M46 13h10c0 11-4 16-12 17M32 41v9" fill="none" {...line} /><path d="M20 58c0-6 5-8 12-8s12 2 12 8Z" fill={RED} {...line} /><path d="m32 15 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9Z" fill={PAPER} /></>,
  book: <><path d="M32 16C25 9 14 9 6 12v40c8-3 19-3 26 4 7-7 18-7 26-4V12c-8-3-19-3-26 4Z" fill={GREEN} {...line} /><path d="M32 16v40" {...line} /><path d="M19 21c1 7 3 9 9 10-6 1-8 3-9 10-1-7-3-9-9-10 6-1 8-3 9-10Z" fill={PAPER} /><path d="M39 25h12M39 33h12M39 41h8" stroke={PAPER} strokeWidth="3" strokeLinecap="round" /></>,
  faan: <><rect x="10" y="6" width="44" height="52" rx="6" fill={PAPER} {...line} /><path d="M10 12a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v7H10Z" fill={RED} {...line} />{[29, 39, 49].map((y, i) => <g key={y}><path d={`M17 ${y}h10`} stroke={INK} strokeWidth="3" strokeLinecap="round" />{Array.from({ length: i + 1 }, (_, n) => <circle key={n} cx={47 - n * 6.5} cy={y} r="2.6" fill={[GREEN, BLUE, RED][i]} />)}</g>)}</>,
  settings: <><g fill={BLUE} {...line}>{[0, 45, 90, 135].map((a) => <rect key={a} x="27" y="5" width="10" height="54" rx="3" transform={`rotate(${a} 32 32)`} />)}</g><circle cx="32" cy="32" r="19" fill={BLUE} {...line} /><circle cx="32" cy="32" r="17.6" fill={BLUE} /><circle cx="32" cy="32" r="8" fill={PAPER} {...line} /></>,
  invite: <><rect x="6" y="15" width="52" height="37" rx="5" fill={RED} {...line} /><path d="m8 18 24 19 24-19" fill="none" stroke={PAPER} strokeWidth="3" strokeLinejoin="round" /><circle cx="32" cy="38" r="9" fill={GOLD} {...line} /><path d="M32 43c-5-3-6-6-4-8 1.500-1.300 3.200-.8 4 .8.8-1.600 2.500-2.100 4-.8 2 2 1 5-4 8Z" fill={RED} /></>,
}

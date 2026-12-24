import type { ReactNode } from 'react'
import { rankName, rankOf } from './ranks.ts'
import type { Lang } from './text.ts'

/** Tile face, dark edge and highlight for each tier. */
const LOOK: [face: string, edge: string, light: string][] = [
  ['#6d7078', '#33353c', '#8f929b'], ['#c07a43', '#5e3112', '#e2a26c'], ['#c3cbd8', '#5b6577', '#eef2f8'], ['#f3bd3f', '#8a5405', '#ffe08a'], ['#8fd6d2', '#25656a', '#d2f5f0'],
  ['#25a86b', '#0a4d30', '#6fe0a5'], ['#6fa8ff', '#1f3f92', '#c5dcff'], ['#d62f45', '#650817', '#ff7f8b'], ['#7a3fd1', '#2f0f66', '#b98cff'], ['#1b1636', '#ffc552', '#3b3170'],
]
const ink = (tier: number) => ({ stroke: LOOK[tier][1], strokeWidth: 2.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const })
const crown = (y: number, fill: string, tier: number) => <path d={`M15 ${y + 14}L12 ${y}l8 6 8-9 8 9 8-6-3 14Z`} fill={fill} {...ink(tier)} />

/** Every tier is a mahjong tile of its own material, with a richer picture the higher it is. */
const ART: ReactNode[] = [
  <><path d="M17 20l9 9-6 7 10 9" fill="none" {...ink(0)} /><circle cx="14" cy="13" r="2.4" fill="#33353c" /><circle cx="42" cy="13" r="2.4" fill="#33353c" /><circle cx="14" cy="57" r="2.4" fill="#33353c" /><circle cx="42" cy="57" r="2.4" fill="#33353c" /></>,
  <><circle cx="28" cy="35" r="15" fill="#f0bb8a" {...ink(1)} /><rect x="22" y="29" width="12" height="12" fill="#c07a43" {...ink(1)} /></>,
  <>{[17, 28, 39].map((x) => <g key={x}><rect x={x - 4} y="15" width="8" height="19" rx="3" fill="#fff" {...ink(2)} /><rect x={x - 4} y="36" width="8" height="19" rx="3" fill="#fff" {...ink(2)} /></g>)}</>,
  <><path d="M9 32c5 4 10 3 12-2 2-8 12-8 14 0 2 5 7 6 12 2-1 14-8 19-19 19S10 46 9 32Z" fill="#fff0b8" {...ink(3)} /><path d="M20 38c5 3 11 3 16 0" fill="none" {...ink(3)} /></>,
  <><rect x="14" y="14" width="28" height="42" rx="4" fill="none" stroke="#fff" strokeWidth="5" /><rect x="14" y="14" width="28" height="42" rx="4" fill="none" {...ink(4)} /><path d="M28 24l3.500 7.500 7.500 3.500-7.500 3.500L28 46l-3.500-7.500L17 35l7.500-3.500Z" fill="#fff" {...ink(4)} /></>,
  <><path d="M28 13c14 9 17 25 0 44-17-19-14-35 0-44Z" fill="#b9f5d3" {...ink(5)} /><path d="M28 24v32M28 34l7-6M28 34l-7-6M28 45l7-6M28 45l-7-6" fill="none" {...ink(5)} /></>,
  <><path d="M16 21h24l8 11-20 24L8 32Z" fill="#e8f2ff" {...ink(6)} /><path d="M8 32h40M16 21l5 11 7 24 7-24 5-11M21 32l7-11 7 11" fill="none" {...ink(6)} /></>,
  <>{crown(19, '#ffd45e', 7)}<path d="M28 39l4 8 9 1-7 6 2 8-8-4-8 4 2-8-7-6 9-1Z" fill="#fff3cf" {...ink(7)} /></>,
  <><circle cx="28" cy="35" r="19" fill="#c9a6ff" {...ink(8)} />{[0, 90, 180, 270].map((a) => <path key={a} d="M28 35l-5-6 5-13 5 13Z" fill={a === 0 ? '#ffd45e' : '#fff'} {...ink(8)} transform={`rotate(${a} 28 35)`} />)}<circle cx="28" cy="35" r="3.500" fill="#2f0f66" /></>,
  <>{[-34, -17, 0, 17, 34].map((a, i) => <rect key={a} x="21" y="22" width="14" height="24" rx="3" fill={['#ff86b8', '#62c8ff', '#fffdf5', '#6fe0a5', '#ffa35c'][i]} stroke="#1b1636" strokeWidth="2" transform={`rotate(${a} 28 62)`} />)}{crown(5, '#ffc552', 9)}<circle cx="28" cy="58" r="4" fill="#ffc552" /></>,
]

export function RankLogo({ points, size = 40 }: { points: number | null; size?: number }) {
  if (points === null) return <svg className="rank-logo" viewBox="0 0 56 72" width={size * 0.78} height={size} aria-hidden="true"><rect x="3" y="3" width="50" height="64" rx="9" fill="none" stroke="#ffffff66" strokeWidth="3" strokeDasharray="7 6" /><path d="M21 27c0-10 15-10 15 0 0 7-8 6-8 14M28 50v.1" fill="none" stroke="#ffffff88" strokeWidth="4.500" strokeLinecap="round" /></svg>
  const { tier } = rankOf(points)
  const [face, edge, light] = LOOK[tier]
  return (
    <svg className={`rank-logo ${tier === 9 ? 'top' : ''}`} viewBox="0 0 56 72" width={size * 0.78} height={size} aria-hidden="true">
      <rect x="3" y="6" width="50" height="64" rx="9" fill={edge} /><rect x="3" y="2" width="50" height="64" rx="9" fill={face} stroke={edge} strokeWidth="2.4" /><path d="M12 4.500h32a7 7 0 0 1 6 5L6 40V11a7 7 0 0 1 6-6.500Z" fill={light} opacity=".5" />
      {ART[tier]}
    </svg>
  )
}

/** Logo, name and LP. Null before the first ranked match. */
export function RankLine({ points, lang, label, unranked, size }: { points: number | null; lang: Lang; label?: string; unranked: string; size?: number }) {
  return (
    <span className="rank-line"><RankLogo points={points} size={size} /><span>{label && <small>{label}</small>}<b>{points === null ? unranked : rankName(points, lang)}</b>{points !== null && <small>{rankOf(points).lp} LP</small>}</span></span>
  )
}

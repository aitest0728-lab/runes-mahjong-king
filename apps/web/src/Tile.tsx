import { createContext, memo, useContext } from 'react'
import { kindOf } from '@rmk/engine'
import type { TileId } from '@rmk/engine'
import { BAMBOO, DOTS } from './tileLayouts.ts'
import { tileName } from './text.ts'
import type { Lang } from './text.ts'

export interface TileLook { logo: string | null; numbers: boolean; lang: Lang }
export const TileLookContext = createContext<TileLook>({ logo: null, numbers: true, lang: 'zh' })

const RED = '#c8202f', GREEN = '#0c7a4b', INK = '#1d2b57'
const BRUSH = { fontFamily: '"DFKai-SB","BiauKai","STKaiti","KaiTi","Noto Serif TC",serif', textAnchor: 'middle' as const }

export const Tile = memo(function Tile({ id, className = '' }: { id: TileId; className?: string }) {
  const look = useContext(TileLookContext)
  const kind = kindOf(id)
  return (
    <span className={`tile ${className}`} role="img" aria-label={tileName(kind, look.lang)}>
      <svg viewBox="0 0 60 80" aria-hidden="true"><Face kind={kind} look={look} /></svg>
    </span>
  )
})

export const TileBack = ({ className = '' }: { className?: string }) => <span className={`tile back ${className}`} aria-hidden="true" />

function Face({ kind, look }: { kind: number; look: TileLook }) {
  if (kind < 9) return <Dots rank={kind} look={look} />
  if (kind < 18) return kind === 9 ? <Bird /> : <Sticks rank={kind - 9} />
  if (kind < 27) return (
    <>
      <text x="30" y="35" fontSize="33" fill={INK} {...BRUSH}>{'一二三四五六七八九'[kind - 18]}</text>
      <text x="30" y="71" fontSize="35" fill={RED} {...BRUSH}>萬</text>
    </>
  )
  if (kind === 33) return <g fill="none" stroke="#2451b5"><rect x="11" y="13" width="38" height="54" rx="3" strokeWidth="4" /><rect x="17" y="19" width="26" height="42" rx="1" strokeWidth="1.6" /></g>
  if (kind < 34) return <text x="30" y="57" fontSize="50" fill={kind === 31 ? RED : kind === 32 ? GREEN : INK} {...BRUSH}>{'東南西北中發'[kind - 27]}</text>
  return <Flower index={kind - 34} />
}

function Dots({ rank, look }: { rank: number; look: TileLook }) {
  return (
    <>
      {DOTS[rank].map(({ x, y, size }, i) => look.logo
        ? <image key={i} href={look.logo} x={x - size / 2} y={y - (size * 0.876) / 2} width={size} height={size * 0.876} />
        : <Circle key={i} x={x} y={y} r={size * 0.44} colour={[GREEN, INK, RED][(i + rank) % 3]} />)}
      {look.numbers && rank > 0 && <text x="3" y="12" fontSize="13" fontWeight="900" fill="#7b2350" stroke="#fffdf5" strokeWidth="4" paintOrder="stroke" fontFamily="system-ui,sans-serif">{rank + 1}</text>}
    </>
  )
}
const Circle = ({ x, y, r, colour }: { x: number; y: number; r: number; colour: string }) => (
  <g fill="none" stroke={colour}>
    <circle cx={x} cy={y} r={r * 0.88} strokeWidth={r * 0.24} />
    <circle cx={x} cy={y} r={r * 0.36} fill={colour} stroke="none" />
  </g>
)

function Sticks({ rank }: { rank: number }) {
  return BAMBOO[rank].map(({ x, y, h, tilt = 0, red }, i) => (
    <g key={i} transform={`translate(${x} ${y}) rotate(${tilt})`} fill={red ? RED : GREEN}>
      <rect x="-4" y={-h / 2} width="8" height={h / 2 - 0.8} rx="2.6" />
      <rect x="-4" y="0.8" width="8" height={h / 2 - 0.8} rx="2.6" />
      <rect x="-5.2" y="-1.3" width="10.4" height="2.6" rx="1.3" />
    </g>
  ))
}

const Bird = () => (
  <g>
    <path d="M22 50C8 58 8 70 12 75C18 66 25 64 31 58Z" fill={INK} />
    <path d="M26 53C18 64 20 73 25 77C28 68 32 64 37 57Z" fill={RED} />
    <path d="M17 44C16 28 28 22 36 22C44 22 48 28 47 36C46 50 34 58 25 55C20 53 17 50 17 44Z" fill={GREEN} />
    <path d="M22 42C26 34 34 33 39 37C36 46 29 49 22 42Z" fill="#fbf6e6" opacity=".55" />
    <circle cx="41" cy="18" r="9" fill={GREEN} /><circle cx="43.5" cy="16.5" r="2.4" fill="#fff" /><circle cx="44" cy="16.5" r="1.2" fill="#111" />
    <path d="M49 16L57 19L49 22Z" fill="#e0932b" /><path d="M36 10L33 3L39 8L41 2L43 9Z" fill={RED} />
  </g>
)

const FLOWER_COLOURS = ['#e0568f', '#d8362f', '#d98a1c', '#3a72c4', '#c93b6e', '#7a4fb8', '#d9a417', '#2f8f4e']
function Flower({ index }: { index: number }) {
  const colour = FLOWER_COLOURS[index]
  return (
    <g>
      <path d="M30 76C30 62 34 58 32 48" stroke={GREEN} strokeWidth="2.6" fill="none" />
      <path d="M31 66C40 66 45 61 46 54C37 55 32 59 31 66Z" fill={GREEN} />
      {Array.from({ length: index < 4 ? 5 : 6 }, (_, i) => <ellipse key={i} cx="30" cy="34" rx="6.2" ry="10" fill={colour} opacity=".88" transform={`rotate(${i * (index < 4 ? 72 : 60)} 30 44)`} />)}
      <circle cx="30" cy="44" r="4.6" fill="#ffd766" />
      <text x="13" y="19" fontSize="17" fill={index < 4 ? RED : INK} {...BRUSH}>{'春夏秋冬梅蘭菊竹'[index]}</text>
      <text x="53" y="13" fontSize="12" fontWeight="800" fill={index < 4 ? RED : INK} textAnchor="middle" fontFamily="system-ui,sans-serif">{(index % 4) + 1}</text>
    </g>
  )
}

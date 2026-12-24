import type { ReactNode } from 'react'
import type { RuneId } from '@rmk/engine'

/**
 * One small animated picture per rune, drawn on a 48 x 56 tile face.
 * The `move-*` classes are the animations, defined in style.css.
 */
const K = '#2a1a33', W = '#fffdf6', RED = '#e23b4e', PINK = '#ff5c9f', GOLD = '#ffb92e', GREEN = '#23a56b', BLUE = '#3b82e6', SKY = '#8fd6ff', PURPLE = '#8456d8', BROWN = '#a8693a', SKIN = '#f6c49a'
const line = { stroke: K, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const bare = { fill: 'none', ...line } as const

const star = (x: number, y: number, r: number) => `M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z`
const Heart = ({ x, y, s, className }: { x: number; y: number; s: number; className?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><path className={className} d="M0 5C-9 -1 -5 -8 0 -3.5C5 -8 9 -1 0 5Z" fill={RED} /></g>
)
const Bloom = ({ x, y, r, fill, className }: { x: number; y: number; r: number; fill: string; className?: string }) => (
  <g transform={`translate(${x} ${y})`}><g className={className}>
    {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy={-r * 0.62} rx={r * 0.4} ry={r * 0.56} fill={fill} transform={`rotate(${a})`} />)}
    <circle r={r * 0.32} fill={GOLD} />
  </g></g>
)
const MiniTile = ({ x, y, children }: { x: number; y: number; children?: ReactNode }) => (
  <g transform={`translate(${x} ${y})`}><rect width="14" height="19" rx="2.6" fill={W} {...line} strokeWidth="1.8" /><path d="M1.4 16.6H12.6" stroke={GREEN} strokeWidth="2" />{children}</g>
)
const Eyes = ({ x1, x2, y, r = 1.9 }: { x1: number; x2: number; y: number; r?: number }) => <g className="move-blink"><circle cx={x1} cy={y} r={r} fill={K} /><circle cx={x2} cy={y} r={r} fill={K} /></g>

/** An arm or leg with an outline. */
const Limb = ({ d }: { d: string }) => <><path d={d} {...bare} strokeWidth="7" /><path d={d} {...bare} stroke={SKIN} strokeWidth="4" /></>

export const RUNE_ART: Record<RuneId, ReactNode> = {
  // A dog wagging its tail
  A1: <><g className="move-wag" style={{ transformOrigin: '38px 38px' }}><path d="M37 39C44 37 45 30 42 25" {...bare} stroke={BROWN} strokeWidth="5" /></g>
    <path d="M18 34H36C39 34 39 38 39 41V49H34V43H24V49H19Z" fill={BROWN} {...line} /><g className="move-bob"><path d="M7 20C7 12 27 12 27 20V29C27 37 7 37 7 29Z" fill="#c98a55" {...line} /><path d="M8 17C2 18 3 28 6 30L10 21ZM26 17C32 18 31 28 28 30L24 21Z" fill="#7a4726" {...line} /><Eyes x1={13} x2={21} y={22} /><ellipse cx="17" cy="27" rx="3" ry="2.1" fill={K} /><path d="M17 30V35" stroke={PINK} strokeWidth="4" strokeLinecap="round" /></g></>,
  // A radish with heart eyes
  A2: <><g className="move-sway" style={{ transformOrigin: '24px 20px' }}><path d="M24 21C14 16 13 8 16 4C22 7 24 13 24 21C24 12 28 5 35 5C36 12 31 18 24 21Z" fill={GREEN} {...line} /></g>
    <path d="M12 26C12 18 36 18 36 26C36 38 29 46 24 53C19 46 12 38 12 26Z" fill="#fff" {...line} /><path d="M12.6 24C14 18.5 34 18.5 35.4 24C31 28 17 28 12.6 24Z" fill="#ff9cc4" />
    <Heart x={18.5} y={32} s={0.55} className="move-beat" /><Heart x={29.5} y={32} s={0.55} className="move-beat" /><path d="M20 39C22 42 26 42 28 39" {...bare} /></>,
  // The sun rising behind a torii gate
  A3: <><circle className="move-rise" cx="24" cy="26" r="13" fill={RED} /><path d="M4 15C14 18 34 18 44 15V20H4ZM8 26H40V30H8Z" fill="#b5202f" {...line} strokeWidth="1.6" /><path d="M13 20V51M35 20V51" stroke="#b5202f" strokeWidth="5" /><path d="M5 51H43" {...bare} /></>,
  // Two tiles meeting
  A4: <><g className="move-meet-left"><MiniTile x={6} y={20}><circle cx="7" cy="8" r="4" fill={BLUE} /></MiniTile></g><g className="move-meet-right"><MiniTile x={28} y={20}><circle cx="7" cy="8" r="4" fill={PINK} /></MiniTile></g><Heart x={24} y={11} s={1} className="move-beat" /></>,
  // 2, 4 and 6 bouncing
  A5: <>{[['2', RED, 9], ['4', BLUE, 24], ['6', GREEN, 39]].map(([n, fill, x], i) => <text key={i} className="move-hop" style={{ animationDelay: `${i * 0.22}s` }} x={x} y="37" textAnchor="middle" fontSize="25" fontWeight="900" fontFamily="system-ui,sans-serif" fill={fill as string} stroke={K} strokeWidth="1.4" paintOrder="stroke">{n}</text>)}<path d="M6 45H42" {...bare} strokeDasharray="1 5" /></>,
  // A thumbs-up with a heart
  A6: <><g className="move-thumb" style={{ transformOrigin: '20px 46px' }}><path d="M17 28C22 24 23 18 23 13C30 11 31 19 29 26H38C42 27 41 31 39 32C42 34 41 37 38 38C40 40 39 43 36 43C37 46 35 48 32 48H22L17 45Z" fill={SKIN} {...line} /><rect x="7" y="27" width="10" height="22" rx="2.5" fill={BLUE} {...line} /></g><Heart x={39} y={13} s={0.95} className="move-beat" /></>,
  // Seven little tiles doing a wave
  A7: <>{[0, 1, 2, 3, 4, 5, 6].map((i) => <g key={i} className="move-hop" style={{ animationDelay: `${i * 0.12}s` }}><rect x={i < 3 ? 6 + i * 13 : 1.5 + (i - 3) * 11.6} y={i < 3 ? 12 : 33} width="10" height="14.5" rx="2" fill={W} {...line} strokeWidth="1.6" /><circle cx={(i < 3 ? 6 + i * 13 : 1.5 + (i - 3) * 11.6) + 5} cy={i < 3 ? 19 : 40} r="2.6" fill={[RED, GREEN, BLUE][i % 3]} /></g>)}</>,

  // A cat after a fish
  B1: <><path d="M9 26L8 13L17 18H31L40 13L39 26C41 41 7 41 9 26Z" fill="#ffab4d" {...line} /><path d="M24 18V23M19 18.5V22M29 18.5V22" {...bare} stroke="#c56a17" /><Eyes x1={17} x2={31} y={27} r={2.3} /><g className="move-chew"><path d="M18 32C20 38 28 38 30 32Z" fill="#a8233c" {...line} strokeWidth="1.6" /></g><path d="M4 28L11 30M4 34L11 33M44 28L37 30M44 34L37 33" {...bare} strokeWidth="1.3" />
    <g className="move-fish"><path d="M13 48C18 42 27 42 31 48C27 54 18 54 13 48ZM31 48L37 43V53Z" fill={SKY} {...line} strokeWidth="1.6" /><circle cx="18" cy="47" r="1.2" fill={K} /></g></>,
  // A hand picking a flower
  B2: <><path d="M24 54V36M24 48C18 48 15 44 14 40C20 40 23 43 24 48Z" fill={GREEN} stroke={GREEN} strokeWidth="2.4" strokeLinecap="round" /><g className="move-pluck"><Bloom x={24} y={29} r={11} fill={PINK} /><path d="M24 22V12M19 19C16 14 17 9 22 5H32C36 9 35 15 29 19" fill={SKIN} {...line} /></g></>,
  // A cowboy hat over swapping arrows
  B3: <><g className="move-tip" style={{ transformOrigin: '24px 24px' }}><path d="M3 21C9 28 39 28 45 21C40 23 36 21 34 18C33 8 29 6 24 10C19 6 15 8 14 18C12 21 8 23 3 21Z" fill={BROWN} {...line} /><path d="M14 17C19 20 29 20 34 17L34.5 20C29 23 19 23 13.5 20Z" fill={RED} /><path d={star(24, 15, 3.6)} fill={GOLD} /></g>
    <g className="move-meet-left"><path d="M7 37H31M26 32L32 37L26 42" {...bare} stroke={BLUE} strokeWidth="4" /></g><g className="move-meet-right"><path d="M41 48H17M22 43L16 48L22 53" {...bare} stroke={RED} strokeWidth="4" /></g></>,
  // A clock running backwards
  B4: <><circle cx="24" cy="29" r="18" fill={W} {...line} strokeWidth="3" />{[0, 90, 180, 270].map((a) => <path key={a} d="M24 14V17" {...bare} transform={`rotate(${a} 24 29)`} />)}<g className="move-unwind-fast" style={{ transformOrigin: '24px 29px' }}><path d="M24 29V18" {...bare} stroke={RED} strokeWidth="3" /></g><g className="move-unwind" style={{ transformOrigin: '24px 29px' }}><path d="M24 29H31" {...bare} strokeWidth="3" /></g><circle cx="24" cy="29" r="2.4" fill={K} /><path d="M4 16L9 7L15 14Z" fill={RED} {...line} /></>,
  // A rain cloud
  B5: <><g className="move-drift"><path d="M10 28C2 28 3 17 11 17C12 7 27 6 30 14C40 11 46 27 37 28Z" fill="#8c93b8" {...line} /><Eyes x1={18} x2={28} y={20} r={1.7} /><path d="M20 25C22 23 25 23 27 25" {...bare} strokeWidth="1.7" /></g>{[13, 22, 31, 38].map((x, i) => <path key={x} className="move-rain" style={{ animationDelay: `${i * 0.27}s` }} d={`M${x} 33L${x - 3} 41`} stroke={BLUE} strokeWidth="3" strokeLinecap="round" />)}</>,
  // A spinning galaxy
  B6: <><rect x="2" y="4" width="44" height="48" rx="7" fill="#1b1446" /><g className="move-spin" style={{ transformOrigin: '24px 28px' }}><path d="M24 28C24 18 38 18 39 30C40 41 24 46 14 40M24 28C24 38 10 38 9 26C8 15 24 10 34 16" fill="none" stroke="#c99bff" strokeWidth="3.4" strokeLinecap="round" /><path d="M24 28C28 22 34 26 32 33M24 28C20 34 14 30 16 23" fill="none" stroke={SKY} strokeWidth="2" strokeLinecap="round" /></g><circle cx="24" cy="28" r="4" fill="#fff2c4" />{[[8, 11, 3], [40, 10, 2.4], [41, 46, 3], [9, 47, 2.4]].map(([x, y, r], i) => <path key={i} className="move-twinkle" style={{ animationDelay: `${i * 0.4}s` }} d={star(x, y, r)} fill="#fff" />)}</>,

  // A tiger with a pointing hand
  C1: <><g className="move-bob"><circle cx="10" cy="14" r="5" fill="#ff9a2e" {...line} /><circle cx="34" cy="14" r="5" fill="#ff9a2e" {...line} /><path d="M6 24C6 9 38 9 38 24C38 41 6 41 6 24Z" fill="#ff9a2e" {...line} /><path d="M22 12V18M17 13L18 17M27 13L26 17M7 23H12M7 28H11M37 23H32M37 28H33" {...bare} strokeWidth="2.6" /><ellipse cx="22" cy="31" rx="8" ry="5.5" fill={W} /><Eyes x1={16} x2={28} y={23} r={2.2} /><path d="M20 28H24L22 30.5ZM22 30.5V33" fill={K} {...line} strokeWidth="1.4" /></g><g className="move-point"><path d="M46 44H34L24 42.5C21 42.5 21 46.5 24 46.8L31 47C28 53 36 54 46 53Z" fill={SKIN} {...line} /></g></>,
  // An umbrella in a petal shower
  C2: <>{[8, 20, 33, 42].map((x, i) => <ellipse key={x} className="move-petal" style={{ animationDelay: `${i * 0.45}s` }} cx={x} cy="4" rx="3.4" ry="2.2" fill={PINK} />)}<g className="move-sway" style={{ transformOrigin: '24px 50px' }}><path d="M24 22V46C24 52 32 52 32 46" {...bare} strokeWidth="3" /><path d="M4 29C6 10 42 10 44 29C40 25 35 25 31 29C28 25 20 25 17 29C13 25 8 25 4 29Z" fill={PURPLE} {...line} /><path d="M17 29C17 20 21 14 24 13C27 14 31 20 31 29C28 25 20 25 17 29Z" fill="#c8a8ff" /></g></>,
  // A hand waving "no"
  C3: <><g className="move-shake" style={{ transformOrigin: '24px 52px' }}><path d="M13 32V15C13 11 18 11 18 15V11C18 7 23.5 7 23.5 11V10C23.5 6 29 6 29 10V14C29 10.5 34 10.5 34 14V31L37 27C40 24 43 27 41 30L34 44C32 49 15 49 14 42Z" fill={SKIN} {...line} /><path d="M18 15V26M23.5 11V26M29 14V26" {...bare} strokeWidth="1.5" /><circle cx="24" cy="35" r="4" fill={RED} /></g><path className="move-twinkle" d="M5 20L9 23M4 30H8M43 14L46 11" {...bare} stroke={RED} strokeWidth="2.6" /></>,
  // A claw grabbing a tile
  C4: <><g className="move-grab"><path d="M24 0V14" {...bare} strokeWidth="4" /><path d="M16 14H32L34 20H14Z" fill={PURPLE} {...line} /><path d="M15 20C9 25 11 31 16 34M33 20C39 25 37 31 32 34" {...bare} strokeWidth="3.6" /><MiniTile x={17} y={22}><circle cx="7" cy="8" r="4" fill={RED} /></MiniTile></g><path d="M5 53H43" {...bare} strokeWidth="3" /></>,
  // A tile thrown back
  C5: <><g className="move-toss"><MiniTile x={17} y={16}><circle cx="7" cy="8" r="4" fill={GREEN} /></MiniTile></g><g className="move-stamp"><path d="M9 12L39 44M39 12L9 44" stroke={RED} strokeWidth="6" strokeLinecap="round" /></g></>,
  // A turtle peeking out of a jar
  C6: <><g className="move-peek"><path d="M15 24C15 10 33 10 33 24V34H15Z" fill={GREEN} {...line} /><Eyes x1={20} x2={28} y={18} r={2} /><path d="M21 23C23 25 25 25 27 23" {...bare} strokeWidth="1.7" /></g><path d="M11 28H37V32C43 37 42 52 34 53H14C6 52 5 37 11 32Z" fill="#b8653a" {...line} /><path d="M10 40C18 44 30 44 38 40" {...bare} stroke="#ffd79a" strokeWidth="2.4" /></>,
  // A footballer's jump and landing pose
  C7: <><ellipse className="move-shadow" cx="22" cy="52" rx="13" ry="2.2" fill={K} opacity=".35" /><g className="move-leap">
    <Limb d="M18 20L7 31" /><Limb d="M28 20L39 31" /><Limb d="M20 36L14 47" /><Limb d="M26 36L32 47" />
    <path d="M10 46H16V50H8ZM36 46H30V50H38Z" fill={GOLD} {...line} strokeWidth="1.6" /><path d="M16 16H30L31 31H15Z" fill={RED} {...line} /><text x="23" y="28.5" textAnchor="middle" fontSize="11" fontWeight="900" fontFamily="system-ui,sans-serif" fill={W}>7</text>
    <path d="M15 31H31L33 39H25L23 36L21 39H13Z" fill={W} {...line} /><circle cx="23" cy="9" r="6" fill={SKIN} {...line} /><path d="M17 8C17 1 29 1 29 8C25 6 21 6 17 8Z" fill={K} /></g>
    <g className="move-spin" style={{ transformOrigin: '41px 48px', animationDuration: '2s' }}><circle cx="41" cy="48" r="5" fill={W} {...line} strokeWidth="1.5" /><path d="M41 45.5L43.4 47.2L42.5 50H39.5L38.6 47.2Z" fill={K} /></g></>,

  // A mouse peeking round a mousehole
  D1: <><path d="M4 52V28C4 8 44 8 44 28V52Z" fill="#3a2a4d" {...line} /><g className="move-sneak"><circle cx="16" cy="28" r="6.5" fill="#b9b4c9" {...line} /><circle cx="33" cy="28" r="6.5" fill="#b9b4c9" {...line} /><path d="M13 39C13 27 36 27 36 39C36 47 28 52 24.5 52C21 52 13 47 13 39Z" fill="#cfcadd" {...line} /><Eyes x1={20} x2={29} y={38} r={2} /><circle cx="24.5" cy="46" r="2.3" fill={PINK} /></g><path d="M2 52H46" {...bare} strokeWidth="3" /></>,
  // Six flowers in a turning ring
  D2: <g className="move-spin" style={{ transformOrigin: '24px 28px', animationDuration: '9s' }}>{[RED, GOLD, PINK, BLUE, PURPLE, GREEN].map((fill, i) => <Bloom key={i} x={24 + 15 * Math.cos((i * Math.PI) / 3)} y={28 + 15 * Math.sin((i * Math.PI) / 3)} r={7.5} fill={fill} />)}</g>,
  // A plane circling the globe
  D3: <><circle cx="24" cy="30" r="12.5" fill={SKY} {...line} /><path d="M14 24C18 19 24 22 22 27C20 31 14 31 11.5 30M27 40C27 34 34 32 37 33" fill="none" stroke={GREEN} strokeWidth="5" strokeLinecap="round" /><g className="move-spin" style={{ transformOrigin: '24px 30px', animationDuration: '5s' }}><path d="M17 9L28 8.500C32 8.5 32 12 28 12L25 12L20 18H17L19 12L14 12.500L11.5 15H9.500L11 10.500L9.5 6H11.500L14 9L19 9L17 3H20Z" fill={W} {...line} strokeWidth="1.5" /></g></>,
  // Paused inside an ice block
  D4: <><path d="M7 14L14 7H43V42L36 50H7Z" fill="#c9f1ff" {...line} /><path d="M7 14H36V50M36 14L43 7" {...bare} strokeWidth="1.7" /><g className="move-beat"><rect x="13" y="23" width="6" height="18" rx="2" fill={BLUE} /><rect x="24" y="23" width="6" height="18" rx="2" fill={BLUE} /></g>{[[11, 18], [32, 46], [40, 14]].map(([x, y], i) => <path key={i} className="move-twinkle" style={{ animationDelay: `${i * 0.5}s` }} d={star(x, y, 4)} fill="#fff" />)}</>,
  // A tile shifting through every colour
  D5: <><g className="move-tip" style={{ transformOrigin: '24px 48px' }}><rect x="10" y="7" width="28" height="42" rx="5" fill={W} {...line} /><g className="move-rainbow"><path d="M24 15L27 24H36L29 29.500L31.5 38.500L24 33L16.5 38.500L19 29.500L12 24H21Z" fill={RED} /></g></g><path className="move-twinkle" d={star(41, 9, 5)} fill={GOLD} /><path className="move-twinkle" style={{ animationDelay: '.7s' }} d={star(6, 44, 4)} fill={GOLD} /></>,
  // A merry-go-round horse
  D6: <><path d="M4 16L24 3L44 16C40 20 36 20 34 16C31 20 27 20 24 16C21 20 17 20 14 16C12 20 8 20 4 16Z" fill={PINK} {...line} /><path d="M24 17V52" stroke={GOLD} strokeWidth="3" /><path d="M7 52H41" {...bare} strokeWidth="4" stroke={PURPLE} /><g className="move-ride"><path d="M11 34C12 27 20 28 25 28C27 23 31 21 35 21L39 26L34 28C34 34 33 37 30 39L33 46H29L25 40H18L14 46H11L13 38C10 38 9 41 8 43C6 40 8 36 11 34Z" fill={W} {...line} /><path d="M18 28H27L26 34H19Z" fill={BLUE} /><circle cx="34" cy="24.5" r="1" fill={K} /></g></>,
  // Two boxing gloves colliding
  D7: <><g className="move-punch-left"><path d="M0 28H7V44H0Z" fill={W} {...line} /><path d="M7 29C7 23 12 21 17 23C23 24 24 31 23 36C22 43 14 45 7 43Z" fill={RED} {...line} /><path d="M9 25C11 18 20 19 19 25C18 29 13 29 11 28" fill={RED} {...line} /><path d="M22 33H17" {...bare} strokeWidth="1.6" /></g>
    <g className="move-punch-right"><path d="M48 28H41V44H48Z" fill={W} {...line} /><path d="M41 29C41 23 36 21 31 23C25 24 24 31 25 36C26 43 34 45 41 43Z" fill={BLUE} {...line} /><path d="M39 25C37 18 28 19 29 25C30 29 35 29 37 28" fill={BLUE} {...line} /><path d="M26 33H31" {...bare} strokeWidth="1.6" /></g><path className="move-spark" style={{ transformOrigin: '24px 12px' }} d={star(24, 11, 10)} fill={GOLD} {...line} strokeWidth="1.5" /></>,
}

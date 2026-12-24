import type { Lang } from './text.ts'

export const TIERS = [['鐵', 'Iron'], ['銅', 'Bronze'], ['銀', 'Silver'], ['金', 'Gold'], ['白金', 'Platinum'], ['翡翠', 'Emerald'], ['鑽石', 'Diamond'], ['大師', 'Master'], ['宗師', 'Grandmaster'], ['菁英', 'Challenger']] as const
const MASTER = 2800

/** Reads the ladder number kept in the database: 100 a division up to 鑽石 I, then LP only. */
export function rankOf(points: number): { tier: number; division: 1 | 2 | 3 | 4 | null; lp: number } {
  if (points >= MASTER) {
    const lp = points - MASTER
    return { tier: lp >= 500 ? 9 : lp >= 200 ? 8 : 7, division: null, lp }
  }
  return { tier: Math.floor(points / 400), division: (4 - (Math.floor(points / 100) % 4)) as 1 | 2 | 3 | 4, lp: points % 100 }
}
export function rankName(points: number, lang: Lang): string {
  const { tier, division } = rankOf(points)
  return TIERS[tier][lang === 'zh' ? 0 : 1] + (division ? ` ${['', 'I', 'II', 'III', 'IV'][division]}` : '')
}
export const signed = (change: number): string => (change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '±0')

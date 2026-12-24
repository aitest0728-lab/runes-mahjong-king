import { createContext, useContext } from 'react'
import type { SeatInfo } from '@rmk/protocol'
import type { Heard } from './chat.ts'
import type { FindCard } from './Portfolio.tsx'
import { BOT_NAMES, pick } from './text.ts'
import type { Lang } from './text.ts'

/** The people at an online table, starting with me. Null in practice, where the bots have their own names. */
export interface People { names: string[]; seats: (SeatInfo | null)[]; find: FindCard; /** The latest chat line from each seat, without muted people. */ heard: Heard[]; say: (line: number) => void; muted: readonly string[]; mute: (id: string, on: boolean) => void }
export const PeopleContext = createContext<People | null>(null)
export const usePeople = () => useContext(PeopleContext)

export function useNames(lang: Lang): string[] {
  const online = usePeople()?.names
  const bots = BOT_NAMES.map((name) => pick(name, lang))
  return online ? [bots[0], ...online.slice(1)] : bots
}

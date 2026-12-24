import { useCallback, useMemo, useState } from 'react'
import { apply, createMatch, viewFor } from '@rmk/engine'
import type { Action, GameEvent, MatchConfig, MatchState, PlayerView, RuneId, Seat } from '@rmk/engine'
import { nextBotAction, onePerType } from './game.ts'

const ME: Seat = 0

/** What the table screen needs, whether the game runs in this browser or on the server. I am always seat 0. */
export interface Game {
  view: PlayerView
  /** Changes with every move. `events` are what just happened. */
  step: { id: number; events: GameEvent[] }
  act: (action: Action) => void
  /** Practice only: the next bot move, which the screen plays at a comfortable pace. */
  nextBot?: () => Action | null
  /** Online only: when my time runs out, in Date.now() terms. */
  deadline?: number | null
  /** Online only: how many milliseconds before the deadline are spare time. */
  spare?: number
  /** Online only: I have pressed "next hand" and am waiting for the others. */
  waiting?: boolean
  /** Online only: tells the table I have started the 旋轉木馬 ride, which needs extra time. */
  startRide?: () => void
  online: boolean
}

export function useLocalGame(config: MatchConfig): Game {
  const [{ state, step }, set] = useState(() => ({ state: withTestRunes(createMatch(config)), step: { id: 0, events: [] as GameEvent[] } }))
  const act = useCallback((action: Action) => set((now) => {
    const { state: next, events } = apply(now.state, action)
    if (import.meta.env.DEV) next.seats[ME].runes = onePerType(next.seats[ME].runes)
    return { state: next, step: { id: now.step.id + 1, events } }
  }), [])
  const view = useMemo(() => viewFor(state, ME), [state])
  const nextBot = useCallback(() => nextBotAction(state, ME), [state])
  return { view, step, act, nextBot, online: false }
}

/** While developing, `?runes=B3,C6` starts the player with those runes. A later pick replaces the one of its type. */
function withTestRunes(state: MatchState): MatchState {
  const wanted = import.meta.env.DEV ? new URLSearchParams(location.search).get('runes') : null
  if (wanted) state.seats[ME].runes = onePerType(wanted.split(',') as RuneId[])
  return state
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { turnAction, turnEvents, turnView } from '@rmk/engine'
import type { Action, SeatAction, Seat } from '@rmk/engine'
import type { ClientMessage, RoomError, RoomInfo, SeatInfo, ServerMessage, Settings } from '@rmk/protocol'
import { CHAT_LINES, hear } from './chat.ts'
import type { Heard } from './chat.ts'
import { SERVER_URL } from './config.ts'
import type { Game } from './localGame.ts'

/** What the browser knows about the room it is in, turned so that I am seat 0. */
export interface Following {
  room: RoomInfo
  names: string[]
  /** The people, starting with me. */
  seats: (SeatInfo | null)[]
  game: Pick<Game, 'view' | 'step' | 'deadline' | 'spare' | 'waiting'> | null
}

/** Takes in one message from the room. `now` is Date.now(). */
export function follow(before: Following | null, { room, game }: Extract<ServerMessage, { t: 'state' }>, now: number): Following {
  const me = room.you as Seat
  const turned = room.seats.map((_, i) => room.seats[(i + me) % 4])
  const names = turned.map((s) => (s ? (s.connected ? s.name : `${s.name} 💤`) : ''))
  if (!game) return { room, names, seats: turned, game: null }
  const old = before?.game
  const same = old?.step.id === game.seq
  const deadline = game.left === null ? null : now + game.left
  return {
    room, names, seats: turned,
    game: {
      view: same ? old.view : turnView(game.view),
      step: same ? old.step : { id: game.seq, events: turnEvents(game.events, me) },
      // Small differences are only network delay; keep the clock steady.
      deadline: same && deadline !== null && old.deadline && Math.abs(old.deadline - deadline) < 1500 ? old.deadline : deadline,
      spare: game.spare,
      waiting: turned[0]?.ready ?? false,
    },
  }
}

export function readRoomCode(text: string): string | null {
  const code = text.replace(/^#room=/, '').replace(/\s/g, '').toUpperCase()
  return /^[A-HJKMNP-Z2-9]{6}$/.test(code) ? code : null
}
export const retryDelay = (tries: number): number => Math.min(15_000, 500 * 2 ** tries)

const socketUrl = (path: string) => SERVER_URL.replace(/^http/, 'ws') + path
/** Opens a socket. The login goes in the sub-protocol, so it never appears in an address or log. */
const openSocket = (path: string, token: string) => new WebSocket(socketUrl(path), ['rmk', encodeURIComponent(token)])

export type GetToken = () => Promise<string | null>

export async function createRoom(settings: Settings, token: GetToken): Promise<string | null> {
  const login = await token()
  const reply = await fetch(`${SERVER_URL}/rooms`, { method: 'POST', headers: { Authorization: `Bearer ${login}`, 'Content-Type': 'application/json' }, body: JSON.stringify(settings) }).catch(() => null)
  return reply?.ok ? ((await reply.json()) as { code: string }).code : null
}

export type Link = 'connecting' | 'open' | 'lost' | RoomError | 'elsewhere'

/** Stays connected to a room, reconnecting by itself when the line drops. */
export function useRoom(code: string, token: GetToken) {
  const [following, setFollowing] = useState<Following | null>(null)
  const [link, setLink] = useState<Link>('connecting')
  const [heard, setHeard] = useState<Heard[]>([])
  const mine = useRef(0)
  mine.current = following?.room.you ?? 0
  const socket = useRef<WebSocket | null>(null)

  useEffect(() => {
    let over = false
    let tries = 0
    let timer = 0
    const connect = async () => {
      const login = await token()
      if (over) return
      if (!login) { setLink('lost'); return }
      const ws = openSocket(`/rooms/${code}`, login)
      socket.current = ws
      const beat = window.setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('ping') }, 25_000)
      ws.onmessage = ({ data }) => {
        if (data === 'pong') return
        const message = JSON.parse(data) as ServerMessage
        if (message.t === 'state') { tries = 0; setLink('open'); setFollowing((now) => follow(now, message, Date.now())) }
        else if (message.t === 'said') { if (CHAT_LINES[message.line]) setHeard((now) => hear(now, message, mine.current, Date.now())) }
        // These end the visit; other errors are followed by a fresh state.
        else if (message.t === 'error' && ['full', 'started', 'not-in-room', 'no-show'].includes(message.error)) { over = true; setLink(message.error) }
      }
      ws.onclose = ({ code: why }) => {
        window.clearInterval(beat)
        if (over) return
        if (why === 4001) { over = true; setLink('elsewhere'); return }
        setLink('lost')
        timer = window.setTimeout(connect, retryDelay(tries++))
      }
    }
    void connect()
    const wake = () => { if (!over && document.visibilityState === 'visible' && socket.current?.readyState === WebSocket.CLOSED) { window.clearTimeout(timer); tries = 0; void connect() } }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      over = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      socket.current?.close(1000)
    }
  }, [code, token])

  const send = useCallback((message: ClientMessage) => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message)) }, [])

  const seq = following?.game?.step.id ?? 0
  const me = (following?.room.you ?? 0) as Seat
  const act = useCallback((action: Action) => {
    if (action.type === 'next') send({ t: 'ready' })
    else send({ t: 'act', seq, action: turnAction(action, me) as SeatAction })
  }, [send, seq, me])
  const startRide = useCallback(() => send({ t: 'ride' }), [send])
  const game = useMemo<Game | null>(() => following?.game ? { ...following.game, act, startRide, online: true } : null, [following, act, startRide])
  return { room: following?.room ?? null, names: following?.names ?? [], seats: following?.seats ?? [], game, link, send, heard }
}

/** Waits in the queue for a Normal table. */
export function useQueue(rules: { mode: string; length: string; ranked: boolean } | null, token: GetToken, onMatched: (code: string) => void) {
  const [waiting, setWaiting] = useState<{ players: number; until: number | null } | null>(null)
  const matched = useRef(onMatched)
  matched.current = onMatched
  const mode = rules?.mode, length = rules?.length, ranked = rules?.ranked ?? false
  useEffect(() => {
    if (!mode || !length) { setWaiting(null); return }
    let over = false
    let ws: WebSocket | null = null
    void token().then((login) => {
      if (over || !login) return
      ws = openSocket(`/queue?mode=${mode}&length=${length}${ranked ? '&kind=ranked' : ''}`, login)
      ws.onmessage = ({ data }) => {
        const message = JSON.parse(data) as ServerMessage
        if (message.t === 'waiting') setWaiting({ players: message.players, until: message.botsIn === null ? null : Date.now() + message.botsIn })
        if (message.t === 'matched') { over = true; matched.current(message.code) }
      }
    })
    return () => { over = true; ws?.close(1000) }
  }, [mode, length, ranked, token])
  return waiting
}

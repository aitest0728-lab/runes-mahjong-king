import { DurableObject } from 'cloudflare:workers'
import type { AuthEnv } from './auth.ts'
import { DEFAULT_SETTINGS } from './protocol.ts'
import type { ClientMessage, MatchReport, RankMove, RoomKind, ServerMessage, Settings } from './protocol.ts'
import { newRoom, Room } from './room.ts'
import type { RoomData, User } from './room.ts'

export interface Env extends AuthEnv {
  ROOMS: DurableObjectNamespace<RoomObject>
  QUEUES: DurableObjectNamespace<QueueObject>
  ALLOWED_ORIGINS: string
  SUPABASE_SECRET_KEY?: string
}

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O or 1/I/L
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('')

const MAX_MESSAGE = 4_000
const BURST = 40
const IDLE_DELETE = 30 * 60_000
const HEARTBEAT = 60_000

const clock = {
  now: () => Date.now(),
  random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296,
  seed: () => [...crypto.getRandomValues(new Uint32Array(4))],
}

interface Saved { room: RoomData; /** For a queue table: how many people to wait for, and until when. */ expected: number; startBy: number; unsaved: MatchReport[] }

/** One room: keeps the sockets, saves the room after every change, and wakes it when something is due. */
export class RoomObject extends DurableObject<Env> {
  private saved: Saved | null = null
  private room: Room | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private alarmAt = 0
  private bursts = new Map<string, { since: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.saved = (await ctx.storage.get<Saved>('saved')) ?? null
      if (this.saved) this.room = new Room(this.saved.room, clock)
      this.schedule()
    })
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  /** Sets the room up. Returns false if this code is already in use. */
  async open(code: string, kind: RoomKind, settings: Settings, expected = 0): Promise<boolean> {
    if (this.saved) return false
    this.saved = { room: newRoom(code, kind, settings), expected, startBy: expected > 0 ? Date.now() + (kind === 'ranked' ? 20_000 : 10_000) : 0, unsaved: [] }
    this.room = new Room(this.saved.room, clock)
    this.changed()
    return true
  }

  async fetch(request: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    const user = JSON.parse(decodeURIComponent(request.headers.get('x-user')!)) as User
    this.ctx.acceptWebSocket(server, [user.id])
    const problem = this.room ? this.room.join(user) : 'not-in-room'
    if (problem) {
      server.send(JSON.stringify({ t: 'error', error: problem } satisfies ServerMessage))
      server.close(4004, problem)
    } else {
      for (const old of this.ctx.getWebSockets(user.id)) if (old !== server) old.close(4001, 'opened elsewhere')
      this.room!.connect(user.id, true)
      this.startQueueTable()
      this.changed()
    }
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'rmk' } })
  }

  async webSocketMessage(socket: WebSocket, text: string | ArrayBuffer) {
    const [id] = this.ctx.getTags(socket)
    if (!this.room || typeof text !== 'string' || text.length > MAX_MESSAGE) return socket.close(4008, 'bad message')
    if (this.tooFast(id)) return
    let message: ClientMessage
    try { message = JSON.parse(text) } catch { return }
    if (message?.t === 'say') {
      const said = this.room.say(id, message.line)
      if (said) for (const other of this.ctx.getWebSockets()) try { other.send(JSON.stringify(said)) } catch { /* closing */ }
      return
    }
    const error = this.room.receive(id, message)
    if (error) socket.send(JSON.stringify({ t: 'error', error } satisfies ServerMessage))
    // A stale or refused move still gets the current state, so the screen can correct itself.
    if (error) this.sendTo(socket, id)
    else this.changed()
    if (message?.t === 'leave') socket.close(1000, 'left')
  }

  async webSocketClose(socket: WebSocket) {
    const [id] = this.ctx.getTags(socket)
    if (!this.room || this.ctx.getWebSockets(id).some((other) => other !== socket && other.readyState === WebSocket.OPEN)) return
    this.room.connect(id, false)
    this.changed()
  }
  webSocketError(socket: WebSocket) { return this.webSocketClose(socket) }

  /** A regular check, in case the timer was lost when the object was moved or restarted. */
  async alarm() {
    this.alarmAt = 0
    if (!this.saved || !this.room) return
    await this.saveReports()
    if (this.room.empty && this.room.data.status !== 'playing' && this.saved.unsaved.length === 0) {
      this.room = this.saved = null
      await this.ctx.storage.deleteAll()
      return
    }
    this.run()
  }

  private startQueueTable() {
    const { saved, room } = this
    if (!saved || !room || saved.startBy === 0 || room.data.status !== 'lobby') return
    const here = room.data.players.filter((p) => p?.connected).length
    const late = Date.now() >= saved.startBy
    if (here < saved.expected && late && room.data.kind === 'ranked') return this.cancel()
    // A normal table waits for at least one person, however late they are.
    if (here >= saved.expected || (late && here > 0)) { saved.startBy = 0; room.start() }
  }

  /** A ranked table that somebody never joined. Nothing was played, so nobody loses anything. */
  private cancel() {
    this.saved = this.room = null
    for (const socket of this.ctx.getWebSockets()) try { socket.send(JSON.stringify({ t: 'error', error: 'no-show' } satisfies ServerMessage)); socket.close(4004, 'no-show') } catch { /* closing */ }
    void this.ctx.storage.deleteAll()
  }

  /** Runs whatever is due, telling everyone after each move. */
  private run() {
    this.startQueueTable()
    if (this.room?.tick()) this.changed()
    else this.schedule()
  }

  private changed() {
    if (!this.room) return
    const report = this.room!.takeReport()
    if (report) { this.saved!.unsaved.push(report); this.ctx.waitUntil(this.saveReports()) }
    void this.ctx.storage.put('saved', this.saved)
    for (const socket of this.ctx.getWebSockets()) this.sendTo(socket, this.ctx.getTags(socket)[0])
    this.schedule()
  }

  private sendTo(socket: WebSocket, id: string) {
    if (socket.readyState !== WebSocket.OPEN) return
    try { socket.send(JSON.stringify(this.room!.snapshot(id))) } catch { /* not seated any more, or closing */ }
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.room || !this.saved) return
    const waiting = this.saved.startBy > 0 && this.room.data.status === 'lobby' ? this.saved.startBy : null
    const due = this.room.nextDue() ?? waiting
    if (due !== null) this.timer = setTimeout(() => this.run(), Math.max(0, due - Date.now()))
    // One write a minute at most, to stay well inside the free plan.
    const wake = Date.now() + (due !== null || this.saved.unsaved.length > 0 ? HEARTBEAT : IDLE_DELETE)
    if (this.alarmAt === 0 || this.alarmAt < Date.now() || (due !== null && this.alarmAt > wake)) { this.alarmAt = wake; void this.ctx.storage.setAlarm(wake) }
  }

  private tooFast(id: string): boolean {
    const now = Date.now()
    const burst = this.bursts.get(id)
    if (!burst || now - burst.since > 5_000) { this.bursts.set(id, { since: now, count: 1 }); return false }
    return ++burst.count > BURST
  }

  private showRanks(moves: RankMove[]) {
    if (!this.room) return
    this.room.showRanks(moves)
    this.changed()
  }

  /** Writes finished matches to the database. Kept and tried again if that fails. */
  private async saveReports() {
    const { env, saved } = this
    if (!saved || saved.unsaved.length === 0) return
    if (!env.SUPABASE_SECRET_KEY) {
      console.warn('SUPABASE_SECRET_KEY is not set, so results are not saved')
      saved.unsaved = []
      // Made-up numbers, so that the result page can be tried on this computer.
      if (env.TEST_LOGIN === '1' && this.room?.data.kind === 'ranked') this.showRanks([0, 1, 2, 3].map((seat) => ({ seat, before: 385, after: 385 + [30, 12, -10, -25][seat] })))
      return
    }
    for (const report of [...saved.unsaved]) {
      const reply = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/record_match`, {
        method: 'POST', headers: { apikey: env.SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ report }),
      }).catch(() => null)
      if (!reply?.ok) { console.error('Could not save a match', reply?.status); return }
      saved.unsaved = saved.unsaved.filter((r) => r !== report)
      const moves = await reply.json<RankMove[] | null>().catch(() => null)
      if (moves && report.kind === 'ranked') this.showRanks(moves)
    }
    await this.ctx.storage.put('saved', saved)
  }
}

const FILL_AFTER = 30_000

/** People waiting for a table with the same rules. Starts with four, or adds bots after 30 seconds. */
export class QueueObject extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(request: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    const user = JSON.parse(decodeURIComponent(request.headers.get('x-user')!)) as User
    const url = new URL(request.url)
    await this.ctx.storage.put('rules', { mode: url.searchParams.get('mode'), length: url.searchParams.get('length') })
    await this.ctx.storage.put('ranked', url.searchParams.get('kind') === 'ranked')
    for (const old of this.ctx.getWebSockets(user.id)) old.close(4001, 'opened elsewhere')
    this.ctx.acceptWebSocket(server, [user.id])
    if (this.waiting().length >= 4) await this.seat()
    else {
      if (!(await this.ranked()) && (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + FILL_AFTER)
      await this.tell()
    }
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'rmk' } })
  }

  async alarm() { await this.seat() }
  async webSocketMessage() { /* nothing to say here */ }
  async webSocketClose() {
    if (this.waiting().length === 0) await this.ctx.storage.deleteAlarm()
    else await this.tell()
  }

  private async ranked() { return (await this.ctx.storage.get<boolean>('ranked')) ?? false }
  private waiting() { return this.ctx.getWebSockets().filter((s) => s.readyState === WebSocket.OPEN) }

  private async tell() {
    const ranked = await this.ranked()
    const at = (await this.ctx.storage.getAlarm()) ?? Date.now() + FILL_AFTER
    const people = this.waiting()
    for (const socket of people) socket.send(JSON.stringify({ t: 'waiting', players: people.length, botsIn: ranked ? null : Math.max(0, at - Date.now()) } satisfies ServerMessage))
  }

  private async seat() {
    await this.ctx.storage.deleteAlarm()
    const ranked = await this.ranked()
    const people = this.waiting().slice(0, 4)
    if (people.length < (ranked ? 4 : 1)) return
    const rules = await this.ctx.storage.get<Pick<Settings, 'mode' | 'length'>>('rules')
    for (;;) {
      const code = newCode()
      if (!(await this.env.ROOMS.getByName(code).open(code, ranked ? 'ranked' : 'normal', { ...DEFAULT_SETTINGS, ...rules, bots: !ranked }, people.length))) continue
      for (const socket of people) { socket.send(JSON.stringify({ t: 'matched', code } satisfies ServerMessage)); socket.close(1000, 'matched') }
      break
    }
    if (ranked) await this.tell()
    else if (this.waiting().length > 0) await this.ctx.storage.setAlarm(Date.now() + FILL_AFTER)
  }
}

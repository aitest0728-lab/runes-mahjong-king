import { apply, chooseAction, timeoutAction, createMatch, legalActions, SEATS, viewFor } from '@rmk/engine'
import type { Action, GameEvent, HandResult, MatchState, Seat, SeatAction } from '@rmk/engine'
import { ANSWER_LIMITS, CHAT_COUNT, CHAT_WAIT, newTally, SPARE_TIME, validSettings } from './protocol.ts'
import type { ClientMessage, MatchReport, RankMove, RoomError, RoomKind, ServerMessage, Settings, Tally } from './protocol.ts'

export interface User { id: string; name: string; icon: string }
interface Player extends User { bot: boolean; connected: boolean; offlineSince: number }

/** Everything about a room, as plain data, so it can be saved at any moment. */
export interface RoomData {
  code: string
  kind: RoomKind
  settings: Settings
  status: 'lobby' | 'playing' | 'done'
  hostId: string | null
  players: (Player | null)[]
  match: MatchState | null
  startedAt: number
  seq: number
  events: GameEvent[]
  /** When the last change happened, and how long everyone should pause for the show. */
  changedAt: number
  /** What each seat is deciding, since when, with how much extra time. */
  decisions: { key: string; since: number; extra: number }[]
  reserve: number[]
  ready: boolean[]
  /** Random part of the current bot or table delay, fixed when the change happened. */
  jitter: number
  report: MatchReport | null
  /** What each seat has done so far this match. */
  tallies: Tally[]
  ranked: RankMove[] | null
}

export interface Clock { now: () => number; random: () => number; seed: () => number[] }

const NEXT_HAND = 30_000
const OFFLINE_GRACE = 6_000
const RIDE_TIME = 25_000
const BOTS: [name: string, icon: string][] = [['阿檸', 'A2'], ['奶茶仔', 'B1'], ['叉燒包', 'C6'], ['蛋撻仔', 'D1']]

export const newRoom = (code: string, kind: RoomKind, settings: Settings): RoomData => ({
  code, kind, settings, status: 'lobby', hostId: null, players: [null, null, null, null], match: null, startedAt: 0, seq: 0, events: [], changedAt: 0,
  decisions: SEATS.map(() => ({ key: '', since: 0, extra: 0 })), reserve: SEATS.map(() => SPARE_TIME), ready: [false, false, false, false], jitter: 0, report: null, tallies: SEATS.map(newTally), ranked: null,
})

/** The rules of a room. It has no network or storage code: the Durable Object around it does that. */
export class Room {
  readonly data: RoomData
  private readonly clock: Clock
  constructor(data: RoomData, clock: Clock) { this.data = data; this.clock = clock }

  // -------------------------------------------------------------- people

  private seatOf(id: string): number { return this.data.players.findIndex((p) => p !== null && !p.bot && p.id === id) }

  join(user: User): RoomError | null {
    const { data } = this
    const at = this.seatOf(user.id)
    if (at >= 0) { Object.assign(data.players[at]!, { name: user.name, icon: user.icon }); return null }
    if (data.status !== 'lobby') return 'started'
    const free = data.players.indexOf(null)
    if (free < 0) return 'full'
    data.players[free] = { ...user, bot: false, connected: false, offlineSince: this.clock.now() }
    data.hostId ??= user.id
    return null
  }

  connect(id: string, connected: boolean) {
    const seat = this.seatOf(id)
    if (seat < 0) return
    const player = this.data.players[seat]!
    if (player.connected === connected) return
    player.connected = connected
    if (!connected) player.offlineSince = this.clock.now()
    // Someone coming back gets a fresh start on whatever they have to decide.
    else this.data.decisions[seat] = { key: '', since: 0, extra: 0 }
    this.refreshDecisions(0)
    this.startNextIfReady()
  }

  private host(): number {
    const { players, hostId } = this.data
    const chosen = players.findIndex((p) => p !== null && !p.bot && p.id === hostId)
    if (chosen >= 0 && players[chosen]!.connected) return chosen
    const present = players.findIndex((p) => p !== null && !p.bot && p.connected)
    return present >= 0 ? present : chosen
  }

  get empty(): boolean { return this.data.players.every((p) => p === null || p.bot || !p.connected) }

  // -------------------------------------------------------------- messages

  /** Handles one message. Returns what was wrong with it, or null. */
  receive(id: string, message: ClientMessage): RoomError | null {
    const seat = this.seatOf(id)
    if (seat < 0) return 'not-in-room'
    if (typeof message !== 'object' || message === null) return 'bad-message'
    const { data } = this
    const isHost = this.host() === seat
    // Ranked tables have fixed rules, start by themselves and play one match.
    if (data.kind === 'ranked' && ['settings', 'start', 'again'].includes(message.t)) return 'bad-message'
    switch (message.t) {
      case 'settings':
        if (!isHost) return 'host-only'
        if (!validSettings(message.settings) || data.status !== 'lobby') return 'bad-message'
        {
          const { mode, length, minFaan, style, bots, turnSeconds } = message.settings
          data.settings = { mode, length, minFaan, style, bots, turnSeconds }
        }
        return null
      case 'start': return isHost ? this.start() : 'host-only'
      case 'again':
        if (!isHost) return 'host-only'
        if (data.status !== 'done') return 'bad-message'
        this.reopen()
        return null
      case 'leave': this.leave(seat); return null
      case 'ready':
        if (data.match?.phase.type !== 'handOver') return 'stale'
        data.ready[seat] = true
        this.startNextIfReady()
        return null
      case 'ride':
        if (!data.match || !legalActions(data.match, seat as Seat).some((a) => a.type === 'carousel') || data.decisions[seat].extra >= RIDE_TIME) return 'illegal'
        data.decisions[seat].extra += RIDE_TIME
        return null
      case 'act': return this.act(seat as Seat, message.seq, message.action)
      default: return 'bad-message'
    }
  }

  private spoke = new Map<string, number>()
  /** Checks a chat line. Returns what to tell everyone, or null if it is not allowed. */
  say(id: string, line: unknown): Extract<ServerMessage, { t: 'said' }> | null {
    const seat = this.seatOf(id)
    const now = this.clock.now()
    if (seat < 0 || typeof line !== 'number' || !Number.isInteger(line) || line < 0 || line >= CHAT_COUNT) return null
    if (now - (this.spoke.get(id) ?? -Infinity) < CHAT_WAIT) return null
    this.spoke.set(id, now)
    return { t: 'said', seat, line }
  }

  private act(seat: Seat, seq: number, action: SeatAction): RoomError | null {
    const { data } = this
    if (typeof action !== 'object' || action === null || typeof action.type !== 'string') return 'bad-message'
    if (!data.match || action.seat !== seat) return 'illegal'
    // While others are still answering, my own choice is as good as it was.
    if (seq !== data.seq && !(seq < data.seq && data.match.phase.type === 'claim' && seq >= this.claimSeq)) return 'stale'
    try { this.step(action) } catch { return 'illegal' }
    return null
  }
  private claimSeq = Infinity

  private leave(seat: number) {
    const { data } = this
    const id = data.players[seat]!.id
    if (data.status === 'playing') return this.connect(id, false)
    data.players[seat] = null
    if (data.hostId === id) data.hostId = data.players.find((p) => p !== null && !p.bot)?.id ?? null
  }

  start(): RoomError | null {
    const { data, clock } = this
    if (data.status !== 'lobby') return 'started'
    const people = data.players.filter((p) => p !== null)
    if (people.length < 4 && !data.settings.bots) return 'need-four'
    const names = BOTS.filter(([name]) => !people.some((p) => p.name === name))
    while (people.length < 4) {
      const [name, icon] = names.shift()!
      people.push({ id: `bot${people.length}`, name, icon, bot: true, connected: true, offlineSince: 0 })
    }
    // The first dealer has a small advantage, so seats are drawn at random.
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(clock.random() * (i + 1))
      ;[people[i], people[j]] = [people[j], people[i]]
    }
    const { mode, length, minFaan, style } = data.settings
    data.players = people
    data.match = createMatch({ seed: clock.seed(), mode, length, minFaan, style, holdClaims: true })
    data.status = 'playing'
    data.startedAt = clock.now()
    data.reserve = SEATS.map(() => SPARE_TIME)
    data.tallies = SEATS.map(newTally)
    this.changed([{ type: 'deal' }], 0)
    return null
  }

  private reopen() {
    const { data } = this
    data.players = data.players.map((p) => (p && !p.bot && p.connected ? p : null))
    Object.assign(data, { status: 'lobby', match: null, events: [], ready: [false, false, false, false] })
  }

  // -------------------------------------------------------------- time

  /** When the room next has something to do by itself, or null. */
  nextDue(): number | null {
    const { match, changedAt, jitter, status } = this.data
    if (!match || status !== 'playing') return null
    if (match.phase.type === 'handOver') return changedAt + (this.empty ? 3_000 : NEXT_HAND)
    const dues = SEATS.filter((s) => legalActions(match, s).length > 0).map((s) => this.dueFor(s))
    if (dues.length > 0) return Math.min(...dues)
    return this.data.decisions[0].since + 550 + jitter * 600 // an unanswerable claim window
  }

  private isBot(seat: number): boolean { const p = this.data.players[seat]!; return p.bot || !p.connected }

  private dueFor(seat: Seat): number {
    const { decisions, players, jitter, match } = this.data
    const { since, extra } = decisions[seat]
    if (!this.isBot(seat)) return since + extra + this.limit(seat)
    const player = players[seat]!
    const from = player.bot ? since : Math.max(since, player.offlineSince + OFFLINE_GRACE)
    return from + (match!.phase.type === 'turn' ? 600 + jitter * 1000 : 400 + jitter * 500 + seat * 60)
  }

  private limit(seat: Seat): number {
    const { type } = this.data.match!.phase
    return type === 'turn' ? this.data.settings.turnSeconds * 1000 + this.data.reserve[seat] : ANSWER_LIMITS[type] ?? 10_000
  }

  /** Does the next thing that is due. Returns whether anything changed. */
  tick(): boolean {
    const { match } = this.data
    const due = this.nextDue()
    if (!match || due === null || due > this.clock.now()) return false
    if (match.phase.type === 'handOver') { this.step({ type: 'next' }); return true }
    const seat = SEATS.filter((s) => legalActions(match, s).length > 0).sort((a, b) => this.dueFor(a) - this.dueFor(b))[0]
    if (seat === undefined) { this.step({ type: 'close' }); return true }
    try { this.step(this.isBot(seat) ? chooseAction(viewFor(match, seat)) : timeoutAction(viewFor(match, seat))) } catch {
      // Should never happen, but a table must never get stuck: take the first simple move.
      const simple = legalActions(match, seat).find((a) => a.type === 'pass' || a.type === 'discard') ?? chooseAction(viewFor(match, seat))
      this.step(simple)
    }
    return true
  }

  // -------------------------------------------------------------- moves

  private step(action: Action) {
    const { data } = this
    const { state, events } = apply(data.match!, action)
    const opened = data.match!.phase.type !== 'claim' && state.phase.type === 'claim'
    const newHand = state.handNo !== data.match!.handNo
    const picked = data.match!.phase.type === 'pick' && state.phase.type !== 'pick'
    data.match = state
    if (newHand) { this.refreshDecisions(0); data.reserve = SEATS.map(() => SPARE_TIME) }
    // Leave room for what the players are watching: everyone's runes, or the FIRM clip.
    const show = picked ? 2_600 : events.some((e) => e.type === 'rune' && e.rune === 'A6') ? 3_500 : 0
    this.changed(events, show)
    if (opened) this.claimSeq = data.seq
    if (state.phase.type === 'handOver') this.count(state.phase.result)
    if (state.phase.type === 'matchOver') this.finish(state.phase.places)
  }

  private count(result: HandResult) {
    const { tallies } = this.data
    for (const tally of tallies) tally.hands++
    if (result.type !== 'win') return
    const winner = tallies[result.winner]
    winner.wins++
    winner.bestFaan = Math.max(winner.bestFaan, result.score.faan)
    for (const { id } of result.score.patterns) winner.patterns[id] = (winner.patterns[id] ?? 0) + 1
    if (result.discarder === null) winner.selfDraws++
    else tallies[result.discarder].dealIns++
  }

  private changed(events: GameEvent[], show: number) {
    const { data, clock } = this
    data.seq++
    data.events = events
    data.changedAt = clock.now()
    data.jitter = clock.random()
    data.ready = [false, false, false, false]
    this.refreshDecisions(show)
  }

  /** Starts a new countdown for everyone who has something new to decide. */
  private refreshDecisions(show: number) {
    const { data } = this
    const { match } = data
    if (!match) return
    const now = this.clock.now()
    const { phase } = match
    const about = `${match.handNo}|${phase.type}|${match.discardCount}|${match.spent.length}${phase.type === 'claim' ? `|${phase.tile}${phase.source}` : ''}${phase.type === 'pick' ? match.dealerTerm : ''}`
    for (const seat of SEATS) {
      const old = data.decisions[seat]
      const key = legalActions(match, seat).length > 0 ? about : `-${data.seq}`
      if (key === old.key) continue
      if (old.key.includes('|turn|')) {
        const over = now - old.since - old.extra - data.settings.turnSeconds * 1000
        if (over > 0) data.reserve[seat] = Math.max(0, data.reserve[seat] - over)
      }
      data.decisions[seat] = { key, since: now + show, extra: 0 }
    }
  }

  private startNextIfReady() {
    const { data } = this
    if (data.match?.phase.type !== 'handOver' || data.status !== 'playing' || this.empty) return
    if (SEATS.every((s) => this.isBot(s) || data.ready[s])) this.step({ type: 'next' })
  }

  private finish(places: number[]) {
    const { data } = this
    data.status = 'done'
    data.report = {
      code: data.code, kind: data.kind, mode: data.settings.mode, length: data.settings.length, startedAt: data.startedAt, endedAt: this.clock.now(),
      players: data.players.map((p, seat) => ({ seat, userId: p!.bot ? null : p!.id, points: data.match!.seats[seat].points, place: places[seat], runes: data.match!.seats[seat].runes, absent: !p!.bot && !p!.connected, ...data.tallies[seat] })),
    }
  }

  /** Tells everyone how the match moved them on the ladder. */
  showRanks(moves: RankMove[]) { this.data.ranked = moves }

  /** The finished match, once, for saving. */
  takeReport(): MatchReport | null {
    const { report } = this.data
    this.data.report = null
    return report
  }

  // -------------------------------------------------------------- what a player is sent

  snapshot(id: string): Extract<ServerMessage, { t: 'state' }> {
    const { data } = this
    const you = this.seatOf(id)
    if (you < 0) throw new Error('Not in this room')
    const seat = you as Seat
    const deciding = data.match !== null && data.status === 'playing' && legalActions(data.match, seat).length > 0
    return {
      t: 'state',
      room: {
        code: data.code, kind: data.kind, settings: data.settings, status: data.status, host: this.host(), you,
        seats: data.players.map((p, i) => p && { id: p.bot ? null : p.id, name: p.name, icon: p.icon, bot: p.bot, connected: p.connected, ready: data.ready[i] }),
        ranked: data.ranked ?? null,
      },
      game: data.match && {
        seq: data.seq, view: viewFor(data.match, seat), events: data.events,
        left: deciding && !this.isBot(seat) ? Math.max(0, this.dueFor(seat) - this.clock.now()) : null,
        spare: deciding && data.match.phase.type === 'turn' ? data.reserve[seat] : 0,
      },
    }
  }
}

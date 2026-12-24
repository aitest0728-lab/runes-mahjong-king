/**
 * Checks ranked play on the local server: the queue waits for four, a table with a missing player
 * is cancelled, and (with "full") a whole match is played and everyone sees their LP.
 * Run `npm run server` first, then: node apps/server/scripts/ranked.ts [full]
 */
import { chooseAction } from '../../../packages/engine/src/index.ts'
import type { ServerMessage } from '../src/protocol.ts'

const SERVER = 'ws://localhost:8787', ORIGIN = 'http://localhost:5173'
const later = (ms: number) => new Promise((r) => setTimeout(r, ms))
const problems: string[] = []
const expect = (ok: boolean, what: string) => { if (!ok) problems.push(what) }
const open = (path: string, name: string) => new WebSocket(SERVER + path, { protocols: ['rmk', encodeURIComponent(`test:${name}`)], headers: { Origin: ORIGIN } } as never)

type State = Extract<ServerMessage, { t: 'state' }>
class Person {
  waiting: Extract<ServerMessage, { t: 'waiting' }> | null = null
  code: string | null = null
  state: State | null = null
  errors: string[] = []
  room: WebSocket | null = null
  readonly name: string
  constructor(name: string) { this.name = name }
  queue(mode = 'normal') {
    const ws = open(`/queue?mode=${mode}&length=east&kind=ranked`, this.name)
    ws.onmessage = ({ data }) => { const m = JSON.parse(data as string) as ServerMessage; if (m.t === 'waiting') this.waiting = m; if (m.t === 'matched') this.code = m.code }
  }
  sit() {
    const ws = this.room = open(`/rooms/${this.code}`, this.name)
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data as string) as ServerMessage
      if (m.t === 'error') this.errors.push(m.error)
      if (m.t !== 'state') return
      this.state = m
      const { game, room } = m
      if (!game) return
      if (game.view.phase.type === 'handOver' && !room.seats[room.you]!.ready) return ws.send(JSON.stringify({ t: 'ready' }))
      if (game.view.actions.length > 0) setTimeout(() => { if (this.state?.game?.seq === game.seq) ws.send(JSON.stringify({ t: 'act', seq: game.seq, action: chooseAction(game.view) })) }, 15)
    }
  }
}

const four = (tag: string) => ['amy', 'ben', 'cat', 'dan'].map((n) => new Person(n + tag))
const absent = four('x'), table = four(process.argv[2] === 'full' ? '' : 'y')
for (const p of absent.slice(0, 3)) p.queue()
await later(1500)
expect(absent.slice(0, 3).every((p) => p.waiting?.players === 3 && p.waiting.botsIn === null && p.code === null), 'three people did not simply wait')
absent[3].queue()
await later(900)
expect(new Set(absent.map((p) => p.code)).size === 1 && absent[0].code !== null, 'four people were not given one table')
for (const p of absent.slice(0, 3)) p.sit()
for (const p of table) p.queue('rune')
await later(900)
for (const p of table) p.sit()
await later(1500)
expect(table.every((p) => p.state?.room.status === 'playing' && p.state.room.kind === 'ranked'), 'the ranked match did not start')
expect(table[0].state!.room.seats.every((s) => !s!.bot), 'a bot sat down in ranked')
await later(20_500)
expect(absent.slice(0, 3).every((p) => p.errors.includes('no-show')), 'the table with a missing player was not cancelled')
if (process.argv[2] === 'full') {
  const end = Date.now() + 14 * 60_000
  while (Date.now() < end && table[0].state?.room.status !== 'done') await later(1000)
  await later(1000)
  expect(table.every((p) => p.state?.room.ranked?.length === 4), 'LP changes did not reach everyone')
  console.log('code', table[0].code, 'status', table[0].state?.room.status, 'ranked', JSON.stringify(table[0].state?.room.ranked))
}
console.log(`problems: ${problems.length}`, problems.join('; '))
process.exit(problems.length ? 1 : 0)

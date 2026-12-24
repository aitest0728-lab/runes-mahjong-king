/**
 * Four players join a real server over the network and play. Checks that nobody is sent anything they may not see.
 * Usage: node apps/server/scripts/play.ts [seconds] [mode]   (needs "npm run server" running on this computer)
 */
import { chooseAction } from '../../../packages/engine/src/index.ts'
import type { ServerMessage } from '../src/protocol.ts'

const SERVER = 'http://localhost:8787', ORIGIN = 'http://localhost:5173'
const seconds = Number(process.argv[2] ?? 30), mode = process.argv[3] ?? 'rune'
const names = ['amy', 'ben', 'cat', 'dan']
type State = Extract<ServerMessage, { t: 'state' }>
const problems: string[] = []
const expect = (ok: boolean, what: string) => { if (!ok) problems.push(what) }
const later = (ms: number) => new Promise((r) => setTimeout(r, ms))

const post = (token: string, body: unknown, origin = ORIGIN) => fetch(`${SERVER}/rooms`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const settings = { mode, length: 'east', minFaan: 3, style: 'full', bots: false, turnSeconds: 20 }
expect((await post('nobody', settings)).status === 401, 'a stranger could make a room')
expect((await post('test:amy', settings, 'https://evil.example')).status === 403, 'another website could make a room')
expect((await post('test:amy', { mode: 'x' })).status === 400, 'strange settings were accepted')
const { code } = (await (await post('test:amy', settings)).json()) as { code: string }

class Player {
  state: State | null = null
  errors: string[] = []
  moves = 0
  heard: { seat: number; line: number }[] = []
  socket!: WebSocket
  readonly name: string
  constructor(name: string) { this.name = name; this.connect() }
  connect() {
    this.socket = new WebSocket(`${SERVER.replace('http', 'ws')}/rooms/${code}`, { protocols: ['rmk', encodeURIComponent(`test:${this.name}`)], headers: { Origin: ORIGIN } } as never)
    this.socket.onmessage = ({ data }) => {
      const message = JSON.parse(data as string) as ServerMessage
      if (message.t === 'said') this.heard.push(message)
      if (message.t === 'error') this.errors.push(message.error)
      if (message.t === 'state') { this.state = message; this.check(data as string); this.play() }
    }
  }
  send(message: unknown) { this.socket.send(JSON.stringify(message)) }
  /** Looks for anything private in what the server sent. */
  check(text: string) {
    const { game } = this.state!
    expect(!/"(wall|seed|undo|offers|answers|options|asking|spent)":/.test(text), `${this.name} was sent table secrets`)
    if (!game) return
    const others = game.view.seats.filter((_, i) => i !== game.view.me)
    expect(others.every((p) => !('hand' in p)), `${this.name} was sent another hand`)
    expect(game.view.actions.every((a) => a.seat === game.view.me), `${this.name} was offered someone else's move`)
  }
  play() {
    const { game } = this.state!
    if (!game) return
    if (game.view.phase.type === 'handOver' && !this.state!.room.seats[this.state!.room.you]!.ready) return this.send({ t: 'ready' })
    if (game.view.actions.length === 0) return
    const { seq } = game
    setTimeout(() => {
      if (this.state?.game?.seq !== seq || this.socket.readyState !== WebSocket.OPEN) return
      this.moves++
      this.send({ t: 'act', seq, action: chooseAction(game.view) })
    }, 25)
  }
}

const players = names.map((n) => new Player(n))
await later(700)
expect(players.every((p) => p.state?.room.seats.every(Boolean) ?? false), 'not everyone got a seat')
const eve = new Player('eve')
await later(400)
expect(eve.errors.includes('full'), 'a fifth player got in')
// Whoever joined first is the host, and with four joining at once that can be anyone.
const host = players.find((p) => p.state!.room.host === p.state!.room.you)!
const guest = players.find((p) => p !== host)!
guest.send({ t: 'start' })
await later(200)
expect(guest.errors.includes('host-only'), 'someone other than the host could start')
host.send({ t: 'start' })
await later(1500)
host.send({ t: 'say', line: 3 })
host.send({ t: 'say', line: 4 })
guest.send({ t: 'say', line: 9999 })
guest.send({ t: 'say', line: '<b>hi</b>' })
await later(300)
expect(players.every((p) => p.heard.length === 1 && p.heard[0].line === 3 && p.heard[0].seat === host.state!.room.you), 'a chat line did not reach everyone once, or a bad one got through')
const hands = players.map((p) => p.state!.game!.view.hand)
expect(new Set(hands.flat()).size === hands.flat().length, 'two players were shown the same tile')

const end = Date.now() + seconds * 1000
await later(4000)
// One player drops out and comes back.
const before = players[2].state!.game!.view.handNo
players[2].socket.close()
await later(1200)
expect(players[0].state!.room.seats.filter((s) => !s!.connected).length === 1, 'the others were not told about a dropped player')
players[2].connect()
await later(1500)
expect(players[2].state!.game!.view.handNo >= before && players[0].state!.room.seats.every((s) => s!.connected), 'reconnecting did not work')
players[3].send({ t: 'act', seq: 999999, action: { type: 'win', seat: 0 } })
players[3].socket.send('{broken')
while (Date.now() < end && players[0].state!.room.status === 'playing') await later(250)

const { room, game } = players[0].state!
expect(game!.view.seats.reduce((n, p) => n + p.points, 0) === 2000, 'points do not add up')
expect(players.every((p) => p.state!.game!.seq >= game!.seq - 2), 'someone fell behind')
console.log(`${mode}: ${room.status}, hand ${game!.view.handNo + 1}, ${game!.seq} steps, moves ${players.map((p) => p.moves).join('/')}, points ${game!.view.seats.map((p) => p.points).join('/')}`)
console.log('refused messages:', [...new Set(players.flatMap((p) => p.errors))].join(', '))
console.log(`problems: ${problems.length}`); [...new Set(problems)].forEach((p) => console.log(' ', p))
process.exit(problems.length > 0 ? 1 : 0)

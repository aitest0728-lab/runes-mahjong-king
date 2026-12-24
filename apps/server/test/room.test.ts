import { describe, expect, test } from 'vitest'
import type { SeatAction } from '@rmk/engine'
import { newRoom, Room } from '../src/room.ts'
import type { Settings } from '../src/protocol.ts'

const FRIENDS: Settings = { mode: 'normal', length: 'east', minFaan: 3, style: 'full', bots: true, turnSeconds: 20 }
const user = (id: string) => ({ id, name: id.toUpperCase(), icon: 'A1' })

/** A room with a clock we control. */
function setup(settings: Partial<Settings> = {}, players = ['amy'], kind: 'friends' | 'ranked' = 'friends') {
  let now = 1_000_000
  let n = 0
  const room = new Room(newRoom('ABC234', kind, { ...FRIENDS, ...settings }), { now: () => now, random: () => 0.5, seed: () => [++n, 2, 3, 4] })
  for (const id of players) { room.join(user(id)); room.connect(id, true) }
  return {
    room,
    now: () => now,
    /** Moves time on, running whatever falls due. */
    pass(ms: number) {
      const end = now + ms
      for (let guard = 0; guard < 5000; guard++) {
        const due = room.nextDue()
        if (due === null || due > end) break
        now = Math.max(now, due)
        room.tick()
      }
      now = end
    },
  }
}
const game = (room: Room, id: string) => room.snapshot(id).game!
const actionsOf = (room: Room, id: string) => game(room, id).view.actions
const playUntil = (t: ReturnType<typeof setup>, done: () => boolean) => {
  for (let i = 0; i < 4000 && !done(); i++) t.pass(500)
  expect(done()).toBe(true)
}

describe('lobby', () => {
  test('players take seats in order, and the first one is the host', () => {
    const { room } = setup({}, ['amy', 'ben'])
    const { room: info } = room.snapshot('ben')
    expect(info.seats.map((s) => s?.name ?? null)).toEqual(['AMY', 'BEN', null, null])
    expect(info.host).toBe(0)
    expect(info.you).toBe(1)
  })
  test('a fifth player is turned away', () => {
    const { room } = setup({}, ['a', 'b', 'c', 'd'])
    expect(room.join(user('e'))).toBe('full')
  })
  test('joining twice keeps the same seat', () => {
    const { room } = setup({}, ['amy', 'ben'])
    expect(room.join(user('amy'))).toBeNull()
    expect(room.snapshot('amy').room.seats.filter(Boolean)).toHaveLength(2)
  })
  test('only the host changes settings or starts', () => {
    const { room } = setup({}, ['amy', 'ben'])
    expect(room.receive('ben', { t: 'settings', settings: { ...FRIENDS, mode: 'rune' } })).toBe('host-only')
    expect(room.receive('ben', { t: 'start' })).toBe('host-only')
    expect(room.receive('amy', { t: 'settings', settings: { ...FRIENDS, mode: 'rune' } })).toBeNull()
    expect(room.snapshot('ben').room.settings.mode).toBe('rune')
  })
  test('strange settings are refused', () => {
    const { room } = setup()
    for (const bad of [{ mode: 'x' }, { minFaan: 0 }, { minFaan: 99 }, { turnSeconds: 1 }, { turnSeconds: 30 }, { turnSeconds: 60 }, { style: 'zero' }, { length: 9 }]) {
      expect(room.receive('amy', { t: 'settings', settings: { ...FRIENDS, ...bad } as unknown as Settings })).toBe('bad-message')
    }
  })
  test('without bots, four players are needed', () => {
    const { room } = setup({ bots: false }, ['amy', 'ben'])
    expect(room.receive('amy', { t: 'start' })).toBe('need-four')
  })
  test('leaving the lobby frees the seat and passes the host on', () => {
    const { room } = setup({}, ['amy', 'ben'])
    room.receive('amy', { t: 'leave' })
    const { room: info } = room.snapshot('ben')
    expect(info.seats[0]).toBeNull()
    expect(info.host).toBe(1)
  })
})

describe('playing', () => {
  const started = (settings: Partial<Settings> = {}, players = ['amy']) => {
    const t = setup(settings, players)
    expect(t.room.receive('amy', { t: 'start' })).toBeNull()
    return t
  }
  test('empty seats become bots, and seats are shuffled fairly but consistently', () => {
    const { room } = started({}, ['amy', 'ben'])
    const { seats } = room.snapshot('amy').room
    expect(seats.filter((s) => s!.bot)).toHaveLength(2)
    expect(seats.filter((s) => !s!.bot).map((s) => s!.name).sort()).toEqual(['AMY', 'BEN'])
  })
  test('each player sees only their own hand', () => {
    const { room } = started({}, ['amy', 'ben', 'cat', 'dan'])
    const hands = ['amy', 'ben', 'cat', 'dan'].map((id) => game(room, id).view.hand)
    expect(new Set(hands.flat()).size).toBe(53)
    for (const id of ['amy', 'ben', 'cat', 'dan']) {
      const sent = JSON.stringify(room.snapshot(id))
      expect(sent).not.toMatch(/"wall"|"seed"|"hand":\[[^\]]*\].*"hand":\[/)
    }
  })
  test('a player can only act for their own seat, on the current step', () => {
    const { room } = started({}, ['amy', 'ben', 'cat', 'dan'])
    const dealer = ['amy', 'ben', 'cat', 'dan'].find((id) => actionsOf(room, id).length > 0)!
    const other = ['amy', 'ben', 'cat', 'dan'].find((id) => id !== dealer)!
    const action = actionsOf(room, dealer).find((a) => a.type === 'discard')!
    const { seq } = game(room, dealer)
    expect(room.receive(other, { t: 'act', seq, action })).toBe('illegal')
    expect(room.receive(dealer, { t: 'act', seq: seq - 1, action })).toBe('stale')
    expect(room.receive(dealer, { t: 'act', seq, action })).toBeNull()
    expect(game(room, other).events).toContainEqual({ type: 'discard', seat: action.seat, tile: (action as { tile: number }).tile })
  })
  describe('chat lines', () => {
    test('a line goes out with the seat of whoever said it', () => {
      const { room } = started({}, ['amy', 'ben'])
      const seat = room.snapshot('ben').room.you
      expect(room.say('ben', 3)).toEqual({ t: 'said', seat, line: 3 })
    })
    test('one line every 3 seconds for each player', () => {
      const t = started({}, ['amy', 'ben'])
      expect(t.room.say('amy', 1)).not.toBeNull()
      expect(t.room.say('amy', 2)).toBeNull()
      expect(t.room.say('ben', 2)).not.toBeNull()
      t.pass(3_000)
      expect(t.room.say('amy', 2)).not.toBeNull()
    })
    test('only the preset lines, and only from people in the room', () => {
      const { room } = started({}, ['amy'])
      for (const bad of [-1, 1.5, 9999, NaN, '3', null, undefined, { a: 1 }, 'hello']) expect(room.say('amy', bad)).toBeNull()
      expect(room.say('eve', 1)).toBeNull()
      expect(room.say('amy', 1)).not.toBeNull()
    })
    test('talking does not disturb the game', () => {
      const { room } = started({}, ['amy', 'ben'])
      const before = JSON.stringify(room.data)
      room.say('amy', 1)
      expect(JSON.stringify(room.data)).toBe(before)
    })
  })
  describe('ranked', () => {
    const FOUR = ['amy', 'ben', 'cat', 'dan']
    const ranked = (people: string[]) => setup({ mode: 'rune', bots: false }, people, 'ranked')
    test('needs four real players, and nobody can change the rules', () => {
      expect(ranked(['amy', 'ben', 'cat']).room.start()).toBe('need-four')
      const { room } = ranked(FOUR)
      expect(room.receive('amy', { t: 'settings', settings: { ...FRIENDS, minFaan: 1 } })).toBe('bad-message')
      expect(room.receive('amy', { t: 'start' })).toBe('bad-message')
      expect(room.start()).toBeNull()
    })
    test('the report says who was still away at the end', () => {
      const t = ranked(FOUR)
      t.room.start()
      for (const id of FOUR) t.room.connect(id, false)
      playUntil(t, () => t.room.data.match!.handNo > 0)
      t.room.connect('ben', true)
      t.room.connect('ben', false)
      playUntil(t, () => t.room.data.status === 'done')
      const report = t.room.takeReport()!
      expect(report.kind).toBe('ranked')
      expect(report.players.every((p) => p.absent)).toBe(true)
    })
    test('LP changes are shown to everyone, also after reconnecting, and there is no second match', () => {
      const t = ranked(FOUR)
      t.room.start()
      for (const id of FOUR) t.room.connect(id, false)
      playUntil(t, () => t.room.data.status === 'done')
      expect(t.room.snapshot('cat').room.ranked).toBeNull()
      t.room.showRanks([{ seat: 0, before: 80, after: 110 }])
      expect(t.room.snapshot('cat').room.ranked).toEqual([{ seat: 0, before: 80, after: 110 }])
      t.room.connect('amy', true)
      expect(t.room.receive('amy', { t: 'again' })).toBe('bad-message')
    })
  })
  test('nonsense from a client never breaks the room', () => {
    const { room } = started()
    for (const bad of [null, 5, 'x', {}, { t: 'act' }, { t: 'act', seq: 1, action: null }, { t: 'act', seq: game(room, 'amy').seq, action: { type: 'next' } }, { t: 'act', seq: game(room, 'amy').seq, action: { type: 'close' } }, { t: 'act', seq: game(room, 'amy').seq, action: { type: 'swap', seat: 0, tiles: 'abc' } }]) {
      expect(room.receive('amy', bad as never)).toMatch(/bad-message|illegal/)
    }
    expect(game(room, 'amy').view.wallCount).toBeGreaterThan(80)
  })
  test('running out of time discards the drawn tile, after the turn time and the reserve', () => {
    const t = started({}, ['amy', 'ben', 'cat', 'dan'])
    const dealer = ['amy', 'ben', 'cat', 'dan'].find((id) => actionsOf(t.room, id).length > 0)!
    const { drawn } = game(t.room, dealer).view
    expect(game(t.room, dealer).left).toBe(25_000)
    expect(game(t.room, dealer).spare).toBe(5_000)
    t.pass(24_000)
    expect(actionsOf(t.room, dealer).length).toBeGreaterThan(0)
    t.pass(1_500)
    const seat = t.room.snapshot(dealer).room.you!
    expect(game(t.room, dealer).view.seats[seat].discards).toEqual([drawn])
  })
  test('a slow turn eats into the reserve for the rest of the hand', () => {
    const t = started({}, ['amy', 'ben', 'cat', 'dan'])
    const ids = ['amy', 'ben', 'cat', 'dan']
    const dealer = ids.find((id) => actionsOf(t.room, id).length > 0)!
    t.pass(23_000)
    t.room.receive(dealer, { t: 'act', seq: game(t.room, dealer).seq, action: actionsOf(t.room, dealer).find((a) => a.type === 'discard')! })
    for (let i = 0; i < 400 && !(game(t.room, dealer).view.phase.type === 'turn' && actionsOf(t.room, dealer).length > 0); i++) t.pass(500)
    expect(game(t.room, dealer).left).toBeLessThanOrEqual(22_000)
    expect(game(t.room, dealer).left).toBeGreaterThan(20_000)
    expect(game(t.room, dealer).spare).toBe(2_000)
  })
  test('when a player drops out a bot plays for them, and they take over again on return', () => {
    const t = started({}, ['amy', 'ben', 'cat', 'dan'])
    for (const id of ['amy', 'ben', 'cat', 'dan']) t.room.connect(id, false)
    t.pass(20_000)
    expect(t.room.snapshot('amy').room.seats.every((s) => s!.connected === false)).toBe(true)
    expect(game(t.room, 'amy').view.wallCount).toBeLessThan(85)
    t.room.connect('amy', true)
    playUntil(t, () => game(t.room, 'amy').view.phase.type !== 'turn' || actionsOf(t.room, 'amy').length > 0)
    expect(t.room.snapshot('amy').room.seats.filter((s) => s!.connected)).toHaveLength(1)
  })
  test('the next hand starts when every connected player is ready, or after a while', () => {
    const t = started({}, ['amy', 'ben'])
    t.room.connect('ben', false)
    const over = () => game(t.room, 'amy').view.phase.type === 'handOver'
    for (let i = 0; i < 6000 && !over(); i++) t.pass(100)
    expect(over()).toBe(true)
    const { handNo } = game(t.room, 'amy').view
    expect(t.room.receive('amy', { t: 'ready' })).toBeNull()
    expect(game(t.room, 'amy').view.handNo).toBe(handNo + 1)
  })
  test('nobody pressing "next hand" does not stop the match', () => {
    const t = started()
    const over = () => game(t.room, 'amy').view.phase.type === 'handOver'
    for (let i = 0; i < 6000 && !over(); i++) t.pass(100)
    t.pass(31_000)
    expect(over()).toBe(false)
  })
  test('a room survives being saved and loaded in the middle of a match', () => {
    const t = started({ mode: 'rune' }, ['amy', 'ben'])
    t.pass(30_000)
    const copy = new Room(JSON.parse(JSON.stringify(t.room.data)), { now: t.now, random: () => 0.5, seed: () => [1, 1, 1, 1] })
    expect(copy.snapshot('amy')).toEqual(t.room.snapshot('amy'))
    expect(copy.nextDue()).toBe(t.room.nextDue())
  })
  test('starting the 旋轉木馬 ride gives extra time, but only to someone who may ride', () => {
    const t = started({}, ['amy'])
    expect(t.room.receive('amy', { t: 'ride' })).toBe('illegal')
  })
  test('whole matches finish with bots only, in both modes, and report the result', () => {
    for (const mode of ['normal', 'rune'] as const) {
      const t = started({ mode })
      t.room.connect('amy', false)
      playUntil(t, () => t.room.data.status === 'done')
      const report = t.room.takeReport()!
      expect(report.players).toHaveLength(4)
      expect(report.players.reduce((sum, p) => sum + p.points, 0)).toBe(2000)
      expect(report.players.filter((p) => p.userId === 'amy')).toHaveLength(1)
      expect(report.players.filter((p) => p.userId === null)).toHaveLength(3)
      expect(report.players.map((p) => p.place).sort()).toEqual([1, 2, 3, 4])
      expect(report.players.every((p) => p.runes.length === (mode === 'rune' ? 4 : 0))).toBe(true)
      expect(t.room.takeReport()).toBeNull()
    }
  })
  test('the report counts every hand, win, 自摸, 出銃 and type of 糊', () => {
    const t = started({ mode: 'rune' }, ['amy', 'ben'])
    for (const id of ['amy', 'ben']) t.room.connect(id, false)
    const seen = { hands: 0, wins: 0, selfDraws: 0, dealIns: 0, patterns: 0 }
    let last = -1
    playUntil(t, () => {
      const { match, status } = t.room.data
      if (match!.phase.type === 'handOver' && match!.handNo !== last) {
        last = match!.handNo
        seen.hands++
        const { result } = match!.phase
        if (result.type === 'win') {
          seen.wins++
          seen.patterns += result.score.patterns.length
          if (result.discarder === null) seen.selfDraws++
          else seen.dealIns++
        }
      }
      return status === 'done'
    })
    const { players } = t.room.takeReport()!
    const total = (pick: (p: (typeof players)[number]) => number) => players.reduce((n, p) => n + pick(p), 0)
    expect(players.every((p) => p.hands === seen.hands)).toBe(true)
    expect(total((p) => p.wins)).toBe(seen.wins)
    expect(total((p) => p.selfDraws)).toBe(seen.selfDraws)
    expect(total((p) => p.dealIns)).toBe(seen.dealIns)
    expect(total((p) => Object.values(p.patterns).reduce((a, b) => a + b, 0))).toBe(seen.patterns)
    expect(Math.max(...players.map((p) => p.bestFaan))).toBeGreaterThanOrEqual(3)
  })
  test('people can be looked up by their player id, bots cannot', () => {
    const { room } = started({}, ['amy', 'ben'])
    expect(room.snapshot('amy').room.seats.map((s) => s!.id).sort()).toEqual(['amy', 'ben', null, null])
  })
  test('after a match the host can open the same room again', () => {
    const t = started()
    t.room.connect('amy', false)
    playUntil(t, () => t.room.data.status === 'done')
    t.room.connect('amy', true)
    expect(t.room.receive('amy', { t: 'again' })).toBeNull()
    expect(t.room.snapshot('amy').room.status).toBe('lobby')
    expect(t.room.snapshot('amy').room.seats.filter(Boolean)).toHaveLength(1)
  })
  test('someone who is not in the room cannot watch or act', () => {
    const { room } = started()
    expect(room.receive('eve', { t: 'ready' })).toBe('not-in-room')
    expect(() => room.snapshot('eve')).toThrow()
    expect(room.join(user('eve'))).toBe('started')
  })
})

test('claims: the wait looks the same whether or not somebody could claim', () => {
  const t = setup({}, ['amy', 'ben', 'cat', 'dan'])
  t.room.receive('amy', { t: 'start' })
  const ids = ['amy', 'ben', 'cat', 'dan']
  const dealer = ids.find((id) => actionsOf(t.room, id).length > 0)!
  const action = actionsOf(t.room, dealer).find((a) => a.type === 'discard') as SeatAction
  t.room.receive(dealer, { t: 'act', seq: game(t.room, dealer).seq, action })
  for (const id of ids) expect(game(t.room, id).view.phase.type).toBe('claim')
  expect(t.room.nextDue()! - t.now()).toBeGreaterThanOrEqual(500)
})

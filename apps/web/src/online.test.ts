import { describe, expect, test } from 'vitest'
import { createMatch, viewFor } from '@rmk/engine'
import type { ServerMessage } from '@rmk/protocol'
import { follow, readRoomCode, retryDelay } from './online.ts'

const match = createMatch({ seed: [1, 2, 3, 4], length: 'east', minFaan: 3, style: 'full', holdClaims: true })
const state = (seq: number, over: { you?: number; left?: number | null; ready?: boolean } = {}): Extract<ServerMessage, { t: 'state' }> => {
  const { you = 2, left = 9000, ready = false } = over
  return {
    t: 'state',
    room: { code: 'ABC234', kind: 'friends', settings: {} as never, status: 'playing', host: 0, you, ranked: null, seats: ['Amy', 'Ben', 'Cat', 'Dan'].map((name, i) => ({ id: i === 3 ? null : name, name, icon: 'A1', bot: i === 3, connected: i !== 1, ready: i === you && ready })) },
    game: { seq, view: viewFor(match, you as 2), spare: 5000, events: [{ type: 'discard', seat: 0, tile: 5 }], left },
  }
}

describe('following a table online', () => {
  test('everything is turned so that I sit at the bottom', () => {
    const now = follow(null, state(4), 1000)
    expect(now.names).toEqual(['Cat', 'Dan', 'Amy', 'Ben 💤'])
    expect(now.game!.view.me).toBe(0)
    expect(now.game!.view.dealer).toBe(2)
    expect(now.game!.step).toEqual({ id: 4, events: [{ type: 'discard', seat: 2, tile: 5 }] })
    expect(now.game!.deadline).toBe(10_000)
  })
  test('an update about people, with no new move, does not disturb what I am doing', () => {
    const before = follow(null, state(4), 1000)
    const after = follow(before, state(4, { left: 8500, ready: true }), 1500)
    expect(after.game!.view).toBe(before.game!.view)
    expect(after.game!.step).toBe(before.game!.step)
    expect(after.game!.deadline).toBe(10_000)
    expect(after.game!.waiting).toBe(true)
  })
  test('more time from the server, such as for a ride, moves the deadline', () => {
    const before = follow(null, state(4), 1000)
    expect(follow(before, state(4, { left: 33_000 }), 1500).game!.deadline).toBe(34_500)
  })
  test('back in the lobby there is no game', () => {
    expect(follow(follow(null, state(4), 1000), { ...state(5), game: null }, 2000).game).toBeNull()
  })
})

test('room codes are read from links and typing, and nothing else is accepted', () => {
  expect(readRoomCode('#room=ABC234')).toBe('ABC234')
  expect(readRoomCode(' abc 234 ')).toBe('ABC234')
  for (const bad of ['', '#room=', 'ABC23', 'ABC2345', 'ABC10O', '#room=../../x']) expect(readRoomCode(bad)).toBeNull()
})
test('reconnecting waits longer each time, up to 15 seconds', () => {
  expect([0, 1, 2, 3, 9].map(retryDelay)).toEqual([500, 1000, 2000, 4000, 15_000])
})

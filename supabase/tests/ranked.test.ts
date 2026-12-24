import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { SUPABASE } from './fake.ts'

const folder = new URL('../migrations/', import.meta.url)
const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
const [AMY, BEN, CAT, DAN] = [1, 2, 3, 4].map(id)
let db: PGlite
const as = async (who: string | null | 'server', sql: string, params: unknown[] = []) => {
  await db.exec(`reset role; select set_config('request.sub', '${who === 'server' ? '' : who ?? ''}', false); set role ${who === 'server' ? 'service_role' : who ? 'authenticated' : 'anon'}`)
  try { return (await db.query<any>(sql, params)).rows } finally { await db.exec('reset role') }
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE)
  for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(new URL(file, folder), 'utf8'))
  await db.exec([AMY, BEN, CAT, DAN].map((u, i) => `insert into auth.users values ('${u}') on conflict do nothing; insert into public.profiles (id, name, icon) values ('${u}', 'Player${i}', 'A1');`).join('\n'))
})
beforeEach(async () => { await db.exec('delete from public.matches; delete from public.ranks') })

const after = async (points: number, shield: number, change: number) => {
  const [r] = (await db.query<any>('select * from private.after_ranked($1, $2, $3)', [points, shield, change])).rows
  return [r.new_points, r.new_shield]
}

describe('moving up and down', () => {
  test('100 LP is a new division, and the extra carries over', async () => expect(await after(80, 0, 30)).toEqual([110, 0]))
  test('a loss stops at 0 LP before it costs a division', async () => expect(await after(210, 0, -25)).toEqual([200, 0]))
  test('losing at 0 LP drops a division to 75 LP', async () => expect(await after(200, 0, -10)).toEqual([175, 0]))
  test('鐵 IV at 0 LP is the floor', async () => expect(await after(0, 0, -25)).toEqual([0, 0]))
  test('a new tier is safe for 3 matches', async () => {
    let [points, shield] = await after(390, 0, 12)
    expect([points, shield]).toEqual([402, 3])
    ;[points, shield] = await after(points, shield, -25) // 0 LP
    expect([points, shield]).toEqual([400, 2])
    ;[points, shield] = await after(points, shield, -25)
    ;[points, shield] = await after(points, shield, -25)
    expect([points, shield]).toEqual([400, 0])
    expect(await after(points, shield, -25)).toEqual([375, 0])
  })
  test('a new division in the same tier has no protection', async () => expect(await after(190, 0, 30)).toEqual([220, 0]))
  test('大師 has LP without divisions, and can fall back to 鑽石 I', async () => {
    expect(await after(2790, 0, 30)).toEqual([2820, 3])
    expect(await after(2990, 0, 30)).toEqual([3020, 0])
    expect(await after(3300, 0, -25)).toEqual([3275, 0])
    expect(await after(2800, 0, -25)).toEqual([2775, 0])
  })
})

const tally = { runes: [], hands: 6, wins: 1, selfDraws: 0, dealIns: 1, bestFaan: 4, patterns: {} }
/** Players in finishing order. */
const report = (order: string[], more: object = {}, absent: string[] = []) => JSON.stringify({
  code: 'ABC234', kind: 'ranked', mode: 'rune', length: 'east', startedAt: 1766500000000, endedAt: 1766500900000, ...more,
  players: order.map((userId, i) => ({ seat: i, userId, points: 700 - i * 100, place: i + 1, absent: absent.includes(userId), ...tally })),
})
const record = async (text: string) => (await as('server', 'select record_match($1::jsonb) as r', [text]))[0].r
const points = async (mode = 'rune') => Object.fromEntries((await db.query<any>('select user_id, points from public.ranks where mode = $1', [mode])).rows.map((r) => [r.user_id, r.points]))

describe('ranked matches', () => {
  test('equal players get +30, +12, and nobody goes below the floor', async () => {
    expect(await record(report([AMY, BEN, CAT, DAN]))).toEqual([
      { seat: 0, before: 0, after: 30 }, { seat: 1, before: 0, after: 12 }, { seat: 2, before: 0, after: 0 }, { seat: 3, before: 0, after: 0 },
    ])
    expect(await points()).toEqual({ [AMY]: 30, [BEN]: 12, [CAT]: 0, [DAN]: 0 })
  })
  test('third and last lose 10 and 25', async () => {
    await db.exec(`insert into public.ranks (user_id, mode, points) select id, 'rune', 250 from public.profiles`)
    await record(report([AMY, BEN, CAT, DAN]))
    expect(await points()).toEqual({ [AMY]: 280, [BEN]: 262, [CAT]: 240, [DAN]: 225 })
  })
  test('beating stronger players is worth up to 8 more, and losing to them costs up to 8 less', async () => {
    await db.exec(`insert into public.ranks (user_id, mode, points, mmr) select id, 'rune', 250, case when id = '${AMY}' then 800 else 1400 end from public.profiles`)
    await record(report([AMY, BEN, CAT, DAN]))
    expect((await points())[AMY]).toBe(288)
    await record(report([BEN, CAT, DAN, AMY], { code: 'ABC235' }))
    expect((await points())[AMY]).toBe(271)
  })
  test('the same match never counts twice', async () => {
    await record(report([AMY, BEN, CAT, DAN]))
    expect(await record(report([AMY, BEN, CAT, DAN]))).toBeNull()
    expect((await points())[AMY]).toBe(30)
  })
  test('someone still absent at the end takes last-place LP, whatever the bot managed', async () => {
    await db.exec(`insert into public.ranks (user_id, mode, points) select id, 'rune', 250 from public.profiles`)
    await record(report([AMY, BEN, CAT, DAN], {}, [AMY]))
    expect(await points()).toEqual({ [AMY]: 225, [BEN]: 262, [CAT]: 240, [DAN]: 225 })
  })
  test('the two ladders are separate, and other rooms do not touch them', async () => {
    await record(report([AMY, BEN, CAT, DAN], { mode: 'normal' }))
    await record(report([AMY, BEN, CAT, DAN], { code: 'ABC236', kind: 'normal' }))
    await record(report([AMY, BEN, CAT, DAN], { code: 'ABC237', kind: 'friends' }))
    expect(await points('rune')).toEqual({})
    expect((await points('normal'))[AMY]).toBe(30)
  })
  test('the hidden rating rises for winners and falls for losers', async () => {
    await record(report([AMY, BEN, CAT, DAN]))
    const mmr = (await db.query<any>('select mmr from public.ranks order by user_id')).rows.map((r) => r.mmr)
    expect(mmr[0]).toBeGreaterThan(1000)
    expect(mmr[3]).toBeLessThan(1000)
    expect(mmr[0] - 1000).toBe(1000 - mmr[3])
  })
})

describe('who sees what', () => {
  beforeEach(async () => { await record(report([AMY, BEN, CAT, DAN])) })
  test('the leaderboard lists members by LP, best first', async () => {
    const rows = await as(BEN, `select * from leaderboard('rune')`)
    expect(rows.map((r) => [r.name, r.points, r.matches])).toEqual([['Player0', 30, 1], ['Player1', 12, 1], ['Player2', 0, 1], ['Player3', 0, 1]])
    expect(await as(BEN, `select * from leaderboard('normal')`)).toEqual([])
  })
  test('ranks are on the player card, with the LP change in recent matches', async () => {
    const { card } = (await as(BEN, 'select player_card($1) as card', [AMY]))[0]
    expect(card.ranks).toEqual({ rune: { points: 30, best: 30, matches: 1 } })
    expect(card.recent[0]).toMatchObject({ kind: 'ranked', lp: 30 })
  })
  test('nobody can read the hidden rating, or change a rank', async () => {
    await expect(as(AMY, 'select mmr from ranks')).rejects.toThrow()
    await expect(as(AMY, `update ranks set points = 9999 where user_id = '${AMY}'`)).rejects.toThrow()
    await expect(as(AMY, `insert into ranks (user_id, mode) values ('${AMY}', 'normal')`)).rejects.toThrow()
    await expect(as(AMY, 'select record_match($1::jsonb)', [report([AMY, BEN, CAT, DAN], { code: 'ABC238' })])).rejects.toThrow()
  })
  test('strangers see no leaderboard', async () => {
    await expect(as(null, `select * from leaderboard('rune')`)).rejects.toThrow()
    expect(await as(id(9), `select * from leaderboard('rune')`)).toEqual([])
  })
})

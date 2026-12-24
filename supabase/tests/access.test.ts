import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, test } from 'vitest'

const folder = new URL('../migrations/', import.meta.url)
const AMY = '00000000-0000-0000-0000-00000000000a', BEN = '00000000-0000-0000-0000-00000000000b', EVE = '00000000-0000-0000-0000-00000000000e'

/** The parts of a Supabase project that the migration relies on. */
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage, public to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated, service_role;
  alter default privileges revoke execute on functions from public;
  insert into auth.users values ('${AMY}'), ('${BEN}'), ('${EVE}');`

let db: PGlite
type Row = Record<string, unknown>
/** Runs SQL the way the website does: as a signed-in player, as a visitor, or as the game server. */
async function as(who: string | null | 'server', sql: string, params: unknown[] = []): Promise<Row[]> {
  await db.exec(`reset role; select set_config('request.sub', '${who === 'server' ? '' : who ?? ''}', false); set role ${who === 'server' ? 'service_role' : who ? 'authenticated' : 'anon'}`)
  try { return (await db.query<Row>(sql, params)).rows } finally { await db.exec('reset role') }
}
const refused = (work: Promise<unknown>) => expect(work).rejects.toThrow()
const firstCode = async () => (await db.query<{ code: string }>('select private.first_invite() as code')).rows[0].code
const join = (who: string, code: string, name: string) => as(who, 'select redeem_invite($1, $2, $3) as r', [code, name, 'A1'])
const invite = async () => (await as(AMY, 'select create_invite() as code'))[0].code as string

beforeEach(async () => {
  db = new PGlite()
  await db.exec(SUPABASE)
  for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(new URL(file, folder), 'utf8'))
  await join(AMY, await firstCode(), '阿明')
})

describe('invites', () => {
  test('the first invite makes the owner, and works once', async () => {
    expect(await as(AMY, 'select name, is_owner from profiles')).toEqual([{ name: '阿明', is_owner: true }])
    await refused(firstCode())
  })
  test('the owner invites a friend, who is not an owner', async () => {
    expect((await join(BEN, await invite(), 'Ben'))[0].r).toBe('ok')
    expect(await as(BEN, 'select is_owner from profiles where id = $1', [BEN])).toEqual([{ is_owner: false }])
  })
  test('a code works once, in any case and with or without dashes', async () => {
    const code = await invite()
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/)
    expect((await join(BEN, code.toLowerCase().replaceAll('-', ' '), 'Ben'))[0].r).toBe('ok')
    expect((await join(EVE, code, 'Eve'))[0].r).toBe('bad-code')
  })
  test('wrong codes and bad names are refused, and do not use the code up', async () => {
    const code = await invite()
    expect((await join(BEN, 'AAAA-AAAA-AAAA', 'Ben'))[0].r).toBe('bad-code')
    for (const name of ['', 'a', 'x'.repeat(13), '  b  ', 'a\nb', '<b>hi</b>']) expect((await join(BEN, code, name))[0].r).toBe('bad-name')
    expect((await join(BEN, code, 'Ben'))[0].r).toBe('ok')
  })
  test('only the owner can make or list codes, and codes are never stored readably', async () => {
    const code = await invite()
    await join(BEN, code, 'Ben')
    await refused(as(BEN, 'select create_invite()'))
    await refused(as(EVE, 'select create_invite()'))
    await refused(as(AMY, 'select * from invites'))
    expect(JSON.stringify((await db.query('select * from invites')).rows)).not.toContain(code.replaceAll('-', ''))
  })
  test('nobody can call the first-invite function from the website', async () => {
    for (const who of [null, BEN, AMY]) await refused(as(who, 'select private.first_invite()'))
  })
  test('unused codes run out after 30 days', async () => {
    const code = await invite()
    await db.exec(`update invites set created_at = now() - interval '31 days' where used_by is null`)
    expect((await join(BEN, code, 'Ben'))[0].r).toBe('bad-code')
  })
})

describe('who can see and change what', () => {
  beforeEach(async () => { await join(BEN, await invite(), 'Ben') })
  test('members see each other; visitors and people without an invite see nobody', async () => {
    expect(await as(BEN, 'select name from profiles order by name')).toHaveLength(2)
    expect(await as(EVE, 'select name from profiles')).toEqual([])
    await refused(as(null, 'select name from profiles'))
  })
  test('nobody can add a profile without an invite', async () => {
    await refused(as(EVE, `insert into profiles (id, name, icon) values ('${EVE}', 'Eve', 'A1')`))
  })
  test('players change their own name and icon, and nothing else', async () => {
    await as(BEN, `update profiles set name = 'Benny', icon = 'B1' where id = '${BEN}'`)
    await as(BEN, `update profiles set name = 'Hacked' where id = '${AMY}'`)
    expect(await as(BEN, 'select name from profiles order by name')).toEqual([{ name: 'Benny' }, { name: '阿明' }])
    await refused(as(BEN, `update profiles set is_owner = true where id = '${BEN}'`))
    await refused(as(BEN, `update profiles set name = '<b>' where id = '${BEN}'`))
    await refused(as(BEN, `delete from profiles where id = '${AMY}'`))
  })
  test('private media can be read by members, and changed by nobody on the website', async () => {
    await db.exec(`insert into storage.objects (bucket_id, name) values ('media', 'dot-logo.png'), ('other', 'x')`)
    expect(await as(BEN, 'select name from storage.objects')).toEqual([{ name: 'dot-logo.png' }])
    expect(await as(EVE, 'select name from storage.objects')).toEqual([])
    await refused(as(BEN, `insert into storage.objects (bucket_id, name) values ('media', 'mine.png')`))
  })
})

describe('match results', () => {
  const none = { hands: 7, wins: 0, selfDraws: 0, dealIns: 0, bestFaan: 0, patterns: {} }
  const report = (code = 'ABC234', amy: object = {}, more: object = {}) => JSON.stringify({
    code, kind: 'friends', mode: 'rune', length: 'east', startedAt: 1766500000000, endedAt: 1766500900000, ...more,
    players: [{ seat: 0, userId: AMY, points: 700, place: 1, runes: ['A1', 'B1'], hands: 7, wins: 3, selfDraws: 1, dealIns: 2, bestFaan: 7, patterns: { fullFlush: 1, concealed: 2, allPongs: 1 }, ...amy }, { seat: 1, userId: null, points: 500, place: 2, runes: [], ...none }, { seat: 2, userId: null, points: 450, place: 3, runes: [], ...none }, { seat: 3, userId: null, points: 350, place: 4, runes: [], ...none }],
  })
  const card = async (who: string | null, player: string) => (await as(who, 'select player_card($1) as card', [player]))[0].card as Record<string, any>
  test('only the game server can save them', async () => {
    for (const who of [null, AMY, BEN]) await refused(as(who, 'select record_match($1::jsonb)', [report()]))
    await as('server', 'select record_match($1::jsonb)', [report()])
    expect(await as(AMY, 'select place, points, runes from match_players where user_id = $1', [AMY])).toEqual([{ place: 1, points: 700, runes: ['A1', 'B1'] }])
    expect(await as(EVE, 'select * from matches')).toEqual([])
  })
  test('saving the same match twice keeps one copy', async () => {
    await as('server', 'select record_match($1::jsonb)', [report()])
    await as('server', 'select record_match($1::jsonb)', [report()])
    expect(await as(AMY, 'select code from matches')).toHaveLength(1)
    expect(await as(AMY, 'select seat from match_players')).toHaveLength(4)
  })
  test("a player's card adds up all their matches", async () => {
    await as('server', 'select record_match($1::jsonb)', [report()])
    await as('server', 'select record_match($1::jsonb)', [report('ABC235', { place: 3, points: 420, runes: ['A1', 'B2'], hands: 5, wins: 1, selfDraws: 0, dealIns: 1, bestFaan: 4, patterns: { allPongs: 1, B1: 1 } }, { mode: 'rune', endedAt: 1766600000000 })])
    await as('server', 'select record_match($1::jsonb)', [report('ABC236', { place: 1, points: 600, runes: [], hands: 4, wins: 2, selfDraws: 2, dealIns: 0, bestFaan: 3, patterns: { concealed: 1 } }, { mode: 'normal', endedAt: 1766700000000 })])
    expect(await card(AMY, AMY)).toMatchObject({
      name: '阿明', icon: 'A1', matches: 3, places: [2, 0, 1, 0], hands: 16, wins: 6, selfDraws: 3, dealIns: 3, bestFaan: 7,
      patterns: { fullFlush: 1, concealed: 3, allPongs: 2, B1: 1 }, runes: { A1: 2, B1: 1, B2: 1 },
    })
    const { recent } = await card(AMY, AMY)
    expect(recent.map((r: any) => [r.mode, r.place, r.points])).toEqual([['normal', 1, 600], ['rune', 3, 420], ['rune', 1, 700]])
  })
  test('an empty report is refused as empty and stores nothing', async () => {
    await expect(as('server', 'select record_match($1::jsonb)', ['{}'])).rejects.toMatchObject({ code: '23502' })
    expect((await as(AMY, 'select count(*)::int as n from matches'))[0].n).toBe(0)
  })
  test('a new player has an empty card, not an error', async () => {
    expect(await card(AMY, AMY)).toMatchObject({ matches: 0, places: [0, 0, 0, 0], hands: 0, wins: 0, bestFaan: 0, patterns: {}, runes: {}, recent: [] })
  })
  test('members can look each other up; nobody else can', async () => {
    await join(BEN, await invite(), 'Ben')
    expect((await card(BEN, AMY)).name).toBe('阿明')
    expect((await as(EVE, 'select player_card($1) as card', [AMY]))[0].card).toBeNull()
    await refused(as(null, 'select player_card($1)', [AMY]))
    expect((await as(AMY, 'select player_card($1) as card', [EVE]))[0].card).toBeNull()
  })
  test('deleting an account keeps the match but forgets the player', async () => {
    await as('server', 'select record_match($1::jsonb)', [report()])
    await db.exec(`delete from auth.users where id = '${AMY}'`)
    expect((await db.query('select user_id, points from match_players where seat = 0')).rows).toEqual([{ user_id: null, points: 700 }])
    expect((await db.query('select 1 from profiles')).rows).toHaveLength(0)
  })
})

test('every table is locked down', async () => {
  const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)
  expect(rows.map((r) => r.relname).sort()).toEqual(['invites', 'match_players', 'matches', 'profiles'])
  expect(rows.every((r) => r.relrowsecurity)).toBe(true)
})

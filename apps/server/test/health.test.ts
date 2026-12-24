import { describe, expect, test } from 'vitest'
import { canSave } from '../src/health.ts'

const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SECRET_KEY: 'sb_secret_test' }
const reply = (status: number, code = '') => async () => Response.json({ code }, { status })
/** What the database says to an empty report when the key is right. */
const empty = reply(400, '23502')

describe('can results be saved?', () => {
  test('yes when the only complaint is that the report is empty', async () => { expect(await canSave(env, empty)).toBe('ok') })
  test('says so when there is no key', async () => { expect(await canSave({ ...env, SUPABASE_SECRET_KEY: undefined }, empty)).toBe('no-key') })
  test('says so when the key is wrong', async () => { expect(await canSave(env, reply(401))).toBe('refused') })
  test('says so when the key may not save', async () => { expect(await canSave(env, reply(403, '42501'))).toBe('refused') })
  test('says so when the database cannot be reached', async () => { expect(await canSave(env, async () => { throw new Error('down') })).toBe('unreachable') })
  test('sends an empty report, and keeps the key out of the address', async () => {
    let asked = ''
    await canSave(env, async (url, init) => { asked = String(url); expect(init?.body).toBe('{"report":{}}'); return empty() })
    expect(asked).toContain('/rpc/record_match')
    expect(asked).not.toContain('sb_secret')
  })
})

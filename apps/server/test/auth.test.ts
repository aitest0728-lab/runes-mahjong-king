import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { beforeAll, describe, expect, test } from 'vitest'
import { identify } from '../src/auth.ts'

const env = { SUPABASE_URL: 'https://db.example', SUPABASE_PUBLISHABLE_KEY: 'pub' }
let sign: (over?: { sub?: string; iss?: string; aud?: string; exp?: string }) => Promise<string>
let keys: ReturnType<typeof createLocalJWKSet>
let forged: string
const profile = (rows: unknown[], ok = true) => (async () => ({ ok, json: async () => rows })) as unknown as typeof fetch

beforeAll(async () => {
  const mine = await generateKeyPair('ES256'), other = await generateKeyPair('ES256')
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(mine.publicKey)), kid: 'k', alg: 'ES256' }] })
  const make = (key: CryptoKey) => ({ sub = 'u1', iss = 'https://db.example/auth/v1', aud = 'authenticated', exp = '1h' } = {}) =>
    new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: 'k' }).setSubject(sub).setIssuer(iss).setAudience(aud).setExpirationTime(exp).sign(key)
  sign = make(mine.privateKey)
  forged = await make(other.privateKey)()
})

describe('identify', () => {
  test('a member is recognised', async () => {
    expect(await identify(await sign(), 'game.example', env, profile([{ name: '阿明', icon: 'B1' }]), keys)).toEqual({ id: 'u1', name: '阿明', icon: 'B1' })
  })
  test('someone signed in without an invite is turned away', async () => {
    expect(await identify(await sign(), 'game.example', env, profile([]), keys)).toBeNull()
  })
  test('forged, expired and foreign logins are turned away', async () => {
    const anyone = profile([{ name: 'x', icon: 'A1' }])
    for (const token of [forged, await sign({ exp: '-1h' }), await sign({ iss: 'https://evil.example' }), await sign({ aud: 'anon' }), 'junk', '']) {
      expect(await identify(token, 'game.example', env, anyone, keys)).toBeNull()
    }
  })
  test('test logins work on this computer only, and only when switched on', async () => {
    const on = { ...env, TEST_LOGIN: '1' }
    expect(await identify('test:amy', 'localhost', on, profile([]), keys)).toMatchObject({ id: 'test-amy' })
    expect(await identify('test:amy', 'runes-mahjong-king.aitest0728.workers.dev', on, profile([]), keys)).toBeNull()
    expect(await identify('test:amy', 'localhost', env, profile([]), keys)).toBeNull()
  })
})

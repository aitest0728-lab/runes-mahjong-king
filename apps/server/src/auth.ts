import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { JWTVerifyGetKey } from 'jose'
import type { User } from './room.ts'

export interface AuthEnv { SUPABASE_URL: string; SUPABASE_PUBLISHABLE_KEY: string; TEST_LOGIN?: string }

let keys: JWTVerifyGetKey | null = null

/**
 * Who is this? Checks the Supabase login, then that the person has a profile, which only
 * exists after redeeming an invite. The profile is read with the player's own login, so
 * the database rules decide, and the server needs no secret for it.
 */
export async function identify(token: string, host: string, env: AuthEnv, fetcher: typeof fetch = fetch, getKey?: JWTVerifyGetKey): Promise<User | null> {
  const test = testUser(token, host, env)
  if (test) return test
  let id: string
  try {
    keys ??= createRemoteJWKSet(new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`))
    const { payload } = await jwtVerify(token, getKey ?? keys, { issuer: `${env.SUPABASE_URL}/auth/v1`, audience: 'authenticated', algorithms: ['ES256', 'RS256'] })
    if (!payload.sub) return null
    id = payload.sub
  } catch { return null }
  const reply = await fetcher(`${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=name,icon`, {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
  })
  if (!reply.ok) return null
  const [profile] = await reply.json<{ name: string; icon: string }[]>()
  return profile ? { id, name: profile.name, icon: profile.icon } : null
}

/** `test:amy` works only with TEST_LOGIN set, and only on this computer. */
function testUser(token: string, host: string, env: AuthEnv): User | null {
  if (env.TEST_LOGIN !== '1' || !['localhost', '127.0.0.1'].includes(host)) return null
  const name = /^test:([a-z]{2,12})$/.exec(token)?.[1]
  return name ? { id: `test-${name}`, name, icon: 'A1' } : null
}

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import type { Session } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config.ts'
import { MediaLibrary } from './media.ts'
import type { Standing } from './Leaderboard.tsx'
import { EMPTY_CARD } from './stats.ts'
import type { PlayerCard } from './stats.ts'

const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { flowType: 'pkce' } })

export interface Profile { id: string; name: string; icon: string; isOwner: boolean }
export type AccountState = 'loading' | 'signed-out' | 'needs-invite' | 'member' | 'offline'
export interface Account {
  state: AccountState
  profile: Profile | null
  token: () => Promise<string | null>
  signIn: () => void
  signOut: () => void
  redeem: (code: string, name: string, icon: string) => Promise<'ok' | 'bad-code' | 'bad-name' | 'failed'>
  rename: (name: string, icon: string) => Promise<boolean>
  invite: () => Promise<string | null>
  /** Looks up any member's record. */
  card: (id: string) => Promise<PlayerCard | null>
  /** The leaderboard of one ladder, best first. */
  standings: (mode: 'normal' | 'rune') => Promise<Standing[] | null>
}

/** On this computer only, `?as=amy` plays as a test user, matching the server's test login. */
const testName = import.meta.env.DEV ? new URLSearchParams(location.search).get('as') : null

export function useAccount(): Account {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null>(testName ? { id: `test-${testName}`, name: testName, icon: 'A1', isOwner: testName === 'owner' } : null)
  const [state, setState] = useState<AccountState>(testName ? 'member' : 'loading')

  useEffect(() => {
    if (testName) return
    const { data } = db.auth.onAuthStateChange((_event, now) => setSession(now))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const load = useCallback(async () => {
    const { data, error } = await db.from('profiles').select('name, icon, is_owner').eq('id', userId!).maybeSingle()
    if (error) { setState('offline'); return }
    setProfile(data && { id: userId!, name: data.name, icon: data.icon, isOwner: data.is_owner })
    setState(data ? 'member' : 'needs-invite')
  }, [userId])
  useEffect(() => {
    if (testName || session === undefined) return
    if (userId) void load()
    else { setProfile(null); setState('signed-out') }
  }, [session === undefined, userId, load])

  const card = useCallback(async (id: string): Promise<PlayerCard | null> => {
    if (testName) return id.startsWith('test-') ? testCard(id) : null
    const { data } = await db.rpc('player_card', { player: id })
    return data
  }, [])
  const standings = useCallback(async (mode: 'normal' | 'rune'): Promise<Standing[] | null> => {
    if (testName) return mode === 'normal' ? [] : [3350, 3012, 2805, 2466, 2040, 1777, 1390, 845, 410, 60].map((points, i) => ({ id: i === 7 ? `test-${testName}` : `test-player${i}`, name: i === 7 ? testName : `Player ${i}`, icon: ['A1', 'B1', 'C7', 'D2'][i % 4], points, matches: 60 - i * 5 }))
    const { data } = await db.rpc('leaderboard', { ladder: mode })
    return data
  }, [])
  const token = useCallback(async () => (testName ? `test:${testName}` : (await db.auth.getSession()).data.session?.access_token ?? null), [])
  return {
    state, profile, token, card, standings,
    signIn: () => { void db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }) },
    signOut: () => { void db.auth.signOut() },
    redeem: async (code, name, icon) => {
      const { data, error } = await db.rpc('redeem_invite', { code, name, icon })
      if (error) return 'failed'
      if (data === 'ok') await load()
      return data
    },
    rename: async (name, icon) => {
      const { error } = await db.from('profiles').update({ name, icon }).eq('id', userId!)
      if (!error) await load()
      return !error
    },
    invite: async () => { const { data, error } = await db.rpc('create_invite'); return error ? null : data },
  }
}

/** Made-up numbers for test players, so the pages can be checked without a database. */
function testCard(id: string): PlayerCard {
  const n = id.length
  return {
    ...EMPTY_CARD, name: id.slice(5), matches: 24, places: [9, 6, 5, 4], hands: 163, wins: 41 + n, selfDraws: 15, dealIns: 19, bestFaan: 10,
    patterns: { concealed: 21, selfDraw: 15, allChows: 12, allPongs: 11, halfFlush: 9, dragon: 8, B6: 7, seatFlower: 6, fullFlush: 3, A7: 3, smallDragons: 1, thirteenOrphans: 1 },
    runes: { A7: 8, B6: 7, C7: 6, D6: 5, A2: 4, C4: 3 },
    ranks: { rune: { points: 845, best: 930, matches: 25 } },
    recent: [1, 3, 2, 1, 4].map((place, i) => ({ kind: i < 2 ? 'ranked' : 'normal', lp: i < 2 ? [30, -10][i] : null, mode: i % 3 === 2 ? 'normal' : 'rune', length: 'east', place, points: 700 - place * 80, endedAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString() })),
  }
}

/** The owner's song and clip files: private-media/clips/ while developing, or the clips folder in members-only storage. */
export async function findMedia(member: boolean): Promise<MediaLibrary> {
  if (import.meta.env.DEV) {
    const names: string[] = await fetch('/local-media/clips/').then((r) => (r.ok ? r.json() : [])).catch(() => [])
    return new MediaLibrary(names, async (path) => (await fetch(`/local-media/clips/${path}`)).blob())
  }
  const { data } = member ? await db.storage.from('media').list('clips', { limit: 200 }) : { data: null }
  return new MediaLibrary((data ?? []).map((f) => f.name), async (path) => {
    const { data: blob, error } = await db.storage.from('media').download(`clips/${path}`)
    if (!blob) throw error
    return blob
  })
}

/** The tile logo, from the owner's computer while developing, or from members-only storage. */
export async function findLogo(member: boolean): Promise<string | null> {
  if (import.meta.env.DEV) return await loads('/local-media/dot-logo.png') ? '/local-media/dot-logo.png' : null
  if (!member) return null
  const { data } = await db.storage.from('media').createSignedUrl('dot-logo.png', 24 * 3600)
  return data && await loads(data.signedUrl) ? data.signedUrl : null
}
const loads = (src: string) => new Promise<boolean>((resolve) => { const image = new Image(); image.onload = () => resolve(true); image.onerror = () => resolve(false); image.src = src })

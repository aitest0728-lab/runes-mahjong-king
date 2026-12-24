export type Saving = 'ok' | 'no-key' | 'refused' | 'unreachable'

/**
 * Whether the database lets this server save results. It sends an empty report, which a
 * working database rejects for being empty (23502), so nothing is stored.
 */
export async function canSave(env: { SUPABASE_URL: string; SUPABASE_SECRET_KEY?: string }, fetcher: typeof fetch = fetch): Promise<Saving> {
  if (!env.SUPABASE_SECRET_KEY) return 'no-key'
  try {
    const reply = await fetcher(`${env.SUPABASE_URL}/rest/v1/rpc/record_match`, {
      method: 'POST', headers: { apikey: env.SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' }, body: '{"report":{}}',
    })
    const { code, message } = await reply.json<{ code?: string; message?: string }>()
    if (code === '23502') return 'ok'
    console.error('Results cannot be saved:', reply.status, code, message)
    return 'refused'
  } catch { return 'unreachable' }
}

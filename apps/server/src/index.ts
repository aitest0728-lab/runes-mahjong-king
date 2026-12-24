import { identify } from './auth.ts'
import { canSave } from './health.ts'
import type { Saving } from './health.ts'
import { newCode } from './objects.ts'
import type { Env } from './objects.ts'
import { validSettings } from './protocol.ts'

export { QueueObject, RoomObject } from './objects.ts'

const CODE = /^[A-HJKMNP-Z2-9]{6}$/

// Remembered for a minute, so visitors cannot make the server ask the database over and over.
let saving: { at: number; answer: Saving } | null = null

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin') ?? ''
    const allowed = env.ALLOWED_ORIGINS.split(',').includes(origin)
    const headers = { 'Access-Control-Allow-Origin': allowed ? origin : 'null', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' }
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers })

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (url.pathname === '/health') {
      if (!saving || Date.now() - saving.at > 60_000) saving = { at: Date.now(), answer: await canSave(env) }
      return json({ ok: true, saving: saving.answer })
    }
    if (!allowed) return json({ error: 'origin' }, 403)

    if (url.pathname === '/rooms' && request.method === 'POST') {
      const user = await identify(request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '', url.hostname, env)
      if (!user) return json({ error: 'sign-in' }, 401)
      const settings: unknown = await request.json().catch(() => null)
      if (!validSettings(settings)) return json({ error: 'settings' }, 400)
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode()
        if (await env.ROOMS.getByName(code).open(code, 'friends', settings)) return json({ code })
      }
      return json({ error: 'busy' }, 503)
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      // Browsers cannot add headers to a WebSocket, so the login travels as a sub-protocol. It never appears in an address.
      const [name, token] = (request.headers.get('Sec-WebSocket-Protocol') ?? '').split(',').map((s) => s.trim())
      const user = name === 'rmk' && token ? await identify(decodeURIComponent(token), url.hostname, env) : null
      if (!user) return json({ error: 'sign-in' }, 401)
      // "set" replaces any x-user the visitor sent themselves.
      const known = new Headers(request.headers)
      known.set('x-user', encodeURIComponent(JSON.stringify(user)))
      const forward = new Request(request, { headers: known })
      const code = url.pathname.match(/^\/rooms\/(\w+)$/)?.[1]
      if (code && CODE.test(code)) return env.ROOMS.getByName(code).fetch(forward)
      const mode = url.searchParams.get('mode'), length = url.searchParams.get('length')
      if (url.pathname === '/queue' && url.searchParams.get('kind') === 'ranked' && ['normal', 'rune'].includes(mode!) && length === 'east') return env.QUEUES.getByName(`ranked-${mode}`).fetch(forward)
      if (url.pathname === '/queue' && !url.searchParams.has('kind') && ['normal', 'rune'].includes(mode!) && ['east', 'half'].includes(length!)) return env.QUEUES.getByName(`${mode}-${length}`).fetch(forward)
    }
    return json({ error: 'not-found' }, 404)
  },
} satisfies ExportedHandler<Env>

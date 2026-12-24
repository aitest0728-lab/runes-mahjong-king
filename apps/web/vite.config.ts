import { createReadStream, existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** Serves private-media/ on this computer only. It never becomes part of a build. */
const localMedia = (): Plugin => ({
  name: 'local-media',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/local-media', (req, res) => {
      const folder = fileURLToPath(new URL('../../private-media/clips/', import.meta.url))
      if (req.url?.startsWith('/clips/')) {
        const names = existsSync(folder) ? readdirSync(folder) : []
        const wanted = decodeURIComponent(req.url.slice(7))
        if (!wanted) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(names)); return }
        if (!names.includes(wanted)) { res.statusCode = 404; res.end(); return }
        createReadStream(folder + wanted).pipe(res)
        return
      }
      const name = ['dot-logo.png'].find((n) => req.url === `/${n}`)
      const file = fileURLToPath(new URL(`../../private-media/${name}`, import.meta.url))
      if (!name || !existsSync(file)) { res.statusCode = 404; res.end(); return }
      res.setHeader('Content-Type', 'image/png')
      createReadStream(file).pipe(res)
    })
  },
})

// Relative asset paths work whatever the GitHub Pages repo is called.
// The engine is found relative to this file, so the project folder can be moved anywhere.
export default defineConfig({
  base: './',
  plugins: [react(), localMedia()],
  resolve: { alias: { '@rmk/protocol': fileURLToPath(new URL('../server/src/protocol.ts', import.meta.url)), '@rmk/engine': fileURLToPath(new URL('../../packages/engine/src/index.ts', import.meta.url)) } },
})

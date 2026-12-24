import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@rmk/protocol': fileURLToPath(new URL('./apps/server/src/protocol.ts', import.meta.url)), '@rmk/engine': fileURLToPath(new URL('./packages/engine/src/index.ts', import.meta.url)) } },
  test: { include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'supabase/**/*.test.ts'] },
})

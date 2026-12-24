# Runes Mahjong King 符文麻雀王

HK-Style Mahjong Game with JFFT Style. An unofficial fan project. The full design is in [docs/SPEC.md](docs/SPEC.md), and the account setup for online play is in [docs/SETUP.md](docs/SETUP.md).

**Working now (stages 1 and 2):** Hong Kong rules, 27 runes, 5 synergies, bots and an offline practice table.

**To play on Windows:** double-click `start.cmd`. The folder can be moved anywhere, including to another computer.

For development, with Node.js 26:

```
npm install
npm run dev                 # play at http://localhost:5173
npm test                    # rule tests
npm run typecheck
npm run server              # live server at http://localhost:8787, for online play on this computer
node apps/server/scripts/play.ts 40 rune   # four players join it and check what each is sent
npm run simulate -- 10000   # bot matches, checks points and tiles after every hand
npm run simulate -- 5000 1 rune   # the same in Rune mode, with a balance table
npm run build               # website in apps/web/dist
```

- `packages/engine`: rules, scoring and bots, with no browser code
- `apps/web`: the website
- `apps/server`: the live server (Cloudflare Worker), with the room rules in `src/room.ts`
- `supabase/migrations`: database tables and who may do what, tested in `supabase/tests`
- `private-media/`: kept on the owner's computer only, never committed

Add `?seed=7` to the address to replay the same deal. While developing, `?runes=B3,C6` starts you with those runes, and `?as=amy` signs in as a test player on the local server.

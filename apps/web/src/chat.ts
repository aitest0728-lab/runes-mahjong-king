/** The preset lines: what is said, and an English version. The server only knows their numbers, so add new ones at the end. */
export const CHAT_LINES: readonly (readonly [zh: string, en: string])[] = [
  ['快啲啦，天光喇！', 'Hurry up, it is dawn!'], ['唔好！', 'No!'], ['多謝晒！', 'Thanks a lot!'], ['又係我出銃？', 'Me again?'], ['食得好細啫', 'Only a small win'],
  ['爆棚喇！', 'Maximum!'], ['你做緊咩色呀？', 'Which suit is it?'], ['冇花就係福', 'No flowers, no worries'], ['呢副牌點打呀？', 'How do I play this?'], ['連莊！連莊！', 'Deal again!'],
  ['上家你識做㗎啦', 'You know what I need'], ['呢隻你都敢打？', 'You dare discard that?'], ['我差一隻咋！', 'One tile away!'], ['摸極都唔嚟', 'It never comes'], ['今鋪我包尾', 'Last place again'],
  ['等我諗諗先', 'Let me think'], ['手風嚟喇！', 'My luck is in!'], ['睇開啲啦', 'Let it go'], ['再嚟一鋪！', 'One more!'], ['打得好！', 'Well played!'],
  // In the spirit of JFFT, built on the rune names from their show. These are not quotations.
  ['咁撚FIRM！', 'So FIRM!'], ['SIUUUUU！', 'SIUUUUU!'], ['我要挑你機！', 'I challenge you!'], ['遲了悔改呀你！', 'Too late for regrets!'], ['花姐救我！', '花姐, save me!'], ['個市停咗呀！', 'The market is closed!'],
  ['你係老虎嚟㗎！', 'You are the tiger!'], ['你走唔甩㗎喇！', 'You cannot escape!'], ['連敗節奏嚟喇', 'The losing streak is on'], ['為食到咁樣？', 'How greedy are you?'], ['上和你好冇？', 'Shall I chow with you?'], ['成個仙女座事故', 'A total Andromeda disaster'],
]
/** Where the JFFT-style lines begin. */
export const JFFT_FROM = 20

export interface Heard { /** Seen from my chair: 0 is me. */ seat: number; line: number; id: number }
/** Adds a line, replacing the last one from the same seat. */
export const hear = (before: readonly Heard[], { seat, line }: { seat: number; line: number }, me: number, id: number): Heard[] => {
  const turned = (seat - me + 4) % 4
  return [...before.filter((h) => h.seat !== turned), { seat: turned, line, id }]
}

const KEY = 'muted'
export function readMuted(text: string | null): string[] {
  try { const saved: unknown = JSON.parse(text ?? '[]'); return Array.isArray(saved) && saved.every((x) => typeof x === 'string') ? saved : [] } catch { return [] }
}
export const loadMuted = (): string[] => { try { return readMuted(localStorage.getItem(KEY)) } catch { return [] } }
export const saveMuted = (ids: readonly string[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* private browsing */ } }

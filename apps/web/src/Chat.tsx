import { useEffect, useRef, useState } from 'react'
import { CHAT_WAIT } from '@rmk/protocol'
import { CHAT_LINES, JFFT_FROM } from './chat.ts'
import { usePeople } from './names.ts'
import type { Settings } from './settings.ts'
import { speakLine } from './sounds.ts'
import { translate } from './text.ts'
import type { Lang } from './text.ts'

const SIDES = ['south', 'east', 'north', 'west'] as const
const SHOWN = 4_500

/** What people have just said, beside their seats. */
export function ChatBubbles({ lang, settings }: { lang: Lang; settings: Settings }) {
  const heard = usePeople()?.heard
  const [, refresh] = useState(0)
  // Lines from before the table opened stay quiet.
  const spoken = useRef(Date.now())
  useEffect(() => {
    const fresh = heard?.filter((h) => h.id > spoken.current) ?? []
    if (fresh.length === 0) return
    spoken.current = Math.max(...fresh.map((h) => h.id))
    if (settings.voice) speakLine(CHAT_LINES[fresh.at(-1)!.line][0], settings.effectVolume)
    const timer = window.setTimeout(() => refresh((n) => n + 1), SHOWN + 50)
    return () => window.clearTimeout(timer)
  }, [heard, settings.voice, settings.effectVolume])
  return heard?.filter((h) => Date.now() - h.id < SHOWN).map((h) => <p key={h.id} className={`bubble ${SIDES[h.seat]}`} role="status">{CHAT_LINES[h.line][lang === 'zh' ? 0 : 1]}</p>)
}

/** The list of lines to choose from. It is not scaled with the table, so it is easy to tap on a phone. */
export function ChatMenu({ lang, onSay, onClose }: { lang: Lang; onSay: (line: number) => void; onClose: () => void }) {
  const t = translate(lang)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  const group = (title: string, from: number, to: number) => (
    <><h3>{title}</h3><div>{CHAT_LINES.slice(from, to).map(([zh, en], i) => <button key={zh} onClick={() => onSay(from + i)}>{zh}{lang === 'en' && <small>{en}</small>}</button>)}</div></>
  )
  return (
    <div className="chat-back" onClick={(e) => { e.stopPropagation(); onClose() }}>
      <section className="chat-menu" role="dialog" aria-label={t('chat')} onClick={(e) => e.stopPropagation()}>
        {group(t('chatJfft'), JFFT_FROM, CHAT_LINES.length)}
        {group(t('chat'), 0, JFFT_FROM)}
      </section>
    </div>
  )
}

/** Opens the list. After a line, it rests for as long as the server makes everyone wait. */
export function ChatButton({ lang, onOpen, saidAt }: { lang: Lang; onOpen: () => void; saidAt: number }) {
  const t = translate(lang)
  const [resting, setResting] = useState(false)
  useEffect(() => {
    if (!saidAt) return
    setResting(true)
    const timer = window.setTimeout(() => setResting(false), CHAT_WAIT + 100)
    return () => window.clearTimeout(timer)
  }, [saidAt])
  return (
    <button className="chat-button" aria-label={t('chat')} disabled={resting} onClick={onOpen}>
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M5 5h22a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H15l-7 6v-6H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" /><path d="M10 14h.1M16 14h.1M22 14h.1" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
    </button>
  )
}

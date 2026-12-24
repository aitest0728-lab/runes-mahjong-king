import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { DEFAULT_SETTINGS } from '@rmk/protocol'
import type { Settings } from '@rmk/protocol'
import type { Account } from './account.ts'
import { PlayerIcon } from './icons.tsx'
import { LOBBY_ART } from './lobbyArt.tsx'
import type { LobbyTile } from './lobbyArt.tsx'
import { Leaderboard } from './Leaderboard.tsx'
import { createRoom, readRoomCode, useQueue } from './online.ts'
import { Choice, CopyText, EditProfile, Seconds } from './pages.tsx'
import { Portfolio } from './Portfolio.tsx'
import { RankLine } from './RankLogo.tsx'
import type { PlayerCard } from './stats.ts'
import { translate } from './text.ts'
import type { Lang, TextKey } from './text.ts'
import './lobby.css'

type Rules = Pick<Settings, 'mode' | 'length'>
interface Props {
  account: Account; lang: Lang; logo: ReactNode
  onRoom: (code: string) => void; onPractice: (rules: Rules) => void
  onBook: () => void; onRules: () => void; onSettings: () => void
}
type PopUp = 'ranked' | 'board' | 'player' | 'quick' | 'room' | 'join' | 'practice' | 'stats' | 'edit' | 'invite'
interface Function { id: LobbyTile; name: TextKey; open: PopUp | (() => void) }

/** The lobby is a mahjong table: every tile is a function, and tapping it opens a pop-out. */
export function Lobby({ account, lang, logo, onRoom, onPractice, onBook, onRules, onSettings }: Props) {
  const t = translate(lang)
  const [open, setOpen] = useState<PopUp | null>(null)
  /** Where the tapped tile is, so the pop-out grows out of it. */
  const [origin, setOrigin] = useState('50% 50%')
  const [player, setPlayer] = useState('')
  const [page, setPage] = useState(0)
  const pages = useRef<HTMLDivElement>(null)
  const profile = account.profile!

  // Ranked appears once the database has its ladders.
  const [ladders, setLadders] = useState(false)
  const { standings } = account
  useEffect(() => { void standings('rune').then((list) => setLadders(list !== null), () => {}) }, [standings])

  const play: Function[] = [
    { id: 'quick', name: 'quickMatch', open: 'quick' }, ...(ladders ? [{ id: 'ranked', name: 'ranked', open: 'ranked' } as const] : []), { id: 'room', name: 'makeRoom', open: 'room' },
    { id: 'join', name: 'joinRoom', open: 'join' }, { id: 'practice', name: 'practice', open: 'practice' },
  ]
  const more: Function[] = [
    { id: 'stats', name: 'myStats', open: 'stats' }, ...(ladders ? [{ id: 'board', name: 'leaderboard', open: 'board' } as const] : []), { id: 'book', name: 'runeBook', open: onBook },
    { id: 'faan', name: 'faanTable', open: onRules }, { id: 'settings', name: 'settings', open: onSettings },
    ...(profile.isOwner ? [{ id: 'invite', name: 'inviteFriend', open: 'invite' } as const] : []),
  ]
  const show = (what: Function['open'], from: Element) => {
    const { left, top, width, height } = from.getBoundingClientRect()
    setOrigin(`${left + width / 2 - innerWidth / 2}px ${top + height / 2 - innerHeight / 2}px`)
    if (typeof what === 'function') what()
    else setOpen(what)
  }
  const close = () => setOpen(null)
  const turnTo = (n: number) => { const el = pages.current; if (el) el.scrollTo({ left: n * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }

  const group = (name: TextKey, tiles: Function[]) => (
    <section className="lobby-page" aria-label={t(name)}>
      <div className={`tiles count-${tiles.length}`}>
        {tiles.map(({ id, name: label, open: what }, i) => (
          <button key={id} className="big-tile" data-tile={id} style={{ '--i': i } as CSSProperties} onClick={(e) => show(what, e.currentTarget)}>
            <svg viewBox="0 0 64 64" aria-hidden="true">{LOBBY_ART[id]}</svg><b>{t(label)}</b>
          </button>
        ))}
      </div>
    </section>
  )
  return (
    <main className="lobby-table">
      <header>
        {logo}
        <button className="me-chip" onClick={(e) => show('stats', e.currentTarget)} aria-label={`${profile.name} · ${t('myStats')}`}><PlayerIcon id={profile.icon} /><b>{profile.name}</b></button>
      </header>
      <div className="lobby-pages" ref={pages} onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {group('tabPlay', play)}
        {group('tabMore', more)}
      </div>
      <nav className="lobby-tabs">
        {(['tabPlay', 'tabMore'] as const).map((name, i) => <button key={name} aria-current={page === i ? 'page' : undefined} onClick={() => turnTo(i)}>{t(name)}</button>)}
      </nav>
      {open && (
        <PopOut origin={origin} label={t(open === 'edit' ? 'editProfile' : [...play, ...more].find((f) => f.open === open)?.name ?? 'myStats')} close={t('close')} onClose={close} wide={['stats', 'edit', 'board', 'player'].includes(open)}>
          {open === 'stats' ? <Portfolio id={profile.id} find={account.card} lang={lang} own onEdit={() => setOpen('edit')} onClose={close} />
            : open === 'board' ? <Leaderboard account={account} lang={lang} onPlayer={(id) => { setPlayer(id); setOpen('player') }} />
            : open === 'player' ? <Portfolio key={player} id={player} find={account.card} lang={lang} own={false} onEdit={close} onClose={() => setOpen('board')} />
            : open === 'edit' ? <EditProfile account={account} lang={lang} onClose={() => setOpen('stats')} />
              : open === 'join' ? <Join lang={lang} onRoom={onRoom} />
                : open === 'invite' ? <Invite account={account} lang={lang} />
                  : <Start kind={open} account={account} lang={lang} onRoom={onRoom} onPractice={onPractice} />}
        </PopOut>
      )}
    </main>
  )
}

function PopOut({ label, close, origin, wide, onClose, children }: { label: string; close: string; origin: string; wide: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    return () => before?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay pop-back" onClick={onClose}>
      <section ref={box} className={`pop-out ${wide ? 'wide' : ''}`} style={{ '--from': origin.split(' ').join(', ') } as CSSProperties} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <button className="x" aria-label={close} onClick={onClose}>×</button>
        {children}
      </section>
    </div>
  )
}

/** Choose the rules, then queue, open a room or practise. */
function Start({ kind, account, lang, onRoom, onPractice }: { kind: 'quick' | 'ranked' | 'room' | 'practice'; account: Account; lang: Lang; onRoom: (code: string) => void; onPractice: (rules: Rules) => void }) {
  const t = translate(lang)
  const [mode, setMode] = useState<Settings['mode']>('rune')
  const [length, setLength] = useState<Settings['length']>('east')
  const [queueing, setQueueing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(false)
  const rules = useMemo(() => (queueing ? { mode, length: kind === 'ranked' ? 'east' : length, ranked: kind === 'ranked' } : null), [queueing, mode, length, kind])
  const waiting = useQueue(rules, account.token, onRoom)
  const go = async () => {
    if (kind === 'practice') return onPractice({ mode, length })
    if (kind === 'quick' || kind === 'ranked') return setQueueing(true)
    setBusy(true)
    setProblem(false)
    const code = await createRoom({ ...DEFAULT_SETTINGS, mode, length }, account.token)
    setBusy(false)
    if (code) onRoom(code)
    else setProblem(true)
  }
  if (queueing) return (
    <div className="queue">
      <h2>{t('finding')}</h2>
      <p className="big">{waiting?.players ?? 1}<small>/4</small></p>
      <p className="tagline">{!waiting ? t('connecting') : waiting.until === null ? t('needFour') : <Seconds until={waiting.until} text={t('botsIn')} />}</p>
      <button className="start quiet-button" onClick={() => setQueueing(false)}>{t('cancel')}</button>
    </div>
  )
  return (
    <>
      <h2>{t(kind === 'ranked' ? 'ranked' : kind === 'quick' ? 'quickMatch' : kind === 'room' ? 'makeRoom' : 'practice')}</h2>
      <p className="tagline">{t(kind === 'ranked' ? 'rankedNote' : kind === 'quick' ? 'quickNote' : kind === 'room' ? 'roomNote' : 'practiceNote')}</p>
      <Choice label={t('gameType')} value={mode} onChange={setMode} options={[['rune', t('runeMode'), t('runeNote')], ['normal', t('classic'), t('classicNote')]]} />
      {kind === 'ranked' ? <MyRank account={account} mode={mode} lang={lang} /> : <Choice label={t('gameLength')} value={length} onChange={setLength} options={[['east', t('east'), t('eastNote')], ['half', t('half'), t('halfNote')]]} />}
      {problem && <p className="problem" role="alert">{t('offline')}</p>}
      <button className="start" disabled={busy} onClick={() => void go()}>{t(kind === 'quick' || kind === 'ranked' ? 'findPlayers' : kind === 'room' ? 'openRoom' : 'start')}</button>
    </>
  )
}

/** Where I stand on the chosen ladder. */
function MyRank({ account, mode, lang }: { account: Account; mode: Settings['mode']; lang: Lang }) {
  const t = translate(lang)
  const [card, setCard] = useState<PlayerCard | null>(null)
  const { profile, card: find } = account
  useEffect(() => { void find(profile!.id).then(setCard) }, [find, profile])
  return <div className="my-rank"><RankLine points={card?.ranks?.[mode]?.points ?? null} lang={lang} unranked={t(card ? 'unranked' : 'connecting')} size={64} /></div>
}

function Join({ lang, onRoom }: { lang: Lang; onRoom: (code: string) => void }) {
  const t = translate(lang)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState(false)
  return (
    <form onSubmit={(e) => { e.preventDefault(); const code = readRoomCode(typed); if (code) onRoom(code); else setProblem(true) }}>
      <h2>{t('joinRoom')}</h2>
      <p className="tagline">{t('joinNote')}</p>
      <label className="field code-field"><span>{t('roomCode')}</span><input value={typed} maxLength={9} autoComplete="off" autoCapitalize="characters" onChange={(e) => { setTyped(e.target.value); setProblem(false) }} /></label>
      {problem && <p className="problem" role="alert">{t('badRoom')}</p>}
      <button className="start" disabled={!typed.trim()}>{t('enter')}</button>
    </form>
  )
}

function Invite({ account, lang }: { account: Account; lang: Lang }) {
  const t = translate(lang)
  const [code, setCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(false)
  const make = async () => {
    setBusy(true)
    const made = await account.invite()
    setBusy(false)
    setProblem(!made)
    if (made) setCode(made)
  }
  return (
    <>
      <h2>{t('inviteFriend')}</h2>
      <p className="tagline">{t(code ? 'inviteReady' : 'inviteNote')}</p>
      {code && <CopyText text={code} lang={lang} />}
      {problem && <p className="problem" role="alert">{t('offline')}</p>}
      <button className={`start ${code ? 'quiet-button' : ''}`} disabled={busy} onClick={() => void make()}>{t(code ? 'anotherInvite' : 'makeInvite')}</button>
    </>
  )
}

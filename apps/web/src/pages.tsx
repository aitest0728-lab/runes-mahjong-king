import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DEFAULT_SETTINGS } from '@rmk/protocol'
import type { Settings } from '@rmk/protocol'
import type { Account } from './account.ts'
import { ICONS, PlayerIcon } from './icons.tsx'
import { PeopleContext } from './names.ts'
import { createRoom, readRoomCode, useQueue, useRoom } from './online.ts'
import { Portfolio } from './Portfolio.tsx'
import { Table } from './Table.tsx'
import { translate } from './text.ts'
import type { Lang, TextKey } from './text.ts'

type TableProps = Omit<Parameters<typeof Table>[0], 'game' | 'onAgain' | 'onHome'>

/** Two or more choices shown side by side. */
export function Choice<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: [value: T, name: string, note?: string][]; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <div className="lengths" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map(([v, name, note]) => <button key={v} role="radio" aria-checked={value === v} disabled={disabled} onClick={() => onChange(v)}><b>{name}</b>{note && <small>{note}</small>}</button>)}
    </div>
  )
}

export function SignInPage({ account, lang, children }: { account: Account; lang: Lang; children?: ReactNode }) {
  const t = translate(lang)
  return (
    <>
      <p className="tagline">{t('privateGame')}</p>
      {account.state === 'offline' ? <p className="problem">{t('offline')}</p> : <button className="google" onClick={account.signIn}><GoogleMark />{t('signIn')}</button>}
      {children}
    </>
  )
}

function ProfileFields({ name, icon, lang, onName, onIcon }: { name: string; icon: string; lang: Lang; onName: (v: string) => void; onIcon: (v: string) => void }) {
  const t = translate(lang)
  return (
    <>
      <label className="field"><span>{t('nickname')}</span><input value={name} maxLength={12} autoComplete="off" onChange={(e) => onName(e.target.value)} /></label>
      <div className="icon-grid" role="radiogroup" aria-label={t('chooseIcon')}>{ICONS.map((id, i) => <button key={id} type="button" role="radio" aria-checked={icon === id} aria-label={`${t('chooseIcon')} ${i + 1}`} onClick={() => onIcon(id)}><PlayerIcon id={id} /></button>)}</div>
    </>
  )
}

export function InvitePage({ account, lang }: { account: Account; lang: Lang }) {
  const t = translate(lang)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [icon, setIcon] = useState(ICONS[0])
  const [problem, setProblem] = useState<TextKey | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const result = await account.redeem(code, name.trim(), icon)
    setBusy(false)
    setProblem(result === 'ok' ? null : result === 'bad-code' ? 'badCode' : result === 'bad-name' ? 'badName' : 'offline')
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <h2>{t('inviteTitle')}</h2>
      <label className="field"><span>{t('inviteCode')}</span><input value={code} maxLength={20} placeholder="XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} /></label>
      <ProfileFields name={name} icon={icon} lang={lang} onName={setName} onIcon={setIcon} />
      {problem && <p className="problem" role="alert">{t(problem)}</p>}
      <button className="start" disabled={busy || !code.trim() || name.trim().length < 2}>{t('join')}</button>
      <div className="home-links"><button type="button" onClick={account.signOut}>{t('signOut')}</button></div>
    </form>
  )
}

export function Lobby({ account, lang, onRoom, onPractice }: { account: Account; lang: Lang; onRoom: (code: string) => void; onPractice: (rules: Pick<Settings, 'mode' | 'length'>) => void }) {
  const t = translate(lang)
  const [mode, setMode] = useState<Settings['mode']>('rune')
  const [length, setLength] = useState<Settings['length']>('east')
  const [queueing, setQueueing] = useState(false)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<TextKey | null>(null)
  const [invite, setInvite] = useState<string | null>(null)
  const [about, setAbout] = useState<'stats' | 'edit' | null>(null)
  const rules = useMemo(() => (queueing ? { mode, length } : null), [queueing, mode, length])
  const waiting = useQueue(rules, account.token, onRoom)
  const profile = account.profile!

  const make = async () => {
    const code = await createRoom({ ...DEFAULT_SETTINGS, mode, length }, account.token)
    if (code) onRoom(code)
    else setProblem('offline')
  }
  const go = () => { const code = readRoomCode(typed); if (code) onRoom(code); else setProblem('badRoom') }

  if (about === 'edit') return <EditProfile account={account} lang={lang} onClose={() => setAbout('stats')} />
  if (about === 'stats') return <Portfolio id={profile.id} find={account.card} lang={lang} own onEdit={() => setAbout('edit')} onClose={() => setAbout(null)} />
  if (queueing) return (
    <div className="queue">
      <h2>{t('finding')}</h2>
      <p className="big">{waiting?.players ?? 1}<small>/4</small></p>
      <p className="tagline">{waiting ? <Seconds until={waiting.until} text={t('botsIn')} /> : t('connecting')}</p>
      <button className="start quiet-button" onClick={() => setQueueing(false)}>{t('cancel')}</button>
    </div>
  )
  return (
    <>
      <button className="me-chip" onClick={() => setAbout('stats')} aria-label={t('myStats')}><PlayerIcon id={profile.icon} /><b>{profile.name}</b><small>{t('myStats')}</small></button>
      <Choice label={t('start')} value={mode} onChange={setMode} options={[['rune', t('runeMode'), t('runeNote')], ['normal', t('classic'), t('classicNote')]]} />
      <Choice label={t('start')} value={length} onChange={setLength} options={[['east', t('east'), t('eastNote')], ['half', t('half'), t('halfNote')]]} />
      <button className="start" onClick={() => setQueueing(true)}>{t('quickMatch')}</button>
      <div className="two">
        <button className="side-button" onClick={() => void make()}>{t('makeRoom')}</button>
        <button className="side-button" onClick={() => onPractice({ mode, length })}>{t('practice')}</button>
      </div>
      <form className="join" onSubmit={(e) => { e.preventDefault(); go() }}>
        <input value={typed} maxLength={9} placeholder={t('roomCode')} aria-label={t('roomCode')} autoComplete="off" autoCapitalize="characters" onChange={(e) => { setTyped(e.target.value); setProblem(null) }} />
        <button className="side-button">{t('enter')}</button>
      </form>
      {problem && <p className="problem" role="alert">{t(problem)}</p>}
      {profile.isOwner && (
        <div className="invite-box">{invite
          ? <><span>{t('inviteReady')}</span><CopyText text={invite} lang={lang} /></>
          : <button className="side-button" onClick={() => void account.invite().then((code) => (code ? setInvite(code) : setProblem('offline')))}>{t('makeInvite')}</button>}</div>
      )}
    </>
  )
}

function EditProfile({ account, lang, onClose }: { account: Account; lang: Lang; onClose: () => void }) {
  const t = translate(lang)
  const [name, setName] = useState(account.profile!.name)
  const [icon, setIcon] = useState(account.profile!.icon)
  const [problem, setProblem] = useState(false)
  return (
    <form onSubmit={(e) => { e.preventDefault(); void account.rename(name.trim(), icon).then((ok) => (ok ? onClose() : setProblem(true))) }}>
      <h2>{t('editProfile')}</h2>
      <ProfileFields name={name} icon={icon} lang={lang} onName={setName} onIcon={setIcon} />
      {problem && <p className="problem" role="alert">{t('badName')}</p>}
      <button className="start" disabled={name.trim().length < 2}>{t('save')}</button>
      <div className="home-links"><button type="button" onClick={onClose}>{t('back')}</button><button type="button" onClick={account.signOut}>{t('signOut')}</button></div>
    </form>
  )
}

/** A room: seats and settings before the match, then the table itself. */
export function RoomPage({ code, account, lang, onLeave, frame, table }: { code: string; account: Account; lang: Lang; onLeave: () => void; frame: (inside: ReactNode) => ReactNode; table: TableProps }) {
  const t = translate(lang)
  const { room, names, seats, game, link, send } = useRoom(code, account.token)
  const people = useMemo(() => ({ names, seats, find: account.card }), [names, seats, account.card])
  /** I have looked at the final result and gone back to the room. */
  const [backFrom, setBackFrom] = useState<number | null>(null)
  const leave = () => { send({ t: 'leave' }); onLeave() }

  if (link === 'full' || link === 'started' || link === 'not-in-room' || link === 'elsewhere') {
    const why: TextKey = link === 'full' ? 'roomFull' : link === 'started' ? 'roomStarted' : link === 'elsewhere' ? 'roomElsewhere' : 'roomGone'
    return frame(<><h2>{t(why)}</h2><button className="start" onClick={onLeave}>{t('home')}</button></>)
  }
  if (!room) return frame(<h2>{t('connecting')}</h2>)

  const host = room.host === room.you
  if (game && room.status !== 'lobby' && backFrom !== game.step.id) {
    return (
      <PeopleContext value={people}>
        <Table key={code} game={game} {...table} onAgain={() => (host ? send({ t: 'again' }) : setBackFrom(game.step.id))} onHome={leave} />
        {link === 'lost' && <div className="line-lost" role="status">{t('reconnecting')}</div>}
      </PeopleContext>
    )
  }
  const { settings } = room
  const set = (part: Partial<Settings>) => send({ t: 'settings', settings: { ...settings, ...part } })
  const fixed = !host || room.status !== 'lobby'
  return frame(
    <>
      <h2>{t(room.kind === 'normal' ? 'table' : 'friendsRoom')}</h2>
      {room.kind === 'friends' && <CopyText text={code} link={`${location.origin}${location.pathname}#room=${code}`} lang={lang} />}
      <ol className="seats">{room.seats.map((s, i) => (
        <li key={i} className={`${i === room.you ? 'me' : ''} ${s && !s.connected ? 'away' : ''}`}>{s ? <><PlayerIcon id={s.icon} /><b>{s.name}</b><small>{i === room.host ? t('host') : s.connected ? '' : t('away')}</small></> : <span>{t(settings.bots ? 'botSeat' : 'emptySeat')}</span>}</li>
      ))}</ol>
      {room.kind === 'friends' && room.status === 'lobby' && (
        <div className="room-settings">
          <Choice label={t('start')} disabled={fixed} value={settings.mode} onChange={(mode) => set({ mode })} options={[['rune', t('runeMode')], ['normal', t('classic')]]} />
          <Choice label={t('start')} disabled={fixed} value={settings.length} onChange={(length) => set({ length })} options={[['east', t('east')], ['half', t('half')]]} />
          <Choice label={t('minFaan')} disabled={fixed} value={settings.minFaan} onChange={(minFaan) => set({ minFaan })} options={[[1, t('min1')], [3, t('min3')], [5, t('min5')]]} />
          <Choice label={t('payment')} disabled={fixed} value={settings.style} onChange={(style) => set({ style })} options={[['full', t('fullPay')], ['half', t('halfPay')]]} />
          <Choice label={t('turnTime')} disabled={fixed} value={settings.turnSeconds} onChange={(turnSeconds) => set({ turnSeconds })} options={[[10, '10s'], [15, '15s'], [30, '30s'], [60, '60s']]} />
          <Choice label={t('bots')} disabled={fixed} value={settings.bots ? 'yes' : 'no'} onChange={(v) => set({ bots: v === 'yes' })} options={[['yes', t('withBots')], ['no', t('noBots')]]} />
        </div>
      )}
      {room.status === 'done' ? (host ? <button className="start" onClick={() => send({ t: 'again' })}>{t('again')}</button> : <p className="tagline">{t('waitHost')}</p>)
        : host ? <button className="start" disabled={!settings.bots && room.seats.some((s) => !s)} onClick={() => send({ t: 'start' })}>{t('start')}</button>
          : <p className="tagline">{t('waitHost')}</p>}
      <div className="home-links"><button onClick={leave}>{t('leave')}</button></div>
    </>,
  )
}

function CopyText({ text, link, lang }: { text: string; link?: string; lang: Lang }) {
  const t = translate(lang)
  const [done, setDone] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = () => { void navigator.clipboard.writeText(link ?? text).then(() => { setDone(true); timer.current = window.setTimeout(() => setDone(false), 1800) }) }
  return <div className="copy"><code>{text}</code><button className="side-button" onClick={copy}>{t(done ? 'copied' : link ? 'copyLink' : 'copy')}</button></div>
}

function Seconds({ until, text }: { until: number; text: string }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(timer) }, [])
  return <>{text.replace('{n}', String(Math.max(0, Math.ceil((until - now) / 1000))))}</>
}

const GoogleMark = () => (
  <svg viewBox="0 0 18 18" width="20" height="20" aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" /><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" /><path fill="#FBBC05" d="M3.97 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3.01-2.33Z" /><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
  </svg>
)

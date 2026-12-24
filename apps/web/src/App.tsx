import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { MatchConfig } from '@rmk/engine'
import { findLogo, findMedia, useAccount } from './account.ts'
import { MediaContext, useMedia } from './media.ts'
import { useMusicBox } from './music.ts'
import { readRoomCode } from './online.ts'
import { Lobby } from './Lobby.tsx'
import { InvitePage, RoomPage, SignInPage } from './pages.tsx'
import { FAAN_ROWS, PATTERNS, pick, translate } from './text.ts'
import type { Lang } from './text.ts'
import { RuneBook } from './Runes.tsx'
import { loadSettings, saveSettings } from './settings.ts'
import { SettingsPanel } from './SettingsPanel.tsx'
import { playSound, wakeSound } from './sounds.ts'
import { useLocalGame } from './localGame.ts'
import { Table } from './Table.tsx'
import { TileLookContext } from './Tile.tsx'

const saved = (key: string, fallback: string) => { try { return localStorage.getItem(key) ?? fallback } catch { return fallback } }
const save = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* private browsing */ } }

/** The logo needs a member's login online, so plain circles are shown until then. */
function useLogo(member: boolean): string | null {
  const [logo, setLogo] = useState<string | null>(null)
  useEffect(() => { void findLogo(member).then(setLogo) }, [member])
  return logo
}

/** The room in the address, such as #room=ABC234. It is remembered while signing in, which leaves the page. */
const roomInAddress = () => { const code = readRoomCode(location.hash); if (code) sessionStorage.setItem('room', code); return code ?? sessionStorage.getItem('room') }

function newSeed(): number[] {
  const fixed = new URLSearchParams(location.search).get('seed')
  return fixed ? [Number(fixed), 2, 3, 4] : [...crypto.getRandomValues(new Uint32Array(4))]
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => (saved('lang', 'zh') === 'en' ? 'en' : 'zh'))
  const [settings, setSettings] = useState(loadSettings)
  const [tuning, setTuning] = useState(false)
  const { numbers } = settings
  const account = useAccount()
  const [room, setRoom] = useState(roomInAddress)
  const [match, setMatch] = useState<{ id: number; config: MatchConfig } | null>(null)
  const [rules, setRules] = useState(false)
  const [book, setBook] = useState(false)
  const logo = useLogo(account.state === 'member')
  const noMedia = useMedia()
  const [media, setMedia] = useState(noMedia)
  useEffect(() => { void findMedia(account.state === 'member').then(setMedia) }, [account.state])
  useMusicBox(settings.musicVolume)
  // Phones pause sound when the game is left, so every tap makes sure it is on.
  useEffect(() => { window.addEventListener('pointerdown', wakeSound); return () => window.removeEventListener('pointerdown', wakeSound) }, [])
  const look = useMemo(() => ({ logo, numbers, lang }), [logo, numbers, lang])
  const t = translate(lang)

  useEffect(() => { save('lang', lang); document.documentElement.lang = lang === 'zh' ? 'zh-Hant-HK' : 'en'; document.title = t('title') }, [lang])
  useEffect(() => saveSettings(settings), [settings])
  useEffect(() => {
    const onHash = () => { const code = readRoomCode(location.hash); if (code) setRoom(code) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const enter = (code: string | null) => {
    if (code) { wakeSound(); sessionStorage.setItem('room', code) } else sessionStorage.removeItem('room')
    history.replaceState(null, '', location.pathname + location.search + (code ? `#room=${code}` : ''))
    setRoom(code)
  }
  const practise = ({ mode, length }: Pick<MatchConfig, 'length'> & { mode: 'normal' | 'rune' }) => {
    wakeSound()
    playSound('deal', settings.effectVolume)
    setMatch({ id: Date.now(), config: { seed: newSeed(), length, minFaan: 3, style: 'full', mode } })
  }
  const table = { settings, covered: tuning || book || rules, onSettings: () => setTuning(true), lang, onRules: () => setRules(true), onBook: () => setBook(true) }

  const logoMark = <h1 aria-label={t('title')}><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="72" height="72" /><span aria-hidden="true">Runes <br />Mahjong King</span></h1>
  const frame = (inside: ReactNode) => (
    <main className="home">
      <Street />
      <div className="home-card">
        {logoMark}
        {inside}
        <div className="home-links">
          <button onClick={() => setBook(true)}>{t('runeBook')}</button>
          <button onClick={() => setRules(true)}>{t('faanTable')}</button>
          <button onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'English' : '中文'}</button>
          <button onClick={() => setTuning(true)}>{t('settings')}</button>
        </div>
      </div>
    </main>
  )
  const page = () => {
    if (match) return <Practice key={match.id} config={match.config} {...table} onAgain={() => practise(match.config as Parameters<typeof practise>[0])} onHome={() => setMatch(null)} />
    if (account.state === 'loading') return frame(<p className="tagline">{t('connecting')}</p>)
    if (account.state === 'needs-invite') return frame(<InvitePage account={account} lang={lang} />)
    if (account.state !== 'member') return frame(
      <SignInPage account={account} lang={lang}>
        {import.meta.env.DEV && <button className="side-button" onClick={() => practise({ mode: 'rune', length: 'east' })}>{t('practice')} (dev)</button>}
      </SignInPage>,
    )
    if (room) return <RoomPage key={room} code={room} account={account} lang={lang} onLeave={() => enter(null)} frame={frame} table={table} />
    return <Lobby account={account} lang={lang} logo={logoMark} onRoom={enter} onPractice={practise} onBook={() => setBook(true)} onRules={() => setRules(true)} onSettings={() => setTuning(true)} />
  }

  return (
    <TileLookContext value={look}><MediaContext value={media}>
      {page()}
      {tuning && <SettingsPanel settings={settings} lang={lang} onChange={setSettings} onLang={setLang} onClose={() => setTuning(false)} />}
      {book && <RuneBook lang={lang} onClose={() => setBook(false)} />}
      {rules && (
        <div className="overlay" onClick={() => setRules(false)}>
          <section className="sheet rules" tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })} role="dialog" aria-modal="true" aria-label={t('faanTable')} onClick={(e) => e.stopPropagation()}>
            <h2>{t('faanTable')}</h2>
            <dl>{FAAN_ROWS.map(({ faan, ids }) => <div key={faan}><dt>{faan}<small>番</small></dt><dd>{ids.map((id) => <span key={id}>{pick(PATTERNS[id], lang)}</span>)}</dd></div>)}</dl>
            <p className="extra-note">{t('extraNote')}</p>
            <button className="primary" onClick={() => setRules(false)}>{t('close')}</button>
          </section>
        </div>
      )}
    </MediaContext></TileLookContext>
  )
}

type TableProps = Parameters<typeof Table>[0]
function Practice({ config, ...rest }: Omit<TableProps, 'game'> & { config: MatchConfig }) {
  return <Table game={useLocalGame(config)} {...rest} />
}

const SIGNS = [['麻雀', 'pink'], ['茶餐廳', 'cyan'], ['大排檔', 'amber'], ['當舖', 'pink'], ['冰室', 'cyan'], ['通宵營業', 'amber']]
const Street = () => <div className="street" aria-hidden="true">{SIGNS.map(([text, colour]) => <span key={text} className={colour}>{text}</span>)}</div>

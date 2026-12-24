import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { RuneId } from '@rmk/engine'
import { PlayerIcon } from './icons.tsx'
import { RankLine } from './RankLogo.tsx'
import { signed } from './ranks.ts'
import { RuneTile } from './Runes.tsx'
import { RUNE_TEXT } from './runeText.ts'
import { percent, summary, top } from './stats.ts'
import type { PlayerCard } from './stats.ts'
import { patternName, pick, translate } from './text.ts'
import type { Lang, TextKey } from './text.ts'

export type FindCard = (id: string) => Promise<PlayerCard | null>

/** 'loading', the card, or null if it could not be found. */
function useCard(id: string, find: FindCard): PlayerCard | null | 'loading' {
  const [card, setCard] = useState<PlayerCard | null | 'loading'>('loading')
  useEffect(() => {
    let current = true
    setCard('loading')
    void find(id).then((found) => { if (current) setCard(found) })
    return () => { current = false }
  }, [id, find])
  return card
}

const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => <div className="stat"><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>

/** Bars that share one scale, each with its number beside it. */
function Bars({ rows, label }: { rows: { key: string; name: ReactNode; value: number; text: string }[]; label: string }) {
  const most = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="bars-list" aria-label={label}>
      {rows.map((r) => <li key={r.key}><span>{r.name}</span><i aria-hidden="true"><em style={{ width: `${(100 * r.value) / most}%` }} /></i><b>{r.text}</b></li>)}
    </ul>
  )
}

/** Both ladders, or only the better one where there is little room. */
function Ranks({ card, lang, short = false }: { card: PlayerCard; lang: Lang; short?: boolean }) {
  const t = translate(lang)
  const { rune, normal } = card.ranks ?? {}
  if (short) {
    const best = Math.max(rune?.points ?? -1, normal?.points ?? -1)
    return <RankLine points={best < 0 ? null : best} lang={lang} unranked={t('unranked')} size={38} />
  }
  return <div className="ranks"><RankLine points={rune?.points ?? null} lang={lang} label={t('runeMode')} unranked={t('unranked')} size={62} /><RankLine points={normal?.points ?? null} lang={lang} label={t('classic')} unranked={t('unranked')} size={62} /></div>
}

const PLACES: TextKey[] = ['first', 'second', 'third', 'fourth']

/** The full page about a player. */
export function Portfolio({ id, find, lang, own, onEdit, onClose }: { id: string; find: FindCard; lang: Lang; own: boolean; onEdit: () => void; onClose: () => void }) {
  const t = translate(lang)
  const card = useCard(id, find)
  const close = <div className="home-links">{own && <button onClick={onEdit}>{t('editProfile')}</button>}<button onClick={onClose}>{t('back')}</button></div>
  if (card === 'loading') return <><p className="tagline">{t('connecting')}</p>{close}</>
  if (!card) return <><p className="problem">{t('offline')}</p>{close}</>
  const s = summary(card)
  const patterns = top(card.patterns, 40)
  const runes = top(card.runes, 5)
  return (
    <div className="portfolio">
      <header><PlayerIcon id={card.icon} big /><h2>{card.name}</h2></header>
      <Ranks card={card} lang={lang} />
      <div className="stats">
        <Stat label={t('winRate')} value={percent(s.winRate)} note={t('ofHands').replace('{a}', String(card.wins)).replace('{b}', String(card.hands))} />
        <Stat label={t('firstRate')} value={percent(s.firstRate)} note={t('ofMatches').replace('{a}', String(card.places[0])).replace('{b}', String(card.matches))} />
        <Stat label={t('selfDrawRate')} value={percent(s.selfDrawRate)} note={t('ofWins')} />
        <Stat label={t('dealInRate')} value={percent(s.dealInRate)} note={t('times').replace('{n}', String(card.dealIns))} />
        <Stat label={t('averagePlace')} value={s.averagePlace === null ? '—' : s.averagePlace.toFixed(1)} />
        <Stat label={t('bestFaan')} value={card.bestFaan ? `${card.bestFaan}番` : '—'} />
      </div>
      {card.matches === 0 ? <p className="tagline">{t('noMatches')}</p> : (
        <>
          <h3>{t('places')}</h3>
          <Bars label={t('places')} rows={card.places.map((n, i) => ({ key: String(i), name: t(PLACES[i]), value: n, text: `${n} · ${percent(n / card.matches)}` }))} />
          <h3>{t('winTypes')}</h3>
          {patterns.length > 0 ? <Bars label={t('winTypes')} rows={patterns.map(([p, n]) => ({ key: p, name: patternName(p as never, lang), value: n, text: t('times').replace('{n}', String(n)) }))} /> : <p className="tagline">{t('noWins')}</p>}
          {runes.length > 0 && <><h3>{t('favouriteRunes')}</h3><Bars label={t('favouriteRunes')} rows={runes.map(([r, n]) => ({ key: r, name: <><RuneTile id={r as RuneId} size="mini" /> {pick(RUNE_TEXT[r as RuneId].name, lang)}</>, value: n, text: t('times').replace('{n}', String(n)) }))} /></>}
          <h3>{t('recentMatches')}</h3>
          <ul className="recent">{card.recent.map((r) => <li key={r.endedAt}><b className={r.place === 1 ? 'won' : ''}>{t(PLACES[r.place - 1])}</b><span>{t(r.mode === 'rune' ? 'runeMode' : 'classic')} · {t(r.kind === 'ranked' ? 'ranked' : r.length)}</span><span>{typeof r.lp === 'number' ? <b className={r.lp < 0 ? 'minus' : 'plus'}>{signed(r.lp)} LP</b> : <>{r.points} {t('points')}</>}</span><time dateTime={r.endedAt}>{new Date(r.endedAt).toLocaleDateString(lang === 'zh' ? 'zh-HK' : 'en-GB', { month: 'short', day: 'numeric' })}</time></li>)}</ul>
        </>
      )}
      {close}
    </div>
  )
}

/** The short version, shown at the table when you tap someone's icon. */
export function MiniProfile({ id, name, icon, find, muted = false, onMute, lang, onClose }: { muted?: boolean; onMute?: (id: string, on: boolean) => void; id: string | null; name: string; icon: string; find: FindCard; lang: Lang; onClose: () => void }) {
  const t = translate(lang)
  return (
    <div className="popover mini-profile" role="dialog" aria-label={name}>
      <button className="x" aria-label={t('close')} onClick={onClose}>×</button>
      <div className="head"><PlayerIcon id={icon} big /><div><strong>{name}</strong>{!id && <small>{t('botSeat')}</small>}</div></div>
      {id && onMute && <button className="mute" aria-pressed={muted} onClick={() => onMute(id, !muted)}>{t(muted ? 'unmute' : 'mute')}</button>}
      {id ? <MiniStats id={id} find={find} lang={lang} /> : <p>{t('botProfile')}</p>}
    </div>
  )
}

function MiniStats({ id, find, lang }: { id: string; find: FindCard; lang: Lang }) {
  const t = translate(lang)
  const card = useCard(id, find)
  if (card === 'loading') return <p>{t('connecting')}</p>
  if (!card) return <p className="problem">{t('offline')}</p>
  const s = summary(card)
  const best = top(card.patterns, 3)
  return (
    <>
      <Ranks card={card} lang={lang} short />
      <div className="stats three">
        <Stat label={t('winRate')} value={percent(s.winRate)} />
        <Stat label={t('firstRate')} value={percent(s.firstRate)} />
        <Stat label={t('matches')} value={String(card.matches)} />
      </div>
      {best.length > 0 && <><small>{t('favouriteWins')}</small><p className="best-wins">{best.map(([p, n]) => <span key={p}>{patternName(p as never, lang)} <b>{n}</b></span>)}</p></>}
    </>
  )
}

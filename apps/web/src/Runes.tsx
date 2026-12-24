import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { RUNE_IDS, SYNERGIES, SYNERGY_IDS, synergyLevel } from '@rmk/engine'
import type { PlayerView, RuneId, Seat, SynergyId } from '@rmk/engine'
import { RUNE_ART } from './RuneArt.tsx'
import { RUNE_TEXT, SYNERGY_TEXT } from './runeText.ts'
import { useNames } from './names.ts'
import { pick, translate } from './text.ts'
import type { Lang } from './text.ts'

export const synergyOf = (rune: RuneId): SynergyId | undefined => SYNERGY_IDS.find((id) => SYNERGIES[id].runes.includes(rune))
const held = (runes: readonly RuneId[], id: SynergyId) => SYNERGIES[id].runes.filter((r) => runes.includes(r)).length

/** A rune as an animated picture on a tile. */
export function RuneTile({ id, size = 'small', className = '' }: { id: RuneId; size?: 'mini' | 'small' | 'large'; className?: string }) {
  return <span className={`rune ${size} type-${id[0]} ${className}`} aria-hidden="true"><svg viewBox="0 0 48 56">{RUNE_ART[id]}</svg></span>
}

export function SynergyChip({ id, runes, lang, extra, short }: { id: SynergyId; runes: readonly RuneId[]; lang: Lang; extra?: RuneId; short?: boolean }) {
  const now = held(runes, id)
  const next = extra && !runes.includes(extra) && SYNERGIES[id].runes.includes(extra) ? now + 1 : now
  return (
    <span className={`synergy ${id} ${synergyLevel(runes, id) ? 'active' : ''}`} title={pick(SYNERGY_TEXT[id].name, lang)}>
      <i>{SYNERGY_TEXT[id].glyph}</i>{!short && pick(SYNERGY_TEXT[id].name, lang)} <b>{extra ? `${now}→${next}` : now}/{next > 3 || now === 4 ? 4 : 3}</b>
    </span>
  )
}

export function PickScreen({ view, lang, seconds, onPick, onReroll }: { view: PlayerView; lang: Lang; seconds: number; onPick: (rune: RuneId, target?: Seat) => void; onReroll: () => void }) {
  const t = translate(lang)
  const names = useNames(lang)
  const [aiming, setAiming] = useState(false)
  if (view.phase.type !== 'pick' || view.phase.picked[view.me]) return null
  const { offer, canReroll, runeType } = view.phase
  const mine = view.seats[view.me].runes
  return (
    <div className="overlay inner picking"><section role="dialog" aria-modal="true" aria-label={t('pickRune')}>
      <header>
        <h2>{t('pickRune')} <em className={`type-${runeType}`}>{runeType}</em></h2>
        <Countdown seconds={seconds} />
      </header>
      {aiming ? (
        <div className="aim">
          <p>{t('pickTarget')}</p>
          <div className="row">{([1, 2, 3] as Seat[]).map((seat) => <button key={seat} className="act" onClick={() => onPick('C1', seat)}>{names[seat]}<small>{view.seats[seat].points}</small></button>)}</div>
          <button className="quiet" onClick={() => setAiming(false)}>{t('back')}</button>
        </div>
      ) : (
        <div className="offer">
          {offer.map((id) => {
            const group = synergyOf(id)
            return (
              <button key={id} className={`offer-card type-${id[0]}`} onClick={() => (id === 'C1' ? setAiming(true) : onPick(id))}>
                <RuneTile id={id} size="large" />
                <strong>{pick(RUNE_TEXT[id].name, lang)}</strong>
                <p>{pick(RUNE_TEXT[id].rule, lang)}</p>
                {group ? <SynergyChip id={group} runes={mine} lang={lang} extra={id} /> : <span className="synergy none">{t('noSynergy')}</span>}
              </button>
            )
          })}
        </div>
      )}
      <footer>
        <div className="owned">{mine.map((id) => <RuneTile key={id} id={id} />)}</div>
        {!aiming && <button className="act" disabled={!canReroll} onClick={onReroll}>{t('reroll')} <small>{canReroll ? 1 : 0}</small></button>}
      </footer>
    </section></div>
  )
}

/** Counts down to zero. The last `spare` seconds are the player's extra time for the hand. */
export function Countdown({ seconds, spare = 0 }: { seconds: number; spare?: number }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const end = Date.now() + seconds * 1000
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 200)
    return () => clearInterval(timer)
  }, [seconds])
  const extra = Math.ceil(spare)
  const main = left - extra
  return <span className={`countdown ${main <= 5 ? 'low' : ''}`} style={{ '--time': `${seconds}s` } as React.CSSProperties}><b>{extra > 0 && main <= 0 ? `+${left}` : main}</b>{extra > 0 && main > 0 && <i>+{extra}</i>}</span>
}

/** Shows everyone's newest rune once all four have chosen. */
export function PickReveal({ runes, lang }: { runes: RuneId[]; lang: Lang }) {
  const names = useNames(lang)
  return (
    <div className="reveal" aria-live="polite">
      {runes.map((id, seat) => <div key={seat}><RuneTile id={id} size="large" /><strong>{pick(RUNE_TEXT[id].name, lang)}</strong><span>{names[seat]}</span></div>)}
    </div>
  )
}

export function RuneInfoCard({ id, runes, lang, owner, children, onClose }: { id: RuneId; runes: readonly RuneId[]; lang: Lang; owner: string; children?: ReactNode; onClose: () => void }) {
  const group = synergyOf(id)
  const t = translate(lang)
  return (
    <div className="popover" role="dialog" aria-label={pick(RUNE_TEXT[id].name, lang)}>
      <button className="x" aria-label={t('close')} onClick={onClose}>×</button>
      <div className="head"><RuneTile id={id} /><div><strong>{pick(RUNE_TEXT[id].name, lang)}</strong><small>{owner}</small></div></div>
      <p>{pick(RUNE_TEXT[id].rule, lang)}</p>
      {group && <div className="group"><SynergyChip id={group} runes={runes} lang={lang} />
        <small className={synergyLevel(runes, group) ? 'lit' : ''}>3 · {pick(SYNERGY_TEXT[group].three, lang)}</small>
        <small className={synergyLevel(runes, group) === 4 ? 'lit' : ''}>4 · {pick(SYNERGY_TEXT[group].four, lang)}</small></div>}
      {children}
    </div>
  )
}

/** A short burst that suits each synergy, shown when it switches on. */
export function SynergyEffect({ id, name }: { id: SynergyId; name: string }) {
  return (
    <div className={`fx ${id}`} aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} style={{ '--i': i, '--x': `${(i * 61) % 97}%`, '--y': `${(i * 37) % 83}%`, '--r': `${(i * 73) % 360}deg` } as React.CSSProperties}>
          {id === 'animals' && <svg viewBox="0 0 40 40"><ellipse cx="20" cy="27" rx="10" ry="8" /><circle cx="8" cy="16" r="4.5" /><circle cx="16" cy="9" r="4.8" /><circle cx="25" cy="9" r="4.8" /><circle cx="33" cy="16" r="4.5" /></svg>}
          {id === 'world' && ['東京', 'NYC', 'DELHI', 'PARIS'][i % 4]}
        </i>
      ))}
      <strong>{name}</strong>
    </div>
  )
}

export function RuneBook({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = translate(lang)
  return (
    <div className="overlay" onClick={onClose}>
      <section className="sheet book" tabIndex={-1} ref={(el) => el?.focus({ preventScroll: true })} role="dialog" aria-modal="true" aria-label={t('runeBook')} onClick={(e) => e.stopPropagation()}>
        <h2>{t('runeBook')}</h2>
        <h3>{t('synergies')}</h3>
        <ul className="groups">{SYNERGY_IDS.map((id) => (
          <li key={id}><span className={`synergy active ${id}`}><i>{SYNERGY_TEXT[id].glyph}</i>{pick(SYNERGY_TEXT[id].name, lang)}</span>
            <span className="members">{SYNERGIES[id].runes.map((x) => <RuneTile key={x} id={x} size="mini" />)}</span>
            <small>3 · {pick(SYNERGY_TEXT[id].three, lang)}</small><small>4 · {pick(SYNERGY_TEXT[id].four, lang)}</small></li>
        ))}</ul>
        {(['A', 'B', 'C', 'D'] as const).map((type) => (
          <div key={type}><h3 className={`type-${type}`}>{type}</h3>
            <ul className="entries">{RUNE_IDS.filter((id) => id[0] === type).map((id) => <li key={id}><RuneTile id={id} /><div><strong>{pick(RUNE_TEXT[id].name, lang)}</strong><p>{pick(RUNE_TEXT[id].rule, lang)}</p></div></li>)}</ul></div>
        ))}
        <button className="primary" onClick={onClose}>{t('close')}</button>
      </section>
    </div>
  )
}

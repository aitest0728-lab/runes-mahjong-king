import { useEffect, useState } from 'react'
import { DEFAULTS } from './settings.ts'
import type { Settings } from './settings.ts'
import { hasCantoneseVoice, playSound, speakCall, wakeSound } from './sounds.ts'
import { translate } from './text.ts'
import type { Lang, TextKey } from './text.ts'

interface Props { settings: Settings; lang: Lang; onChange: (settings: Settings) => void; onLang: (lang: Lang) => void; onClose: () => void }

export function SettingsPanel({ settings, lang, onChange, onLang, onClose }: Props) {
  const t = translate(lang)
  const set = (part: Partial<Settings>) => onChange({ ...settings, ...part })
  // Voices load a moment after the page does.
  const [canSpeak, setCanSpeak] = useState(hasCantoneseVoice)
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const update = () => setCanSpeak(hasCantoneseVoice())
    speechSynthesis.addEventListener?.('voiceschanged', update)
    return () => speechSynthesis.removeEventListener?.('voiceschanged', update)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const slider = (key: 'songVolume' | 'clipVolume' | 'effectVolume', label: TextKey, after?: () => void) => (
    <label className="slider"><span>{t(label)}</span>
      <input type="range" min="0" max="100" step="5" value={settings[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} onPointerUp={after} onKeyUp={after} />
      <b>{settings[key] === 0 ? t('off') : settings[key]}</b>
    </label>
  )
  const toggle = (key: 'tapTable' | 'voice' | 'numbers', label: TextKey, note?: string) => (
    <label className="switch"><span>{t(label)}{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={settings[key]} onChange={(e) => set({ [key]: e.target.checked })} /></label>
  )

  return (
    <div className="overlay settings-overlay" onClick={onClose}>
      <section className="sheet settings" tabIndex={-1} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true }) }} role="dialog" aria-modal="true" aria-label={t('settings')} onClick={(e) => e.stopPropagation()}>
        <h2>{t('settings')}</h2>
        <h3>{t('discarding')}</h3>
        <div className="lengths" role="radiogroup" aria-label={t('discarding')}>
          {(['double', 'single'] as const).map((mode) => (
            <button key={mode} role="radio" aria-checked={settings.discard === mode} onClick={() => set({ discard: mode })}><b>{t(mode === 'double' ? 'tapTwice' : 'tapOnce')}</b><small>{t(mode === 'double' ? 'tapTwiceNote' : 'tapOnceNote')}</small></button>
          ))}
        </div>
        {toggle('tapTable', 'tapTable', t('tapTableNote'))}
        <h3>{t('sound')}</h3>
        {slider('songVolume', 'songVolume')}
        {slider('clipVolume', 'clipVolume')}
        {slider('effectVolume', 'effectVolume', () => { wakeSound(); playSound('discard', settings.effectVolume) })}
        {toggle('voice', 'voice', canSpeak ? undefined : t('noVoice'))}
        <div className="row try">{(['discard', 'chow', 'pong', 'kong', 'win'] as const).map((s) => (
          <button key={s} onClick={() => { wakeSound(); playSound(s, settings.effectVolume); if (settings.voice) speakCall(s, settings.effectVolume) }}>{t(s)}</button>
        ))}</div>
        <h3>{t('display')}</h3>
        {toggle('numbers', 'numbers')}
        <label className="switch"><span>{t('language')}</span><button className="lang" onClick={() => onLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'English' : '中文'}</button></label>
        <div className="row"><button onClick={() => onChange(DEFAULTS)}>{t('reset')}</button><button className="primary" onClick={onClose}>{t('done')}</button></div>
      </section>
    </div>
  )
}

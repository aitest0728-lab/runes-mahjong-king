import { useEffect, useState } from 'react'
import { addSongs, music, MUSIC_TYPES, removeSong, useMusic } from './music.ts'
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

  useEffect(() => () => music.endPreview(), [])

  const slider = (key: 'songVolume' | 'clipVolume' | 'effectVolume' | 'musicVolume', label: TextKey, after?: () => void) => (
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
        <h3>{t('myMusic')}</h3>
        {slider('musicVolume', 'musicVolume')}
        <MyMusic lang={lang} />
        <h3>{t('display')}</h3>
        {toggle('numbers', 'numbers')}
        <label className="switch"><span>{t('language')}</span><button className="lang" onClick={() => onLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'English' : '中文'}</button></label>
        <div className="row"><button onClick={() => onChange(DEFAULTS)}>{t('reset')}</button><button className="primary" onClick={onClose}>{t('done')}</button></div>
      </section>
    </div>
  )
}

/** The player's own songs: add, try and remove. */
function MyMusic({ lang }: { lang: Lang }) {
  const t = translate(lang)
  const { songs, current, playing } = useMusic()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<TextKey | null>(null)
  const add = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])]
    input.value = '' // so that the same file can be picked again
    if (files.length === 0) return
    setBusy(true)
    setProblem(await addSongs(files))
    setBusy(false)
  }
  return (
    <div className="my-music">
      <small>{t('musicNote')}</small>
      {songs.length > 0 && <ul>{songs.map(({ id, name }) => {
        const on = playing && current === id
        return (
          <li key={id} className={on ? 'on' : ''}>
            <button aria-label={`${t(on ? 'pauseSong' : 'playSong')} ${name}`} onClick={() => { wakeSound(); music.toggle(id) }}><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path fill="currentColor" d={on ? 'M5 3h4v14H5zM11 3h4v14h-4z' : 'M5 3l12 7-12 7z'} /></svg></button>
            <span>{name}</span>
            <button aria-label={`${t('removeSong')} ${name}`} onClick={() => void removeSong(id)}>×</button>
          </li>
        )
      })}</ul>}
      {problem && <p className="problem" role="alert">{t(problem)}</p>}
      <label className={`add-song ${busy ? 'busy' : ''}`}>{t(busy ? 'adding' : 'addMusic')}<input type="file" accept={MUSIC_TYPES} multiple disabled={busy} onChange={(e) => void add(e.currentTarget)} /></label>
    </div>
  )
}

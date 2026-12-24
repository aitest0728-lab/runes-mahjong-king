import { useContext, useEffect, useRef, useState } from 'react'
import type { RuneId } from '@rmk/engine'
import { ClipWatch, fadedVolume, SONG_CLIPS } from './clips.ts'
import type { Clip } from './clips.ts'
import { useMedia } from './media.ts'
import { music } from './music.ts'
import type { Loaded, MediaKind } from './media.ts'
import { RuneTile } from './Runes.tsx'
import { playBuffer } from './sounds.ts'
import type { Playing } from './sounds.ts'
import { translate } from './text.ts'
import type { Lang } from './text.ts'
import { TileLookContext } from './Tile.tsx'
import { placeShared, screenIn, sharedScreen } from './youtube.ts'

interface PlayerProps { clip: Clip; volume: number; fade?: boolean; paused?: boolean; onStart?: (position: number) => void; onDone: () => void }

/** Seconds to wait for the player itself before giving up. */
const LOAD_LIMIT = 20
/** YouTube reports a block at once. If nothing has happened after this many seconds, offer the play button anyway. */
const SILENT_BLOCK = 10

/** The stand-in for a missing file: plays the moment in YouTube's player and reports when it starts (with its position in seconds) and when it is over. */
function ClipPlayer({ clip, volume, fade = false, paused = false, onStart, onDone }: PlayerProps) {
  const holder = useRef<HTMLDivElement>(null)
  const [blocked, setBlocked] = useState(false)
  const calls = useRef({ onStart, onDone, paused, volume })
  calls.current = { onStart, onDone, paused, volume }
  const silent = volume === 0

  useEffect(() => {
    const me = {}
    const place = holder.current!
    // Silent pictures may always start, so they get a player of their own and never interrupt a song.
    const screen = silent ? screenIn(place, true) : sharedScreen()
    const watch = new ClipWatch(clip, fade)
    let waited = 0
    let loading = 0
    let checked = Date.now()
    let position: number | null = null
    let started = false
    let loudness = -1
    let over = false
    const finish = () => { if (!over) { over = true; calls.current.onDone() } }

    const tick = () => {
      const step = (Date.now() - checked) / 1000
      checked = Date.now()
      if (over) return
      if (calls.current.paused) {
        if (screen.owner === me) { screen.stop(); screen.owner = null }
        return
      }
      if (screen.owner !== me) {
        screen.owner = me
        loudness = -1
        screen.play(clip, position ?? clip.start)
      }
      if (!silent) placeShared(place)
      if (screen.ready) waited += step
      else loading += step
      const now = screen.position()
      if (now !== null) position = now
      if (now !== null && !started) { started = true; calls.current.onStart?.(now) }
      const wanted = fade && now !== null ? fadedVolume(clip, now, calls.current.volume) : calls.current.volume
      if (screen.ready && wanted !== loudness) { loudness = wanted; screen.setVolume(wanted) }
      if (now === null && waited > SILENT_BLOCK) screen.askForTap()
      setBlocked(screen.blocked && !silent)
      if (screen.failed || loading > LOAD_LIMIT || (screen.ready && watch.tick(step, { position: now, blocked: screen.blocked, ended: screen.ended }))) finish()
    }
    tick()
    const timer = window.setInterval(tick, 40)
    return () => {
      window.clearInterval(timer)
      if (silent) screen.destroy()
      else if (screen.owner === me) { screen.stop(); screen.owner = null; placeShared(null) }
    }
  }, [clip, fade, silent])

  return <><div className="screen" ref={holder} />{blocked && <TapHint />}</>
}

function TapHint() {
  const { lang } = useContext(TileLookContext)
  return <p className="tap-hint" role="status">{translate(lang)('tapVideo')}</p>
}

/** Barely heard, but not 0: phones allow silent videos, so volume 0 would prove nothing. */
const QUIET = 5
let asked = false
/** Phones only, once a visit: gets the one tap that lets every later song start by itself. Closes at once where no tap is needed. */
export function UnlockSongs({ lang }: { lang: Lang }) {
  const t = translate(lang)
  const media = useMedia()
  const [open, setOpen] = useState(() => !asked && navigator.maxTouchPoints > 0 && !sharedScreen().unlocked && Object.keys(SONG_CLIPS).some((rune) => !media.get('song', rune as RuneId)))
  const place = useRef<HTMLDivElement>(null)
  const [needsTap, setNeedsTap] = useState(false)
  useEffect(() => {
    if (!open) return
    music.hold('unlock', true)
    const me = {}
    const screen = sharedScreen()
    let tap = false
    screen.owner = me
    screen.setVolume(QUIET)
    screen.play(SONG_CLIPS.B6!)
    let wait = 0
    let heard = 0
    const timer = window.setInterval(() => {
      const playing = screen.position() !== null
      if (screen.ready && !playing) wait += 60
      if (wait > SILENT_BLOCK * 1000) screen.askForTap()
      if (screen.blocked && !tap) { tap = true; setNeedsTap(true); screen.setVolume(60) }
      if (!tap) screen.setVolume(QUIET)
      if (playing) heard += 60
      // After a tap the song is heard for a moment, so it is clear that it worked.
      if (screen.owner !== me || screen.failed || screen.ended || (playing && heard > (tap ? 2500 : 0))) { setOpen(false); return }
      placeShared(place.current)
    }, 60)
    return () => { asked = true; music.hold('unlock', false); window.clearInterval(timer); if (screen.owner === me) { screen.stop(); screen.owner = null; placeShared(null) } }
  }, [open])
  if (!open) return null
  return (
    <aside className="song unlock" aria-label={t('songsOn')}>
      <strong>{t('songsOn')}</strong>
      <div className="media"><div className="screen" ref={place} /><p className="tap-hint">{t(needsTap ? 'tapVideo' : 'connecting')}</p><button aria-label={t('close')} onClick={() => setOpen(false)}>×</button></div>
    </aside>
  )
}

/** A file longer than this is probably a whole song, so it fades out here. */
const LONGEST = 45

/** Plays one of the owner's files inside the game itself. */
function FilePlayer({ load, rune, hidden, clip, volume, fade = false, paused = false, onStart, onDone, onFail }: PlayerProps & { load: () => Promise<Loaded>; rune: RuneId; /** Sound only, in the background. */ hidden: boolean; onFail: () => void }) {
  const [file, setFile] = useState<Loaded | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const calls = useRef({ onStart, onDone, onFail, paused, volume })
  calls.current = { onStart, onDone, onFail, paused, volume }

  useEffect(() => {
    let closed = false
    const slow = window.setTimeout(() => { closed = true; calls.current.onFail() }, 6000)
    load().then((loaded) => { if (!closed) setFile(loaded) }, () => { if (!closed) calls.current.onFail() }).finally(() => window.clearTimeout(slow))
    return () => { closed = true; window.clearTimeout(slow) }
  }, [load])

  useEffect(() => {
    if (!file) return
    let position = 0
    let checked = performance.now()
    let playing: Playing | null = null
    let begun = false
    let over = false
    const timer = window.setInterval(() => {
      const now = performance.now()
      if (over) return
      if (calls.current.paused) {
        if (playing) { playing.stop(); playing = null }
        video.current?.pause()
        begun = false
        checked = now
        return
      }
      if (!begun) {
        begun = true
        checked = now
        // The picture is muted and the sound plays beside it, because phones allow that without a tap.
        if (video.current) { video.current.currentTime = position; void video.current.play().catch(() => {}) }
        if (file.sound) playing = playBuffer(file.sound, position, calls.current.volume)
        if (position === 0) calls.current.onStart?.(clip.start)
      }
      position += (now - checked) / 1000
      checked = now
      const length = Math.min(LONGEST, file.sound?.duration ?? (video.current?.duration || clip.seconds))
      playing?.setVolume(fade ? fadedVolume({ ...clip, start: 0, seconds: length }, position, calls.current.volume) : calls.current.volume)
      if (position >= length) { over = true; calls.current.onDone() }
    }, 40)
    return () => { window.clearInterval(timer); playing?.stop() }
  }, [file, clip, fade])

  if (hidden) return null
  return file?.video ? <div className="screen"><video ref={video} src={file.url} muted playsInline preload="auto" /></div> : <div className="screen still"><RuneTile id={rune} size="large" /></div>
}

/** The owner's file, or null if there is none or it does not load. */
function useFile(kind: MediaKind, rune: RuneId) {
  const media = useMedia()
  const [load, setLoad] = useState(() => media.get(kind, rune))
  return { load, onFail: () => setLoad(null) }
}

/** The owner's file if there is one, or YouTube. */
function Player({ kind, rune, load, onFail, ...rest }: PlayerProps & { kind: MediaKind; rune: RuneId; load: (() => Promise<Loaded>) | null; onFail: () => void }) {
  const own = load !== null
  return (
    <>
      {own ? <FilePlayer load={load} rune={rune} hidden={kind === 'song'} {...rest} onFail={onFail} /> : <ClipPlayer {...rest} />}
      {own ? <span className="credit">{rest.clip.credit}</span> : <a className="credit" href={`https://www.youtube.com/watch?v=${rest.clip.video}&t=${rest.clip.start}`} target="_blank" rel="noreferrer">YouTube · {rest.clip.credit}</a>}
    </>
  )
}

/** A big clip in the middle of the table. */
export function ClipCard({ rune, clip, volume, title, owner, skip, onDone }: { rune: RuneId; clip: Clip; volume: number; title: string; owner: string; skip: string; onDone: () => void }) {
  const file = useFile('clip', rune)
  return (
    <div className="overlay inner clip"><section role="dialog" aria-label={title}>
      <header><strong>{title}</strong><span>{owner}</span></header>
      <div className="media"><Player kind="clip" {...file} rune={rune} clip={clip} volume={volume} onDone={onDone} /><button onClick={onDone}>{skip}</button></div>
    </section></div>
  )
}

/** A silent picture with a caption, shown beside the result. */
export function PortraitCard({ rune, clip, caption, onDone }: { rune: RuneId; clip: Clip; caption: string; onDone: () => void }) {
  const file = useFile('card', rune)
  return (
    <aside className="song portrait" aria-label={caption}>
      <strong>{caption}</strong>
      <div className="media"><Player kind="card" {...file} rune={rune} clip={clip} volume={0} onDone={onDone} /></div>
    </aside>
  )
}

/**
 * What is playing. The owner's files play in the background, with only a small label and a stop button.
 * YouTube has to stay visible, so it gets a card. It sits outside the scaled table, so the player is never too small on a phone.
 */
export function SongCard({ rune, clip, volume, stop, paused = false, onStart, onDone }: { rune: RuneId; clip: Clip; volume: number; stop: string; paused?: boolean; onStart?: (position: number) => void; onDone: () => void }) {
  const file = useFile('song', rune)
  return (
    <aside className={`song ${file.load ? 'background' : ''}`} aria-label={clip.credit}>
      <div className="media"><Player kind="song" {...file} rune={rune} clip={clip} volume={volume} fade paused={paused} onStart={onStart} onDone={onDone} /><span className="bars" aria-hidden="true"><i /><i /><i /></span><button aria-label={stop} title={stop} onClick={onDone}>×</button></div>
    </aside>
  )
}

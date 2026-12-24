import { useEffect, useRef, useState } from 'react'
import type { RuneId } from '@rmk/engine'
import { clipIsOver, fadedVolume } from './clips.ts'
import type { Clip } from './clips.ts'
import { useMedia } from './media.ts'
import type { Loaded, MediaKind } from './media.ts'
import { RuneTile } from './Runes.tsx'
import { playBuffer } from './sounds.ts'
import type { Playing } from './sounds.ts'

interface Player { getCurrentTime(): number; getPlayerState(): number; setVolume(volume: number): void; pauseVideo(): void; playVideo(): void; destroy(): void }
interface YouTube { Player: new (element: HTMLElement, options: object) => Player }
declare global { interface Window { YT?: YouTube; onYouTubeIframeAPIReady?: () => void } }

const PLAYING = 1
let api: Promise<YouTube> | null = null

/** Loads YouTube's player script once. Called early so that clips start quickly. */
export function loadYouTube(): Promise<YouTube> {
  api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => { api = null; reject(new Error('YouTube is not reachable')) }
    document.head.append(script)
  })
  return api
}

interface PlayerProps { clip: Clip; volume: number; fade?: boolean; paused?: boolean; onStart?: (position: number) => void; onDone: () => void }

/** The stand-in for a missing file: plays the moment in YouTube's player and reports when it starts (with its position in seconds) and when it is over. */
function ClipPlayer({ clip, volume, fade = false, paused = false, onStart, onDone }: PlayerProps) {
  const holder = useRef<HTMLDivElement>(null)
  const calls = useRef({ onStart, onDone, paused, volume })
  calls.current = { onStart, onDone, paused, volume }

  useEffect(() => {
    let waited = 0
    let checked = Date.now()
    let held = false
    let loudness = -1
    let player: Player | null = null
    let ready = false
    let started = false
    let closed = false
    const finish = () => { if (!closed) { closed = true; calls.current.onDone() } }
    const target = document.createElement('div')
    holder.current!.replaceChildren(target)

    loadYouTube().then((YT) => {
      if (closed) return
      player = new YT.Player(target, {
        host: 'https://www.youtube-nocookie.com', width: '640', height: '360', videoId: clip.video,
        playerVars: { autoplay: 1, start: clip.start, end: Math.ceil(clip.start + clip.seconds) + 1, controls: 0, playsinline: 1, rel: 0, origin: location.origin },
        events: { onReady: () => { ready = true }, onError: finish },
      })
    }).catch(() => window.setTimeout(finish, 1500))

    const timer = window.setInterval(() => {
      const step = (Date.now() - checked) / 1000
      checked = Date.now()
      const hold = calls.current.paused
      if (ready && player && hold !== held) {
        held = hold
        if (hold) player.pauseVideo()
        else player.playVideo()
      }
      if (hold) return
      waited += step
      if (!started && ready && player && player.getPlayerState() === PLAYING) {
        started = true
        calls.current.onStart?.(player.getCurrentTime())
      }
      if (ready && player) {
        const wanted = fade && started ? fadedVolume(clip, player.getCurrentTime(), calls.current.volume) : calls.current.volume
        if (wanted !== loudness) { loudness = wanted; player.setVolume(wanted) }
      }
      if (clipIsOver(clip, { waited, position: started ? player!.getCurrentTime() : null })) finish()
    }, 40)
    return () => { closed = true; window.clearInterval(timer); player?.destroy() }
  }, [clip, fade])

  return <div className="screen" ref={holder} />
}

/** A file longer than this is probably a whole song, so it fades out here. */
const LONGEST = 45

/** Plays one of the owner's files inside the game itself. */
function FilePlayer({ load, rune, clip, volume, fade = false, paused = false, onStart, onDone, onFail }: PlayerProps & { load: () => Promise<Loaded>; rune: RuneId; onFail: () => void }) {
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

  return file?.video ? <div className="screen"><video ref={video} src={file.url} muted playsInline preload="auto" /></div> : <div className="screen still"><RuneTile id={rune} size="large" /></div>
}

/** The owner's file if there is one, or YouTube. */
function Player({ kind, rune, ...rest }: PlayerProps & { kind: MediaKind; rune: RuneId }) {
  const media = useMedia()
  const [load] = useState(() => media.get(kind, rune))
  const [failed, setFailed] = useState(false)
  const own = load !== null && !failed
  return (
    <>
      {own ? <FilePlayer load={load} rune={rune} {...rest} onFail={() => setFailed(true)} /> : <ClipPlayer {...rest} />}
      {own ? <span className="credit">{rest.clip.credit}</span> : <a className="credit" href={`https://www.youtube.com/watch?v=${rest.clip.video}&t=${rest.clip.start}`} target="_blank" rel="noreferrer">YouTube · {rest.clip.credit}</a>}
    </>
  )
}

/** A big clip in the middle of the table. */
export function ClipCard({ rune, clip, volume, title, owner, skip, onDone }: { rune: RuneId; clip: Clip; volume: number; title: string; owner: string; skip: string; onDone: () => void }) {
  return (
    <div className="overlay inner clip"><section role="dialog" aria-label={title}>
      <header><strong>{title}</strong><span>{owner}</span></header>
      <div className="media"><Player kind="clip" rune={rune} clip={clip} volume={volume} onDone={onDone} /><button onClick={onDone}>{skip}</button></div>
    </section></div>
  )
}

/** A silent picture with a caption, shown beside the result. */
export function PortraitCard({ rune, clip, caption, onDone }: { rune: RuneId; clip: Clip; caption: string; onDone: () => void }) {
  return (
    <aside className="song portrait" aria-label={caption}>
      <strong>{caption}</strong>
      <div className="media"><Player kind="card" rune={rune} clip={clip} volume={0} onDone={onDone} /></div>
    </aside>
  )
}

/** A small "now playing" card. It sits outside the scaled table, so the player is never too small on a phone. */
export function SongCard({ rune, clip, volume, stop, paused = false, onStart, onDone }: { rune: RuneId; clip: Clip; volume: number; stop: string; paused?: boolean; onStart?: (position: number) => void; onDone: () => void }) {
  return (
    <aside className="song" aria-label={clip.credit}>
      <div className="media"><Player kind="song" rune={rune} clip={clip} volume={volume} fade paused={paused} onStart={onStart} onDone={onDone} /><span className="bars" aria-hidden="true"><i /><i /><i /></span><button aria-label={stop} title={stop} onClick={onDone}>×</button></div>
    </aside>
  )
}

import { useEffect, useRef } from 'react'
import { clipIsOver, fadedVolume } from './clips.ts'
import type { Clip } from './clips.ts'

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

/** Plays one clip and reports when it starts (with its position in seconds) and when it is over. */
function ClipPlayer({ clip, volume, fade = false, paused = false, onStart, onDone }: { clip: Clip; volume: number; fade?: boolean; paused?: boolean; onStart?: (position: number) => void; onDone: () => void }) {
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

const Credit = ({ clip }: { clip: Clip }) => <a href={`https://www.youtube.com/watch?v=${clip.video}&t=${clip.start}`} target="_blank" rel="noreferrer">YouTube · {clip.credit}</a>

/** A big clip in the middle of the table. */
export function ClipCard({ clip, volume, title, owner, skip, onDone }: { clip: Clip; volume: number; title: string; owner: string; skip: string; onDone: () => void }) {
  return (
    <div className="overlay inner clip"><section role="dialog" aria-label={title}>
      <header><strong>{title}</strong><span>{owner}</span></header>
      <ClipPlayer clip={clip} volume={volume} onDone={onDone} />
      <footer><Credit clip={clip} /><button onClick={onDone}>{skip}</button></footer>
    </section></div>
  )
}

/** A silent picture with a caption, shown beside the result. */
export function PortraitCard({ clip, caption, onDone }: { clip: Clip; caption: string; onDone: () => void }) {
  return (
    <aside className="song portrait" aria-label={caption}>
      <strong>{caption}</strong>
      <ClipPlayer clip={clip} volume={0} onDone={onDone} />
      <footer><Credit clip={clip} /></footer>
    </aside>
  )
}

/** A small "now playing" card. It sits outside the scaled table, so the player is never too small on a phone. */
export function SongCard({ clip, volume, stop, paused = false, onStart, onDone }: { clip: Clip; volume: number; stop: string; paused?: boolean; onStart?: (position: number) => void; onDone: () => void }) {
  return (
    <aside className="song" aria-label={clip.credit}>
      <ClipPlayer clip={clip} volume={volume} fade paused={paused} onStart={onStart} onDone={onDone} />
      <footer><span className="bars" aria-hidden="true"><i /><i /><i /></span><Credit clip={clip} /><button aria-label={stop} title={stop} onClick={onDone}>×</button></footer>
    </aside>
  )
}

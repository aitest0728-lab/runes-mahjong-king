import type { Clip } from './clips.ts'

interface Part { videoId: string; startSeconds: number; endSeconds: number }
export interface YouTubePlayer {
  loadVideoById(what: Part): void
  cueVideoById(what: Part): void
  unMute(): void
  pauseVideo(): void
  setVolume(volume: number): void
  getCurrentTime(): number
  destroy(): void
}
export interface YouTubeEvents { ready: () => void; state: (state: number) => void; blocked: () => void; failed: () => void }

const ENDED = 0, PLAYING = 1

/**
 * One YouTube player that is used again and again. Phones let a player make sound only after it
 * has been tapped, so sharing one means that a single tap is enough for every song and clip.
 */
export class YouTubeScreen {
  /** Whoever is using the screen now. */
  owner: object | null = null
  ready = false
  failed = false
  /** The phone wants a tap before this can play. */
  blocked = false
  /** It has played with sound allowed at least once. */
  unlocked = false
  /** The video ran to its end. */
  ended = false
  private player: Promise<YouTubePlayer> | null = null
  private live: YouTubePlayer | null = null
  private wanted: { clip: Clip; from: number } | null = null
  private playing = false
  private volume = 100

  constructor(private make: (events: YouTubeEvents) => Promise<YouTubePlayer>, private muted = false) {}

  /** Loads the player ahead of time, so that the first song starts quickly. */
  prepare() {
    if (this.player) return
    let isReady = false
    const start = () => { if (isReady && this.live) { this.ready = true; if (this.wanted) this.load() } }
    this.player = this.make({
      ready: () => { isReady = true; start() },
      state: (state) => {
        if (state === ENDED && this.playing) this.ended = true
        if (state === PLAYING && this.wanted) { this.playing = true; this.blocked = false; this.unlocked ||= this.volume > 0; if (!this.muted) this.live?.unMute() }
      },
      blocked: () => this.askForTap(),
      failed: () => { this.failed = true },
    })
    this.player.then((player) => { this.live = player; start() }, () => { this.failed = true; this.player = null })
  }
  play(clip: Clip, from = clip.start) {
    this.wanted = { clip, from }
    this.playing = this.blocked = this.failed = this.ended = false
    this.prepare()
    if (this.ready) this.load()
  }
  private load() {
    this.live!.setVolume(this.volume)
    this.live!.loadVideoById(this.part())
  }
  private part(): Part {
    const { clip, from } = this.wanted!
    return { videoId: clip.video, startSeconds: from, endSeconds: Math.ceil(clip.start + clip.seconds) + 1 }
  }
  /** A blocked player turns black and ignores taps, so this brings back the picture with its play button. */
  askForTap() {
    if (this.playing || this.blocked || !this.wanted || !this.ready) return
    this.blocked = true
    this.live!.cueVideoById(this.part())
  }
  stop() {
    this.wanted = null
    this.playing = this.blocked = this.ended = false
    if (this.ready) this.live!.pauseVideo()
  }
  setVolume(volume: number) { this.volume = volume; if (this.ready) this.live!.setVolume(volume) }
  /** Where the video is, in seconds, or null until it really plays. */
  position(): number | null { return this.playing ? this.live!.getCurrentTime() : null }
  destroy() { this.wanted = null; void this.player?.then((p) => p.destroy(), () => {}) }
}

// ---------------------------------------------------------------- the real player

interface RealPlayer extends YouTubePlayer { getIframe(): HTMLIFrameElement }
interface YouTubeApi { Player: new (element: HTMLElement, options: object) => RealPlayer }
declare global { interface Window { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void } }

let api: Promise<YouTubeApi> | null = null
function loadApi(): Promise<YouTubeApi> {
  api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!)
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => { api = null; reject(new Error('YouTube is not reachable')) }
    document.head.append(script)
  })
  return api
}

/** A player inside `box`. A muted one is always allowed to start. */
export function screenIn(box: HTMLElement, muted: boolean): YouTubeScreen {
  return new YouTubeScreen(async (events) => {
    const YT = await loadApi()
    const target = document.createElement('div')
    box.replaceChildren(target)
    return new YT.Player(target, {
      host: 'https://www.youtube-nocookie.com', width: '640', height: '360',
      playerVars: { autoplay: 1, controls: 0, playsinline: 1, rel: 0, origin: location.origin, ...(muted && { mute: 1 }) },
      events: { onReady: events.ready, onStateChange: (e: { data: number }) => events.state(e.data), onAutoplayBlocked: events.blocked, onError: events.failed },
    })
  }, muted)
}

let shared: { box: HTMLElement; screen: YouTubeScreen } | null = null
/** The one player for everything with sound. It floats over the card that is using it, because moving it would reload it. */
export function sharedScreen(): YouTubeScreen {
  if (!shared) {
    const box = document.createElement('div')
    box.className = 'youtube-box'
    document.body.append(box)
    shared = { box, screen: screenIn(box, false) }
  }
  return shared.screen
}
/** Puts the shared player over an element, or away when there is none. */
export function placeShared(over: Element | null) {
  if (!shared) return
  const { style } = shared.box
  if (!over) { style.transform = ''; shared.box.classList.remove('over-card'); return }
  const { left, top, width, height } = over.getBoundingClientRect()
  shared.box.classList.add('over-card')
  Object.assign(style, { width: `${width}px`, height: `${height}px`, transform: `translate(${left}px, ${top}px)` })
}

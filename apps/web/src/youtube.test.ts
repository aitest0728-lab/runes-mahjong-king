import { describe, expect, test, vi } from 'vitest'
import { YouTubeScreen } from './youtube.ts'
import type { YouTubePlayer, YouTubeEvents } from './youtube.ts'

const SONG = { video: 'song', start: 94, seconds: 24, credit: '' }
const FIRM = { video: 'firm', start: 550, seconds: 3, credit: '' }

function setup() {
  let events!: YouTubeEvents
  let at = 0
  let made = 0
  const player = { loadVideoById: vi.fn(), cueVideoById: vi.fn(), unMute: vi.fn(), pauseVideo: vi.fn(), setVolume: vi.fn(), getCurrentTime: () => at, destroy: vi.fn() } satisfies YouTubePlayer
  const screen = new YouTubeScreen((e) => { made++; events = e; return Promise.resolve(player) })
  return { screen, player, made: () => made, ready: async () => { await Promise.resolve(); events.ready() }, state: (n: number, seconds = at) => { at = seconds; events.state(n) }, block: () => events.blocked() }
}

describe('one YouTube player for everything', () => {
  test('is made once and used again for every song and clip, so one tap unlocks them all', async () => {
    const { screen, player, made, ready } = setup()
    screen.prepare()
    await ready()
    screen.play(SONG)
    screen.play(FIRM)
    screen.play(SONG)
    expect(made()).toBe(1)
    expect(player.loadVideoById).toHaveBeenCalledTimes(3)
  })
  test('a song asked for before the player is ready starts as soon as it is', async () => {
    const { screen, player, ready } = setup()
    screen.play(SONG)
    expect(player.loadVideoById).not.toHaveBeenCalled()
    await ready()
    expect(player.loadVideoById).toHaveBeenCalledWith({ videoId: 'song', startSeconds: 94, endSeconds: 119 })
  })
  test('a song that was interrupted carries on from where it was', async () => {
    const { screen, player, ready } = setup()
    screen.play(SONG)
    await ready()
    screen.play(SONG, 101.4)
    expect(player.loadVideoById).toHaveBeenLastCalledWith({ videoId: 'song', startSeconds: 101.4, endSeconds: 119 })
  })
  test('the position is unknown until the new video really plays', async () => {
    const { screen, ready, state } = setup()
    screen.play(SONG)
    await ready()
    state(1, 95)
    expect(screen.position()).toBe(95)
    screen.play(FIRM)
    expect(screen.position()).toBeNull() // still the old song's time
    state(3, 550)
    expect(screen.position()).toBeNull()
    state(1, 550)
    expect(screen.position()).toBe(550)
  })
  test('knows when the phone blocked it, and when a tap has unlocked it', async () => {
    const { screen, ready, block, state } = setup()
    screen.play(SONG)
    await ready()
    expect(screen.blocked).toBe(false)
    block()
    expect(screen.blocked).toBe(true)
    state(1, 94)
    expect(screen.blocked).toBe(false)
    expect(screen.unlocked).toBe(true)
  })
  test('when blocked, it shows the picture with a play button that can be tapped, once', async () => {
    const { screen, player, ready, block } = setup()
    screen.play(SONG)
    await ready()
    block()
    screen.askForTap()
    expect(player.cueVideoById).toHaveBeenCalledTimes(1)
    expect(player.cueVideoById).toHaveBeenCalledWith({ videoId: 'song', startSeconds: 94, endSeconds: 119 })
  })
  test('a video that a phone started on mute gets its sound back', async () => {
    const { screen, player, ready, state } = setup()
    screen.play(SONG)
    await ready()
    state(1, 94)
    expect(player.unMute).toHaveBeenCalled()
  })
  test('playing at volume 0 proves nothing, because phones allow silent videos', async () => {
    const { screen, ready, state } = setup()
    screen.play(SONG)
    await ready()
    screen.setVolume(0)
    state(1, 94)
    expect(screen.unlocked).toBe(false)
    screen.setVolume(5)
    state(1, 95)
    expect(screen.unlocked).toBe(true)
  })
  test('knows when the video has ended', async () => {
    const { screen, ready, state } = setup()
    screen.play(SONG)
    state(0)
    expect(screen.ended).toBe(false)
    await ready()
    state(1, 94)
    state(0, 118)
    expect(screen.ended).toBe(true)
    screen.play(FIRM)
    expect(screen.ended).toBe(false)
  })
  test('stopping before the player is ready means nothing plays later', async () => {
    const { screen, player, ready } = setup()
    screen.play(SONG)
    screen.stop()
    await ready()
    expect(player.loadVideoById).not.toHaveBeenCalled()
  })
})

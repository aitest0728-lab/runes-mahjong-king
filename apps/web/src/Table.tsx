import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { handFaan, kindOf, timeoutAction, SYNERGIES, SYNERGY_IDS, synergyLevel } from '@rmk/engine'
import type { Action, GameEvent, PlayerView, RuneId, Seat, SeatAction, SynergyId, TableMeld, TileId } from '@rmk/engine'
import { Carousel } from './Carousel.tsx'
import { ChatBubbles, ChatButton, ChatMenu } from './Chat.tsx'
import { ClipCard, PortraitCard, SongCard, UnlockSongs } from './ClipCard.tsx'
import { portraitFor, PORTRAITS, RUNE_CLIPS, SONG_CLIPS, songForEvent } from './clips.ts'
import { PracticeClock } from './clock.ts'
import { useMedia } from './media.ts'
import { music } from './music.ts'
import { autoAnswer, isRuneCard, sortForDisplay } from './game.ts'
import type { Asking } from './game.ts'
import { Countdown, PickReveal, PickScreen, RuneInfoCard, RuneTile, SynergyChip, SynergyEffect } from './Runes.tsx'
import { RUNE_TEXT, SYNERGY_TEXT } from './runeText.ts'
import type { Game } from './localGame.ts'
import { PlayerIcon } from './icons.tsx'
import { useNames, usePeople } from './names.ts'
import { MiniProfile } from './Portfolio.tsx'
import { patternName, pick, tileName, translate, WINDS } from './text.ts'
import type { Lang, TextKey } from './text.ts'
import { RankLine } from './RankLogo.tsx'
import { rankOf, signed } from './ranks.ts'
import type { RankMove } from '@rmk/protocol'
import { onTableTap, onTileTap } from './settings.ts'
import type { Settings } from './settings.ts'
import { playSound, soundsFor, speakCall } from './sounds.ts'
import { Tile, TileBack } from './Tile.tsx'
import { sharedScreen } from './youtube.ts'

const ME: Seat = 0
const SIDES = ['south', 'east', 'north', 'west'] as const
const STAGE = { width: 1280, height: 720 }
interface Call { seat: Seat; key: TextKey; id: number }
type RuneEvent = Extract<GameEvent, { type: 'rune' }>
/** Choosing tiles for a rune: how many, and what to do with them. */
interface Choosing { hint: TextKey; count: number; forced?: boolean; done: (tiles: TileId[]) => Action }

interface Props { /** Ranked only: how I moved on the ladder, or null until it is known. */ rank?: RankMove | null; game: Game; settings: Settings; /** A window such as settings is open over the table. */ covered: boolean; onSettings: () => void; lang: Lang; onAgain: () => void; onHome: () => void; onRules: () => void; onBook: () => void }

export function Table({ rank, game, settings, covered, onSettings, lang, onAgain, onHome, onRules, onBook }: Props) {
  const t = translate(lang)
  const names = useNames(lang)
  const people = usePeople()
  /** Whose profile is open. */
  const [person, setPerson] = useState<Seat | null>(null)
  const { view, step } = game
  const [selected, setSelected] = useState<TileId | null>(null)
  const [call, setCall] = useState<Call | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [splash, setSplash] = useState<{ event: RuneEvent; id: number } | null>(null)
  /** The FIRM or SIUUUUU moment that is holding up the table. */
  const [clip, setClip] = useState<RuneEvent | null>(null)
  const [reveal, setReveal] = useState<RuneId[] | null>(null)
  const [effect, setEffect] = useState<SynergyId | null>(null)
  const [info, setInfo] = useState<{ seat: Seat; rune: RuneId } | null>(null)
  const [choosing, setChoosing] = useState<Choosing | null>(null)
  const [chosen, setChosen] = useState<TileId[]>([])
  const [ask, setAsk] = useState<Asking>({ flowers: false, grab: true })
  const [riding, setRiding] = useState(false)
  const [rideStart, setRideStart] = useState<number | null>(null)
  const [rides, setRides] = useState(0)
  const [portrait, setPortrait] = useState<RuneId | null>(null)
  /** The rune whose song is playing. A new song replaces the old one at once. */
  const [song, setSong] = useState<RuneId | null>(null)
  const songsOn = settings.songVolume > 0
  const clipsOn = settings.clipVolume > 0
  const levels = useRef(settings)
  levels.current = settings
  const sound = useCallback((name: Parameters<typeof playSound>[0]) => {
    playSound(name, levels.current.effectVolume)
    if (levels.current.voice) speakCall(name, levels.current.effectVolume)
  }, [])
  const [talking, setTalking] = useState(false)
  const [saidAt, setSaidAt] = useState(0)
  const closeChat = useCallback(() => setTalking(false), [])
  const [firmOpen, setFirmOpen] = useState(false)
  const scale = useStageScale()

  const playSong = useCallback((rune: RuneId) => { if (songsOn) setSong(rune) }, [songsOn])

  const send = game.act
  const act = useCallback((action: Action) => {
    setSelected(null)
    setChoosing(null)
    setChosen([])
    if (action.type !== 'pass') setInfo(null)
    if (action.type === 'pick') sound('pick')
    send(action)
  }, [send, sound])

  // Shows and plays whatever just happened, once for each step.
  const shown = useRef({ id: step.id, view })
  useEffect(() => {
    const before = shown.current
    if (before.id === step.id) return
    shown.current = { id: step.id, view }
    const { events } = step
    if (before.view.hand.join() !== view.hand.join()) { setSelected(null); setChosen([]) }
    if (before.view.phase.type !== view.phase.type || before.view.hand.join() !== view.hand.join()) setChoosing(null)
    const rune = events.findLast((e): e is RuneEvent => e.type === 'rune')
    const music = events.flatMap((e) => (e.type === 'rune' ? [songForEvent(e, ME)] : [])).findLast((x) => x !== null)
    if (music) playSong(music)
    const picture = portraitFor(events)
    if (picture || view.phase.type !== 'handOver') setPortrait(picture)
    const file = rune && RUNE_CLIPS[rune.rune as RuneId]
    if (file && clipsOn) setClip(rune)
    else if (rune) setSplash({ event: rune, id: Date.now() })
    // Online the others do not wait for my screen, so a clip makes way when I am needed.
    else if (game.online && view.actions.length > 0) setClip(null)
    soundsFor(events, ME).forEach(sound)
    if (before.view.phase.type === 'pick' && view.phase.type !== 'pick') {
      const picks = view.seats.map((p) => p.runes.at(-1)!)
      setReveal(picks)
      const mine = view.seats[ME].runes
      setEffect(SYNERGY_IDS.find((id) => synergyLevel(mine, id) > synergyLevel(mine.slice(0, -1), id)) ?? null)
    }
    const shout = events.map(asCall).findLast((c) => c !== null)
    if (shout) setCall({ ...shout, id: Date.now() })
  }, [step, view, game.online, playSong, clipsOn, sound])

  const { nextBot } = game
  useEffect(() => {
    if (leaving || reveal || riding || clip) return
    const action = nextBot?.()
    if (!action) return
    const quick = view.phase.type !== 'turn'
    const pause = splash ? 900 : 0
    const timer = setTimeout(() => send(action), pause + (view.phase.type === 'pick' ? 60 : quick ? 350 : 600 + Math.random() * 500))
    return () => clearTimeout(timer)
  }, [view, nextBot, send, leaving, reveal, riding, splash, clip])

  // My own music plays through the match, and makes way for rune songs and clips.
  useEffect(() => { music.setMatch(true); return () => { music.setMatch(false); music.hold('rune', false) } }, [])
  const runeMusic = song !== null || clip !== null || riding
  useEffect(() => music.hold('rune', runeMusic), [runeMusic])
  // Get the files for the runes in play ahead of time, so they start at once.
  const media = useMedia()
  const inPlay = view.seats.flatMap((p) => p.runes).join()
  useEffect(() => { if (inPlay) media.prepare(inPlay.split(',') as RuneId[]) }, [media, inPlay])
  // YouTube stands in for files that are missing.
  useEffect(() => { if (view.mode === 'rune') sharedScreen().prepare() }, [view.mode])

  // Answers for the player when time runs out.
  const automatic = useMemo(() => autoAnswer(view, ask), [view, ask])
  useEffect(() => {
    if (!automatic || leaving || reveal || choosing || clip) return
    if (game.online && automatic.after > 0) return // the server keeps the time
    const timer = setTimeout(() => act(automatic.action), automatic.after)
    return () => clearTimeout(timer)
  }, [automatic, act, leaving, reveal, choosing, clip, game.online])

  // Practice keeps the same time as an online table.
  const clock = useRef(new PracticeClock())
  const [practiceTime, setPracticeTime] = useState<{ at: number; spare: number } | null>(null)
  const { phase } = view
  const deciding = !game.online && !automatic && view.actions.length > 0 && phase.type !== 'pick'
  const decision = deciding ? `${phase.type}|${view.seats[ME].discards.length}|${phase.type === 'claim' ? `${phase.tile}${phase.source}` : ''}` : ''
  const stopped = covered || leaving || riding || reveal !== null || clip !== null
  useEffect(() => {
    if (!game.online) setPracticeTime(clock.current.update({ hand: view.handNo, key: decision, type: phase.type }, Date.now(), stopped))
  }, [game.online, view.handNo, decision, phase.type, stopped])
  useEffect(() => {
    if (!practiceTime || !decision) return
    const timer = setTimeout(() => act(timeoutAction(view)), Math.max(0, practiceTime.at - Date.now()))
    return () => clearTimeout(timer)
  }, [practiceTime, decision, view, act])
  const deadline = game.online ? game.deadline : decision ? practiceTime?.at : null
  const spare = (game.online ? game.spare : practiceTime?.spare) ?? 0

  // 美國麻雀俠 and 歐洲麻雀 can ask the player for tiles.
  useEffect(() => {
    if (view.phase.type !== 'give' || !view.actions.length) return
    const swap = view.phase.reason === 'swap'
    setChoosing({ hint: swap ? 'give3' : 'give1', count: swap ? 3 : 1, forced: true, done: (tiles) => ({ type: 'give', seat: ME, tiles }) })
  }, [view])

  // The FIRM button is only there for 5 seconds after a 碰.
  const canFirm = view.actions.some((a) => a.type === 'firm')
  useEffect(() => {
    setFirmOpen(canFirm)
    if (!canFirm) return
    const timer = setTimeout(() => setFirmOpen(false), 5000)
    return () => clearTimeout(timer)
  }, [canFirm, view.phase, view.hand.length])

  useEffect(() => {
    if (!splash) return
    const timer = setTimeout(() => setSplash(null), splash.event.rune === 'C7' || splash.event.rune === 'A6' ? 1900 : 1500)
    return () => clearTimeout(timer)
  }, [splash])
  useEffect(() => {
    if (!reveal) return
    const timer = setTimeout(() => { setReveal(null); setEffect(null) }, effect ? 3400 : 2300)
    return () => clearTimeout(timer)
  }, [reveal, effect])

  useEffect(() => {
    if (!call) return
    const timer = setTimeout(() => setCall(null), 1100)
    return () => clearTimeout(timer)
  }, [call])

  const { sorted, drawn } = sortForDisplay(view.hand, view.drawn)
  const tiles = drawn === null ? sorted : [...sorted, drawn]
  const canDiscard = view.actions.some((a) => a.type === 'discard')
  const playable = view.actions.filter((a) => isRuneCard(a) !== null)
  const choices = view.actions.filter((a) => !['discard', 'pick', 'reroll', 'give', 'snatch', 'firm'].includes(a.type) && isRuneCard(a) === null)
  const canSnatch = view.actions.some((a) => a.type === 'snatch')
  const locked = view.seats[ME].shown
  const asking = automatic?.after !== 0

  const playCard = (action: SeatAction) => {
    const need = (hint: TextKey, count: number) => {
      setChoosing({ hint, count, done: (tiles) => ({ ...action, tiles }) as Action })
      setChosen([])
      setInfo(null)
    }
    if (action.type === 'swap') need('swapHint', 3)
    else if (action.type === 'reveal') need('revealHint', 2)
    else if (action.type === 'emigrate') need('emigrateHint', 3)
    else if (action.type === 'carousel') {
      setInfo(null)
      setRiding(true)
      game.startRide?.()
      setRides(rides + 1) // restarts the song even if it was already playing
      setRideStart(songsOn ? null : performance.now())
      if (songsOn) setSong('D6')
    } else act(action)
  }

  const press = (tile: TileId) => {
    if (choosing) {
      if (locked.includes(tile)) return
      setChosen(chosen.includes(tile) ? chosen.filter((x) => x !== tile) : chosen.length < choosing.count ? [...chosen, tile] : chosen)
      return
    }
    if (locked.includes(tile)) return
    if (canDiscard && onTileTap(settings.discard, tile, selected) === 'discard') act({ type: 'discard', seat: ME, tile })
    else {
      setSelected(selected === tile ? null : tile)
      sound('tap')
    }
  }

  // Turning songs down to nothing stops the one that is playing.
  useEffect(() => { if (!songsOn && !riding) setSong(null) }, [songsOn, riding])

  const turnBegan = useRef(0)
  useEffect(() => { turnBegan.current = Date.now() }, [view.drawn])
  /** Taps on bare table only: buttons, tiles, cards and dialogs handle their own. */
  const tapTable = (e: React.MouseEvent) => {
    if ((e.target as Element).closest('button, a, label, input, .overlay, .popover, .reveal, .song, .plate, .chat-back')) return
    if (choosing || reveal || riding || clip || leaving) return
    if (info || person !== null) { setInfo(null); setPerson(null); return }
    const what = onTableTap({ on: settings.tapTable, drawn: view.drawn !== null && locked.includes(view.drawn) ? null : view.drawn, selected, actions: view.actions.map((a) => a.type), sinceTurn: Date.now() - turnBegan.current })
    if (what === 'discard') act({ type: 'discard', seat: ME, tile: view.drawn! })
    if (what === 'deselect') setSelected(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return
      if (e.target instanceof HTMLElement && e.target.closest('.settings-overlay')) return
      if (leaving || riding || reveal || clip || (view.phase.type !== 'turn' && view.phase.type !== 'claim' && !choosing)) return
      if (choosing) {
        if (e.key === 'Escape' && !choosing.forced) setChoosing(null)
        if (e.key === 'Enter' && chosen.length === choosing.count) { act(choosing.done(chosen)); return }
        if (e.key === ' ' && selected !== null) { e.preventDefault(); press(selected); return }
        if (e.key === 'Enter') return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const at = selected === null ? (e.key === 'ArrowLeft' ? 0 : -1) : tiles.indexOf(selected)
        setSelected(tiles[(at + (e.key === 'ArrowLeft' ? -1 : 1) + tiles.length) % tiles.length])
        e.preventDefault()
      } else if (e.key === 'Enter' && selected !== null && canDiscard) act({ type: 'discard', seat: ME, tile: selected })
      else if (/^[1-9]$/.test(e.key) && choices[Number(e.key) - 1]) act(choices[Number(e.key) - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const glow = selected === null ? null : kindOf(selected)
  const lastDiscard = view.phase.type === 'claim' && view.phase.source === 'discard' ? view.phase.tile : null
  const active = view.phase.type === 'turn' ? view.phase.seat : null

  return (
    <div className="room" onClick={tapTable}>
      <div className="stage" style={{ width: STAGE.width, height: STAGE.height, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="felt" />
        <div className="corner">
          <button onClick={() => setLeaving(true)}>{t('leave')}</button>
          <button onClick={onRules}>{t('faanTable')}</button>
          {view.mode === 'rune' && <button onClick={onBook}>{t('runeBook')}</button>}
          <button onClick={onSettings}>{t('settings')}</button>
        </div>

        {people && <ChatButton lang={lang} saidAt={saidAt} onOpen={() => setTalking(true)} />}
        {people && <ChatBubbles lang={lang} settings={settings} />}

        <Centre view={view} lang={lang} active={active} />
        {SIDES.map((side, seat) => (
          <div key={side} className={`river ${side}`}>
            {view.seats[seat].discards.map((id) => (
              <Tile key={id} id={id} className={`${id === lastDiscard ? 'latest' : ''} ${kindOf(id) === glow ? 'same' : ''}`} />
            ))}
          </div>
        ))}

        {SIDES.map((side, i) => <Plate key={side} side={side} seat={i as Seat} view={view} lang={lang} active={active === i} onRune={(rune) => { setPerson(null); setInfo({ seat: i as Seat, rune }) }} onPerson={() => { setInfo(null); setPerson(person === i ? null : i as Seat) }} />)}
        {SIDES.slice(1).map((side, i) => <Opponent key={side} side={side} seat={(i + 1) as Seat} view={view} />)}

        <div className="mine">
          <div className="hand">
            {tiles.map((id) => (
              <button key={id} className={`pick ${selected === id && !choosing ? 'up' : ''} ${chosen.includes(id) ? 'up chosen' : ''} ${choosing && selected === id ? 'cursor' : ''} ${locked.includes(id) ? 'locked' : ''} ${id === drawn ? 'drawn' : ''}`} aria-pressed={selected === id || chosen.includes(id)} aria-label={tileName(kindOf(id), lang)} onClick={() => press(id)}>
                <Tile id={id} />
                {choosing && choosing.count > 1 && chosen.includes(id) && <em>{chosen.indexOf(id) + 1}</em>}
              </button>
            ))}
          </div>
          <Melds melds={view.seats[ME].melds} />
        </div>

        <div className="actions" aria-live="polite">
          {deadline && view.actions.length > 0 && view.phase.type !== 'pick' && !riding && <Countdown key={deadline} seconds={Math.max(0, (deadline - Date.now()) / 1000)} spare={spare / 1000} />}
          {choosing ? (
            <>
              <span className="nudge">{t(choosing.hint)} {chosen.length}/{choosing.count}</span>
              {!choosing.forced && <button className="act pass" onClick={() => { setChoosing(null); setChosen([]) }}>{t('cancel')}</button>}
              <button className="act" disabled={chosen.length !== choosing.count} onClick={() => act(choosing.done(chosen))}>{t('confirm')}</button>
            </>
          ) : riding || reveal || !asking ? null : (choices.length > 0 || firmOpen || canSnatch) ? (
            <>
              {view.phase.type === 'steal' && <span className="nudge">{t('stealAsk')}</span>}
              {!game.online && automatic && automatic.after > 0 && <Countdown key={step.id} seconds={automatic.after / 1000} />}
              {firmOpen && <button className="act win" onClick={() => act({ type: 'firm', seat: ME })}>{t('firm')}</button>}
              {canSnatch && <button className="act rune-act" onClick={() => setChoosing({ hint: 'snatchHint', count: 1, done: ([tile]) => ({ type: 'snatch', seat: ME, tile }) })}><RuneTile id="C4" size="mini" />{t('snatch')}</button>}
              {choices.map((a, i) => <ActionButton key={i} action={a} view={view} lang={lang} index={i} onClick={() => act(a)} />)}
            </>
          ) : canDiscard && <span className="nudge">{selected === null ? t(settings.discard === 'single' ? 'hintOnce' : 'hint') : null}{selected !== null && <button className="act discard" onClick={() => press(selected)}>{t('discard')} {tileName(kindOf(selected), lang)}</button>}</span>}
        </div>

        {view.seats[ME].runes.length > 0 && (
          <div className="my-runes">
            {view.seats[ME].runes.map((id) => (
              <button key={id} className={playable.some((a) => isRuneCard(a) === id) ? 'ready' : ''} aria-label={pick(RUNE_TEXT[id].name, lang)} title={pick(RUNE_TEXT[id].name, lang)} onClick={() => setInfo(info?.rune === id && info.seat === ME ? null : { seat: ME, rune: id })}><RuneTile id={id} /><small>{pick(RUNE_TEXT[id].name, lang)}</small></button>
            ))}
            <div className="tracker">{SYNERGY_IDS.filter((id) => SYNERGIES[id].runes.some((x) => view.seats[ME].runes.includes(x))).map((id) => <SynergyChip key={id} id={id} runes={view.seats[ME].runes} lang={lang} />)}</div>
          </div>
        )}
        {info && !choosing && (
          <RuneInfoCard id={info.rune} runes={view.seats[info.seat].runes} lang={lang} owner={names[info.seat]} onClose={() => setInfo(null)}>
            {info.rune === 'C1' && view.seats[info.seat].target !== null && <p className="lit">→ {names[view.seats[info.seat].target!]}</p>}
            {info.seat === ME && info.rune === 'A2' && <label><input type="checkbox" checked={ask.flowers} onChange={(e) => setAsk({ ...ask, flowers: e.target.checked })} /> {t('ask')}</label>}
            {info.seat === ME && info.rune === 'C4' && <label><input type="checkbox" checked={ask.grab} onChange={(e) => setAsk({ ...ask, grab: e.target.checked })} /> {t('ask')}</label>}
            {info.seat === ME && <div className="row">{playable.filter((a) => isRuneCard(a) === info.rune).map((a, i) => (
              <button key={i} className="primary" onClick={() => playCard(a)}>{a.type === 'ban' ? `${t('banned')}${suitName(a.suit, lang)}` : t('use')}</button>
            ))}</div>}
          </RuneInfoCard>
        )}
        {person !== null && people?.seats[person] && <MiniProfile key={person} id={people.seats[person].id} name={people.seats[person].name} icon={people.seats[person].icon} find={people.find} muted={people.muted.includes(people.seats[person].id ?? '')} onMute={person === ME ? undefined : people.mute} lang={lang} onClose={() => setPerson(null)} />}
        {splash && !reveal && <RuneSplash key={`splash${splash.id}`} event={splash.event} lang={lang} />}
        {view.phase.type === 'pick' && !reveal && <PickScreen key={view.dealerTerm} view={view} lang={lang} seconds={game.deadline ? Math.max(0, (game.deadline - Date.now()) / 1000) : 20} onReroll={() => act({ type: 'reroll', seat: ME })} onPick={(rune, target) => act({ type: 'pick', seat: ME, rune, ...(target !== undefined && { target }) })} />}
        {view.phase.type === 'pick' && view.phase.picked[ME] && !reveal && <div className="overlay inner"><p className="nudge">{t('waiting')}</p></div>}
        {reveal && <PickReveal runes={reveal} lang={lang} />}
        {reveal && effect && <SynergyEffect id={effect} name={pick(SYNERGY_TEXT[effect].name, lang)} />}
        {riding && <Carousel lang={lang} startedAt={rideStart} onDone={(score) => { setRiding(false); act({ type: 'carousel', seat: ME, score }) }} />}
        {clip && <ClipCard rune={clip.rune as RuneId} clip={RUNE_CLIPS[clip.rune as RuneId]!} volume={settings.clipVolume} title={shoutFor(clip.rune) ?? pick(RUNE_TEXT[clip.rune as RuneId].name, lang)} owner={names[clip.seat]} skip={t('skip')} onDone={() => setClip(null)} />}
        {call && !clip && <div key={`call${call.id}`} className={`call ${SIDES[call.seat]}`}>{t(call.key)}</div>}
        {view.phase.type === 'handOver' && !clip && <HandOver view={view} lang={lang} waiting={game.waiting ?? false} onNext={() => act({ type: 'next' })} />}
        {view.phase.type === 'matchOver' && <MatchOver view={view} places={view.phase.places} lang={lang} online={game.online} rank={rank} onAgain={onAgain} onHome={onHome} />}
        {leaving && (
          <div className="overlay inner"><section className="sheet" role="alertdialog" aria-modal="true">
            <h2>{t('leaveAsk')}</h2>
            {rank !== undefined && view.phase.type !== 'matchOver' && <p className="tagline">{t('leaveRanked')}</p>}
            <div className="row"><button onClick={() => setLeaving(false)} autoFocus>{t('close')}</button><button className="primary" onClick={onHome}>{t('leave')}</button></div>
          </section></div>
        )}
      </div>
      {portrait && <PortraitCard rune={portrait} clip={PORTRAITS[portrait]!} caption={t('umbrella')} onDone={() => setPortrait(null)} />}
      {talking && people && <ChatMenu lang={lang} onClose={closeChat} onSay={(line) => { people.say(line); setSaidAt(Date.now()); setTalking(false) }} />}
      {view.mode === 'rune' && (songsOn || clipsOn) && !song && !clip && <UnlockSongs lang={lang} />}
      {song && (
        <SongCard key={song === 'D6' ? `D6-${rides}` : song} rune={song} clip={SONG_CLIPS[song]!} volume={settings.songVolume} stop={t('skip')} paused={clip !== null}
          onStart={(position) => { if (riding && song === 'D6') setRideStart(performance.now() - (position - SONG_CLIPS.D6!.start) * 1000) }}
          onDone={() => { setSong(null); if (riding) setRideStart((at) => at ?? performance.now()) }} />
      )}
      <p className="rotate"><span>📱</span>{t('rotate')}</p>
    </div>
  )
}

function asCall(e: GameEvent): Omit<Call, 'id'> | null {
  if (e.type === 'chow' || e.type === 'pong' || e.type === 'kong') return { seat: e.seat, key: e.type }
  if (e.type === 'handOver' && e.result.type === 'win') return { seat: e.result.winner, key: e.result.discarder === null ? 'selfWin' : 'win' }
  return null
}

function useStageScale(): number {
  const measure = () => Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height)
  const [scale, setScale] = useState(measure)
  const frame = useRef(0)
  useEffect(() => {
    const onResize = () => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => setScale(measure())) }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return scale
}

function Centre({ view, lang, active }: { view: PlayerView; lang: Lang; active: Seat | null }) {
  const t = translate(lang)
  return (
    <div className="centre">
      {SIDES.map((side, i) => <span key={side} className={`wind ${side} ${active === i ? 'on' : ''}`}>{pick(WINDS[view.seats[i].wind], lang)}</span>)}
      {view.bans.length > 0 && <em className="ban">{view.bans.map((b) => `${t('banned')}${suitName(b.suit, lang)}`).join(' ')}</em>}
      <div className="round"><b>{pick(WINDS[view.roundWind], lang)}{lang === 'zh' ? '圈' : ''} {(view.dealerTerm % 4) + 1}</b><span>{t('wall')} <strong>{view.wallCount}</strong></span></div>
    </div>
  )
}

function Plate({ side, seat, view, lang, active, onRune, onPerson }: { side: string; seat: Seat; view: PlayerView; lang: Lang; active: boolean; onRune: (rune: RuneId) => void; onPerson: () => void }) {
  const p = view.seats[seat]
  const t = translate(lang)
  const names = useNames(lang)
  const person = usePeople()?.seats[seat]
  const doubled = synergyLevel(p.runes, 'flowers') > 0
  return (
    <div className={`plate ${side} ${active ? 'on' : ''}`}>
      <div className="who">{person && <button className="who-icon" aria-label={`${t('profileOf')} ${person.name}`} onClick={onPerson}><PlayerIcon id={person.icon} /></button>}{view.dealer === seat && <i>{t('dealer')}</i>}<span>{names[seat]}</span>{p.frozen > 0 && <i className="ice">{t('frozen')} {p.frozen}</i>}</div>
      <strong>{p.points}</strong>
      <div className="flowers">{p.flowers.map((id) => <Tile key={id} id={id} className={`${(kindOf(id) - 34) % 4 === p.wind ? 'own' : ''} ${doubled && p.late.includes(id) ? 'late' : ''}`} />)}</div>
      {seat !== ME && p.runes.length > 0 && <div className="runes">{p.runes.map((id) => <button key={id} aria-label={pick(RUNE_TEXT[id].name, lang)} title={pick(RUNE_TEXT[id].name, lang)} onClick={() => onRune(id)}><RuneTile id={id} size="mini" /></button>)}</div>}
      {seat !== ME && SYNERGY_IDS.filter((id) => synergyLevel(p.runes, id) > 0).map((id) => <SynergyChip key={id} id={id} runes={p.runes} lang={lang} short />)}
    </div>
  )
}

function Opponent({ side, seat, view }: { side: string; seat: Seat; view: PlayerView }) {
  const p = view.seats[seat]
  return (
    <div className={`opponent ${side}`}>
      <div className="backs">{Array.from({ length: Math.max(0, p.handCount - p.shown.length) }, (_, i) => <TileBack key={i} />)}{p.shown.map((id) => <Tile key={id} id={id} />)}</div>
      <Melds melds={p.melds} />
    </div>
  )
}

const Melds = ({ melds }: { melds: TableMeld[] }) => (
  <div className="melds">
    {melds.map((m, i) => (
      <div key={i} className="meld">
        {m.tiles.map((id, j) => (m.concealed && (j === 0 || j === 3) ? <TileBack key={id} /> : <Tile key={id} id={id} className={id === m.claimed ? 'claimed' : ''} />))}
      </div>
    ))}
  </div>
)

function ActionButton({ action, view, lang, index, onClick }: { action: Action; view: PlayerView; lang: Lang; index: number; onClick: () => void }) {
  const key: TextKey = action.type === 'win' ? (view.phase.type === 'turn' ? 'selfWin' : 'win')
    : action.type === 'pass' && view.phase.type === 'peeked' ? 'leaveIt' : (action.type as TextKey)
  const claimed = view.phase.type === 'claim' ? view.phase.tile : null
  let preview: TileId[] = []
  if (action.type === 'chow' && claimed !== null) preview = [...action.tiles, claimed].sort((a, b) => a - b)
  if (action.type === 'takeFlower' || action.type === 'take') preview = [action.tile]
  if (action.type === 'peek') preview = [action.flower]
  if (action.type === 'pass' && view.phase.type === 'peeked') preview = view.phase.tiles ?? []
  if (action.type === 'kong' && action.kind !== undefined) preview = [action.kind * 4]
  return (
    <button className={`act ${action.type}`} onClick={onClick}>
      {translate(lang)(key)}
      {preview.length > 0 && <span className="preview">{preview.map((id) => <Tile key={id} id={id} />)}</span>}
      <kbd>{index + 1}</kbd>
    </button>
  )
}

const suitName = (suit: number, lang: Lang) => (lang === 'zh' ? '筒索萬'[suit] : [' dots', ' bamboo', ' characters'][suit])

const shoutFor = (rune: RuneId | 'steal'): string | null => (rune === 'C7' ? 'SIUUUUUUU!' : rune === 'A6' ? '咁撚FIRM！' : rune === 'C3' ? '唔好！' : null)

function RuneSplash({ event, lang }: { event: RuneEvent; lang: Lang }) {
  const names = useNames(lang)
  const name = (seat: Seat) => names[seat]
  const { rune, seat, target, amount, suit } = event
  const loud = shoutFor(rune)
  return (
    <div className={`splash ${loud ? 'loud' : ''}`} aria-live="polite">
      {rune !== 'steal' && <RuneTile id={rune} size="large" />}
      <div>
        <strong>{loud ?? (rune === 'steal' ? translate(lang)('steal') : pick(RUNE_TEXT[rune].name, lang))}</strong>
        <span>{name(seat)}{target !== undefined && ` → ${name(target)}`}{amount ? ` +${amount}` : ''}{suit !== undefined && ` · ${translate(lang)('banned')}${suitName(suit, lang)}`}</span>
      </div>
    </div>
  )
}

function HandOver({ view, lang, waiting, onNext }: { view: PlayerView; lang: Lang; waiting: boolean; onNext: () => void }) {
  const t = translate(lang)
  const names = useNames(lang)
  const [open, setOpen] = useState(false)
  useEffect(() => { const timer = setTimeout(() => setOpen(true), 900); return () => clearTimeout(timer) }, [])
  if (view.phase.type !== 'handOver' || !open) return null
  const { result, winningHand } = view.phase
  const name = (seat: Seat) => names[seat]
  const lastHand = view.dealerTerm + 1 === view.terms && !view.stolen && !(result.type === 'win' && result.winner === view.dealer)
  return (
    <div className="overlay inner"><section className="sheet result" role="dialog" aria-modal="true">
      {result.type === 'draw' ? <><h2>{t('drawn')}</h2><p>{t('drawnNote')}</p></> : (
        <>
          <header>
            <h2>{name(result.winner)} <em>{t(result.discarder === null && result.winTile !== null ? 'selfWin' : 'win')}</em></h2>
            <p className="big">{result.score.faan}<small>番</small></p>
            {result.score.faan > handFaan(result.score) && <p className="paid">{t('handOnly')} {handFaan(result.score)}番 + {t('runeExtra')} {result.score.faan - handFaan(result.score)}番</p>}
            {result.paidFaan !== undefined && result.paidFaan !== result.score.faan && <p className="paid">{t('paid')} <b>{result.paidFaan}番</b></p>}
          </header>
          <p>{result.discarder === null ? t('allPay') : `${name(result.discarder)} ${t('discardedBy')}`}</p>
          <div className="shown">
            <div className="meld">{(winningHand ?? []).filter((id) => id !== result.winTile).sort((a, b) => a - b).map((id) => <Tile key={id} id={id} />)}</div>
            <Melds melds={view.seats[result.winner].melds} />
            {result.winTile !== null && <Tile id={result.winTile} className="latest" />}
          </div>
          <ul className="patterns">{result.score.patterns.map((p) => <li key={p.id} className={p.id in RUNE_TEXT ? 'from-rune' : ''}><span>{patternName(p.id, lang)}</span><b>{p.faan}</b></li>)}</ul>
          {result.adjustments && result.adjustments.length > 0 && <ul className="patterns">{result.adjustments.map((a) => <li key={a.rune + a.seat} className="cut"><span>{pick(RUNE_TEXT[a.rune].name, lang)} ({name(a.seat)})</span>{a.tiles?.map((id) => <Tile key={id} id={id} />)}<b>{a.from}→{a.to}</b></li>)}</ul>}
          {result.comeback !== undefined && <p className="lit">{name(result.comeback)} · {t('comeback')}</p>}
        </>
      )}
      <ol className="changes">{result.change.map((n, seat) => <li key={seat}><span>{name(seat as Seat)}</span><b className={n > 0 ? 'plus' : n < 0 ? 'minus' : ''}>{n > 0 ? '+' : ''}{n}</b><small>{view.seats[seat].points}</small></li>)}</ol>
      <button className="primary" autoFocus disabled={waiting} onClick={onNext}>{t(waiting ? 'waiting' : lastHand ? 'result' : 'next')}</button>
    </section></div>
  )
}

function RankChange({ move, lang }: { move: RankMove; lang: Lang }) {
  const t = translate(lang)
  const { before, after } = move
  const change = after - before
  const [was, now] = [rankOf(before), rankOf(after)]
  const news = now.tier > was.tier ? 'promoted' : after > before && now.division !== was.division ? 'movedUp' : after < before && (now.tier !== was.tier || now.division !== was.division) ? 'movedDown' : null
  return <div className="rank-change"><RankLine points={after} lang={lang} unranked="" size={74} /><div><b className={change < 0 ? 'minus' : 'plus'}>{signed(change)} LP</b>{news && <small>{t(news)}</small>}</div></div>
}

function MatchOver({ view, places, lang, online, rank, onAgain, onHome }: { rank?: RankMove | null; view: PlayerView; places: number[]; lang: Lang; online: boolean; onAgain: () => void; onHome: () => void }) {
  const t = translate(lang)
  const names = useNames(lang)
  const order = ([0, 1, 2, 3] as Seat[]).sort((a, b) => places[a] - places[b])
  return (
    <div className="overlay inner"><section className="sheet final" role="dialog" aria-modal="true">
      <h2>{t('finalTitle')}</h2>
      <ol>{order.map((seat) => <li key={seat} className={seat === ME ? 'me' : ''}><i>{places[seat]}</i><span>{names[seat]}</span><b>{view.seats[seat].points} {t('points')}</b></li>)}</ol>
      {rank === null && <p className="tagline">{t('countingLp')}</p>}
      {rank && <RankChange move={rank} lang={lang} />}
      {rank === undefined
        ? <div className="row"><button onClick={onHome}>{t('home')}</button><button className="primary" autoFocus onClick={onAgain}>{t(online ? 'backToRoom' : 'again')}</button></div>
        : <div className="row"><button className="primary" autoFocus onClick={onHome}>{t('home')}</button></div>}
    </section></div>
  )
}

import { payout } from './points.ts'
import { randomFrom, shuffle } from './random.ts'
import { areNeighbours, offerable, RUNE_IDS, RUNE_TYPES, tileBonus } from './runes.ts'
import type { RuneId, RuneType } from './runes.ts'
import { addLines, handFaan, scoreFlowers, scoreHand } from './score.ts'
import type { Pattern, Score } from './score.ts'
import {
  after, B5_PAYMENT, cloneState, flowerCount, freshHand, has, matchUsesLeft, seatWind, SEATS, spend, synergy, turnsFrom, unlocked, usesLeft,
} from './state.ts'
import type { Adjustment, ClaimSource, DrawSource, GameEvent, HandResult, MatchState, PhaseOf, SeatAction } from './state.ts'
import { isFlower, kindOf, meldKinds, suitOf, TILE_COUNT } from './tiles.ts'
import type { Kind, Seat, TileId } from './tiles.ts'

type Events = GameEvent[]
const NORTH = 30

// ---------------------------------------------------------------- turns

/** `before` is the state 遲了悔改 would return to. */
export function discard(s: MatchState, seat: Seat, tile: TileId, before: MatchState, events: Events) {
  const me = s.seats[seat]
  const kind = kindOf(tile)
  me.hand = me.hand.filter((t) => t !== tile).sort((a, b) => a - b)
  me.discards.push(tile)
  me.discardsMade++
  s.discardCount++
  s.undo = canUndo(s, seat) ? { seat, kind: 'discard', before: { ...before, undo: null } } : null
  events.push({ type: 'discard', seat, tile })

  const previous = s.lastDiscard
  s.lastDiscard = { seat, kind }
  if (has(me, 'A1') && usesLeft(me, 'A1', 2) && previous?.kind === kind && after(previous.seat) === seat) {
    spend(me, 'A1')
    const amount = transfer(s, previous.seat, seat, synergy(me, 'animals') ? 4 : 2)
    events.push({ type: 'rune', seat, rune: 'A1', target: previous.seat, amount })
  }
  if (has(me, 'B2') && kind === NORTH && me.frozen === 0 && SEATS.some((x) => x !== seat && s.seats[x].frozen === 0 && s.seats[x].flowers.length > 0)) {
    s.phase = { type: 'flowerPick', seat, tile }
    return
  }
  openClaims(s, seat, tile, 'discard', events)
}

export const canUndo = (s: MatchState, seat: Seat) =>
  has(s.seats[seat], 'B4') && matchUsesLeft(s.seats[seat], 'B4', synergy(s.seats[seat], 'trio') ? 2 : 1)

/** Moves on to `seat`, skipping frozen players and offering 花心蘿蔔 first. */
function advance(s: MatchState, seat: Seat, events: Events) {
  s.firm = null
  while (s.seats[seat].frozen > 0) {
    s.seats[seat].frozen--
    seat = after(seat)
  }
  if (s.wall.length === 0) return endDrawn(s, events)
  const asking = SEATS.map((i) => after(seat, i)).filter((x) => has(s.seats[x], 'A2') && s.seats[x].flowers.length > 0 && s.seats[x].frozen === 0)
  if (asking.length > 0) s.phase = { type: 'beforeDraw', next: seat, asking }
  else draw(s, seat, events)
}

export function draw(s: MatchState, seat: Seat, events: Events, source: DrawSource = 'wall') {
  const tile = pull(s, seat, source === 'kong', events)
  if (tile !== null) startTurn(s, seat, tile, source)
}

export function startTurn(s: MatchState, seat: Seat, drawn: TileId | null, source: DrawSource) {
  s.phase = { type: 'turn', seat, drawn, source }
}

/** Moves one tile into a hand, setting flowers aside. Returns null if that ended the hand. */
export function pull(s: MatchState, seat: Seat, fromEnd: boolean, events: Events): TileId | null {
  for (;;) {
    const tile = fromEnd ? s.wall.pop() : s.wall.shift()
    if (tile === undefined) { endDrawn(s, events); return null }
    if (!isFlower(tile)) {
      s.seats[seat].hand.push(tile)
      events.push({ type: 'draw', seat })
      return tile
    }
    if (receiveFlower(s, seat, tile, events)) return null
    fromEnd = true
  }
}

/** Returns true if the eighth flower won the hand. */
export function receiveFlower(s: MatchState, seat: Seat, tile: TileId, events: Events): boolean {
  const me = s.seats[seat]
  me.flowers.push(tile)
  me.late.push(tile)
  me.hadFlower = true
  events.push({ type: 'flower', seat, tile })
  if (me.flowers.length < 8) return false
  finish(s, seat, null, null, flowerScore(s, seat), events)
  return true
}

export function declareKong(s: MatchState, seat: Seat, kind: Kind, events: Events) {
  const tiles = s.seats[seat].hand.filter((t) => kindOf(t) === kind)
  openClaims(s, seat, tiles[0], tiles.length === 4 ? 'concealedKong' : 'addedKong', events)
}

/** Runs once nobody has robbed the kong. */
function completeKong(s: MatchState, seat: Seat, tile: TileId, events: Events) {
  const me = s.seats[seat]
  const kind = kindOf(tile)
  const tiles = me.hand.filter((t) => kindOf(t) === kind)
  me.hand = me.hand.filter((t) => kindOf(t) !== kind)
  const index = me.melds.findIndex((m) => m.type === 'pong' && m.kind === kind)
  if (index >= 0) me.melds[index] = { ...me.melds[index], type: 'kong', tiles: [...me.melds[index].tiles, ...tiles] }
  else me.melds.push({ type: 'kong', kind, concealed: true, tiles, claimed: null, from: null })
  events.push({ type: 'kong', seat })
  draw(s, seat, events, 'kong')
}

// ---------------------------------------------------------------- claims

/** `next` is who draws if nobody claims. It differs from 下家 only after 阿修攞. */
export function openClaims(s: MatchState, from: Seat, tile: TileId, source: ClaimSource, events: Events, next: Seat = after(from)) {
  const options = SEATS.map((seat) => (seat === from ? undoOptions(s, seat, source) : claimOptions(s, seat, from, next, tile, source)))
  if (!s.config.holdClaims && options.every((o) => o.length === 0)) return nobodyClaims(s, from, next, tile, source, events)
  s.phase = { type: 'claim', from, next, tile, source, options, answers: [null, null, null, null] }
}

const undoOptions = (s: MatchState, seat: Seat, source: ClaimSource): SeatAction[] =>
  source === 'discard' && s.undo?.seat === seat && s.undo.kind === 'discard' ? [{ type: 'undo', seat }, { type: 'pass', seat }] : []

function claimOptions(s: MatchState, seat: Seat, from: Seat, next: Seat, tile: TileId, source: ClaimSource): SeatAction[] {
  const me = s.seats[seat]
  const actions: SeatAction[] = []
  if (claimWin(s, seat, tile, source)) actions.push({ type: 'win', seat })
  if (source === 'discard' && s.wall.length > 0 && me.frozen === 0) {
    const kind = kindOf(tile)
    const same = me.hand.filter((t) => kindOf(t) === kind)
    const free = unlocked(me)
    // After 上 or 碰 there must still be a tile that may be discarded.
    const canDiscardAfter = (used: TileId[]) => me.locked.length === 0 || free.some((t) => !used.includes(t))
    if (same.length >= 2 && canDiscardAfter(meldTiles(me.locked, same, 2))) actions.push({ type: 'pong', seat })
    if (same.length === 3) actions.push({ type: 'kong', seat })
    const across = seat === after(from, 2) && seat !== next && has(me, 'A4') && usesLeft(me, 'A4', synergy(me, 'trio') ? 2 : 1)
    if ((seat === next || across) && kind < 27) {
      for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
        if ((kind % 9) + Math.min(a, 0) < 0 || (kind % 9) + Math.max(b, 0) > 8) continue
        const [first] = meldTiles(me.locked, me.hand.filter((t) => kindOf(t) === kind + a), 1)
        const [second] = meldTiles(me.locked, me.hand.filter((t) => kindOf(t) === kind + b), 1)
        if (first === undefined || second === undefined || !canDiscardAfter([first, second])) continue
        actions.push({ type: 'chow', seat, tiles: [first, second], ...(across ? { across } : {}) })
      }
    }
    if (has(me, 'C4') && usesLeft(me, 'C4', synergy(me, 'trio') === 4 ? 2 : 1)) for (const t of free) actions.push({ type: 'snatch', seat, tile: t })
  }
  if (actions.length > 0) actions.push({ type: 'pass', seat })
  return actions
}

/** Locked tiles go into melds first, since they cannot be discarded. */
const meldTiles = (locked: TileId[], tiles: TileId[], count: number): TileId[] =>
  (locked.length === 0 ? tiles : [...tiles].sort((a, b) => Number(locked.includes(b)) - Number(locked.includes(a)))).slice(0, count)

/** 食糊 (nearest first) > 遲了悔改 > 阿修攞 > 碰/槓 > 上 > 上和你. */
function claimRank(action: SeatAction, from: Seat): number {
  switch (action.type) {
    case 'win': return 20 - turnsFrom(from, action.seat)
    case 'undo': return 10
    case 'snatch': return 9 - turnsFrom(from, action.seat)
    case 'pong': case 'kong': return 4
    case 'chow': return action.across ? 2 : 3
    default: return 0
  }
}

export function answerClaim(s: MatchState, phase: PhaseOf<'claim'>, action: SeatAction, before: MatchState, events: Events) {
  const { from, next, tile, source, options, answers } = phase
  answers[action.seat] = action
  let best: SeatAction | null = null
  for (const a of answers) if (a && a.type !== 'pass' && (!best || claimRank(a, from) > claimRank(best, from))) best = a
  const bestRank = best ? claimRank(best, from) : 0
  // Wait only for players who could still outrank the best answer so far.
  if (SEATS.some((x) => !answers[x] && options[x].some((a) => claimRank(a, from) > bestRank))) return
  if (!best) return nobodyClaims(s, from, next, tile, source, events)
  if (best.type === 'win') return finish(s, best.seat, from, tile, claimWin(s, best.seat, tile, source)!, events)
  if (best.type === 'undo') return undoDiscard(s, events)
  if (best.type === 'snatch') return snatch(s, best.seat, from, next, tile, best.tile, events)

  const discarder = s.seats[from]
  if (best.type !== 'kong' && has(discarder, 'C3') && usesLeft(discarder, 'C3', 1) && discarder.frozen === 0) {
    spend(discarder, 'C3')
    s.phase = { type: 'refuse', from, next, tile, claim: best }
    return
  }
  takeDiscard(s, from, tile, best, before, events)
}

export function nobodyClaims(s: MatchState, from: Seat, next: Seat, tile: TileId, source: ClaimSource, events: Events) {
  s.undo = null
  if (source !== 'discard') return completeKong(s, from, tile, events)
  if (s.firm?.seat === from && s.firm.left > 0) {
    s.firm.left--
    return draw(s, from, events)
  }
  advance(s, next, events)
}

export function takeDiscard(s: MatchState, from: Seat, tile: TileId, action: SeatAction, before: MatchState, events: Events) {
  if (action.type !== 'chow' && action.type !== 'pong' && action.type !== 'kong') throw new Error('Not a claim')
  const { seat, type } = action
  const me = s.seats[seat]
  const kind = kindOf(tile)
  const used = type === 'chow' ? action.tiles : meldTiles(me.locked, me.hand.filter((t) => kindOf(t) === kind), type === 'pong' ? 2 : 3)
  if (type === 'chow' && action.across) { spend(me, 'A4'); events.push({ type: 'rune', seat, rune: 'A4', target: from }) }
  s.seats[from].discards.pop()
  me.hand = me.hand.filter((t) => !used.includes(t))
  const tiles = [...used, tile].sort((a, b) => a - b)
  me.melds.push({ type, kind: kindOf(tiles[0]), concealed: false, tiles, claimed: tile, from })
  s.firm = null
  s.undo = type !== 'kong' && canUndo(s, seat) ? { seat, kind: 'claim', before: { ...before, undo: null } } : null
  events.push({ type, seat })
  if (type === 'kong') draw(s, seat, events, 'kong')
  else s.phase = { type: 'turn', seat, drawn: null, source: 'claim', afterPong: type === 'pong' }
}

function snatch(s: MatchState, seat: Seat, from: Seat, next: Seat, tile: TileId, own: TileId, events: Events) {
  const me = s.seats[seat]
  spend(me, 'C4')
  s.seats[from].discards.pop()
  me.hand = [...me.hand.filter((t) => t !== own), tile].sort((a, b) => a - b)
  me.discards.push(own)
  s.discardCount++
  s.lastDiscard = { seat, kind: kindOf(own) }
  s.firm = null
  s.undo = null
  events.push({ type: 'rune', seat, rune: 'C4', target: from }, { type: 'discard', seat, tile: own })
  openClaims(s, seat, own, 'discard', events, next)
}

function undoDiscard(s: MatchState, events: Events) {
  const { seat, before } = s.undo!
  Object.assign(s, cloneState(before))
  spend(s.seats[seat], 'B4')
  events.push({ type: 'rune', seat, rune: 'B4' })
}

/** Gives a claimed tile back and carries on as if the claim had been passed. */
export function undoClaim(s: MatchState, events: Events) {
  const claim = s.undo!.before.phase as PhaseOf<'claim'> | PhaseOf<'refuse'>
  undoDiscard(s, events)
  nobodyClaims(s, claim.from, claim.next, claim.tile, 'discard', events)
}

// ---------------------------------------------------------------- winning

export function ownWin(s: MatchState, seat: Seat): Score | null {
  if (s.phase.type !== 'turn' || s.phase.drawn === null) return null
  const { source, drawn } = s.phase
  return checkWin(s, seat, s.seats[seat].hand.map(kindOf), kindOf(drawn), {
    selfDraw: true, robKong: false, kongDraw: source === 'kong',
    heavenly: seat === s.dealer && source === 'deal' && s.discardCount === 0 && noMelds(s), earthly: false,
  })
}

function claimWin(s: MatchState, seat: Seat, tile: TileId, source: ClaimSource): Score | null {
  const kind = kindOf(tile)
  const score = checkWin(s, seat, [...s.seats[seat].hand.map(kindOf), kind], kind, {
    selfDraw: false, robKong: source !== 'discard', kongDraw: false, heavenly: false,
    earthly: source === 'discard' && s.discardCount === 1 && noMelds(s),
  })
  // Only 十三么 may rob a concealed kong.
  if (source === 'concealedKong' && score?.patterns[0].id !== 'thirteenOrphans') return null
  return score
}

const noMelds = (s: MatchState) => s.seats.every((p) => p.melds.length === 0)
type WinFlags = { selfDraw: boolean; robKong: boolean; kongDraw: boolean; heavenly: boolean; earthly: boolean }

function checkWin(s: MatchState, seat: Seat, concealed: Kind[], winTile: Kind, flags: WinFlags): Score | null {
  const me = s.seats[seat]
  if (me.frozen === 0 && s.bans.length > 0) {
    const held = [...concealed, ...me.melds.flatMap(meldKinds)]
    if (s.bans.some((ban) => ban.by !== seat && held.some((kind) => suitOf(kind) === ban.suit))) return null
  }
  const runes = me.runes.length > 0
  const score = scoreHand({
    concealed, winTile, melds: me.melds, flowers: me.flowers.map(kindOf), hadFlower: me.hadFlower,
    seatWind: seatWind(s.dealer, seat), roundWind: s.roundWind, lastTile: s.wall.length === 0, minFaan: s.config.minFaan, ...flags,
    ...(runes && {
      smallFormation: has(me, 'A7'), wildRed: has(me, 'D5') && seat === s.dealer,
      tileBonus: (kinds: Kind[]) => tileBonus(me.runes, kinds), extra: certainBonus(s, seat),
    }),
  })
  return score && handFaan(score) >= s.config.minFaan ? score : null
}

/** 番 from runes that do not depend on the tiles. */
function certainBonus(s: MatchState, seat: Seat): Pattern[] {
  const me = s.seats[seat]
  const lines: Pattern[] = []
  if (has(me, 'B1') && s.lastWinner === seat) lines.push({ id: 'B1', faan: 2 })
  if (me.locked.length > 0) lines.push({ id: 'B6', faan: me.locked.length / 2 })
  if (has(me, 'D2') && flowerCount(me) >= 6) lines.push({ id: 'D2', faan: 7 })
  return lines
}

export const flowerScore = (s: MatchState, seat: Seat): Score =>
  addLines(scoreFlowers(s.seats[seat].flowers.length)!, certainBonus(s, seat))

/** Moves points for a rune, with 我要挑你機 applied. Returns the amount moved. */
export function transfer(s: MatchState, from: Seat, to: Seat, amount: number): number {
  const moved = amount * multiplier(s, from, to)
  s.seats[from].points -= moved
  s.seats[to].points += moved
  return moved
}

function multiplier(s: MatchState, from: Seat, to: Seat): number {
  const winner = has(s.seats[to], 'D7') ? (to === s.dealer ? 3 : from === s.dealer ? 2 : 1) : 1
  const payer = has(s.seats[from], 'D7') && to === s.dealer ? 2 : 1
  return Math.max(winner, payer)
}

export function finish(s: MatchState, winner: Seat, discarder: Seat | null, winTile: TileId | null, score: Score, events: Events) {
  const start = s.seats.map((p) => p.points)
  const adjustments = winTile === null ? [] : adjust(s, winner, discarder, winTile, score.faan)
  const paidFaan = adjustments.at(-1)?.to ?? score.faan
  payout({ faan: paidFaan, winner, discarder, style: s.config.style }).forEach((points, seat) => {
    if (points < 0 && s.seats[seat].frozen === 0) transfer(s, seat as Seat, winner, -points)
  })

  let comeback: Seat | undefined
  if (discarder !== null) {
    const payer = s.seats[discarder]
    payer.dealIns++
    if (has(payer, 'B5') && payer.dealIns >= 3 && matchUsesLeft(payer, 'B5', 1)) {
      spend(payer, 'B5')
      comeback = discarder
      for (const x of SEATS) if (x !== discarder && s.seats[x].frozen === 0) transfer(s, x, discarder, B5_PAYMENT)
    }
  }
  const change = s.seats.map((p, i) => p.points - start[i])
  endHand(s, { type: 'win', winner, discarder, winTile, score, change, paidFaan, adjustments, ...(comeback !== undefined && { comeback }) }, events)
}

/** 超陰鼠, then the discarder's 指老虎, then their 花遮. Never below 1番. */
function adjust(s: MatchState, winner: Seat, discarder: Seat | null, winTile: TileId, faan: number): Adjustment[] {
  const list: Adjustment[] = []
  let now = faan
  const lower = (rune: RuneId, seat: Seat, to: number, tiles?: TileId[]) => {
    const next = Math.max(1, to)
    if (next < now) { list.push({ rune, seat, from: now, to: next, ...(tiles && { tiles }) }); now = next }
  }
  let end = s.wall.length
  for (const seat of SEATS) {
    if (seat === winner || !has(s.seats[seat], 'D1') || s.seats[winner].frozen > 0 || end < 2) continue
    const tiles = s.wall.slice(end - 2, end)
    end -= 2
    if (tiles.some((t) => areNeighbours(kindOf(winTile), kindOf(t)))) lower('D1', seat, now - 1, tiles)
  }
  if (discarder !== null) {
    const payer = s.seats[discarder]
    if (has(payer, 'C1') && (payer.target === winner || synergy(payer, 'animals') === 4)) lower('C1', discarder, Math.ceil(now / 2))
    if (has(payer, 'C2')) lower('C2', discarder, now - flowerCount(payer))
  }
  return list
}

export function endDrawn(s: MatchState, events: Events) {
  endHand(s, { type: 'draw', change: [0, 0, 0, 0] }, events)
}

function endHand(s: MatchState, result: HandResult, events: Events) {
  s.lastWinner = result.type === 'win' ? result.winner : null
  s.undo = null
  s.phase = { type: 'handOver', result }
  events.push({ type: 'handOver', result })
}

// ---------------------------------------------------------------- hands and match

const termsOf = (s: MatchState) => (s.config.length === 'east' ? 4 : 8)

export function nextHand(s: MatchState, result: HandResult, events: Events) {
  s.handNo++
  if (s.stolenFrom !== null) {
    // The 搶莊 hand was an extra one, so the real dealer now plays theirs.
    s.dealer = s.stolenFrom
    s.stolenFrom = null
    return beforeDeal(s, events)
  }
  if (result.type === 'win' && result.winner === s.dealer) return beforeDeal(s, events)
  if (s.dealerTerm + 1 === termsOf(s)) {
    const places = placesOf(s)
    s.phase = { type: 'matchOver', places }
    events.push({ type: 'matchOver', places })
    return
  }
  s.dealerTerm++
  s.dealer = after(s.dealer)
  s.roundWind = Math.floor(s.dealerTerm / 4)
  if (s.dealerTerm % 4 === 0) for (const p of s.seats) { p.dealIns = 0; delete p.usedMatch.B5 }
  startTerm(s, events)
}

/** Seat 0 always deals first, so seat order settles ties. */
function placesOf(s: MatchState): number[] {
  const order = [...SEATS].sort((a, b) => s.seats[b].points - s.seats[a].points || a - b)
  return SEATS.map((seat) => order.indexOf(seat) + 1)
}

/** Rune mode picks one type per dealer in 東風, and one per two dealers in 半莊. */
export function startTerm(s: MatchState, events: Events) {
  const every = termsOf(s) / 4
  if (s.config.mode !== 'rune' || s.dealerTerm % every !== 0) return beforeDeal(s, events)
  const runeType = RUNE_TYPES[s.dealerTerm / every]
  const offers = SEATS.map((seat) => offerFor(s, seat, runeType, []))
  s.phase = { type: 'pick', runeType, offers, shown: offers, rerolled: [false, false, false, false], picks: [null, null, null, null], targets: [null, null, null, null] }
}

export function offerFor(s: MatchState, seat: Seat, runeType: RuneType, shown: RuneId[]): RuneId[] {
  const me = s.seats[seat]
  const context = { seat, term: s.dealerTerm, terms: termsOf(s), runes: me.runes, stealLeft: matchUsesLeft(me, 'steal', 1) }
  const pool = RUNE_IDS.filter((r) => r[0] === runeType && offerable(r, context))
  const random = randomFrom(s.config.seed, 5000 + s.dealerTerm * 8 + seat * 2 + (shown.length > 0 ? 1 : 0))
  shuffle(pool, random)
  return [...pool.filter((r) => !shown.includes(r)), ...pool.filter((r) => shown.includes(r))].slice(0, 3)
}

export function finishPicks(s: MatchState, phase: PhaseOf<'pick'>, events: Events) {
  for (const seat of SEATS) {
    s.seats[seat].runes = [...s.seats[seat].runes, phase.picks[seat]!]
    if (phase.targets[seat] !== null) s.seats[seat].target = phase.targets[seat]
  }
  beforeDeal(s, events)
}

function beforeDeal(s: MatchState, events: Events) {
  const candidates = [1, 2, 3].map((i) => after(s.dealer, i)).filter((x) => synergy(s.seats[x], 'songs') && matchUsesLeft(s.seats[x], 'steal', 1))
  if (candidates.length > 0) s.phase = { type: 'steal', candidates, answers: [null, null, null, null] }
  else deal(s, events)
}

export function answerSteal(s: MatchState, phase: PhaseOf<'steal'>, seat: Seat, wants: boolean, events: Events) {
  phase.answers[seat] = wants
  if (phase.candidates.some((x) => phase.answers[x] === null)) return
  const thief = phase.candidates.find((x) => phase.answers[x])
  if (thief !== undefined) {
    spend(s.seats[thief], 'steal')
    s.stolenFrom = s.dealer
    s.dealer = thief
    events.push({ type: 'rune', seat: thief, rune: 'steal' })
  }
  deal(s, events)
}

export function deal(s: MatchState, events: Events) {
  s.wall = shuffle(Array.from({ length: TILE_COUNT }, (_, i) => i), randomFrom(s.config.seed, s.handNo))
  Object.assign(s, { spent: [], discardCount: 0, lastDiscard: null, bans: [], firm: null, undo: null })
  for (const p of s.seats) Object.assign(p, freshHand())
  events.push({ type: 'deal' })
  const order = SEATS.map((i) => after(s.dealer, i))
  for (const seat of order) s.seats[seat].hand = s.wall.splice(0, seat === s.dealer ? 14 : 13)
  for (const seat of order) {
    const me = s.seats[seat]
    for (let i = me.hand.findIndex(isFlower); i >= 0; i = me.hand.findIndex(isFlower)) {
      const [flower] = me.hand.splice(i, 1)
      me.flowers.push(flower)
      me.hadFlower = true
      me.hand.push(s.wall.pop()!)
      events.push({ type: 'flower', seat, tile: flower })
    }
    if (me.flowers.length === 8) return finish(s, seat, null, null, flowerScore(s, seat), events)
  }
  for (const seat of SEATS) if (seat !== s.dealer) s.seats[seat].hand.sort((a, b) => a - b)
  startTurn(s, s.dealer, s.seats[s.dealer].hand.at(-1)!, 'deal')
}

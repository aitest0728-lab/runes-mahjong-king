import { smallNeeded, tilesNeeded } from './distance.ts'
import type { PlayerView, SeatAction, Suit } from './match.ts'
import { SYNERGIES, SYNERGY_IDS } from './runes.ts'
import type { RuneId } from './runes.ts'
import { countKinds, EAST, isHonour, isTerminal, kindOf, RED, suitOf } from './tiles.ts'
import type { Kind, Meld, Seat, TileId } from './tiles.ts'

/** Extra tiles we would gladly spend to be worth one more 番, when below the minimum. */
const FAAN_COST = 1.6

/** Picks an action from what this seat can see. */
export function chooseAction(view: PlayerView): SeatAction {
  const { actions, me } = view
  const find = <T extends SeatAction['type']>(type: T) => actions.find((a): a is Extract<SeatAction, { type: T }> => a.type === type)
  const win = find('win') ?? find('flowerWin')
  if (win) return win
  const pass = find('pass')
  switch (view.phase.type) {
    case 'pick': return choosePick(view)
    case 'steal': return find('steal') ?? pass!
    case 'refuse': return find('refuse')!
    case 'claim': return chooseClaim(view)
    case 'flowerPick': return find('takeFlower') ?? pass!
    case 'beforeDraw': return choosePeek(view)
    case 'peeked': return chooseTake(view)
    case 'give': return { type: 'give', seat: me, tiles: worstTiles(view, view.phase.reason === 'swap' ? 3 : 1) }
    default: return chooseRunePlay(view) ?? chooseTurn(view)
  }
}

// ---------------------------------------------------------------- runes

/** Rough usefulness of each rune on its own. */
const RUNE_WORTH: Record<RuneId, number> = {
  A1: 2, A2: 3, A3: 4, A4: 4, A5: 5, A6: 4, A7: 5, B1: 4, B2: 2, B3: 4, B4: 2, B5: 3, B6: 4,
  C1: 3, C2: 4, C3: 3, C4: 5, C5: 4, C6: 4, C7: 6, D1: 3, D2: 3, D3: 4, D4: 4, D5: 6, D6: 6, D7: 6,
}

function choosePick(view: PlayerView): SeatAction {
  const { me } = view
  if (view.phase.type !== 'pick') throw new Error('Not picking')
  const held = view.seats[me].runes
  const worth = (rune: RuneId) => {
    let score = RUNE_WORTH[rune]
    for (const id of SYNERGY_IDS) {
      const group = SYNERGIES[id].runes
      if (group.includes(rune)) score += [0, 1.5, 4, 2][group.filter((r) => held.includes(r)).length]
    }
    return score
  }
  const best = [...view.phase.offer].sort((a, b) => worth(b) - worth(a))[0]
  if (view.phase.canReroll && worth(best) < 4) return { type: 'reroll', seat: me }
  if (best !== 'C1') return { type: 'pick', seat: me, rune: best }
  const leader = view.seats.map((p, i) => ({ i, points: p.points })).filter((x) => x.i !== me).sort((a, b) => b.points - a.points)[0]
  return { type: 'pick', seat: me, rune: best, target: leader.i as Seat }
}

function chooseRunePlay(view: PlayerView): SeatAction | null {
  const { me, actions, hand, wallCount } = view
  const melds = view.seats[me].melds
  const counts = countKinds(hand.map(kindOf))
  const cost = bestDiscard(view, counts, melds)
  for (const action of actions) {
    switch (action.type) {
      case 'firm': return action
      case 'ban': {
        // Ban the suit we hold most: opponents must throw it away, and it becomes safe for us to discard.
        const held = [0, 1, 2].map((suit) => hand.filter((t) => suitOf(kindOf(t)) === suit).length)
        return { ...action, suit: held.indexOf(Math.max(...held)) as Suit }
      }
      case 'swap': case 'emigrate':
        if (cost.cost >= 3) return { ...action, tiles: worstTiles(view, 3) }
        break
      case 'reveal': return { ...action, tiles: keepers(view, 2) }
      case 'redraw':
        if (cost.cost >= 1 && view.drawn !== null && cost.kind === kindOf(view.drawn)) return action
        break
      case 'carousel': return { ...action, score: (view.handNo * 7 + wallCount * 3 + view.seats[me].points + me) % 2 === 0 ? 80 : 40 }
      case 'siu':
        if (cost.cost > 1 && wallCount < 45) return action
        break
      case 'freeze':
        if (cost.cost <= 1 && wallCount < 28) return action
        break
    }
  }
  return null
}

function choosePeek(view: PlayerView): SeatAction {
  const pass = view.actions.find((a) => a.type === 'pass')!
  if (view.phase.type !== 'beforeDraw' || view.phase.next === view.me) return pass
  const { flowers, melds, wind, runes } = view.seats[view.me]
  if (runes.includes('D2') && flowers.length >= 3) return pass
  if (handCost(view, countKinds(view.hand.map(kindOf)), melds) > 2) return pass
  // Spend a flower that scores nothing, if there is one.
  const spare = flowers.find((f) => (kindOf(f) - 34) % 4 !== wind)
  return view.actions.find((a) => a.type === 'peek' && a.flower === spare) ?? pass
}

function chooseTake(view: PlayerView): SeatAction {
  const melds = view.seats[view.me].melds
  const counts = countKinds(view.hand.map(kindOf))
  let best = view.actions.find((a) => a.type === 'pass')!
  let bestCost = handCost(view, counts, melds) - 0.5
  for (const action of view.actions) {
    if (action.type !== 'take') continue
    const kind = kindOf(action.tile)
    if (kind >= 34) continue
    counts[kind]++
    const { cost } = bestDiscard(view, counts, melds)
    counts[kind]--
    if (cost < bestCost) { best = action; bestCost = cost }
  }
  return best
}

const freeTiles = (view: PlayerView): TileId[] => view.hand.filter((t) => !view.seats[view.me].shown.includes(t))

/** The tiles we would part with first. */
function worstTiles(view: PlayerView, count: number): TileId[] {
  const free = freeTiles(view)
  const counts = countKinds(view.hand.map(kindOf))
  const chosen: TileId[] = []
  while (chosen.length < count) {
    const allowed = new Set(free.filter((t) => !chosen.includes(t)).map(kindOf))
    const { kind } = bestDiscard(view, counts, view.seats[view.me].melds, allowed)
    chosen.push(free.find((t) => kindOf(t) === kind && !chosen.includes(t))!)
    counts[kind]--
  }
  return chosen
}

/** The tiles we are least likely to want to discard. */
function keepers(view: PlayerView, count: number): TileId[] {
  const free = freeTiles(view)
  const worst = worstTiles(view, free.length)
  return worst.slice(-count)
}

// ---------------------------------------------------------------- ordinary play

function chooseTurn(view: PlayerView): SeatAction {
  const melds = view.seats[view.me].melds
  const counts = countKinds(view.hand.map(kindOf))
  const allowed = new Set(freeTiles(view).map(kindOf))
  const { kind: discardKind, cost } = bestDiscard(view, counts, melds, allowed)

  for (const action of view.actions) {
    if (action.type !== 'kong') continue
    const kind = action.kind!
    const rest = counts.slice()
    const concealed = rest[kind] === 4
    rest[kind] = 0
    const after = concealed ? [...melds, { type: 'kong', kind, concealed: true } as Meld] : melds
    if (handCost(view, rest, after) <= cost) return action
  }
  return view.actions.find((a) => a.type === 'discard' && kindOf(a.tile) === discardKind)!
}

function chooseClaim(view: PlayerView): SeatAction {
  const pass = view.actions.find((a) => a.type === 'pass')!
  if (view.phase.type !== 'claim') return pass
  const melds = view.seats[view.me].melds
  const counts = countKinds(view.hand.map(kindOf))
  const claimed = kindOf(view.phase.tile)
  const now = handCost(view, counts, melds)
  let best = pass
  let bestCost = now - 0.5 // a claim has to be a real step forward
  for (const action of view.actions) {
    const rest = counts.slice()
    let meld: Meld
    if (action.type === 'chow') {
      const used = action.tiles.map(kindOf)
      used.forEach((kind) => rest[kind]--)
      meld = { type: 'chow', kind: Math.min(claimed, ...used), concealed: false }
    } else if (action.type === 'pong' || action.type === 'kong') {
      rest[claimed] -= action.type === 'pong' ? 2 : 3
      meld = { type: action.type, kind: claimed, concealed: false }
    } else continue
    const after = [...melds, meld]
    const cost = action.type === 'kong' ? handCost(view, rest, after) : bestDiscard(view, rest, after).cost
    if (cost < bestCost) { best = action; bestCost = cost }
  }
  if (view.actions.some((a) => a.type === 'snatch')) {
    counts[claimed]++
    const { kind, cost } = bestDiscard(view, counts, melds, new Set(freeTiles(view).map(kindOf)))
    // 阿修攞 keeps the hand closed, so it is worth a little more than a claim.
    if (kind !== claimed && cost < bestCost + 0.2 && cost < now - 0.5) best = view.actions.find((a) => a.type === 'snatch' && kindOf(a.tile) === kind) ?? best
  }
  return best
}

function bestDiscard(view: PlayerView, counts: number[], melds: Meld[], allowed?: Set<Kind>): { kind: Kind; cost: number } {
  let best = { kind: -1, cost: Infinity }
  let bestTotal = Infinity
  for (let kind = 0; kind < counts.length; kind++) {
    if (counts[kind] === 0 || (allowed && !allowed.has(kind))) continue
    counts[kind]--
    const cost = handCost(view, counts, melds)
    counts[kind]++
    const total = cost + 0.05 * keepValue(view, counts, kind) + danger(view, kind, cost)
    if (total < bestTotal) { best = { kind, cost }; bestTotal = total }
  }
  return best
}

/** Tiles still needed, plus a penalty when the plan is unlikely to reach the minimum 番. */
function handCost(view: PlayerView, counts: number[], melds: Meld[]): number {
  const { runes } = view.seats[view.me]
  const banned = view.bans.filter((b) => b.by !== view.me).map((b) => b.suit)
  const wilds = runes.includes('D5') && view.dealer === view.me ? counts[RED] : 0
  if (wilds > 0) { counts = counts.slice(); counts[RED] = 0 }
  const extra = steadyFaan(view, counts, melds)
  const short = (faan: number) => Math.max(0, view.minFaan - faan) * FAAN_COST
  const closed = melds.every((m) => m.concealed)

  let best = tilesNeeded(counts, melds.length, banned.length > 0 ? { without: banned[0] } : 'any') + short(extra + (closed ? 1.5 : 0.4))
  if (banned.length === 0 && melds.every((m) => m.type !== 'chow')) {
    best = Math.min(best, tilesNeeded(counts, melds.length, 'pongs') + short(3 + extra))
  }
  for (let suit = 0; suit < 3; suit++) {
    if (!banned.includes(suit as Suit) && melds.every((m) => isHonour(m.kind) || suitOf(m.kind) === suit)) {
      best = Math.min(best, tilesNeeded(counts, melds.length, { flush: suit }) + short(3 + extra))
    }
  }
  if (runes.includes('A7') && melds.length <= 2 && banned.length === 0) {
    // Pairs are slower to finish than sets, so treat this shape as a little further away.
    best = Math.min(best, smallNeeded(counts, melds) + 0.5 + short(3 + extra))
  }
  return Math.max(0, best - wilds)
}

/** 番 we can already count on from flowers, honours and runes. */
function steadyFaan(view: PlayerView, counts: number[], melds: Meld[]): number {
  const me = view.seats[view.me]
  let faan = me.flowers.length === 0 ? 0.6 : me.flowers.filter((f) => (kindOf(f) - 34) % 4 === me.wind).length
  for (let kind = EAST; kind < EAST + 7; kind++) {
    const worth = kind >= RED ? 1 : Number(kind - EAST === me.wind) + Number(kind - EAST === view.roundWind)
    if (worth === 0) continue
    if (melds.some((m) => m.kind === kind) || counts[kind] >= 3) faan += worth
    else if (counts[kind] === 2) faan += worth * 0.5
  }
  if (me.runes.length === 0) return faan
  if (me.runes.includes('B1') && view.wonLast) faan += 2
  if ((view.used.B6 ?? 0) > 0) faan += 1
  if (me.runes.includes('D2') && me.flowers.length >= 6) faan += 7
  if (me.runes.includes('A5')) {
    const ranks = [1, 3, 5].map((rank) => counts[rank] + counts[rank + 9] + counts[rank + 18])
    faan += Math.min(...ranks) * 0.8
  }
  if (me.runes.includes('A3') && melds.every((m) => !isTerminal(m.kind)) && counts.every((n, kind) => n === 0 || !isTerminal(kind))) faan += 0.8
  return faan
}

/** Prefers to keep tiles with neighbours, and honours that could score. */
function keepValue(view: PlayerView, counts: number[], kind: Kind): number {
  let value = (counts[kind] - 1) * 3
  if (isHonour(kind)) return value + (kind >= RED || kind - EAST === view.seats[view.me].wind ? 0.5 : 0)
  const rank = kind % 9
  for (const [step, worth] of [[-2, 1], [-1, 2], [1, 2], [2, 1]]) {
    if (rank + step >= 0 && rank + step <= 8 && counts[kind + step] > 0) value += worth
  }
  if (view.seats[view.me].runes.includes('A3') && isTerminal(kind)) value -= 2
  return value + (rank > 1 && rank < 7 ? 1 : 0)
}

/** Late in the hand, unseen tiles are risky, more so when our own hand is far from ready. */
function danger(view: PlayerView, kind: Kind, cost: number): number {
  if (view.wallCount > 45) return 0
  let seen = 0
  let threat = 0.3
  view.seats.forEach((p, seat) => {
    for (const t of p.discards) if (kindOf(t) === kind) seen++
    if (seat !== view.me && p.melds.length >= 3) threat += 0.4
  })
  return seen >= 2 ? 0 : (threat * Math.min(cost, 4)) / (1 + seen * 2) / 2
}

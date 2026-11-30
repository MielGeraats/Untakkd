// Hit or Stand: guess the blackjack basic-strategy move.
// The strategy is Lars's (github.com/LarsvdBrandt/BomBomBaap, GamesHitOrStand.java), ported 1:1.

export type Action = 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT'
export type Difficulty = 'easy' | 'normal' | 'pro'
export type Mode = 'mix' | 'no-easy' | 'pro'

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const
export type Rank = (typeof RANKS)[number]

const isTen = (c: string) => c === '10' || c === 'J' || c === 'Q' || c === 'K'
export const cardValue = (c: string) => (isTen(c) ? 10 : c === 'A' ? 11 : Number(c))
const dealerValue = (c: string) => (c === 'A' ? 11 : isTen(c) ? 10 : Number(c))

function hardStrategy(total: number, d: number): Action {
  if (total <= 8) return 'HIT'
  if (total === 9) return d >= 3 && d <= 6 ? 'DOUBLE' : 'HIT'
  if (total === 10) return d >= 2 && d <= 9 ? 'DOUBLE' : 'HIT'
  if (total === 11) return d <= 10 ? 'DOUBLE' : 'HIT'
  if (total === 12) return d >= 4 && d <= 6 ? 'STAND' : 'HIT'
  if (total >= 13 && total <= 16) return d >= 2 && d <= 6 ? 'STAND' : 'HIT'
  return 'STAND'
}

function softStrategy(other: number, d: number): Action | null {
  switch (other) {
    case 2: case 3: return d >= 5 && d <= 6 ? 'DOUBLE' : 'HIT'
    case 4: case 5: return d >= 4 && d <= 6 ? 'DOUBLE' : 'HIT'
    case 6: return d >= 3 && d <= 6 ? 'DOUBLE' : 'HIT'
    case 7: return d >= 3 && d <= 6 ? 'DOUBLE' : d === 2 || d === 7 || d === 8 ? 'STAND' : 'HIT'
    case 8: case 9: return 'STAND'
    default: return null
  }
}

function pairStrategy(card: string, d: number): Action | null {
  switch (card) {
    case 'A': return 'SPLIT'
    case '10': case 'J': case 'Q': case 'K': return 'STAND'
    case '9': return d === 7 || d === 10 || d === 11 ? 'STAND' : 'SPLIT'
    case '8': return 'SPLIT'
    case '7': return d <= 7 ? 'SPLIT' : 'HIT'
    case '6': return d >= 2 && d <= 6 ? 'SPLIT' : 'HIT'
    case '5': return d >= 2 && d <= 9 ? 'DOUBLE' : 'HIT'
    case '4': return d === 5 || d === 6 ? 'SPLIT' : 'HIT'
    case '3': case '2': return d >= 2 && d <= 7 ? 'SPLIT' : 'HIT'
    default: return null
  }
}

/** Lars's getAction: pairs first, then soft hands (one ace), then the hard total. */
export function bestMove(p1: string, p2: string, dealer: string): Action {
  const d = dealerValue(dealer)
  if (p1 === p2) {
    const r = pairStrategy(p1, d)
    if (r) return r
  }
  if (p1 === 'A' || p2 === 'A') {
    const r = softStrategy(cardValue(p1 === 'A' ? p2 : p1), d)
    if (r) return r
  }
  return hardStrategy(cardValue(p1) + cardValue(p2), d)
}

export const isBlackjack = (p1: string, p2: string) => (p1 === 'A' && isTen(p2)) || (p2 === 'A' && isTen(p1))

/** What kind of hand this is, in words (shown after you answer). */
export function handName(p1: string, p2: string) {
  if (isBlackjack(p1, p2)) return 'Blackjack'
  if (p1 === p2) return `Paar ${p1 === 'A' ? 'azen' : `${p1}'en`}`
  if (p1 === 'A' || p2 === 'A') return `Soft ${11 + cardValue(p1 === 'A' ? p2 : p1)}`
  return `Hard ${cardValue(p1) + cardValue(p2)}`
}

/**
 * How hard a hand is to get right.
 * Easy: the no-brainers (≤ 8, ≥ 17, splitting aces/eights, two tens, blackjack).
 * Pro: soft hands with A+2…A+7, the tricky pairs, and classic traps (12 vs 2/3, 9 vs 2, 10/11 vs a high dealer).
 * Normal: everything else (the hard 9–16 decisions, soft 19/20, a pair of fives).
 */
export function difficulty(p1: string, p2: string, dealer: string): Difficulty {
  const d = dealerValue(dealer)
  if (isBlackjack(p1, p2)) return 'easy'
  if (p1 === p2) {
    if (p1 === 'A' || p1 === '8' || isTen(p1)) return 'easy'
    if (p1 === '5') return 'normal'
    return 'pro' // 2, 3, 4, 6, 7, 9
  }
  if (p1 === 'A' || p2 === 'A') {
    const other = cardValue(p1 === 'A' ? p2 : p1)
    return other >= 8 ? 'normal' : 'pro'
  }
  const total = cardValue(p1) + cardValue(p2)
  if (total <= 8 || total >= 17) return 'easy'
  if (total === 12 && (d === 2 || d === 3)) return 'pro'
  if (total === 9 && d === 2) return 'pro'
  if ((total === 10 || total === 11) && d >= 10) return 'pro'
  return 'normal'
}

export const DIFFICULTY: Record<Difficulty, { emoji: string; label: string; className: string }> = {
  easy: { emoji: '🟢', label: 'Makkelijk', className: 'bg-leaf-100 text-leaf-800' },
  normal: { emoji: '🟡', label: 'Normaal', className: 'bg-amber-100 text-amber-800' },
  pro: { emoji: '🔴', label: 'Pro', className: 'bg-red-100 text-red-700' },
}

export const MODES: Record<Mode, { label: string; sub: string; allowed: Difficulty[] }> = {
  mix: { label: '🎲 Mix', sub: 'Alles door elkaar', allowed: ['easy', 'normal', 'pro'] },
  'no-easy': { label: '🧠 Normaal+', sub: 'Geen makkelijke', allowed: ['normal', 'pro'] },
  pro: { label: '🔴 Alleen Pro', sub: 'Voor de kaarters', allowed: ['pro'] },
}

const SUITS = ['♠', '♥', '♦', '♣'] as const
export type Card = { rank: Rank; suit: (typeof SUITS)[number] }
export type Hand = {
  p1: Card; p2: Card; dealer: Card; best: Action; level: Difficulty
  /** the cards that would come next (same for every play-out, so you can compare your move with the book) */
  dealerDraws: Card[]; playerDraws: Card[]
}

const draws = () => ({ dealerDraws: Array.from({ length: 12 }, randomCard), playerDraws: Array.from({ length: 16 }, randomCard) })

const randomCard = (): Card => ({
  rank: RANKS[Math.floor(Math.random() * RANKS.length)],
  suit: SUITS[Math.floor(Math.random() * SUITS.length)],
})

/**
 * The situation a hand is about, regardless of the exact cards: "Hard 12 vs 2" is the same
 * situation whether it's 7+5 or 9+3, and a dealer K is the same as a dealer 10.
 */
export function situationKey(p1: string, p2: string, dealer: string) {
  const d = dealerValue(dealer)
  if (isBlackjack(p1, p2)) return `BJ|${d}`
  if (p1 === p2) return `P${cardValue(p1)}|${d}`
  if (p1 === 'A' || p2 === 'A') return `S${11 + cardValue(p1 === 'A' ? p2 : p1)}|${d}`
  return `H${cardValue(p1) + cardValue(p2)}|${d}`
}

// Every two-card hand vs every dealer card (13 x 13 x 13 = 2197), each equally likely like random cards.
const ALL = RANKS.flatMap((a) => RANKS.flatMap((b) => RANKS.map((d) => ({ a, b, d, level: difficulty(a, b, d), key: situationKey(a, b, d) }))))

/** How many different situations a mode has (so you know when you've seen them all). */
export const situationCount = (mode: Mode) => new Set(ALL.filter((h) => MODES[mode].allowed.includes(h.level)).map((h) => h.key)).size

/**
 * Deal a hand that fits the mode and isn't a situation from `seen`. Hands are picked with the same odds
 * as random cards (in Mix, easy hands count less so they don't dominate). Returns null when every
 * situation of this mode is in `seen`.
 */
export function dealFresh(mode: Mode, seen: Set<string>): Hand | null {
  const allowed = MODES[mode].allowed
  const pool = ALL.filter((h) => allowed.includes(h.level) && !seen.has(h.key))
  if (!pool.length) return null
  const weight = (h: (typeof ALL)[number]) => (mode === 'mix' && h.level === 'easy' ? 0.4 : 1) // fewer no-brainers
  let r = Math.random() * pool.reduce((n, h) => n + weight(h), 0)
  const pick = pool.find((h) => (r -= weight(h)) <= 0) ?? pool[pool.length - 1]
  const suit = () => SUITS[Math.floor(Math.random() * SUITS.length)]
  const p1: Card = { rank: pick.a, suit: suit() }, p2: Card = { rank: pick.b, suit: suit() }, dealer: Card = { rank: pick.d, suit: suit() }
  return { p1, p2, dealer, level: pick.level, best: bestMove(pick.a, pick.b, pick.d), ...draws() }
}

/** Any hand for the mode (used at the start). */
export const deal = (mode: Mode): Hand => dealFresh(mode, new Set())!

/** Points like Lars's: right = 1 pof, a right Double/Split = 2, blackjack = 3; wrong = Jilla. */
export const ACTIONS: Record<Action, { label: string; emoji: string }> = {
  HIT: { label: 'Hit', emoji: '👆' },
  STAND: { label: 'Stand', emoji: '✋' },
  DOUBLE: { label: 'Double', emoji: '✌️' },
  SPLIT: { label: 'Split', emoji: '✂️' },
}

// ---------------------------------------------------------------------------
// Playing the hand out: what would the dealer have got, and did you win?
// ---------------------------------------------------------------------------

/** Best total of a set of cards (aces count 11 when that doesn't bust), and whether an ace still counts 11. */
export function total(cards: Card[]) {
  let sum = 0, aces = 0
  for (const c of cards) { sum += cardValue(c.rank); if (c.rank === 'A') aces++ }
  while (sum > 21 && aces) { sum -= 10; aces-- }
  return { sum, soft: aces > 0 }
}

/** Later decisions (after the first move), following the book: hard strategy, soft 18 vs 9/10/A hits. */
function keepHitting(cards: Card[], dealer: Card) {
  const { sum, soft } = total(cards)
  const d = dealerValue(dealer.rank)
  if (soft) return sum <= 17 || (sum === 18 && d >= 9)
  const m = hardStrategy(sum, d)
  return m === 'HIT' || m === 'DOUBLE' // can't double after the first move: just hit
}

export type Outcome = 'win' | 'lose' | 'push' | 'blackjack'
export type PlayedHand = { cards: Card[]; sum: number; bust: boolean; bet: number; outcome: Outcome }
export type PlayOut = { dealer: { cards: Card[]; sum: number; bust: boolean; blackjack: boolean }; hands: PlayedHand[]; net: number }

/**
 * Play the hand with `action` as your first move, then by the book. The dealer takes cards until 17
 * (stands on soft 17). Uses the hand's pre-drawn cards, so every play-out of the same hand sees the same cards.
 */
export function playOut(hand: Hand, action: Action | null): PlayOut {
  let pi = 0
  const nextPlayer = () => hand.playerDraws[pi++ % hand.playerDraws.length]

  // dealer: hole card, then hit to 17
  const dCards = [hand.dealer, hand.dealerDraws[0]]
  let di = 1
  const dealerBJ = dCards.length === 2 && isBlackjack(dCards[0].rank, dCards[1].rank)
  while (!dealerBJ && total(dCards).sum < 17) dCards.push(hand.dealerDraws[di++ % hand.dealerDraws.length])
  const dSum = total(dCards).sum
  const dealer = { cards: dCards, sum: dSum, bust: dSum > 21, blackjack: dealerBJ }

  const start = [hand.p1, hand.p2]
  let played: { cards: Card[]; bet: number }[]
  if (action === null) {
    played = [{ cards: start, bet: 1 }] // blackjack: nothing to do
  } else if (action === 'STAND') {
    played = [{ cards: start, bet: 1 }]
  } else if (action === 'DOUBLE') {
    played = [{ cards: [...start, nextPlayer()], bet: 2 }]
  } else if (action === 'SPLIT') {
    const aces = hand.p1.rank === 'A'
    played = [hand.p1, hand.p2].map((c) => {
      const cards = [c, nextPlayer()]
      if (!aces) while (keepHitting(cards, hand.dealer)) cards.push(nextPlayer()) // split aces get one card each
      return { cards, bet: 1 }
    })
  } else {
    const cards = [...start, nextPlayer()]
    while (total(cards).sum < 21 && keepHitting(cards, hand.dealer)) cards.push(nextPlayer())
    played = [{ cards, bet: 1 }]
  }

  const hands: PlayedHand[] = played.map(({ cards, bet }) => {
    const sum = total(cards).sum
    const bust = sum > 21
    const natural = action === null && isBlackjack(cards[0].rank, cards[1].rank)
    let outcome: Outcome
    if (bust) outcome = 'lose'
    else if (natural) outcome = dealerBJ ? 'push' : 'blackjack'
    else if (dealerBJ) outcome = 'lose'
    else if (dealer.bust || sum > dSum) outcome = 'win'
    else if (sum < dSum) outcome = 'lose'
    else outcome = 'push'
    return { cards, sum, bust, bet, outcome }
  })
  const net = hands.reduce((n, h) => n + (h.outcome === 'blackjack' ? 1.5 : h.outcome === 'win' ? h.bet : h.outcome === 'lose' ? -h.bet : 0), 0)
  return { dealer, hands, net }
}

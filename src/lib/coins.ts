import { supabase } from './supabase'

/** Tak Tokens 🪙: fake money for Hit or Stand. The database computes the balance. */
export type Wallet = {
  user_id: string
  balance: number
  earned: { checkins: number; baapring: number; badges: number; likes: number }
  daily_claims: number
  can_claim: boolean
  game_net: number
  loans: number
  keuken_rewards: number
  keuken_progress: number
  biggest_win: number
  peak: number
  allin_wins: number
}

export const COINS = {
  start: 1000, daily: 50, checkin: 50, baapring: 100, badge: 250, like: 5, loan: 500, keuken: 300, keukenHands: 10, bookBonus: 0.1,
}
export const BROKE = 10 // below this you can't bet anymore
export const BETS = [10, 25, 50, 100] as const

export const fmt = (n: number) => Math.round(n).toLocaleString('nl-NL')

export async function fetchWallets(userIds: string[]): Promise<Map<string, Wallet>> {
  const out = new Map<string, Wallet>()
  if (!userIds.length) return out
  const { data, error } = await supabase.rpc('wallets', { uids: userIds })
  if (error) throw error
  for (const w of (data ?? []) as Wallet[]) out.set(w.user_id, w)
  return out
}

async function call(fn: string, args: Record<string, unknown> = {}): Promise<Wallet> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as Wallet
}
export const claimDaily = () => call('claim_daily')
export const takeLoan = () => call('take_loan')
/** net = what the hand won or lost (in coins, before the book bonus, which the database adds). */
export const settleHand = (target: string, bet: number, net: number, allin: boolean, level: string, right: boolean) =>
  call('settle_hand', { target, bet, net: Math.round(net), allin, level, was_right: right })

/** What a hand pays out: the played-out result times the bet, plus the book bonus for the right move. */
export function payout(units: number, bet: number, right: boolean) {
  const net = Math.round(units * bet)
  const bonus = right ? Math.round(bet * COINS.bookBonus) : 0
  return { net, bonus, total: net + bonus }
}

import { fetchWallets, type Wallet } from './coins'
import { supabase } from './supabase'

export type HosStats = {
  user_id: string; hands: number; right_answers: number; wrong: number
  best_streak: number; pro_right: number; blackjacks: number
  peak?: number; allin_wins?: number; loans?: number // from the Tak Tokens wallet
}

const EMPTY = (user_id: string): HosStats => ({ user_id, hands: 0, right_answers: 0, wrong: 0, best_streak: 0, pro_right: 0, blackjacks: 0 })

/** Stats per player, with the Tak Tokens numbers badges need (peak, all-in wins, loans). */
export async function fetchHosStats(userIds: string[]): Promise<Map<string, HosStats>> {
  const out = new Map<string, HosStats>()
  if (!userIds.length) return out
  const [{ data, error }, wallets] = await Promise.all([
    supabase.from('hos_stats').select('*').in('user_id', userIds),
    fetchWallets(userIds).catch(() => new Map<string, Wallet>()),
  ])
  if (error) throw error
  for (const r of data ?? []) out.set(r.user_id, r as HosStats)
  for (const [uid, w] of wallets) {
    if (!w.game_net && !w.loans && !w.allin_wins && !out.has(uid)) continue
    out.set(uid, { ...(out.get(uid) ?? EMPTY(uid)), peak: w.peak, allin_wins: w.allin_wins, loans: w.loans })
  }
  return out
}

/** Save one answered hand; returns your updated totals (null if the database isn't set up yet). */
export async function recordHos(right: boolean, level: string, blackjack: boolean, streak: number): Promise<HosStats | null> {
  const { data, error } = await supabase.rpc('record_hos', { was_right: right, level, blackjack, streak })
  if (error) { console.warn('record_hos failed:', error.message); return null }
  return data as HosStats
}

/** Save one answered hand for someone else at the table (a friend). */
export async function recordHosFor(target: string, right: boolean, level: string, blackjack: boolean, streak: number): Promise<HosStats | null> {
  const { data, error } = await supabase.rpc('record_hos_for', { target, was_right: right, level, blackjack, streak })
  if (error) { console.warn('record_hos_for failed:', error.message); return null }
  return data as HosStats
}

import { supabase } from './supabase'

export type HosStats = {
  user_id: string; hands: number; right_answers: number; wrong: number
  best_streak: number; pro_right: number; blackjacks: number
}

export async function fetchHosStats(userIds: string[]): Promise<Map<string, HosStats>> {
  const out = new Map<string, HosStats>()
  if (!userIds.length) return out
  const { data, error } = await supabase.from('hos_stats').select('*').in('user_id', userIds)
  if (error) throw error
  for (const r of data ?? []) out.set(r.user_id, r as HosStats)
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

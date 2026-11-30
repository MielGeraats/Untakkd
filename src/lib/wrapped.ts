import { methodInfo } from './constants'
import { CHECKIN_SELECT, normalizeCheckin, personKey, personName } from './queries'
import { countRolls } from './rolls'
import { supabase } from './supabase'
import type { Checkin, Profile } from './types'

/** Which year Wrapped shows: last year in January, otherwise this year. */
export const wrappedYear = () => {
  const d = new Date()
  return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear()
}
/** Wrapped season: from 27 December until the end of January. */
export const WRAPPED_FROM_DAY = 27 // December
export const wrappedSeason = () => {
  const d = new Date()
  return (d.getMonth() === 11 && d.getDate() >= WRAPPED_FROM_DAY) || d.getMonth() === 0
}
/** Outside the season only the admin can open it (to test). */
export const canSeeWrapped = (me: Pick<Profile, 'special_badges'> | null | undefined) =>
  wrappedSeason() || Boolean(me?.special_badges?.includes('maker'))

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']

type Count = { label: string; n: number }
const tally = <T,>(items: T[], key: (t: T) => string | null, label: (t: T) => string): Count[] => {
  const m = new Map<string, Count>()
  for (const it of items) {
    const k = key(it)
    if (!k) continue
    m.set(k, { label: m.get(k)?.label ?? label(it), n: (m.get(k)?.n ?? 0) + 1 })
  }
  return [...m.values()].sort((a, b) => b.n - a.n)
}

export type Wrapped = Awaited<ReturnType<typeof buildWrapped>>

/** Everything for one person's year, computed from their own check-ins and activity. */
/** joinedAt: when the account was made, so "per week" only counts the weeks you were on Untakkd. */
export async function buildWrapped(userId: string, year: number, joinedAt?: string) {
  const from = new Date(year, 0, 1).toISOString()
  const to = new Date(year + 1, 0, 1).toISOString()

  const [{ data: rows }, { data: rolls }, { data: badges }, { data: ring }] = await Promise.all([
    supabase.from('checkins').select(CHECKIN_SELECT).eq('user_id', userId).gte('created_at', from).lt('created_at', to).order('created_at').limit(2000),
    supabase.from('checkin_people').select('checkin:checkins!inner(user_id, strain_id, created_at)')
      .eq('user_id', userId).eq('role', 'roller').gte('checkin.created_at', from).lt('checkin.created_at', to),
    supabase.from('badge_events').select('emoji, name, level, created_at').eq('user_id', userId).eq('silent', false)
      .gte('created_at', from).lt('created_at', to).order('level', { ascending: false }),
    supabase.from('baapring_results').select('poffen, palindromen, jillas, game:baapring_games!inner(created_at)')
      .eq('user_id', userId).gte('game.created_at', from).lt('game.created_at', to),
  ])
  const list: Checkin[] = (rows ?? []).map(normalizeCheckin)

  // strains
  const byStrain = new Map<number, { name: string; n: number; ratings: number[] }>()
  for (const c of list) {
    const s = byStrain.get(c.strain_id) ?? { name: c.strain?.name ?? '?', n: 0, ratings: [] }
    s.n++
    s.ratings.push(c.rating)
    byStrain.set(c.strain_id, s)
  }
  const strains = [...byStrain.values()].map((s) => ({ ...s, avg: s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length }))
    .sort((a, b) => b.n - a.n || b.avg - a.avg)
  const bestRated = [...strains].filter((s) => s.n >= 2).sort((a, b) => b.avg - a.avg)[0] ?? strains[0]

  // people and places
  const buddies = tally(list.flatMap((c) => c.people.filter((p) => p.role === 'buddy')), personKey, personName)
  const rollers = tally(list.flatMap((c) => c.people.filter((p) => p.role === 'roller' && p.user_id !== userId)), personKey, personName)
  const spots = tally(list, (c) => c.smoked_at?.trim().toLowerCase() || null, (c) => c.smoked_at!.trim())
  const shops = tally(list, (c) => c.bought_at?.trim().toLowerCase() || null, (c) => c.bought_at!.trim())
  const methods = tally(list, (c) => c.method, (c) => c.method)

  // when
  const dates = list.map((c) => new Date(c.created_at))
  const perMonth = Array.from({ length: 12 }, (_, m) => dates.filter((d) => d.getMonth() === m).length)
  const bestMonth = perMonth.indexOf(Math.max(...perMonth))
  const perDay = Array.from({ length: 7 }, (_, d) => dates.filter((x) => x.getDay() === d).length)
  const bestDay = perDay.indexOf(Math.max(...perDay))
  const at420 = dates.filter((d) => (d.getHours() === 16 || d.getHours() === 4) && d.getMinutes() >= 20 && d.getMinutes() < 30).length
  const lateNight = dates.filter((d) => d.getHours() >= 0 && d.getHours() < 5).length

  // types → a personality for the year
  const types = tally(list, (c) => c.strain?.type ?? null, (c) => c.strain?.type ?? '')
  const share = (t: string) => (types.find((x) => x.label === t)?.n ?? 0) / Math.max(1, list.length)
  const rotations = list.filter((c) => c.session_of).length
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rolled = countRolls(((rolls ?? []) as any[]).map((r) => {
    const c = Array.isArray(r.checkin) ? r.checkin[0] : r.checkin
    return { poster: c.user_id, strain: c.strain_id, at: new Date(c.created_at).getTime() }
  }))
  const personality =
    rolled >= Math.max(10, list.length * 0.4) ? { emoji: '🌀', name: 'De Ringsmid', text: 'Jij draait, de rest geniet. De kring heeft jou nodig.' }
    : share('indica') > 0.5 ? { emoji: '🛋️', name: 'De Snorlax', text: 'Bank, deken, indica. Jij weet hoe je moet chillen.' }
    : share('sativa') > 0.5 ? { emoji: '⚡', name: 'Lightning McQueen', text: 'Sativa en gaan. Kachow!' }
    : spots.length >= 8 ? { emoji: '🗺️', name: 'De Rondtrekker', text: 'Geen plek is veilig voor jou. This is the way.' }
    : rotations >= list.length * 0.4 && list.length >= 5 ? { emoji: '🔄', name: 'De Fellowship', text: 'Nooit alleen. Jij bent altijd in de rotation.' }
    : strains.length >= 15 ? { emoji: '🧪', name: 'Heisenberg', text: 'Zoveel strains getest. Jij bent de wetenschapper van de crew.' }
    : { emoji: '🧙', name: 'De Fijnproever', text: 'Rustig, met smaak, altijd een goed cijfer. Respect.' }

  const ringGames = ring ?? []
  return {
    year,
    total: list.length,
    // weeks you've been on Untakkd this year: from your sign-up (or 1 January) until today (or 31 December)
    perWeek: list.length / Math.max(1, (Math.min(Date.now(), new Date(year + 1, 0, 1).getTime())
      - Math.max(new Date(year, 0, 1).getTime(), joinedAt ? new Date(joinedAt).getTime() : 0)) / (7 * 86_400_000)),
    joinedThisYear: Boolean(joinedAt && new Date(joinedAt).getFullYear() === year),
    strainCount: strains.length,
    topStrains: strains.slice(0, 5),
    bestRated,
    avgRating: list.length ? list.reduce((a, c) => a + c.rating, 0) / list.length : 0,
    topSpot: spots[0] ?? null,
    spotCount: spots.length,
    topShop: shops[0] ?? null,
    topBuddy: buddies[0] ?? null,
    topRoller: rollers[0] ?? null,
    rolled,
    rotations,
    topMethod: methods[0] ? { ...methodInfo(methods[0].label as Checkin['method']), n: methods[0].n } : null,
    perMonth,
    bestMonth: perMonth[bestMonth] ? MONTHS[bestMonth] : null,
    bestMonthCount: perMonth[bestMonth],
    bestDay: perDay[bestDay] ? DAYS[bestDay] : null,
    at420,
    lateNight,
    badges: badges ?? [],
    ringGames: ringGames.length,
    ringPalindromes: ringGames.reduce((a, r) => a + r.palindromen, 0),
    personality,
  }
}

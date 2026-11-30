import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckinCard } from '../components/CheckinCard'
import { ErrorBox } from '../components/BugNote'
import { EventCard } from '../components/EventCard'
import { InstallHint } from '../components/InstallHint'
import { fetchEvents, myInvite, type AgendaEvent } from '../lib/agenda'
import { Empty, Spinner } from '../components/Spinner'
import { useMe } from '../lib/auth'
import { visibleGames } from '../lib/games'
import { unseenUpdates } from '../lib/changelog'
import { wrappedSeason, wrappedYear } from '../lib/wrapped'
import { CHECKIN_SELECT, normalizeCheckin, withSessions } from '../lib/queries'
import { supabase } from '../lib/supabase'
import type { Checkin } from '../lib/types'

const PAGE = 15

export function Feed() {
  const me = useMe()
  const [items, setItems] = useState<Checkin[]>([])
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')

  // Row-level security already limits this to you, your friends, and check-ins you're tagged in.
  const load = useCallback(async (offset: number) => {
    const { data, error } = await supabase.from('checkins').select(CHECKIN_SELECT)
      .order('created_at', { ascending: false }).range(offset, offset + PAGE - 1)
    if (error) setError(error.message)
    const rows = await withSessions((data ?? []).map(normalizeCheckin))
    setItems((prev) => (offset === 0 ? rows : [...prev, ...rows]))
    setMore(rows.length === PAGE)
    setLoading(false)
  }, [])

  useEffect(() => {
    load(0)
  }, [load])

  return (
    <div>
      <InstallHint />
      <NewStuff />
      {wrappedSeason() && (
        <Link to="/wrapped" className="card mb-4 flex items-center gap-3 border-0 bg-gradient-to-r from-leaf-600 to-violet-700 p-4 text-white">
          <span className="text-3xl">🎁</span>
          <span className="flex-1"><span className="block font-black">Je Untakkd Wrapped {wrappedYear()} staat klaar</span><span className="block text-sm text-white/80">Je jaar in strains, plekken en maten</span></span>
          <span className="font-black">▶</span>
        </Link>
      )}
      <UpcomingPlans meId={me.id} />
      {visibleGames(me).length > 0 && <Link to="/spellen" className="card mb-4 flex items-center gap-3 border-amber-300 bg-gradient-to-r from-amber-50 to-white p-4 hover:bg-white">
        <span className="text-3xl">🎮</span>
        <span className="flex-1">
          <span className="block font-black">Spellen</span>
          <span className="block text-sm text-leaf-800/60">{visibleGames(me).map((g) => `${g.emoji} ${g.name}`).join(' · ')}</span>
        </span>
        <span className="font-black text-amber-500">Spelen →</span>
      </Link>}
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Recente activiteit</h1>
          <p className="text-sm text-leaf-800/60">Heeey {me.display_name?.split(' ')[0] || me.username}, alles goed? Kijk wat je maten roken 👀</p>
        </div>
      </div>

      {error && <ErrorBox className="mb-4">{error}</ErrorBox>}

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty emoji="🌱" title="Stil hier, zeg… 🦗">
          <p>Voeg wat maten toe of doe je eerste check-in. Als je dit leest: neem een pof.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link to="/friends" className="btn btn-soft btn-sm">Maten zoeken</Link>
            <Link to="/checkin/new" className="btn btn-primary btn-sm">Inchecken</Link>
          </div>
        </Empty>
      ) : (
        <div className="space-y-4">
          {items.map((c) => <CheckinCard key={c.id} c={c} />)}
          {more && (
            <button className="btn btn-soft w-full" onClick={() => load(items.length)}>Meer laden</button>
          )}
        </div>
      )}
    </div>
  )
}

/** Plans for the coming week: open invites first, so you can answer right from the feed. */
function UpcomingPlans({ meId }: { meId: string }) {
  const [events, setEvents] = useState<AgendaEvent[]>([])
  const load = useCallback(() => fetchEvents().then(setEvents).catch(() => setEvents([])), [])
  useEffect(() => { load() }, [load])

  const week = Date.now() + 7 * 86_400_000
  const soon = events
    .filter((e) => new Date(e.starts_at).getTime() < week && myInvite(e, meId)?.status !== 'declined')
    .sort((a, b) => Number(myInvite(b, meId)?.status === 'invited') - Number(myInvite(a, meId)?.status === 'invited'))
    .slice(0, 3)
  if (!soon.length) return null
  return (
    <section className="mb-4 space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-black">📅 Binnenkort</h2>
        <Link to="/agenda" className="text-sm font-bold text-leaf-700">Hele agenda →</Link>
      </div>
      {soon.map((e) => <EventCard key={e.id} e={e} meId={meId} onChange={load} />)}
    </section>
  )
}

/** "✨ Nieuw in Untakkd" while there are updates you haven't looked at yet. */
function NewStuff() {
  const me = useMe()
  const fresh = unseenUpdates(me)
  if (!fresh.length) return null
  return (
    <Link to="/nieuw" className="card mb-4 flex items-center gap-3 border-orange-300 bg-gradient-to-r from-orange-50 to-white p-4 hover:bg-white">
      <span className="text-3xl">✨</span>
      <span className="min-w-0 flex-1">
        <span className="block font-black">Nieuw in Untakkd</span>
        <span className="block truncate text-sm text-leaf-800/60">{fresh[0].emoji === 'TOKEN' ? '🌿' : fresh[0].emoji} {fresh[0].title}{fresh.length > 1 ? ` + ${fresh.length - 1} meer` : ''}</span>
      </span>
      <span className="font-black text-orange-500">Bekijk →</span>
    </Link>
  )
}

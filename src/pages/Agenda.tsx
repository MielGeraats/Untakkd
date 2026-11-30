import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox } from '../components/BugNote'
import { EventCard } from '../components/EventCard'
import { Empty, Spinner } from '../components/Spinner'
import { useMe } from '../lib/auth'
import { dayLabel, fetchEvents, myInvite, type AgendaEvent } from '../lib/agenda'

export function Agenda() {
  const me = useMe()
  const [events, setEvents] = useState<AgendaEvent[] | null>(null)
  const [past, setPast] = useState<AgendaEvent[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => fetchEvents().then(setEvents).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])

  if (error) return <ErrorBox>Agenda laden lukt niet: {error}</ErrorBox>
  if (!events) return <Spinner />

  const invites = events.filter((e) => e.host_id !== me.id && myInvite(e, me.id)?.status === 'invited')
  const rest = events.filter((e) => !invites.includes(e) && myInvite(e, me.id)?.status !== 'declined')
  const declined = events.filter((e) => myInvite(e, me.id)?.status === 'declined' && e.host_id !== me.id)
  const byDay = new Map<string, AgendaEvent[]>()
  for (const e of rest) byDay.set(dayLabel(e.starts_at), [...(byDay.get(dayLabel(e.starts_at)) ?? []), e])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">📅 Agenda</h1>
        <Link to="/agenda/nieuw" className="btn btn-primary btn-sm">＋ Plan iets</Link>
      </div>

      {invites.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-black text-orange-600">📩 Je bent uitgenodigd ({invites.length})</h2>
          {invites.map((e) => <EventCard key={e.id} e={e} meId={me.id} onChange={load} />)}
        </section>
      )}

      {rest.length === 0 && invites.length === 0 ? (
        <Empty emoji="🗓️" title="Nog niks gepland">
          <p>Zin om donderdag te blowen? Plan het en nodig je maten uit.</p>
          <Link to="/agenda/nieuw" className="btn btn-primary btn-sm mt-4">＋ Plan iets</Link>
        </Empty>
      ) : [...byDay.entries()].map(([day, list]) => (
        <section key={day} className="space-y-2">
          <h2 className="font-black">{day}</h2>
          {list.map((e) => <EventCard key={e.id} e={e} meId={me.id} onChange={load} />)}
        </section>
      ))}

      {declined.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-leaf-800/60">❌ Afgezegd ({declined.length})</summary>
          <div className="mt-2 space-y-2">{declined.map((e) => <EventCard key={e.id} e={e} meId={me.id} onChange={load} />)}</div>
        </details>
      )}

      {past === null ? (
        <button type="button" onClick={() => fetchEvents('past').then(setPast).catch(() => setPast([]))} className="btn btn-ghost btn-sm w-full">
          🕰️ Eerdere plannen bekijken
        </button>
      ) : past.length > 0 && (
        <section className="space-y-2 opacity-70">
          <h2 className="font-black">🕰️ Eerder</h2>
          {past.map((e) => <EventCard key={e.id} e={e} meId={me.id} />)}
        </section>
      )}
    </div>
  )
}

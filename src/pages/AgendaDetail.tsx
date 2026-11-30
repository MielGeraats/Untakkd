import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { ErrorBox } from '../components/BugNote'
import { ChevronLeft } from '../components/Icons'
import { Empty, Spinner } from '../components/Spinner'
import { useMe } from '../lib/auth'
import {
  RSVP, answer, downloadIcs, fetchEvent, googleCalendarUrl, myInvite, vibeInfo, whenLabel,
  type AgendaEvent, type EventInvite, type RsvpStatus,
} from '../lib/agenda'
import { splitFriendships, useFriendships } from '../lib/friends'
import { supabase } from '../lib/supabase'

export function AgendaDetail() {
  const id = Number(useParams().id)
  const me = useMe()
  const navigate = useNavigate()
  const { rows } = useFriendships()
  const friends = useMemo(() => splitFriendships(rows, me.id).friends, [rows, me.id])
  const [e, setE] = useState<AgendaEvent | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [inviting, setInviting] = useState(false)
  const [calendar, setCalendar] = useState(false)

  const load = useCallback(() => fetchEvent(id).then(setE).catch((err) => { setError(err.message); setE(null) }), [id])
  useEffect(() => { load() }, [load])

  if (e === undefined) return <Spinner />
  if (e === null) return error ? <ErrorBox>{error}</ErrorBox> : <Empty emoji="🌫️" title="Dit plan is in rook opgegaan">Het is afgeblazen, of je bent niet uitgenodigd.</Empty>

  const isHost = e.host_id === me.id
  const mine = myInvite(e, me.id)
  const group = (s: RsvpStatus) => e.invites.filter((i) => i.status === s)
  const notInvited = friends.filter((f) => !e.invites.some((i) => i.user_id === f.id))

  async function reply(s: Exclude<RsvpStatus, 'invited'>) {
    setBusy(true)
    try { await answer(e!.id, me.id, s); await load() } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }
  async function invite(userIds: string[]) {
    if (!userIds.length) return
    setBusy(true)
    const { error } = await supabase.from('event_invites').insert(userIds.map((user_id) => ({ event_id: e!.id, user_id })))
    if (error) setError(error.message)
    await load()
    setBusy(false)
    setInviting(false)
  }
  async function cancel() {
    if (!confirm('Dit plan afblazen? Iedereen ziet het dan niet meer.')) return
    const { error } = await supabase.from('events').delete().eq('id', e!.id)
    if (error) return setError(error.message)
    navigate('/agenda', { replace: true })
  }

  return (
    <div className="space-y-4">
      <Link to="/agenda" className="btn btn-ghost btn-sm -ml-3"><ChevronLeft className="size-5" /> Agenda</Link>

      <section className="card p-5">
        <p className="text-sm font-black uppercase tracking-wide text-leaf-600">{whenLabel(e)}{!e.has_time && ' · tijd volgt'}</p>
        <h1 className="mt-1 text-3xl font-black leading-tight">{e.title}</h1>
        <div className="mt-3 space-y-1.5 text-sm">
          <p>🗓️ {new Date(e.starts_at).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })}
            {e.has_time && ` om ${new Date(e.starts_at).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`}</p>
          {e.place && <p>📍 {e.place}</p>}
          {e.vibes.length > 0 && <p>{e.vibes.map((v) => `${vibeInfo(v).emoji} ${vibeInfo(v).label}`).join(' · ')}</p>}
          <p className="flex items-center gap-2">
            <Avatar profile={e.host} size="xs" /> Georganiseerd door <Link to={`/u/${e.host.username}`} className="font-bold text-leaf-700">{isHost ? 'jou' : e.host.display_name || e.host.username}</Link>
          </p>
        </div>
        {e.note && <p className="mt-3 rounded-2xl bg-leaf-50 px-3 py-2 text-sm italic">“{e.note}”</p>}
      </section>

      {!isHost && mine && (
        <section className={`card p-4 ${mine.status === 'invited' ? 'border-orange-300 ring-2 ring-orange-200' : ''}`}>
          <p className="mb-2 font-black">{mine.status === 'invited' ? '📩 Ben je erbij?' : 'Jouw antwoord'}</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(RSVP) as (keyof typeof RSVP)[]).map((k) => (
              <button key={k} type="button" disabled={busy} onClick={() => reply(k)}
                className={`btn flex-col gap-0.5 py-3 ${mine.status === k ? (k === 'going' ? 'btn-primary' : k === 'maybe' ? 'bg-amber-400 text-white' : 'bg-red-500 text-white') : 'btn-soft'}`}>
                <span className="text-xl">{RSVP[k].emoji}</span><span className="text-xs">{RSVP[k].label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="card space-y-3 p-4">
        <Group title="✅ Erbij" list={group('going')} meId={me.id} hostId={e.host_id} />
        <Group title="🤔 Misschien" list={group('maybe')} meId={me.id} hostId={e.host_id} />
        <Group title="⏳ Nog geen antwoord" list={group('invited')} meId={me.id} hostId={e.host_id} />
        <Group title="❌ Kan niet" list={group('declined')} meId={me.id} hostId={e.host_id} />
      </section>

      <section className="card p-4">
        <button type="button" onClick={() => setCalendar((c) => !c)} className="flex w-full items-center justify-between font-black">
          📲 Zet in mijn agenda <span className="text-sm text-leaf-700">{calendar ? 'Sluiten' : 'Kies'}</span>
        </button>
        {calendar && (
          <div className="mt-3 grid gap-2">
            <button type="button" onClick={() => downloadIcs(e)} className="btn btn-soft">🍎 iPhone / Outlook-agenda</button>
            <a href={googleCalendarUrl(e)} target="_blank" rel="noreferrer" className="btn btn-soft">📅 Google Agenda</a>
            <p className="text-xs text-leaf-800/50">Wordt het plan later aangepast? Dan moet je het in je eigen agenda opnieuw toevoegen.</p>
          </div>
        )}
      </section>

      {error && <ErrorBox>{error}</ErrorBox>}

      {isHost && (
        <section className="space-y-2">
          {inviting ? (
            <div className="card p-4">
              <p className="mb-2 font-black">➕ Wie nog meer?</p>
              {notInvited.length === 0 ? <p className="text-sm text-leaf-800/60">Al je maten zijn al uitgenodigd.</p> : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {notInvited.map((f) => (
                      <button key={f.id} type="button" disabled={busy} onClick={() => invite([f.id])} className="chip chip-off">
                        <Avatar profile={f} size="xs" /> {f.display_name || f.username} ＋
                      </button>
                    ))}
                  </div>
                  <button type="button" disabled={busy} onClick={() => invite(notInvited.map((f) => f.id))} className="btn btn-soft btn-sm mt-3 w-full">Iedereen erbij</button>
                </>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              <Link to={`/agenda/${e.id}/bewerken`} className="btn btn-soft btn-sm flex-1">✏️ Bewerken</Link>
              <button type="button" onClick={() => setInviting(true)} className="btn btn-soft btn-sm flex-1">➕ Uitnodigen</button>
            </div>
          )}
          <button type="button" onClick={cancel} className="btn btn-danger btn-sm w-full">🗑️ Plan afblazen</button>
        </section>
      )}
    </div>
  )
}

function Group({ title, list, meId, hostId }: { title: string; list: EventInvite[]; meId: string; hostId: string }) {
  if (!list.length) return null
  return (
    <div>
      <p className="mb-1.5 text-xs font-black uppercase tracking-wide text-leaf-800/50">{title} ({list.length})</p>
      <div className="flex flex-wrap gap-2">
        {list.map((i) => (
          <Link key={i.user_id} to={`/u/${i.profile?.username}`} className="chip chip-off">
            <Avatar profile={i.profile} size="xs" /> {i.user_id === meId ? 'Jij' : i.profile?.display_name || i.profile?.username}
            {i.user_id === hostId && ' 👑'}
          </Link>
        ))}
      </div>
    </div>
  )
}

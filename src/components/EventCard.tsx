import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RSVP, answer, dayLabel, myInvite, timeLabel, vibeInfo, type AgendaEvent, type RsvpStatus } from '../lib/agenda'
import { Avatar } from './Avatar'

/** One plan: date block, what/where/who, and (if you're invited) answer buttons right there. */
export function EventCard({ e, meId, onChange }: { e: AgendaEvent; meId: string; onChange?: () => void }) {
  const [status, setStatus] = useState<RsvpStatus | undefined>(() => myInvite(e, meId)?.status)
  const [busy, setBusy] = useState(false)
  const isHost = e.host_id === meId
  const going = e.invites.filter((i) => (i.user_id === meId ? status : i.status) === 'going')
  const pending = !isHost && status === 'invited'
  const d = new Date(e.starts_at)

  async function reply(s: Exclude<RsvpStatus, 'invited'>) {
    setBusy(true)
    const before = status
    setStatus(s)
    try { await answer(e.id, meId, s); onChange?.() } catch { setStatus(before) }
    setBusy(false)
  }

  return (
    <div className={`card overflow-hidden ${pending ? 'border-orange-300 ring-2 ring-orange-200' : ''}`}>
      {pending && (
        <p className="bg-orange-500 px-4 py-1.5 text-xs font-black uppercase tracking-wide text-white">
          📩 {e.host.display_name || e.host.username} nodigt je uit
        </p>
      )}
      <Link to={`/agenda/${e.id}`} className="flex gap-3 p-4">
        <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-leaf-100 py-2 text-leaf-800">
          <span className="text-[11px] font-black uppercase">{d.toLocaleDateString('nl-NL', { weekday: 'short' })}</span>
          <span className="text-2xl font-black leading-none">{d.getDate()}</span>
          <span className="text-[10px] font-bold uppercase text-leaf-800/60">{d.toLocaleDateString('nl-NL', { month: 'short' })}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-black leading-tight">{e.title}</p>
          <p className="text-sm font-bold text-leaf-700">{dayLabel(e.starts_at)}{timeLabel(e) ? ` · ${timeLabel(e)}` : ' · tijd volgt'}</p>
          {e.place && <p className="truncate text-sm text-leaf-800/70">📍 {e.place}</p>}
          {e.vibes.length > 0 && <p className="mt-0.5 truncate text-sm">{e.vibes.map((v) => vibeInfo(v).emoji).join(' ')} <span className="text-leaf-800/60">{e.vibes.map((v) => vibeInfo(v).label).join(', ')}</span></p>}
          <div className="mt-2 flex items-center gap-2">
            <span className="flex -space-x-2">
              {going.slice(0, 5).map((i) => <Avatar key={i.user_id} profile={i.profile} size="xs" />)}
            </span>
            <span className="text-xs font-bold text-leaf-800/60">
              {going.length ? `${going.length} erbij` : 'Nog niemand bevestigd'}
              {isHost && ' · jij organiseert'}
            </span>
          </div>
        </div>
      </Link>

      {!isHost && status && (
        <div className="flex gap-1.5 border-t border-leaf-100 p-2">
          {(Object.keys(RSVP) as (keyof typeof RSVP)[]).map((k) => (
            <button key={k} type="button" disabled={busy} onClick={() => reply(k)}
              className={`btn btn-sm flex-1 px-2 ${status === k ? (k === 'going' ? 'btn-primary' : k === 'maybe' ? 'bg-amber-400 text-white' : 'bg-red-500 text-white') : 'btn-soft'}`}>
              {RSVP[k].emoji} {RSVP[k].short}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

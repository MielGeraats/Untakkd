import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { ErrorBox } from '../components/BugNote'
import { ChevronLeft } from '../components/Icons'
import { PlaceInput, type PlaceOption } from '../components/PlaceInput'
import { Spinner } from '../components/Spinner'
import { useMe } from '../lib/auth'
import { VIBES, fetchEvent, vibeInfo } from '../lib/agenda'
import { canSeeBaapring } from '../lib/baapring'
import { splitFriendships, useFriendships } from '../lib/friends'
import { supabase } from '../lib/supabase'

const pad = (n: number) => String(n).padStart(2, '0')
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const DAY_NAMES = ['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za']
const TIMES = ['16:00', '19:00', '20:00', '21:00', '22:00']

/** Plan something (or edit it, at /agenda/:id/bewerken). */
export function AgendaNew() {
  const me = useMe()
  const navigate = useNavigate()
  const editId = Number(useParams().id) || null
  const { rows, loading: friendsLoading } = useFriendships()
  const friends = useMemo(() => splitFriendships(rows, me.id).friends, [rows, me.id])

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    return { value: toDateInput(d), label: i === 0 ? 'Vandaag' : i === 1 ? 'Morgen' : `${DAY_NAMES[d.getDay()]} ${d.getDate()}` }
  }), [])

  const [title, setTitle] = useState('')
  const [date, setDate] = useState(days[0].value)
  const [time, setTime] = useState('20:00') // '' = no time yet
  const [place, setPlace] = useState('')
  const [vibes, setVibes] = useState<string[]>([])
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState('')
  const [everyone, setEveryone] = useState(true)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [places, setPlaces] = useState<PlaceOption[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId))

  // Suggest places: home, then places you and your friends smoked before.
  useEffect(() => {
    supabase.from('checkins').select('user_id, smoked_at').not('smoked_at', 'is', null).order('created_at', { ascending: false }).limit(300)
      .then(({ data }) => {
        const seen = new Set<string>()
        const list: PlaceOption[] = [{ label: `Bij ${me.display_name?.split(' ')[0] || me.username} thuis`, mine: true }]
        for (const r of (data ?? []).sort((a, b) => Number(b.user_id === me.id) - Number(a.user_id === me.id))) {
          const label = r.smoked_at!.trim()
          if (!label || seen.has(label.toLowerCase())) continue
          seen.add(label.toLowerCase())
          list.push({ label, mine: r.user_id === me.id })
        }
        setPlaces(list)
      })
  }, [me.id, me.display_name, me.username])

  useEffect(() => {
    if (!editId) return
    fetchEvent(editId).then((e) => {
      if (!e || e.host_id !== me.id) return navigate(`/agenda/${editId}`, { replace: true })
      const d = new Date(e.starts_at)
      setTitle(e.title)
      setDate(toDateInput(d))
      setTime(e.has_time ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '')
      setPlace(e.place ?? '')
      setVibes(e.vibes)
      setNote(e.note ?? '')
      setLoadingEdit(false)
    })
  }, [editId, me.id, navigate])

  const options = VIBES.filter((v) => v.id !== 'baapring' || canSeeBaapring(me))
  const toggleVibe = (id: string) => setVibes((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
  const addCustom = () => {
    const t = custom.trim().slice(0, 30)
    if (t && !vibes.includes(t)) setVibes((v) => [...v, t])
    setCustom('')
  }
  const togglePick = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const invitees = everyone ? friends.map((f) => f.id) : [...picked]
  const autoTitle = vibes.length ? vibeInfo(vibes[0]).label : 'Blowsessie'

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!date) return setError('Kies even een dag.')
    if (!editId && !everyone && picked.size === 0) return setError('Kies minstens één maat, of nodig iedereen uit.')
    setBusy(true)
    setError('')
    const [y, m, d] = date.split('-').map(Number)
    const [hh, mm] = (time || '12:00').split(':').map(Number)
    const row = {
      title: title.trim() || autoTitle, starts_at: new Date(y, m - 1, d, hh, mm).toISOString(), has_time: Boolean(time),
      place: place.trim() || null, vibes, note: note.trim() || null,
    }
    try {
      if (editId) {
        const { error } = await supabase.from('events').update(row).eq('id', editId)
        if (error) throw error
        return navigate(`/agenda/${editId}`, { replace: true })
      }
      const { data: created, error } = await supabase.from('events').insert({ ...row, everyone }).select('id').single()
      if (error) throw error
      // Every row needs the same fields: in a bulk insert, a field missing from one row becomes null, not the default.
      const now = new Date().toISOString()
      const { error: e2 } = await supabase.from('event_invites').insert([
        { event_id: created.id, user_id: me.id, status: 'going', responded_at: now },
        ...invitees.map((user_id) => ({ event_id: created.id, user_id, status: 'invited', responded_at: null })),
      ])
      if (e2) {
        await supabase.from('events').delete().eq('id', created.id) // don't leave a half-made plan behind
        throw e2
      }
      navigate(`/agenda/${created.id}`, { replace: true })
    } catch (e) {
      setError(e && typeof e === 'object' && 'message' in e ? `Er ging iets mis: ${(e as { message: string }).message}` : 'Er ging iets mis')
      setBusy(false)
    }
  }

  if (loadingEdit) return <Spinner />

  return (
    <form onSubmit={submit} className="space-y-6">
      <Link to="/agenda" className="btn btn-ghost btn-sm -ml-3"><ChevronLeft className="size-5" /> Agenda</Link>
      <h1 className="page-title">{editId ? '✏️ Plan bewerken' : '📅 Plan iets'}</h1>

      <section>
        <label className="label">🗓️ Wanneer?</label>
        <div className="flex flex-wrap gap-2">
          {days.map((d) => (
            <button key={d.value} type="button" onClick={() => setDate(d.value)} className={`chip ${date === d.value ? 'chip-on' : 'chip-off'}`}>{d.label}</button>
          ))}
        </div>
        <input type="date" className="input mt-2" value={date} min={days[0].value} onChange={(e) => setDate(e.target.value)} aria-label="Andere dag" />
      </section>

      <section>
        <label className="label">⏰ Hoe laat? <span className="font-semibold text-leaf-800/40">(optioneel)</span></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTime('')} className={`chip ${!time ? 'chip-on' : 'chip-off'}`}>Nog geen tijd</button>
          {TIMES.map((t) => <button key={t} type="button" onClick={() => setTime(t)} className={`chip ${time === t ? 'chip-on' : 'chip-off'}`}>{t}</button>)}
        </div>
        <input type="time" className="input mt-2" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Andere tijd" />
      </section>

      <section>
        <label className="label" htmlFor="place">📍 Waar? <span className="font-semibold text-leaf-800/40">(optioneel)</span></label>
        <PlaceInput id="place" placeholder="Thuis, een shoppa, het park…" value={place} onChange={setPlace} options={places} />
      </section>

      <section>
        <label className="label">🎉 Wat gaan we doen? <span className="font-semibold text-leaf-800/40">(optioneel, meerdere kan)</span></label>
        <div className="flex flex-wrap gap-2">
          {options.map((v) => (
            <button key={v.id} type="button" onClick={() => toggleVibe(v.id)} className={`chip ${vibes.includes(v.id) ? 'chip-on' : 'chip-off'}`}>
              {v.emoji} {v.label}
            </button>
          ))}
          {vibes.filter((v) => !VIBES.some((x) => x.id === v)).map((v) => (
            <button key={v} type="button" onClick={() => toggleVibe(v)} className="chip chip-on">✨ {v} ✕</button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input className="input py-2.5" placeholder="Iets anders…" maxLength={30} value={custom}
            onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} />
          <button type="button" className="btn btn-soft" onClick={addCustom} disabled={!custom.trim()}>＋</button>
        </div>
      </section>

      {!editId && (
        <section>
          <label className="label">👥 Wie nodig je uit?</label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEveryone(true)} aria-pressed={everyone}
              className={`rounded-2xl border-2 p-3 text-left ${everyone ? 'border-leaf-600 bg-white' : 'border-leaf-100 bg-white/60'}`}>
              <span className="block font-black">👥 Al mijn maten</span>
              <span className="text-xs text-leaf-800/60">{friendsLoading ? '…' : `${friends.length} ${friends.length === 1 ? 'maat' : 'maten'}`}</span>
            </button>
            <button type="button" onClick={() => setEveryone(false)} aria-pressed={!everyone}
              className={`rounded-2xl border-2 p-3 text-left ${!everyone ? 'border-leaf-600 bg-white' : 'border-leaf-100 bg-white/60'}`}>
              <span className="block font-black">🎯 Kies maten</span>
              <span className="text-xs text-leaf-800/60">{picked.size ? `${picked.size} gekozen` : 'Alleen wie jij wil'}</span>
            </button>
          </div>
          {!everyone && (
            <div className="mt-3 flex flex-wrap gap-2">
              {friends.map((f) => (
                <button key={f.id} type="button" onClick={() => togglePick(f.id)} className={`chip ${picked.has(f.id) ? 'chip-on' : 'chip-off'}`}>
                  <Avatar profile={f} size="xs" /> {f.display_name || f.username}
                </button>
              ))}
              {friends.length === 0 && <p className="text-sm text-leaf-800/60">Je hebt nog geen maten om uit te nodigen.</p>}
            </div>
          )}
        </section>
      )}

      <section>
        <label className="label" htmlFor="title">🏷️ Naam <span className="font-semibold text-leaf-800/40">(optioneel)</span></label>
        <input id="title" className="input" maxLength={80} placeholder={autoTitle} value={title} onChange={(e) => setTitle(e.target.value)} />
      </section>

      <section>
        <label className="label" htmlFor="note">📝 Nog iets? <span className="font-semibold text-leaf-800/40">(optioneel)</span></label>
        <textarea id="note" className="input min-h-20" maxLength={500} placeholder="Neem je eigen vloei mee, ik heb chips"
          value={note} onChange={(e) => setNote(e.target.value)} />
      </section>

      {error && <ErrorBox bug={error.startsWith('Er ging')}>{error}</ErrorBox>}
      <button className="btn btn-primary w-full py-4 text-lg" disabled={busy}>
        {busy ? 'Even geduld…' : editId ? 'Opslaan ✏️' : `📅 Plannen & ${invitees.length} ${invitees.length === 1 ? 'maat' : 'maten'} uitnodigen`}
      </button>
    </form>
  )
}

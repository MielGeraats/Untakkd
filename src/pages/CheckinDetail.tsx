import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { BadgeCelebration, type BadgeProgress } from '../components/BadgeCelebration'
import { CheckinCard } from '../components/CheckinCard'
import { ChevronLeft } from '../components/Icons'
import { Empty, Spinner } from '../components/Spinner'
import { useMe } from '../lib/auth'
import { CHECKIN_SELECT, normalizeCheckin, withSessions } from '../lib/queries'
import type { Badge } from '../lib/stats'
import { supabase } from '../lib/supabase'
import { timeAgo } from '../lib/time'
import type { Checkin, Comment } from '../lib/types'

export function CheckinDetail() {
  const { id } = useParams()
  const me = useMe()
  const navigate = useNavigate()
  const location = useLocation()
  // only set right after posting your own check-in; closing clears it, so it shows once
  const after = location.state as { unlocked?: Badge[]; progress?: BadgeProgress[] } | null
  const unlocked = after?.unlocked ?? []
  const progress = after?.progress ?? []
  const [checkin, setCheckin] = useState<Checkin | null | undefined>(undefined)
  const [comments, setComments] = useState<Comment[]>([])
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)

  const loadComments = useCallback(async () => {
    const { data } = await supabase.from('comments').select('*, profile:profiles!comments_user_id_fkey(*)')
      .eq('checkin_id', Number(id)).order('created_at')
    setComments((data ?? []) as Comment[])
  }, [id])

  useEffect(() => {
    supabase.from('checkins').select(CHECKIN_SELECT).eq('id', Number(id)).maybeSingle()
      .then(async ({ data }) => setCheckin(data ? (await withSessions([normalizeCheckin(data)]))[0] : null))
    loadComments()
  }, [id, loadComments])

  async function addComment(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    setBusy(true)
    const { error } = await supabase.from('comments').insert({ checkin_id: Number(id), body: body.trim() })
    setBusy(false)
    if (!error) {
      setBody('')
      loadComments()
    }
  }

  async function deleteComment(cid: number) {
    await supabase.from('comments').delete().eq('id', cid)
    loadComments()
  }

  async function deleteCheckin() {
    if (!checkin || !confirm('Deze check-in echt verwijderen?')) return
    if (checkin.photo_path) await supabase.storage.from('photos').remove([checkin.photo_path])
    await supabase.from('checkins').delete().eq('id', checkin.id)
    navigate('/', { replace: true })
  }

  if (checkin === undefined) return <Spinner />
  if (checkin === null) return <Empty emoji="🌫️" title="Deze check-in is in rook opgegaan">Hij is verwijderd, of je bent geen maten met degene die hem plaatste.</Empty>

  return (
    <div className="space-y-4">
      <button onClick={() => navigate(-1)} className="btn btn-ghost btn-sm -ml-3"><ChevronLeft className="size-5" /> Terug</button>

      {(unlocked.length > 0 || progress.length > 0) && (
        <BadgeCelebration badges={unlocked} progress={progress} onClose={() => navigate(location.pathname, { replace: true, state: null })} />
      )}

      <CheckinCard c={checkin} commentCount={comments.length} linkToDetail={false} />

      <section className="card p-4">
        <h2 className="mb-3 font-black">Reacties</h2>
        {comments.length === 0 && <p className="mb-3 text-sm text-leaf-800/50">Nog geen reacties. Zeg eens iets liefs 💚</p>}
        <ul className="space-y-3">
          {comments.map((cm) => (
            <li key={cm.id} className="flex gap-2.5">
              <Link to={`/u/${cm.profile.username}`}><Avatar profile={cm.profile} size="sm" /></Link>
              <div className="min-w-0 flex-1 rounded-2xl bg-leaf-50 px-3 py-2">
                <div className="flex items-baseline gap-2">
                  <Link to={`/u/${cm.profile.username}`} className="text-sm font-extrabold">{cm.profile.display_name || cm.profile.username}</Link>
                  <span className="text-xs text-leaf-800/45">{timeAgo(cm.created_at)}</span>
                  {(cm.user_id === me.id || checkin.user_id === me.id) && (
                    <button onClick={() => deleteComment(cm.id)} className="ml-auto text-xs font-bold text-leaf-800/40 hover:text-red-600">Verwijder</button>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{cm.body}</p>
              </div>
            </li>
          ))}
        </ul>
        <form onSubmit={addComment} className="mt-4 flex gap-2">
          <input className="input py-2.5" placeholder="Zeg er wat van…" maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
          <button className="btn btn-primary" disabled={busy || !body.trim()}>Plaats</button>
        </form>
      </section>

      {checkin.user_id !== me.id && !checkin.session_mates?.some((p) => p.id === me.id) && (
        <Link to="/checkin/new" state={{ join: checkin }} className="btn btn-soft w-full">🔄 Zelfde rotation</Link>
      )}

      {checkin.user_id === me.id && (
        <div className="flex gap-2">
          <Link to={`/checkin/${checkin.id}/edit`} className="btn btn-soft btn-sm flex-1">✏️ Bewerken / mensen taggen</Link>
          <button onClick={deleteCheckin} className="btn btn-danger btn-sm flex-1">Verwijderen</button>
        </div>
      )}
    </div>
  )
}

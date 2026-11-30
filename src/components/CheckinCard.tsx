import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMe } from '../lib/auth'
import { checkinMethod } from '../lib/constants'
import { placeUrl } from '../lib/places'
import { personName } from '../lib/queries'
import { photoUrl, supabase } from '../lib/supabase'
import { timeAgo } from '../lib/time'
import type { Checkin, CheckinPerson } from '../lib/types'
import { Avatar } from './Avatar'
import { ChatIcon, FlameIcon } from './Icons'
import { Stars } from './Stars'
import { StrainTypePill } from './StrainTypePill'

function PersonLink({ p }: { p: CheckinPerson }) {
  return p.profile?.username ? (
    <Link to={`/u/${p.profile.username}`} className="font-bold text-leaf-700 hover:underline">{personName(p)}</Link>
  ) : (
    <span className="font-bold">{personName(p)}</span>
  )
}

function PeopleList({ people }: { people: CheckinPerson[] }) {
  return (
    <>
      {people.map((p, i) => (
        <span key={p.id}>
          {i > 0 && (i === people.length - 1 ? ' & ' : ', ')}
          <PersonLink p={p} />
        </span>
      ))}
    </>
  )
}

export function CheckinCard({ c, commentCount, linkToDetail = true }: { c: Checkin; commentCount?: number; linkToDetail?: boolean }) {
  const me = useMe()
  // newest first, like Untappd
  const [likers, setLikers] = useState(() =>
    [...c.likes].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')))
  const liked = likers.some((l) => l.user_id === me.id)
  const likes = likers
  const method = checkinMethod(c)
  const rollers = c.people.filter((p) => p.role === 'roller')
  const buddies = c.people.filter((p) => p.role === 'buddy')
  const comments = commentCount ?? c.comments[0]?.count ?? 0
  // Offer "Zelfde rotation" on friends' recent check-ins (last 6 hours) that you haven't joined yet.
  const joined = c.user_id !== me.id && Boolean(c.session_mates?.some((p) => p.id === me.id))
  const canJoin = linkToDetail && c.user_id !== me.id && !joined && Date.now() - new Date(c.created_at).getTime() < 6 * 3600_000

  async function toggleLike() {
    if (liked) {
      const before = likers
      setLikers((l) => l.filter((x) => x.user_id !== me.id))
      const { error } = await supabase.from('likes').delete().match({ checkin_id: c.id, user_id: me.id })
      if (error) setLikers(before)
    } else {
      setLikers((l) => [{ user_id: me.id, created_at: new Date().toISOString(), profile: me }, ...l])
      const { error } = await supabase.from('likes').insert({ checkin_id: c.id })
      if (error) setLikers((l) => l.filter((x) => x.user_id !== me.id))
    }
  }

  const details: [string, string, ReactNode][] = []
  const placeLink = (kind: 'spot' | 'shop', name: string) => (
    <Link to={placeUrl(kind, name)} className="font-bold text-leaf-700 hover:underline">{name}</Link>
  )
  if (c.smoked_at) details.push(['📍', 'Gerookt bij', placeLink('spot', c.smoked_at)])
  if (c.bought_at) details.push(['🛒', 'Gescoord bij', placeLink('shop', c.bought_at)])
  if (rollers.length) {
    details.push(['🌀', 'Gedraaid door', <>
      <PeopleList people={rollers} />
      {c.roll_style === 'inside_out' && (
        <span className="ml-1.5 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-black text-violet-800">🔄 inside out</span>
      )}
    </>])
  }
  if (buddies.length) details.push(['👥', 'Met', <PeopleList people={buddies} />])
  // Rotation mates who aren't tagged already (otherwise the same people show up twice).
  const tagged = new Set(c.people.map((p) => p.user_id).filter(Boolean))
  const extraMates = (c.session_mates ?? []).filter((p) => !tagged.has(p.id))
  if (extraMates.length) {
    details.push(['🤝', 'Ook in de rotation', extraMates.map((p, i) => (
      <span key={p.id}>
        {i > 0 && (i === extraMates.length - 1 ? ' & ' : ', ')}
        <Link to={`/u/${p.username}`} className="font-bold text-leaf-700 hover:underline">{p.display_name || p.username}</Link>
      </span>
    ))])
  }

  return (
    <article className="card overflow-hidden">
      <div className="p-4">
        <header className="flex gap-3">
          <Link to={`/u/${c.profile.username}`}><Avatar profile={c.profile} /></Link>
          <div className="min-w-0 flex-1">
            <p className="leading-snug">
              <Link to={`/u/${c.profile.username}`} className="font-extrabold hover:underline">
                {c.profile.display_name || c.profile.username}
              </Link>{' '}
              <span className="text-leaf-800/70">{c.method === 'edible' ? 'smult van' : c.method === 'gummy' ? 'kauwt op' : 'rookt'}</span>{' '}
              <Link to={`/strains/${c.strain.id}`} className="font-extrabold text-leaf-700 hover:underline">{c.strain.name}</Link>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-leaf-800/60">
              <span>{method.emoji} {method.label}</span>
              <StrainTypePill type={c.strain.type} />
              <span aria-hidden>·</span>
              <Link to={`/checkin/${c.id}`} className="hover:underline">{timeAgo(c.created_at)}</Link>
            </div>
          </div>
        </header>

        <div className="mt-3 flex items-center gap-2">
          <Stars value={c.rating} size={20} />
          <span className="font-black text-leaf-700">{c.rating.toFixed(1)}</span>
        </div>

        {details.length > 0 && (
          <dl className="mt-3 space-y-1 text-sm">
            {details.map(([emoji, label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="shrink-0"><span aria-hidden>{emoji}</span><span className="sr-only">{label}</span></dt>
                <dd className="min-w-0"><span className="text-leaf-800/60">{label} </span>{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <EarnedBadges c={c} />

        {c.notes && <p className="mt-3 rounded-2xl bg-leaf-50 px-3 py-2 text-sm italic text-leaf-900/80">“{c.notes}”</p>}
      </div>

      {c.photo_path && (
        <img src={photoUrl(c.photo_path)} alt={`Foto van ${c.strain.name}`} loading="lazy"
          className="max-h-[28rem] w-full bg-leaf-100 object-cover" />
      )}

      <Likers likers={likers} meId={me.id} />

      <footer className="flex items-center gap-1 border-t border-leaf-100 px-2 py-1.5">
        <button onClick={toggleLike} aria-pressed={liked}
          className={`btn btn-sm ${liked ? 'text-orange-500' : 'text-leaf-700/70'} hover:bg-leaf-50`}>
          <FlameIcon filled={liked} className="size-5" />
          <span>{liked ? 'Aangestoken' : 'Aansteken'}{likes.length > 0 && ` · ${likes.length}`}</span>
        </button>
        {linkToDetail ? (
          <Link to={`/checkin/${c.id}`} className="btn btn-sm text-leaf-700/70 hover:bg-leaf-50">
            <ChatIcon className="size-5" /> {comments > 0 ? comments : 'Reageer'}
          </Link>
        ) : (
          <span className="btn btn-sm pointer-events-none text-leaf-700/70"><ChatIcon className="size-5" /> {comments}</span>
        )}
        {canJoin && (
          <Link to="/checkin/new" state={{ join: c }} className="btn btn-sm ml-auto text-leaf-700 hover:bg-leaf-50">
            🔄 Zelfde rotation
          </Link>
        )}
        {joined && (
          <span className="ml-auto flex items-center gap-1.5 pr-3 text-xs font-bold text-leaf-700">
            <span className="relative">
              🔄
              <span aria-label="Ingecheckt" className="absolute -right-1.5 -top-1.5 flex size-3.5 items-center justify-center rounded-full bg-leaf-600 text-[9px] font-black text-white ring-2 ring-white">✓</span>
            </span>
            Jij zat erbij
          </span>
        )}
      </footer>
    </article>
  )
}

/** "🔥 Aangestoken door Axel, Jan en 3 anderen", tap to see everyone. */
function Likers({ likers, meId }: { likers: Checkin['likes']; meId: string }) {
  const [open, setOpen] = useState(false)
  if (likers.length === 0) return null
  // you first, then the rest
  const list = [...likers.filter((l) => l.user_id === meId), ...likers.filter((l) => l.user_id !== meId)]
  const name = (l: Checkin['likes'][number]) =>
    l.user_id === meId ? 'jou' : l.profile?.display_name?.split(' ')[0] || l.profile?.username || 'iemand'
  const shown = list.slice(0, 2)
  const rest = list.length - shown.length

  return (
    <div className="border-t border-leaf-100 px-4 py-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-center gap-2 text-left text-sm">
        <span className="flex shrink-0 -space-x-2">
          {list.slice(0, 3).map((l) => <Avatar key={l.user_id} profile={l.profile ?? null} size="xs" />)}
        </span>
        <span className="min-w-0 flex-1 text-leaf-800/70">
          🔥 Aangestoken door{' '}
          {shown.map((l, i) => (
            <span key={l.user_id}>
              {i > 0 && (rest === 0 ? ' en ' : ', ')}
              <b className="text-leaf-900">{name(l)}</b>
            </span>
          ))}
          {rest > 0 && <> en <b className="text-leaf-900">{rest} {rest === 1 ? 'ander' : 'anderen'}</b></>}
        </span>
        {list.length > 2 && <span className="shrink-0 text-xs font-bold text-leaf-700">{open ? 'Minder' : 'Alle'}</span>}
      </button>
      {open && (
        <ul className="mt-2 space-y-1.5">
          {list.map((l) => (
            <li key={l.user_id}>
              <Link to={`/u/${l.profile?.username}`} className="flex items-center gap-2 text-sm font-bold hover:underline">
                <Avatar profile={l.profile ?? null} size="sm" />
                {l.user_id === meId ? 'Jij' : l.profile?.display_name || l.profile?.username}
                {l.profile?.username && <span className="text-xs font-semibold text-leaf-800/50">@{l.profile.username}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "🏅 Verdiend: 💍 Frodo Baapins · Lvl 2  +1": the badges this check-in earned, tap one to see it. */
function EarnedBadges({ c }: { c: Checkin }) {
  const [open, setOpen] = useState(false)
  // only the highest level per badge (a check-in can jump two levels at once)
  const best = new Map<string, NonNullable<Checkin['earned']>[number]>()
  for (const b of c.earned ?? []) {
    if (b.silent) continue
    if ((best.get(b.badge_id)?.level ?? 0) < b.level) best.set(b.badge_id, b)
  }
  const list = [...best.values()].sort((a, b) => b.level - a.level)
  if (!list.length) return null
  const shown = open ? list : list.slice(0, 2)
  const rest = list.length - shown.length
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-bold text-leaf-800/50">🏅 Verdiend</span>
      {shown.map((b) => (
        <Link key={b.badge_id} to={`/u/${c.profile.username}?badge=${encodeURIComponent(b.badge_id)}&lvl=${b.level}`}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800 hover:bg-amber-100">
          <span aria-hidden>{b.emoji}</span>
          <span className="truncate">{b.name}</span>
          {b.level > 1 && <span className="text-[10px] font-black text-amber-600">Lvl {b.level}</span>}
        </Link>
      ))}
      {rest > 0 && (
        <button type="button" onClick={() => setOpen(true)} className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-black text-amber-700">+{rest}</button>
      )}
    </div>
  )
}

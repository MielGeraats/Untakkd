import { CHECKIN_SELECT, normalizeCheckin, sessionKey, withSessions } from './queries'
import { supabase } from './supabase'
import type { Checkin, Profile } from './types'

export type NotificationKind = 'tag' | 'like' | 'comment' | 'join' | 'request' | 'friends' | 'accepted' | 'badge' | 'invite' | 'rsvp'

export type Notification = {
  key: string
  kind: NotificationKind
  at: string
  actor: Profile
  /** the check-in it's about (for likes/comments/joins: your check-in; for tags: theirs) */
  checkinId?: number
  strainName?: string
  /** tags only: the full check-in, so you can hit "Zelfde rotation" */
  checkin?: Checkin
  roller?: boolean
  comment?: string
  /** tag + they joined your rotation with that same check-in: shown as one notification */
  joinedYours?: boolean
  badge?: { id: string; emoji: string; name: string; level: number }
  /** agenda: the plan, and for rsvp the answer */
  event?: { id: number; title: string; starts_at: string; has_time: boolean }
  rsvp?: 'going' | 'maybe' | 'declined'
}

const LIMIT = 40
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any

/** Everything that happened to you: tags, 🔥, comments, rotation joins and friend stuff. Newest first. */
export async function fetchNotifications(me: string, meProfile: Profile): Promise<Notification[]> {
  const { data: mine } = await supabase.from('checkins').select('id, session_of, strain:strains(name)')
    .eq('user_id', me).order('created_at', { ascending: false }).limit(200)
  const myCheckins = (mine ?? []) as Row[]
  const ids = myCheckins.map((c) => c.id)
  const strainOf = new Map<number, string>(myCheckins.map((c) => [c.id, c.strain?.name]))
  const sessionOwner = new Map<number, number>(myCheckins.map((c) => [sessionKey(c), c.id]))
  const keys = [...sessionOwner.keys()]
  const none = { data: [] as Row[] }

  const [tags, likes, comments, joins, friendships] = await Promise.all([
    supabase.from('checkin_people').select('checkin_id, role, created_at, checkin:checkins!inner(user_id)')
      .eq('user_id', me).neq('checkin.user_id', me).order('created_at', { ascending: false }).limit(LIMIT),
    ids.length ? supabase.from('likes').select('checkin_id, created_at, user_id, profile:profiles(*)')
      .in('checkin_id', ids).neq('user_id', me).order('created_at', { ascending: false }).limit(LIMIT) : none,
    ids.length ? supabase.from('comments').select('id, checkin_id, created_at, body, user_id, profile:profiles!comments_user_id_fkey(*)')
      .in('checkin_id', ids).neq('user_id', me).order('created_at', { ascending: false }).limit(LIMIT) : none,
    keys.length ? supabase.from('checkins').select('id, session_of, created_at, user_id, profile:profiles!checkins_user_id_fkey(*)')
      .in('session_of', keys).neq('user_id', me).order('created_at', { ascending: false }).limit(LIMIT) : none,
    supabase.from('friendships').select('id, status, created_at, requester_id, addressee_id, requester:profiles!friendships_requester_id_fkey(*), addressee:profiles!friendships_addressee_id_fkey(*)')
      .order('created_at', { ascending: false }).limit(LIMIT),
  ])

  // Tags: load the full check-ins so "Zelfde rotation" works.
  const tagRows = (tags.data ?? []) as Row[]
  const tagIds = [...new Set(tagRows.map((t) => t.checkin_id))]
  const { data: tagged } = tagIds.length ? await supabase.from('checkins').select(CHECKIN_SELECT).in('id', tagIds) : none
  const taggedById = new Map((await withSessions((tagged ?? []).map(normalizeCheckin))).map((c) => [c.id, c]))

  const out: Notification[] = []
  const seenTag = new Set<number>()
  for (const t of tagRows) {
    const c = taggedById.get(t.checkin_id)
    if (!c || seenTag.has(c.id)) continue
    seenTag.add(c.id)
    out.push({ key: `tag-${c.id}`, kind: 'tag', at: t.created_at, actor: c.profile, checkinId: c.id, strainName: c.strain.name,
      checkin: c, roller: tagRows.some((x) => x.checkin_id === c.id && x.role === 'roller') })
  }
  for (const l of (likes.data ?? []) as Row[]) {
    if (l.profile) out.push({ key: `like-${l.checkin_id}-${l.user_id}`, kind: 'like', at: l.created_at, actor: l.profile, checkinId: l.checkin_id, strainName: strainOf.get(l.checkin_id) })
  }
  for (const c of (comments.data ?? []) as Row[]) {
    if (c.profile) out.push({ key: `comment-${c.id}`, kind: 'comment', at: c.created_at, actor: c.profile, checkinId: c.checkin_id, strainName: strainOf.get(c.checkin_id), comment: c.body })
  }
  for (const j of (joins.data ?? []) as Row[]) {
    // Joined your rotation AND tagged you with the same check-in? Then that's one notification, not two.
    const tag = out.find((n) => n.kind === 'tag' && n.checkinId === j.id)
    if (tag) {
      tag.joinedYours = true
      if (j.created_at > tag.at) tag.at = j.created_at
      continue
    }
    const yours = sessionOwner.get(j.session_of)
    if (j.profile) out.push({ key: `join-${j.id}`, kind: 'join', at: j.created_at, actor: j.profile, checkinId: j.id, strainName: yours ? strainOf.get(yours) : undefined })
  }
  for (const f of (friendships.data ?? []) as Row[]) {
    const incoming = f.addressee_id === me
    const actor = incoming ? f.requester : f.addressee
    if (!actor) continue
    // accepted requests you sent show as "accepted"; ones you received as "you're now friends"
    const kind: NotificationKind = f.status === 'pending' ? (incoming ? 'request' : 'friends') : incoming ? 'friends' : 'accepted'
    if (f.status === 'pending' && !incoming) continue // your own outgoing request isn't news
    out.push({ key: `friend-${f.id}`, kind, at: f.created_at, actor })
  }
  // Badges you earned (only your own; the starting point for old badges is saved 'silent')
  const { data: badges } = await supabase.from('badge_events').select('id, badge_id, level, name, emoji, created_at')
    .eq('user_id', me).eq('silent', false).order('created_at', { ascending: false }).limit(LIMIT)
  for (const b of (badges ?? []) as Row[]) {
    out.push({ key: `badge-${b.id}`, kind: 'badge', at: b.created_at, actor: meProfile, badge: { id: b.badge_id, emoji: b.emoji, name: b.name, level: b.level } })
  }
  // Agenda: invitations to you, and answers to your plans
  const [invites, rsvps] = await Promise.all([
    supabase.from('event_invites').select('created_at, event:events!inner(id, title, starts_at, has_time, host_id, host:profiles!events_host_id_fkey(*))')
      .eq('user_id', me).neq('event.host_id', me).order('created_at', { ascending: false }).limit(LIMIT),
    supabase.from('event_invites').select('responded_at, status, user_id, profile:profiles(*), event:events!inner(id, title, starts_at, has_time, host_id)')
      .eq('event.host_id', me).neq('user_id', me).neq('status', 'invited').not('responded_at', 'is', null)
      .order('responded_at', { ascending: false }).limit(LIMIT),
  ])
  for (const i of (invites.data ?? []) as Row[]) {
    if (i.event?.host) out.push({ key: `invite-${i.event.id}`, kind: 'invite', at: i.created_at, actor: i.event.host, event: i.event })
  }
  for (const r of (rsvps.data ?? []) as Row[]) {
    if (r.profile) out.push({ key: `rsvp-${r.event.id}-${r.user_id}`, kind: 'rsvp', at: r.responded_at, actor: r.profile, event: r.event, rsvp: r.status })
  }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80)
}

/** How many notifications arrived since `since` (for the red counter on the bell). */
export async function countNew(me: string, since: string): Promise<number> {
  const head = { count: 'exact' as const, head: true }
  const [tags, likes, comments, requests, mine, badges, invites, rsvps] = await Promise.all([
    // ids, not just a count: a tag and a rotation join from the same check-in are one notification
    supabase.from('checkin_people').select('checkin_id, checkin:checkins!inner(user_id)')
      .eq('user_id', me).neq('checkin.user_id', me).gt('created_at', since).limit(200),
    supabase.from('likes').select('user_id, checkin:checkins!inner(user_id)', head)
      .eq('checkin.user_id', me).neq('user_id', me).gt('created_at', since),
    supabase.from('comments').select('id, checkin:checkins!inner(user_id)', head)
      .eq('checkin.user_id', me).neq('user_id', me).gt('created_at', since),
    supabase.from('friendships').select('id', head).eq('addressee_id', me).gt('created_at', since),
    supabase.from('checkins').select('id, session_of').eq('user_id', me).order('created_at', { ascending: false }).limit(50),
    supabase.from('badge_events').select('id', head).eq('user_id', me).eq('silent', false).gt('created_at', since),
    supabase.from('event_invites').select('event_id, event:events!inner(host_id)', head).eq('user_id', me).neq('event.host_id', me).gt('created_at', since),
    supabase.from('event_invites').select('event_id, event:events!inner(host_id)', head).eq('event.host_id', me).neq('user_id', me).neq('status', 'invited').gt('responded_at', since),
  ])
  const keys = [...new Set(((mine.data ?? []) as Row[]).map(sessionKey))]
  const joins = keys.length
    ? (await supabase.from('checkins').select('id').in('session_of', keys).neq('user_id', me).gt('created_at', since).limit(200)).data ?? []
    : []
  const rotationish = new Set([...((tags.data ?? []) as Row[]).map((t) => t.checkin_id), ...(joins as Row[]).map((j) => j.id)])
  return rotationish.size + (likes.count ?? 0) + (comments.count ?? 0) + (requests.count ?? 0) + (badges.count ?? 0) + (invites.count ?? 0) + (rsvps.count ?? 0)
}

import { supabase } from './supabase'
import type { Profile } from './types'

export type RsvpStatus = 'invited' | 'going' | 'maybe' | 'declined'

export type EventInvite = { user_id: string; status: RsvpStatus; responded_at: string | null; profile: Profile | null }

export type AgendaEvent = {
  id: number
  host_id: string
  title: string
  starts_at: string
  has_time: boolean
  place: string | null
  vibes: string[]
  note: string | null
  everyone: boolean
  created_at: string
  host: Profile
  invites: EventInvite[]
}

/** "What are we doing?" options. */
export const VIBES: { id: string; emoji: string; label: string }[] = [
  { id: 'blowen', emoji: '🌿', label: 'Chill blowen' },
  { id: 'breindood', emoji: '🧠', label: 'Brein dood blowen' },
  { id: 'film', emoji: '🎬', label: 'Film kijken' },
  { id: 'serie', emoji: '📺', label: 'Serie bingen' },
  { id: 'airconsole', emoji: '🎮', label: 'AirConsole' },
  { id: 'gamen', emoji: '🕹️', label: 'Gamen' },
  { id: 'baapring', emoji: '💍', label: 'De Baapring' },
  { id: 'spelletjes', emoji: '🎲', label: 'Spelletjes' },
  { id: 'muziek', emoji: '🎵', label: 'Muziek draaien' },
  { id: 'munchies', emoji: '🍕', label: 'Munchies vreten' },
  { id: 'koken', emoji: '🍳', label: 'Samen koken' },
  { id: 'buiten', emoji: '🌳', label: 'Naar buiten' },
  { id: 'stappen', emoji: '🍻', label: 'Stappen' },
  { id: 'shoppa', emoji: '🛒', label: 'Shoppa-run' },
]
export const vibeInfo = (id: string) => VIBES.find((v) => v.id === id) ?? { id, emoji: '✨', label: id }

export const RSVP: Record<Exclude<RsvpStatus, 'invited'>, { emoji: string; label: string; short: string }> = {
  going: { emoji: '✅', label: 'Ik ben erbij', short: 'Erbij' },
  maybe: { emoji: '🤔', label: 'Misschien', short: 'Misschien' },
  declined: { emoji: '❌', label: 'Kan niet', short: 'Kan niet' },
}

const SELECT = '*, host:profiles!events_host_id_fkey(*), invites:event_invites(user_id, status, responded_at, profile:profiles(*))'

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

/** Everything you're hosting or invited to. Row-level security already limits it to those. */
export async function fetchEvents(when: 'upcoming' | 'past' = 'upcoming'): Promise<AgendaEvent[]> {
  const today = startOfToday().toISOString()
  const q = supabase.from('events').select(SELECT)
  const { data, error } = when === 'upcoming'
    ? await q.gte('starts_at', today).order('starts_at').limit(100)
    : await q.lt('starts_at', today).order('starts_at', { ascending: false }).limit(30)
  if (error) throw error
  return (data ?? []) as unknown as AgendaEvent[]
}

export async function fetchEvent(id: number): Promise<AgendaEvent | null> {
  const { data, error } = await supabase.from('events').select(SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  return data as unknown as AgendaEvent | null
}

export async function answer(eventId: number, userId: string, status: Exclude<RsvpStatus, 'invited'>) {
  const { error } = await supabase.from('event_invites')
    .update({ status, responded_at: new Date().toISOString() }).eq('event_id', eventId).eq('user_id', userId)
  if (error) throw error
}

export const myInvite = (e: AgendaEvent, me: string) => e.invites.find((i) => i.user_id === me)

// ---------------------------------------------------------------------------
// Dates, in Dutch
// ---------------------------------------------------------------------------

const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** "Vandaag", "Morgen", "Donderdag", or "Do 11 dec" further away. */
export function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = startOfToday()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  if (sameDay(d, today)) return 'Vandaag'
  if (sameDay(d, tomorrow)) return 'Morgen'
  const days = (d.getTime() - today.getTime()) / 86_400_000
  const day = DAYS[d.getDay()]
  if (days > 0 && days < 7) return day[0].toUpperCase() + day.slice(1)
  return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^\w/, (c) => c.toUpperCase())
}

export const timeLabel = (e: Pick<AgendaEvent, 'starts_at' | 'has_time'>) =>
  e.has_time ? new Date(e.starts_at).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) : null

export const whenLabel = (e: Pick<AgendaEvent, 'starts_at' | 'has_time'>) => {
  const t = timeLabel(e)
  return t ? `${dayLabel(e.starts_at)} · ${t}` : dayLabel(e.starts_at)
}

// ---------------------------------------------------------------------------
// "Zet in mijn agenda": an .ics file (Apple/Outlook) or a Google Calendar link
// ---------------------------------------------------------------------------

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const icsDay = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
const escape = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (m) => '\\' + m)

function describe(e: AgendaEvent) {
  return [e.vibes.map((v) => `${vibeInfo(v).emoji} ${vibeInfo(v).label}`).join(', '), e.note, `Via Untakkd: ${location.origin}/agenda/${e.id}`]
    .filter(Boolean).join('\n')
}

export function downloadIcs(e: AgendaEvent) {
  const start = new Date(e.starts_at)
  const end = new Date(start.getTime() + 3 * 3600_000) // assume a 3-hour session
  const nextDay = new Date(start)
  nextDay.setDate(start.getDate() + 1)
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Untakkd//Agenda//NL', 'BEGIN:VEVENT',
    `UID:untakkd-event-${e.id}@untakkd`, `DTSTAMP:${icsDate(new Date())}`,
    ...(e.has_time ? [`DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`] : [`DTSTART;VALUE=DATE:${icsDay(start)}`, `DTEND;VALUE=DATE:${icsDay(nextDay)}`]),
    `SUMMARY:${escape(e.title)}`, ...(e.place ? [`LOCATION:${escape(e.place)}`] : []), `DESCRIPTION:${escape(describe(e))}`,
    'END:VEVENT', 'END:VCALENDAR',
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${e.title.replace(/[^\w\- ]+/g, '').trim() || 'untakkd'}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export function googleCalendarUrl(e: AgendaEvent) {
  const start = new Date(e.starts_at)
  const end = new Date(start.getTime() + 3 * 3600_000)
  const nextDay = new Date(start)
  nextDay.setDate(start.getDate() + 1)
  const dates = e.has_time ? `${icsDate(start)}/${icsDate(end)}` : `${icsDay(start)}/${icsDay(nextDay)}`
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, details: describe(e), ...(e.place ? { location: e.place } : {}) })
  return `https://calendar.google.com/calendar/render?${p}`
}

import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { Profile } from '../lib/types'
import { Avatar } from './Avatar'
import { XIcon } from './Icons'

export type BasePlayer = { key: string; userId?: string; name: string; profile?: Profile }

/**
 * Players in seating order: drag at ⠿ (or use ↑↓), add friends with a tap, add guests by name.
 * Used by every game that goes round the circle.
 */
export function PlayerOrder<T extends BasePlayer>({ players, setPlayers, friends, meId, make, friendsLoading }: {
  players: T[]
  setPlayers: Dispatch<SetStateAction<T[]>>
  friends: Profile[]
  meId: string
  make: (p: BasePlayer) => T
  friendsLoading?: boolean
}) {
  const [guest, setGuest] = useState('')
  const listRef = useRef<HTMLOListElement>(null)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const taken = new Set(players.map((s) => s.key))

  const addFriend = (p: Profile) => setPlayers((s) => [...s, make({ key: `u:${p.id}`, userId: p.id, name: p.display_name || p.username || '?', profile: p })])
  const addGuest = () => {
    const name = guest.trim().slice(0, 40)
    if (!name || taken.has(`g:${name.toLowerCase()}`)) return
    setPlayers((s) => [...s, make({ key: `g:${name.toLowerCase()}`, name })])
    setGuest('')
  }
  // while dragging, the player moves to wherever your finger is
  const dragTo = (y: number) => {
    const items = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-seat]') ?? [])]
    let target = items.findIndex((el) => y < el.getBoundingClientRect().top + el.offsetHeight / 2)
    if (target === -1) target = items.length - 1
    setPlayers((list) => {
      const from = list.findIndex((x) => x.key === dragKey)
      if (from === -1 || from === target) return list
      const a = [...list]
      const [moved] = a.splice(from, 1)
      a.splice(target, 0, moved)
      return a
    })
  }
  const move = (i: number, d: -1 | 1) => setPlayers((s) => {
    const a = [...s]
    const j = i + d
    if (j < 0 || j >= a.length) return s
    ;[a[i], a[j]] = [a[j], a[i]]
    return a
  })

  return (
    <>
      <p className="mb-2 text-xs text-leaf-800/50">Sleep aan ⠿ om de volgorde te veranderen.</p>
      <ol ref={listRef} className="space-y-1.5">
        {players.map((s, i) => (
          <li key={s.key} data-seat
            className={`flex items-center gap-2 rounded-2xl px-2 py-1.5 transition-shadow ${dragKey === s.key ? 'relative z-10 scale-[1.02] bg-white shadow-lg ring-2 ring-leaf-400' : 'bg-leaf-50'}`}>
            <span aria-label="Slepen" className="cursor-grab touch-none select-none px-1 text-lg leading-none text-leaf-800/40 active:cursor-grabbing"
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragKey(s.key) }}
              onPointerMove={(e) => dragKey === s.key && dragTo(e.clientY)}
              onPointerUp={() => setDragKey(null)} onPointerCancel={() => setDragKey(null)}>⠿</span>
            <span className="w-5 text-center text-sm font-black text-leaf-500">{i + 1}</span>
            {s.profile ? <Avatar profile={s.profile} size="sm" /> : <span className="flex size-9 items-center justify-center rounded-full bg-white text-lg">✍️</span>}
            <span className="min-w-0 flex-1 truncate font-bold">{s.name}{s.userId === meId && ' (jij)'}</span>
            <button type="button" aria-label="Omhoog" onClick={() => move(i, -1)} className="btn btn-ghost btn-sm px-2" disabled={i === 0}>↑</button>
            <button type="button" aria-label="Omlaag" onClick={() => move(i, 1)} className="btn btn-ghost btn-sm px-2" disabled={i === players.length - 1}>↓</button>
            <button type="button" aria-label="Weghalen" onClick={() => setPlayers((x) => x.filter((y) => y.key !== s.key))} className="btn btn-ghost btn-sm px-2">
              <XIcon className="size-4" />
            </button>
          </li>
        ))}
      </ol>

      {!friendsLoading && friends.some((f) => !taken.has(`u:${f.id}`)) && (
        <div className="mt-3">
          <p className="label">Maten toevoegen</p>
          <div className="flex flex-wrap gap-2">
            {friends.filter((f) => !taken.has(`u:${f.id}`)).map((f) => (
              <button key={f.id} type="button" onClick={() => addFriend(f)} className="chip chip-off">
                <Avatar profile={f} size="xs" /> {f.display_name || f.username}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <input className="input py-2.5" placeholder="Gast zonder account…" maxLength={40} value={guest}
          onChange={(e) => setGuest(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest() } }} />
        <button type="button" className="btn btn-soft" onClick={addGuest} disabled={!guest.trim()}>＋</button>
      </div>
    </>
  )
}

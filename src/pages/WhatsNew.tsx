import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { TokenIcon } from '../components/Icons'
import { useMe } from '../lib/auth'
import { markUpdatesSeen, seenUpdates, visibleUpdates } from '../lib/changelog'

/** ✨ Wat is er nieuw: the newest features, newest first. */
export function WhatsNew() {
  const me = useMe()
  const [seenBefore] = useState(() => seenUpdates(me)) // highlight what was new when you opened this
  useEffect(() => { markUpdatesSeen(me) }, [me])
  const list = visibleUpdates(me)

  return (
    <div className="space-y-3">
      <h1 className="page-title mb-1">✨ Wat is er nieuw</h1>
      <p className="mb-3 text-sm text-leaf-800/60">De nieuwste features van Untakkd, vers van de pers.</p>
      {list.map((u) => {
        const fresh = !seenBefore.has(u.id)
        const day = new Date(u.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })
        const body = (
          <>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-leaf-100 text-2xl">{u.emoji === 'TOKEN' ? <TokenIcon className="size-8" /> : u.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="font-black">{u.title}</span>
                {fresh && <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-black text-white">NIEUW</span>}
              </span>
              <span className="block text-sm text-leaf-800/70">{u.text}</span>
              <span className="mt-1 block text-xs font-bold text-leaf-800/40">{day}{u.link && ' · Bekijken →'}</span>
            </span>
          </>
        )
        const cls = `card flex gap-3 p-4 ${fresh ? 'border-orange-300 bg-orange-50/70' : ''}`
        const link = u.link === '/u/' ? `/u/${me.username}` : u.link
        return link ? <Link key={u.id} to={link} className={`${cls} hover:bg-white`}>{body}</Link> : <div key={u.id} className={cls}>{body}</div>
      })}
    </div>
  )
}

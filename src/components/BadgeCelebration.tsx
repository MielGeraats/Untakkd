import { useState } from 'react'
import type { Badge } from '../lib/stats'

const CONFETTI = ['🎉', '✨', '🌿', '🔥', '⭐', '💨', '🎊', '🍃']
const SHOWN = 5 // progress rows before "show all"

/** A badge this check-in moved closer to its next level: prev = your score before it. */
export type BadgeProgress = { badge: Badge; prev: number }

/**
 * Shown right after your own check-in: badges you earned (with confetti) and how far
 * this check-in brought you in the other badges, so there's always something to see.
 */
export function BadgeCelebration({ badges, progress = [], onClose }: { badges: Badge[]; progress?: BadgeProgress[]; onClose: () => void }) {
  const [all, setAll] = useState(false)
  const won = badges.length > 0
  const levelUp = won && badges.every((b) => b.level > 1)
  const rows = all ? progress : progress.slice(0, SHOWN)
  return (
    <div role="dialog" aria-modal="true" aria-label={won ? 'Badge verdiend' : 'Badge-voortgang'}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-leaf-950/70 p-4 backdrop-blur-sm">
      {won && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} className="confetti absolute text-2xl"
              style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.25}s`, animationDuration: `${2.4 + (i % 5) * 0.4}s` }}>
              {CONFETTI[i % CONFETTI.length]}
            </span>
          ))}
        </div>
      )}

      <div className="relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[2rem] bg-gradient-to-br from-amber-50 via-white to-leaf-50 p-6 text-center shadow-2xl">
        <p className="text-sm font-black uppercase tracking-widest text-amber-600">
          {levelUp ? 'Level up!' : badges.length > 1 ? 'Nieuwe badges!' : won ? 'Nieuwe badge!' : 'Check-in staat!'}
        </p>
        <h2 className="mt-1 text-3xl font-black">{levelUp ? '🚀 Lekker bezig' : won ? '🎉 Proost!' : '🌿 Weer een stapje'}</h2>

        {won && (
          <div className="mt-5 space-y-3">
            {badges.map((b, i) => (
              <div key={b.id} className="pop-in flex items-center gap-4 rounded-3xl border-2 border-amber-300 bg-white p-4 text-left shadow-sm"
                style={{ animationDelay: `${0.15 + i * 0.2}s` }}>
                <span className="text-5xl drop-shadow">{b.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-black leading-tight">{b.name}</span>
                  {b.maxLevel > 1 && <span className="mt-0.5 inline-block rounded-full bg-leaf-600 px-2 py-0.5 text-[11px] font-black text-white">LVL {b.level}{!b.next && ' · MAX 👑'}</span>}
                  <span className="mt-1 block text-xs text-leaf-800/60">{b.next ? `Volgende level bij ${b.next}` : b.desc}</span>
                </span>
              </div>
            ))}
          </div>
        )}

        {progress.length > 0 && (
          <div className="mt-5 text-left">
            <p className="mb-2 text-xs font-black uppercase tracking-wider text-leaf-800/50">{won ? 'En verder op weg naar' : 'Op weg naar'}</p>
            <ul className="space-y-2">
              {rows.map(({ badge: b, prev }, i) => <ProgressRow key={b.id} b={b} prev={prev} delay={0.1 + (badges.length + i) * 0.08} />)}
            </ul>
            {!all && progress.length > SHOWN && (
              <button type="button" onClick={() => setAll(true)} className="mt-2 w-full text-center text-xs font-bold text-leaf-600">
                ▾ Nog {progress.length - SHOWN} badges
              </button>
            )}
          </div>
        )}

        <button type="button" onClick={onClose} className="btn btn-primary mt-6 w-full py-4 text-lg">{won ? 'Lekker! Verder 🔥' : 'Lekker! 🔥'}</button>
        {won && <p className="mt-2 text-xs text-leaf-800/45">Staat ook in je meldingen 🔔</p>}
      </div>
    </div>
  )
}

/** One badge's bar: what you had (green) plus what this check-in added (amber). */
function ProgressRow({ b, prev, delay }: { b: Badge; prev: number; delay: number }) {
  const next = b.next ?? 1
  const had = Math.min(100, (prev / next) * 100)
  const now = Math.min(100, (b.current / next) * 100)
  const target = b.ladder.find((l) => l.level === b.level + 1)?.title ?? b.name
  const togo = next - b.current
  return (
    <li className="pop-in rounded-2xl bg-white p-3 shadow-sm" style={{ animationDelay: `${delay}s` }}>
      <div className="flex items-center gap-2.5">
        <span className={`text-2xl ${b.earned ? '' : 'grayscale'}`}>{b.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-black leading-tight">{target}</span>
          <span className="block text-[11px] font-bold text-leaf-800/50">
            {b.current} / {next} · nog {togo}{b.earned ? ` → Lvl ${b.level + 1}` : ''}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-700">+{b.current - prev}</span>
      </div>
      <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-leaf-100">
        <div className="absolute inset-y-0 left-0 rounded-full bg-amber-400" style={{ width: `${now}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-leaf-500" style={{ width: `${had}%` }} />
      </div>
    </li>
  )
}

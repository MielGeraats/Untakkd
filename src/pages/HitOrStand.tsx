import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from '../components/Icons'
import {
  ACTIONS, DIFFICULTY, MODES, deal, handName, isBlackjack, playOut,
  type Action, type Card, type Hand, type Mode, type PlayOut,
} from '../lib/hitorstand'

const STORAGE = 'untakkd:hitorstand'
type Saved = { mode: Mode; best: number }
type Result = { picked: Action | null; right: boolean; poffen: number } // picked null = blackjack

const load = (): Saved => {
  try { return { mode: 'mix', best: 0, ...JSON.parse(localStorage.getItem(STORAGE) ?? '{}') } } catch { return { mode: 'mix', best: 0 } }
}

export function HitOrStand() {
  const [saved, setSaved] = useState(load)
  const [hand, setHand] = useState<Hand>(() => deal(saved.mode))
  const [result, setResult] = useState<Result | null>(null)
  const [score, setScore] = useState({ right: 0, wrong: 0, streak: 0 })
  useEffect(() => { localStorage.setItem(STORAGE, JSON.stringify(saved)) }, [saved])

  const blackjack = isBlackjack(hand.p1.rank, hand.p2.rank)

  function pick(a: Action | null) {
    if (result) return
    const right = a === null || a === hand.best
    const poffen = a === null ? 3 : right ? (a === 'DOUBLE' || a === 'SPLIT' ? 2 : 1) : 0
    setResult({ picked: a, right, poffen })
    setScore((s) => {
      const streak = right ? s.streak + 1 : 0
      if (streak > saved.best) setSaved((v) => ({ ...v, best: streak }))
      return { right: s.right + (right ? 1 : 0), wrong: s.wrong + (right ? 0 : 1), streak }
    })
    navigator.vibrate?.(right ? 30 : [60, 40, 60])
  }
  const next = (mode = saved.mode) => { setHand(deal(mode)); setResult(null) }
  const setMode = (mode: Mode) => { setSaved((v) => ({ ...v, mode })); next(mode) }

  const lvl = DIFFICULTY[hand.level]

  return (
    <div className="space-y-4">
      <Link to="/spellen" className="btn btn-ghost btn-sm -ml-3"><ChevronLeft className="size-5" /> Spellen</Link>

      <div className="flex gap-2">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`flex-1 rounded-2xl border-2 px-2 py-2 text-left transition ${saved.mode === m ? 'border-leaf-600 bg-white' : 'border-transparent bg-white/60'}`}>
            <span className="block text-sm font-black">{MODES[m].label}</span>
            <span className="block text-[11px] text-leaf-800/55">{MODES[m].sub}</span>
          </button>
        ))}
      </div>

      {/* the table */}
      <section className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-leaf-700 to-leaf-900 p-5 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-black">🃏 Hit or Stand</h1>
          <span className={`rounded-full px-2.5 py-1 text-xs font-black ${lvl.className}`}>{lvl.emoji} {lvl.label}</span>
        </div>

        <p className="mt-4 text-center text-xs font-bold uppercase tracking-widest text-white/60">Dealer</p>
        <div className="mt-1 flex justify-center"><PlayingCard c={hand.dealer} /></div>

        <p className="mt-5 text-center text-xs font-bold uppercase tracking-widest text-white/60">Jij</p>
        <div className="mt-1 flex justify-center gap-2"><PlayingCard c={hand.p1} /><PlayingCard c={hand.p2} /></div>
        <p className="mt-2 text-center text-sm font-bold text-white/70">{handName(hand.p1.rank, hand.p2.rank)}</p>
      </section>

      {!result ? (
        blackjack ? (
          <button type="button" onClick={() => pick(null)} className="btn w-full bg-amber-400 py-5 text-xl text-white shadow-lg">
            🎰 BLACKJACK! Claim je 3 poffen
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(ACTIONS) as Action[]).map((a) => (
              <button key={a} type="button" onClick={() => pick(a)} className="btn btn-soft py-4 text-lg">
                {ACTIONS[a].emoji} {ACTIONS[a].label}
              </button>
            ))}
          </div>
        )
      ) : (
        <section className={`card p-5 text-center ${result.right ? 'border-leaf-400 bg-leaf-50' : 'border-red-300 bg-red-50'}`}>
          {result.picked === null ? (
            <>
              <p className="text-3xl font-black text-amber-500">🎰 Blackjack!</p>
              <p className="mt-1 font-bold">Neem 3 poffen. Je verdient het.</p>
            </>
          ) : result.right ? (
            <>
              <p className="text-3xl font-black text-leaf-700">✔ Goed!</p>
              <p className="mt-1 font-bold">{result.poffen === 2 ? `${ACTIONS[hand.best].label} = 2 poffen!` : 'Neem een pof 💨'}</p>
            </>
          ) : (
            <>
              <p className="text-3xl font-black text-red-600">✖ Fout! Jilla time 👮</p>
              <p className="mt-1 text-sm">
                {handName(hand.p1.rank, hand.p2.rank)} tegen een {hand.dealer.rank}: <b>{ACTIONS[hand.best].emoji} {ACTIONS[hand.best].label}</b>
              </p>
            </>
          )}
          <PlayOutView hand={hand} result={result} />
          <button type="button" onClick={() => next()} className="btn btn-primary mt-4 w-full py-3">Volgende hand ▶</button>
        </section>
      )}

      <section className="card grid grid-cols-4 gap-1 p-3 text-center">
        {[[score.right, 'Goed', 'text-leaf-700'], [score.wrong, 'Jilla', 'text-red-600'], [score.streak, 'Reeks 🔥', 'text-amber-600'], [saved.best, 'Record', 'text-leaf-700']].map(([v, l, c]) => (
          <div key={l as string}>
            <p className={`text-2xl font-black ${c}`}>{v}</p>
            <p className="text-[10px] font-bold uppercase text-leaf-800/50">{l}</p>
          </div>
        ))}
      </section>

      <details className="text-sm text-leaf-800/70">
        <summary className="cursor-pointer font-bold">Hoe werkt het?</summary>
        <div className="mt-2 space-y-1">
          <p>Je krijgt twee kaarten, de dealer één. Kies de zet uit de blackjack-<b>basisstrategie</b>.</p>
          <p>✔ Goed = 1 pof · goede <b>Double</b> of <b>Split</b> = 2 poffen · <b>Blackjack</b> = 3 poffen · ✖ fout = Jilla.</p>
          <p>🟢 Makkelijk = voor de hand liggend · 🟡 Normaal = harde 9 t/m 16 · 🔴 Pro = soft hands, lastige paren en valkuilen.</p>
        </div>
      </details>
    </div>
  )
}

function PlayingCard({ c }: { c: Card }) {
  const red = c.suit === '♥' || c.suit === '♦'
  return (
    <div className={`flex h-28 w-20 flex-col justify-between rounded-2xl bg-white p-2 shadow-md ${red ? 'text-red-600' : 'text-leaf-950'}`}>
      <span className="text-left text-lg font-black leading-none">{c.rank}</span>
      <span className="text-center text-3xl leading-none">{c.suit}</span>
      <span className="rotate-180 text-left text-lg font-black leading-none">{c.rank}</span>
    </div>
  )
}

const OUTCOME = {
  win: { text: 'Gewonnen', className: 'text-leaf-700' },
  blackjack: { text: 'Blackjack!', className: 'text-amber-500' },
  push: { text: 'Gelijkspel', className: 'text-leaf-800/60' },
  lose: { text: 'Verloren', className: 'text-red-600' },
} as const

/** "How it would have ended": the dealer's cards, your move played out, and the book's move with the same cards. */
function PlayOutView({ hand, result }: { hand: Hand; result: Result }) {
  const mine = playOut(hand, result.picked)
  const book = result.right ? null : playOut(hand, hand.best)
  const d = mine.dealer
  const verdict = result.picked === null ? null
    : result.right ? (mine.net > 0 ? 'Boekje gevolgd én gewonnen. Lekker.' : mine.net < 0 ? 'Boekje gevolgd, toch verloren. Zo gaat gokken 🤷' : 'Boekje gevolgd, gelijkspel.')
    : book && book.net > mine.net ? 'Had je maar naar het boekje geluisterd 📖'
    : mine.net > (book?.net ?? 0) ? 'Fout gespeeld maar wel gewonnen… geluk 🍀 (Jilla blijft Jilla)'
    : 'Deze keer maakte het niks uit, maar op de lange duur wint het boekje.'

  return (
    <div className="mt-4 space-y-2 rounded-2xl bg-white/80 p-3 text-left text-sm">
      <p className="text-center text-xs font-black uppercase tracking-wide text-leaf-800/50">🎴 Zo was het afgelopen</p>
      <Row label="Dealer" cards={d.cards} note={d.blackjack ? 'Blackjack' : d.bust ? `${d.sum} · kapot! 💥` : String(d.sum)} />
      <Line label={result.picked ? `Jij (${ACTIONS[result.picked].label})` : 'Jij'} play={mine} />
      {book && <Line label={`Boekje (${ACTIONS[hand.best].label})`} play={book} />}
      {verdict && <p className="pt-1 text-center font-bold text-leaf-900">{verdict}</p>}
    </div>
  )
}

function Line({ label, play }: { label: string; play: PlayOut }) {
  return (
    <>
      {play.hands.map((h, i) => (
        <Row key={i} label={play.hands.length > 1 ? `${label} · hand ${i + 1}` : label} cards={h.cards}
          note={<>{h.bust ? `${h.sum} · kapot` : h.sum}{h.bet > 1 && ' · 2× inzet'} · <span className={`font-black ${OUTCOME[h.outcome].className}`}>{OUTCOME[h.outcome].text}</span></>} />
      ))}
    </>
  )
}

function Row({ label, cards, note }: { label: string; cards: Card[]; note: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-xs font-bold text-leaf-800/60">{label}</span>
      <span className="flex flex-wrap gap-1">
        {cards.map((c, i) => (
          <span key={i} className={`rounded-md border border-leaf-200 bg-white px-1.5 py-0.5 text-xs font-black ${c.suit === '♥' || c.suit === '♦' ? 'text-red-600' : 'text-leaf-950'}`}>
            {c.rank}{c.suit}
          </span>
        ))}
      </span>
      <span className="ml-auto shrink-0 text-xs font-bold">{note}</span>
    </div>
  )
}

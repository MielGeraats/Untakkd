import { useState } from 'react'
import { BETS, BROKE, COINS, fmt, type Wallet } from '../lib/coins'
import type { Profile } from '../lib/types'
import { Avatar } from './Avatar'
import { TokenIcon } from './Icons'

/** Your coins + the daily bonus button + "how do I get coins?". */
export function WalletBar({ name, balance, wallet, onClaim, busy }: {
  name: string; balance: number; wallet?: Wallet; onClaim?: () => void; busy?: boolean
}) {
  const [info, setInfo] = useState(false)
  return (
    <section className="card overflow-hidden border-amber-300 bg-gradient-to-br from-amber-50 to-white">
      <div className="flex items-center gap-3 p-4">
        <TokenIcon className="size-10 shrink-0 drop-shadow-sm" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-leaf-800/50">Tak Tokens van {name}</p>
          <p className={`text-2xl font-black ${balance < BROKE ? 'text-red-600' : 'text-amber-600'}`}>{fmt(balance)}</p>
          {wallet && (
            <p className="text-xs font-bold text-leaf-800/60">
              📱 +{fmt(fromApp(wallet))} verdiend · 🃏 <span className={wallet.game_net >= 0 ? 'text-leaf-700' : 'text-red-600'}>{wallet.game_net >= 0 ? '+' : ''}{fmt(wallet.game_net)}</span> aan tafel
            </p>
          )}
        </div>
        {wallet?.can_claim && onClaim && (
          <button type="button" disabled={busy} onClick={onClaim} className="btn btn-sm bg-amber-400 text-white shadow">🎁 +{COINS.daily}</button>
        )}
      </div>
      <button type="button" onClick={() => setInfo((i) => !i)} className="w-full border-t border-amber-200 px-4 py-2 text-left text-sm font-bold text-amber-700">
        {info ? '▾' : '▸'} Waar komen mijn tokens vandaan? En hoe krijg ik er meer?
      </button>
      {info && <CoinsInfo wallet={wallet} />}
    </section>
  )
}

/** Every way to earn coins, with what you've earned so far. */
export function CoinsInfo({ wallet }: { wallet?: Wallet }) {
  const e = wallet?.earned
  const rows: [string, string, string, number | undefined][] = [
    ['🎁', 'Dagelijkse toelage', `+${COINS.daily} per dag (zelf ophalen met de knop)`, wallet ? wallet.daily_claims * COINS.daily : undefined],
    ['🌿', 'Inchecken', `+${COINS.checkin} per check-in`, e?.checkins],
    ['💍', 'Potje De Baapring', `+${COINS.baapring} per potje dat meetelt`, e?.baapring],
    ['🏅', 'Badge of level verdienen', `+${COINS.badge} per badge of level`, e?.badges],
    ['🔥', 'Iemand aansteken', `+${COINS.like} per keer`, e?.likes],
    ['📖', 'Boekje-bonus', `+${COINS.bookBonus * 100}% van je inzet bij de juiste zet, ook als je de hand verliest`, undefined],
    ['🧑‍⚖️', 'Better Call Saul', `Blut? Leen +${COINS.loan}. Saul vergeet het nooit (badge 😬)`, wallet ? wallet.loans * COINS.loan : undefined],
    ['🍳', 'Bijleren in de keuken', `Blut? ${COINS.keukenHands} Pro-handen goed = +${COINS.keuken}`, wallet ? wallet.keuken_rewards * COINS.keuken : undefined],
  ]
  return (
    <div className="space-y-2 px-4 pb-4 text-sm">
      {wallet && <Breakdown w={wallet} />}
      <p className="pt-2 font-black text-leaf-900">Zo verdien je meer</p>
      <p className="text-leaf-800/60">Iedereen begint met <b>{fmt(COINS.start)}</b>. Het is nepgeld: niet te kopen, niet uit te betalen. Check-ins en badges van vóór de Tak Tokens tellen ook mee.</p>
      {rows.map(([emoji, title, how, got]) => (
        <div key={title} className="flex gap-2 rounded-xl bg-white/70 px-3 py-2">
          <span className="text-lg">{emoji}</span>
          <span className="min-w-0 flex-1"><b>{title}</b><span className="block text-xs text-leaf-800/60">{how}</span></span>
          {got !== undefined && got > 0 && <span className="shrink-0 text-xs font-black text-amber-600">+{fmt(got)}</span>}
        </div>
      ))}
      {wallet && <p className="text-xs text-leaf-800/50">Grootste winst in één hand: {fmt(wallet.biggest_win)} · hoogste saldo ooit: {fmt(wallet.peak)}</p>}
    </div>
  )
}

/** Pick your bet before you choose a move. */
export function BetPicker({ bet, balance, onBet }: { bet: number; balance: number; onBet: (n: number) => void }) {
  return (
    <div className="card p-3">
      <p className="mb-2 text-xs font-black uppercase tracking-wide text-leaf-800/50"><TokenIcon /> Inzet</p>
      <div className="flex gap-1.5">
        {BETS.map((b) => (
          <button key={b} type="button" disabled={b > balance} onClick={() => onBet(b)}
            className={`btn btn-sm flex-1 px-1 ${bet === b ? 'bg-amber-400 text-white' : 'btn-soft'}`}>{b}</button>
        ))}
        <button type="button" onClick={() => onBet(balance)}
          className={`btn btn-sm flex-1 px-1 ${bet === balance ? 'bg-red-500 text-white' : 'btn-soft'}`}>All-in</button>
      </div>
    </div>
  )
}

/** Out of coins: borrow from Saul, or earn it back by learning. */
export function BrokePanel({ name, canLoan, onLoan, keuken, onKeuken, busy }: {
  name: string; canLoan: boolean; onLoan: () => void; keuken: number; onKeuken: () => void; busy?: boolean
}) {
  return (
    <section className="card border-red-300 bg-red-50 p-4 text-center">
      <p className="text-3xl">💸</p>
      <p className="text-lg font-black">{name} is blut!</p>
      <div className="mt-3 grid gap-2">
        {canLoan
          ? <button type="button" disabled={busy} onClick={onLoan} className="btn btn-primary">🧑‍⚖️ Better Call Saul: leen {COINS.loan}</button>
          : <p className="text-xs text-leaf-800/60">🧑‍⚖️ Lenen bij Saul kan alleen op je eigen telefoon.</p>}
        <button type="button" onClick={onKeuken} className="btn btn-soft">
          🍳 Bijleren in de keuken: {COINS.keukenHands} Pro-handen goed = +{COINS.keuken} ({keuken}/{COINS.keukenHands})
        </button>
      </div>
    </section>
  )
}

/** 💰 Richest in your crew. */
export function RichList({ wallets, people, meId }: { wallets: Map<string, Wallet>; people: Profile[]; meId: string }) {
  const ranked = people.filter((p) => wallets.has(p.id)).map((p) => ({ p, w: wallets.get(p.id)! })).sort((a, b) => b.w.balance - a.w.balance)
  if (ranked.length < 2) return null
  return (
    <section className="card p-4">
      <h2 className="mb-3 font-black">💰 Rijkste van de crew</h2>
      <ol className="space-y-2">
        {ranked.slice(0, 8).map(({ p, w }, i) => (
          <li key={p.id} className={`flex items-center gap-3 rounded-xl px-1 text-sm ${p.id === meId ? 'bg-amber-50' : ''}`}>
            <span className="w-6 text-center font-black text-leaf-500">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <Avatar profile={p} size="xs" />
            <span className="min-w-0 flex-1 truncate font-bold">{p.id === meId ? 'Jij' : p.display_name || p.username}</span>
            {w.loans > 0 && <span className="text-xs" title="Leningen bij Saul">🧑‍⚖️×{w.loans}</span>}
            <span className="w-16 text-right font-black text-amber-600">{fmt(w.balance)} <TokenIcon /></span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Coins you got by using the app (check-ins, De Baapring, badges, 🔥) plus daily bonuses. */
const fromApp = (w: Wallet) => w.earned.checkins + w.earned.baapring + w.earned.badges + w.earned.likes + w.daily_claims * COINS.daily

/** Your balance, added up: where every coin came from. */
function Breakdown({ w }: { w: Wallet }) {
  const rows: [string, string, number][] = [
    ['🏁', 'Startgeld', COINS.start],
    ['🌿', 'Check-ins', w.earned.checkins],
    ['🏅', 'Badges en levels', w.earned.badges],
    ['💍', 'Potjes De Baapring', w.earned.baapring],
    ['🔥', 'Aansteken', w.earned.likes],
    ['🎁', `Dagelijkse toelage (${w.daily_claims}×)`, w.daily_claims * COINS.daily],
    ['🃏', 'Aan tafel: gewonnen en verloren in de potten (incl. boekje-bonus)', w.game_net],
    ['🧑‍⚖️', `Geleend bij Saul (${w.loans}×)`, w.loans * COINS.loan],
    ['🍳', `Verdiend in de keuken (${w.keuken_rewards}×)`, w.keuken_rewards * COINS.keuken],
  ]
  const app = fromApp(w)
  return (
    <div className="rounded-2xl bg-white/80 p-3">
      <p className="mb-2 font-black text-leaf-900">Waar komen je tokens vandaan?</p>
      <div className="mb-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-leaf-50 py-2">
          <p className="text-lg font-black text-leaf-700">+{fmt(app)}</p>
          <p className="text-[10px] font-bold uppercase text-leaf-800/50">📱 verdiend in de app</p>
        </div>
        <div className={`rounded-xl py-2 ${w.game_net >= 0 ? 'bg-amber-50' : 'bg-red-50'}`}>
          <p className={`text-lg font-black ${w.game_net >= 0 ? 'text-amber-600' : 'text-red-600'}`}>{w.game_net >= 0 ? '+' : ''}{fmt(w.game_net)}</p>
          <p className="text-[10px] font-bold uppercase text-leaf-800/50">🃏 uit de potten</p>
        </div>
      </div>
      <ul className="space-y-1">
        {rows.filter(([, , n], i) => i === 0 || n !== 0).map(([emoji, label, n]) => (
          <li key={label} className="flex items-center gap-2 text-xs">
            <span>{emoji}</span>
            <span className="min-w-0 flex-1 text-leaf-800/70">{label}</span>
            <span className={`font-black ${n < 0 ? 'text-red-600' : 'text-leaf-800'}`}>{n >= 0 ? '+' : ''}{fmt(n)}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 border-t border-leaf-100 pt-1 text-sm">
          <TokenIcon /><span className="flex-1 font-black">Saldo</span><span className="font-black text-amber-600">{fmt(w.balance)}</span>
        </li>
      </ul>
    </div>
  )
}

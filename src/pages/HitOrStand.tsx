import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { BadgeCelebration } from '../components/BadgeCelebration'
import { ChevronLeft } from '../components/Icons'
import { useMe } from '../lib/auth'
import { recordBadges } from '../lib/badgeEvents'
import { splitFriendships, useFriendships } from '../lib/friends'
import { fetchHosStats, recordHos, recordHosFor, type HosStats } from '../lib/hosStats'
import { PlayerOrder, type BasePlayer } from '../components/PlayerOrder'
import { BetPicker, BrokePanel, RichList, WalletBar } from '../components/CoinBits'
import { BROKE, COINS, claimDaily, fetchWallets, fmt, payout, settleHand, takeLoan, type Wallet } from '../lib/coins'
import { computeBadges, computeStats, type Badge } from '../lib/stats'
import type { Profile } from '../lib/types'
import {
  ACTIONS, DIFFICULTY, MODES, dealFresh, handName, isBlackjack, playOut, situationCount, situationKey, total,
  type Action, type Card, type Hand, type Mode, type PlayOut,
} from '../lib/hitorstand'

const STORAGE = 'untakkd:hitorstand'
type Saved = { mode: Mode; best: number; casual?: boolean; bets?: boolean; bet?: number } // casual = spek en bonen: nothing is saved; bets = play for Tak Tokens
type Result = { picked: Action | null; right: boolean; poffen: number; coins?: { bet: number; net: number; bonus: number; total: number; keuken?: boolean } } // picked null = blackjack
// Rondje: one phone goes round the circle, one hand each
type RoundPlayer = BasePlayer & { right: number; wrong: number; streak: number; best: number; chips?: number } // chips: guests' coins for this rondje
type Round = { players: RoundPlayer[]; turn: number; started: boolean; finished?: boolean }
const ROUND_KEY = 'untakkd:hitorstand:round'
const newPlayer = (p: BasePlayer): RoundPlayer => ({ ...p, right: 0, wrong: 0, streak: 0, best: 0 })

const load = (): Saved => {
  try { return { mode: 'mix', best: 0, ...JSON.parse(localStorage.getItem(STORAGE) ?? '{}') } } catch { return { mode: 'mix', best: 0 } }
}

export function HitOrStand() {
  const [saved, setSaved] = useState(load)
  // situations you've had this session; none comes back until you've had them all
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const [hand, setHand] = useState<Hand>(() => dealFresh(saved.mode, new Set())!)
  const [roundDone, setRoundDone] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [score, setScore] = useState({ right: 0, wrong: 0, streak: 0 })
  const me = useMe()
  const { rows } = useFriendships()
  const friends = useMemo(() => splitFriendships(rows, me.id).friends, [rows, me.id])
  const [mine, setMine] = useState<HosStats | null>(null) // your saved totals
  const [crew, setCrew] = useState<Map<string, HosStats>>(new Map())
  const [celebrate, setCelebrate] = useState<Badge[]>([])
  // null = playing alone
  const [round, setRound] = useState<Round | null>(() => { try { return JSON.parse(localStorage.getItem(ROUND_KEY) ?? 'null') } catch { return null } })
  useEffect(() => { if (round) localStorage.setItem(ROUND_KEY, JSON.stringify(round)); else localStorage.removeItem(ROUND_KEY) }, [round])
  const playing = round?.started && !round.finished ? round.players[round.turn] : null
  const setPlayers = (fn: RoundPlayer[] | ((p: RoundPlayer[]) => RoundPlayer[])) =>
    setRound((r) => r && { ...r, players: typeof fn === 'function' ? fn(r.players) : fn })
  const crewKey = [me.id, ...friends.map((f) => f.id)].join(',')
  useEffect(() => {
    fetchHosStats(crewKey.split(',')).then((m) => { setCrew(m); setMine(m.get(me.id) ?? null) }).catch(() => {})
  }, [crewKey, me.id])
  useEffect(() => { localStorage.setItem(STORAGE, JSON.stringify(saved)) }, [saved])

  const blackjack = isBlackjack(hand.p1.rank, hand.p2.rank)

  function pick(a: Action | null) {
    if (result) return
    const right = a === null || a === hand.best
    const poffen = a === null ? 3 : right ? (a === 'DOUBLE' || a === 'SPLIT' ? 2 : 1) : 0
    setResult({ picked: a, right, poffen, coins: settleCoins(a, right) })
    navigator.vibrate?.(right ? 30 : [60, 40, 60])

    // Rondje: the score goes to whoever's turn it is
    if (round && playing) {
      const streak = right ? playing.streak + 1 : 0
      // (functional update: the guest's coins are updated in the same moment)
      setRound((r) => r && { ...r, players: r.players.map((p, i) => i === r.turn
        ? { ...p, right: p.right + (right ? 1 : 0), wrong: p.wrong + (right ? 0 : 1), streak, best: Math.max(p.best, streak) } : p) })
      if (saved.casual || !playing.userId) return // spek en bonen / guests: nothing saved
      if (playing.userId !== me.id) {
        const uid = playing.userId
        recordHosFor(uid, right, hand.level, a === null, streak).then((after) => { if (after) setCrew((c) => new Map(c).set(uid, after)) })
        return
      }
      return saveMine(right, a === null, streak)
    }

    const streak = right ? score.streak + 1 : 0
    setScore((s) => ({ right: s.right + (right ? 1 : 0), wrong: s.wrong + (right ? 0 : 1), streak }))
    if (streak > saved.best) setSaved((v) => ({ ...v, best: streak }))
    if (saved.casual) return // spek en bonen: not saved, no badges
    saveMine(right, a === null, streak)
  }

  // save your own answer, and celebrate badges you just earned or levelled up
  function saveMine(right: boolean, blackjack: boolean, streak: number) {
    recordHos(right, hand.level, blackjack, streak).then((after) => {
      if (!after) return
      after = { ...after, peak: mine?.peak, allin_wins: mine?.allin_wins, loans: mine?.loans }
      const unlocked = hosBadges(after).filter((b) => b.level > (hosBadges(mine).find((x) => x.id === b.id)?.level ?? 0))
      setMine(after)
      setCrew((c) => new Map(c).set(me.id, after))
      if (unlocked.length) {
        setCelebrate(unlocked)
        recordBadges(unlocked, new Set(unlocked.map((u) => u.id))).catch(() => {})
      }
    })
  }
  const keyOf = (h: Hand) => situationKey(h.p1.rank, h.p2.rank, h.dealer.rank)
  function next(mode = saved.mode, fresh = false) {
    const had = fresh ? new Set([keyOf(hand)]) : new Set([...seen, keyOf(hand)])
    let h = dealFresh(mode, had)
    let done = false
    if (!h) { // seen everything: start over, but never the same one twice in a row
      done = true
      h = dealFresh(mode, new Set([keyOf(hand)]))!
      setSeen(new Set())
    } else {
      setSeen(had)
    }
    setRoundDone(done)
    setHand(h)
    setResult(null)
  }
  const setMode = (mode: Mode) => { setSaved((v) => ({ ...v, mode })); next(mode, true) }
  // after a hand in a rondje: the next player gets a new hand
  const nextPlayer = () => {
    if (!round) return
    setRound({ ...round, turn: (round.turn + 1) % round.players.length })
    next()
  }
  // ---- Tak Tokens ----
  const [wallets, setWallets] = useState<Map<string, Wallet>>(new Map())
  const [coinBusy, setCoinBusy] = useState(false)
  const [keuken, setKeuken] = useState(false) // broke and earning it back with Pro hands
  useEffect(() => { fetchWallets(crewKey.split(',')).then(setWallets).catch(() => {}) }, [crewKey])
  const betsOn = Boolean(saved.bets) && !saved.casual
  const bettor: BasePlayer & { chips?: number } = playing ?? { key: `u:${me.id}`, userId: me.id, name: 'jou', profile: me }
  const wallet = bettor.userId ? wallets.get(bettor.userId) : undefined
  const balance = bettor.userId ? wallet?.balance ?? COINS.start : bettor.chips ?? COINS.start
  const broke = betsOn && balance < BROKE
  const bet = broke ? 0 : Math.max(1, Math.min(saved.bet ?? 25, balance))
  const putWallet = (w: Wallet) => setWallets((m) => new Map(m).set(w.user_id, w))
  useEffect(() => { if (!broke) setKeuken(false) }, [broke])
  // coin badges (rich, all-in, Saul) come from the wallet: celebrate when they go up
  const coinBadgeCheck = (w: Wallet) => {
    if (w.user_id !== me.id || saved.casual) return
    const before = hosBadges(mine)
    const merged = { ...(mine ?? { user_id: me.id, hands: 0, right_answers: 0, wrong: 0, best_streak: 0, pro_right: 0, blackjacks: 0 }), peak: w.peak, allin_wins: w.allin_wins, loans: w.loans }
    const unlocked = hosBadges(merged).filter((b) => b.level > (before.find((x) => x.id === b.id)?.level ?? 0))
    setMine(merged)
    if (unlocked.length) { setCelebrate(unlocked); recordBadges(unlocked, new Set(unlocked.map((u) => u.id))).catch(() => {}) }
  }
  async function claim() {
    setCoinBusy(true)
    try { putWallet(await claimDaily()) } catch { /* already claimed */ }
    setCoinBusy(false)
  }
  async function loan() {
    setCoinBusy(true)
    try { const w = await takeLoan(); putWallet(w); coinBadgeCheck(w); setKeuken(false) } catch { /* not broke */ }
    setCoinBusy(false)
  }
  function guestLoan() { // guests have no wallet: Saul lends them 500 for this rondje
    if (round && playing && !playing.userId) setRound({ ...round, players: round.players.map((p, i) => (i === round.turn ? { ...p, chips: (p.chips ?? COINS.start) + COINS.loan } : p)) })
  }
  /** Settle the coins for this hand; returns what to show in the result. */
  function settleCoins(a: Action | null, right: boolean): Result['coins'] {
    if (!betsOn) return undefined
    if (broke) {
      if (bettor.userId) settleHand(bettor.userId, 0, 0, false, hand.level, right).then(putWallet).catch(() => {})
      return { bet: 0, net: 0, bonus: 0, total: 0, keuken: true }
    }
    const c = payout(playOut(hand, a).net, bet, right)
    if (bettor.userId) {
      settleHand(bettor.userId, bet, c.net, bet >= balance, hand.level, right).then((w) => { putWallet(w); coinBadgeCheck(w) }).catch(() => {})
    } else if (round) {
      setRound((r) => r && { ...r, players: r.players.map((p, i) => (i === r.turn ? { ...p, chips: (p.chips ?? COINS.start) + c.total } : p)) })
    }
    return { bet, ...c }
  }

  const upNext = round?.started ? round.players[(round.turn + 1) % round.players.length] : null

  const lvl = DIFFICULTY[hand.level]

  return (
    <div className="space-y-4">
      <Link to="/spellen" className="btn btn-ghost btn-sm -ml-3"><ChevronLeft className="size-5" /> Spellen</Link>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setRound(null)} aria-pressed={!round}
          className={`rounded-2xl border-2 p-3 text-left ${!round ? 'border-leaf-600 bg-white' : 'border-transparent bg-white/60'}`}>
          <span className="block font-black">🙋 Alleen</span><span className="text-xs text-leaf-800/55">Op je eigen telefoon</span>
        </button>
        <button type="button" onClick={() => !round && setRound({ players: [newPlayer({ key: `u:${me.id}`, userId: me.id, name: me.display_name || me.username || 'Ik', profile: me })], turn: 0, started: false })}
          aria-pressed={Boolean(round)}
          className={`rounded-2xl border-2 p-3 text-left ${round ? 'border-leaf-600 bg-white' : 'border-transparent bg-white/60'}`}>
          <span className="block font-black">👥 Rondje</span><span className="text-xs text-leaf-800/55">Telefoon gaat rond</span>
        </button>
      </div>

      {round && !round.started && (
        <section className="card p-4">
          <h2 className="mb-2 font-black">👥 Wie doen er mee? <span className="text-sm font-bold text-leaf-800/50">(in zitvolgorde)</span></h2>
          <PlayerOrder players={round.players} setPlayers={setPlayers} friends={friends} meId={me.id} make={newPlayer} />
          <button type="button" disabled={round.players.length < 2} onClick={() => { setRound({ ...round, started: true, turn: 0 }); next(saved.mode, true) }}
            className="btn btn-primary mt-4 w-full py-3">{round.players.length < 2 ? 'Minstens 2 spelers' : `🃏 Start rondje met ${round.players.length}`}</button>
        </section>
      )}

      {round?.finished && <RoundResult round={round} onAgain={() => setRound({ players: round.players.map((p) => newPlayer(p)), turn: 0, started: false })} />}

      {(!round || (round.started && !round.finished)) && <>

      <div className="flex gap-2">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`flex-1 rounded-2xl border-2 px-2 py-2 text-left transition ${saved.mode === m ? 'border-leaf-600 bg-white' : 'border-transparent bg-white/60'}`}>
            <span className="block text-sm font-black">{MODES[m].label}</span>
            <span className="block text-[11px] text-leaf-800/55">{MODES[m].sub}</span>
          </button>
        ))}
      </div>

      <button type="button" role="switch" aria-checked={Boolean(saved.casual)} onClick={() => setSaved((v) => ({ ...v, casual: !v.casual }))}
        className={`-mt-1 flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${saved.casual ? 'bg-amber-100' : 'bg-white/60'}`}>
        <span className="flex-1 text-sm font-bold">🥓 Voor spek en bonen <span className="font-semibold text-leaf-800/50">(oefenen, telt niet mee)</span></span>
        <span className={`relative h-6 w-11 rounded-full transition ${saved.casual ? 'bg-amber-500' : 'bg-leaf-200'}`}>
          <span className={`absolute top-1 size-4 rounded-full bg-white shadow transition-all ${saved.casual ? 'left-6' : 'left-1'}`} />
        </span>
      </button>

      <button type="button" role="switch" aria-checked={Boolean(saved.bets)} onClick={() => setSaved((v) => ({ ...v, bets: !v.bets }))}
        className={`-mt-1 flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${saved.bets ? 'bg-amber-100' : 'bg-white/60'}`}>
        <span className="flex-1 text-sm font-bold">🪙 Met inzet <span className="font-semibold text-leaf-800/50">{saved.casual ? '(niet bij spek en bonen)' : '(speel om Tak Tokens)'}</span></span>
        <span className={`relative h-6 w-11 rounded-full transition ${saved.bets ? 'bg-amber-500' : 'bg-leaf-200'}`}>
          <span className={`absolute top-1 size-4 rounded-full bg-white shadow transition-all ${saved.bets ? 'left-6' : 'left-1'}`} />
        </span>
      </button>

      <p className="-mt-2 text-center text-xs font-bold text-leaf-800/50">
        {roundDone ? `🎉 Alle ${situationCount(saved.mode)} situaties gehad! Ze komen nu opnieuw.` : `${seen.size + 1} / ${situationCount(saved.mode)} situaties gezien`}
      </p>

      {playing && (
        <div className="card flex items-center gap-3 border-leaf-400 bg-leaf-50 p-3">
          {playing.profile ? <Avatar profile={playing.profile} /> : <span className="flex size-11 items-center justify-center rounded-full bg-white text-xl">✍️</span>}
          <p className="flex-1"><span className="block text-xs font-bold uppercase text-leaf-800/50">Aan de beurt</span><span className="text-lg font-black">{playing.name}</span></p>
          <span className="text-right text-xs font-bold text-leaf-800/60">{playing.right} goed<br />🔥 {playing.streak}</span>
        </div>
      )}

      {betsOn && (
        <WalletBar name={bettor.userId === me.id ? 'jou' : bettor.name} balance={balance} wallet={wallet}
          onClaim={bettor.userId === me.id ? claim : undefined} busy={coinBusy} />
      )}

      {/* the table */}
      <section className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-leaf-700 to-leaf-900 p-5 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-black">🃏 Hit or Stand</h1>
          <span className={`rounded-full px-2.5 py-1 text-xs font-black ${lvl.className}`}>{lvl.emoji} {lvl.label}</span>
        </div>

        <p className="mt-4 text-center text-xs font-bold uppercase tracking-widest text-white/60">Dealer</p>
        <div className="mt-1 flex justify-center"><PlayingCard c={hand.dealer} /></div>

        <p className="mt-5 text-center text-xs font-bold uppercase tracking-widest text-white/60">{playing ? playing.name : 'Jij'}</p>
        <div className="mt-1 flex justify-center gap-2"><PlayingCard c={hand.p1} /><PlayingCard c={hand.p2} /></div>
        <p className="mt-2 text-center text-sm font-bold text-white/70">{handName(hand.p1.rank, hand.p2.rank)}</p>
      </section>

      {!result && broke && !keuken ? (
        <BrokePanel name={bettor.userId === me.id ? 'Je' : bettor.name} canLoan={bettor.userId === me.id || !bettor.userId}
          onLoan={bettor.userId ? loan : guestLoan} busy={coinBusy}
          keuken={wallet?.keuken_progress ?? 0} onKeuken={() => { setKeuken(true); if (saved.mode !== 'pro') setMode('pro') }} />
      ) : !result ? (
        <>
        {betsOn && !broke && <BetPicker bet={bet} balance={balance} onBet={(n) => setSaved((v) => ({ ...v, bet: n }))} />}
        {betsOn && broke && <p className="text-center text-sm font-bold text-leaf-700">🍳 In de keuken: {wallet?.keuken_progress ?? 0}/{COINS.keukenHands} Pro-handen goed</p>}
        {blackjack ? (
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
        )}
        </>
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
          {result.coins && (result.coins.keuken
            ? <p className="mt-2 text-sm font-bold text-leaf-700">🍳 Keuken: {result.right && hand.level === 'pro' ? 'weer een stap dichterbij!' : 'deze telt niet (alleen goede Pro-handen)'}</p>
            : <p className={`mt-2 text-2xl font-black ${result.coins.total >= 0 ? 'text-amber-600' : 'text-red-600'}`}>
                {result.coins.total >= 0 ? '+' : ''}{fmt(result.coins.total)} 🪙
                {result.coins.bonus > 0 && <span className="block text-xs font-bold text-leaf-700">incl. +{result.coins.bonus} boekje-bonus 📖</span>}
              </p>)}
          <PlayOutView hand={hand} result={result} />
          {round && upNext
            ? <button type="button" onClick={nextPlayer} className="btn btn-primary mt-4 w-full py-3">Telefoon naar {upNext.name} ▶</button>
            : <button type="button" onClick={() => next()} className="btn btn-primary mt-4 w-full py-3">Volgende hand ▶</button>}
        </section>
      )}

      {round?.started ? (
        <section className="card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-black">📊 Stand van het rondje</h2>
            <button type="button" onClick={() => setRound({ ...round, finished: true })} className="btn btn-ghost btn-sm">🏁 Afronden</button>
          </div>
          <ul className="space-y-1.5">
            {round.players.map((p, i) => (
              <li key={p.key} className={`flex items-center gap-2 rounded-2xl px-2 py-1 text-sm ${i === round.turn ? 'bg-leaf-100' : ''}`}>
                {p.profile ? <Avatar profile={p.profile} size="xs" /> : <span className="w-6 text-center">✍️</span>}
                <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                <span className="text-xs text-leaf-800/50">{p.wrong}❌ · 🔥{p.best}</span>
                <span className="w-14 text-right font-black text-leaf-700">{p.right} goed</span>
              </li>
            ))}
          </ul>
        </section>
      ) : <section className="card grid grid-cols-4 gap-1 p-3 text-center">
        {[[score.right, 'Goed', 'text-leaf-700'], [score.wrong, 'Jilla', 'text-red-600'], [score.streak, 'Reeks 🔥', 'text-amber-600'], [Math.max(saved.best, mine?.best_streak ?? 0), 'Record', 'text-leaf-700']].map(([v, l, c]) => (
          <div key={l as string}>
            <p className={`text-2xl font-black ${c}`}>{v}</p>
            <p className="text-[10px] font-bold uppercase text-leaf-800/50">{l}</p>
          </div>
        ))}
      </section>}
      </>}

      <CrewBoard crew={crew} people={[me, ...friends]} meId={me.id} />
      {betsOn && <RichList wallets={wallets} people={[me, ...friends]} meId={me.id} />}

      {celebrate.length > 0 && <BadgeCelebration badges={celebrate} onClose={() => setCelebrate([])} />}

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
  win: { text: 'Gewonnen', className: 'bg-leaf-500 text-white' },
  blackjack: { text: 'Blackjack!', className: 'bg-amber-400 text-white' },
  push: { text: 'Gelijk', className: 'bg-white/80 text-leaf-900' },
  lose: { text: 'Verloren', className: 'bg-red-500 text-white' },
} as const

const STEP = 0.55 // seconds between dealt cards

/**
 * "How it would have ended", dealt out like at a real table: your extra cards first, then the dealer
 * flips his hidden card and draws. Results show once everything is on the table.
 */
function PlayOutView({ hand, result }: { hand: Hand; result: Result }) {
  const mine = playOut(hand, result.picked)
  const book = result.right ? null : playOut(hand, hand.best)
  const d = mine.dealer

  // timeline: player's extra cards (the longest of yours / the book's), then hole card, then dealer hits
  const extra = (p: PlayOut) => Math.max(...p.hands.map((h, i) => h.cards.length - (p.hands.length > 1 ? 1 : 2) + i))
  const playerSteps = Math.max(extra(mine), book ? extra(book) : 0, 0)
  const holeAt = 0.3 + playerSteps * STEP
  const dealerDone = holeAt + (d.cards.length - 1) * STEP
  const revealAt = dealerDone + 0.25

  const verdict = result.picked === null ? null
    : result.right ? (mine.net > 0 ? 'Boekje gevolgd én gewonnen. Lekker.' : mine.net < 0 ? 'Boekje gevolgd, toch verloren. Zo gaat gokken 🤷' : 'Boekje gevolgd, gelijkspel.')
    : book && book.net > mine.net ? 'Had je maar naar het boekje geluisterd 📖'
    : mine.net > (book?.net ?? 0) ? 'Fout gespeeld maar wel gewonnen… geluk 🍀 (Jilla blijft Jilla)'
    : 'Deze keer maakte het niks uit, maar op de lange duur wint het boekje.'

  return (
    <div className="mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-leaf-700 to-leaf-900 p-4 text-left text-white">
      <p className="text-center text-xs font-black uppercase tracking-widest text-white/60">🎴 Zo was het afgelopen</p>

      <Seat label="Dealer" score={d.blackjack ? 'Blackjack' : d.bust ? `${d.sum} 💥` : String(d.sum)} scoreAt={revealAt}
        badge={d.bust ? { text: 'Kapot!', className: 'bg-red-500 text-white' } : undefined}>
        <DealtCard c={d.cards[0]} at={0} />
        <DealtCard c={d.cards[1]} at={holeAt} flip />
        {d.cards.slice(2).map((c, i) => <DealtCard key={i} c={c} at={holeAt + (i + 1) * STEP} />)}
      </Seat>

      <Hands label={result.picked ? `Jij · ${ACTIONS[result.picked].label}` : 'Jij'} play={mine} revealAt={revealAt} />
      {book && <Hands label={`Boekje · ${ACTIONS[hand.best].label}`} play={book} revealAt={revealAt} dim />}

      {verdict && (
        <p className="fade-in mt-3 rounded-2xl bg-white/10 px-3 py-2 text-center text-sm font-bold" style={{ animationDelay: `${revealAt + 0.2}s` }}>
          {verdict}
        </p>
      )}
    </div>
  )
}

function Hands({ label, play, revealAt, dim }: { label: string; play: PlayOut; revealAt: number; dim?: boolean }) {
  const split = play.hands.length > 1
  return (
    <>
      {play.hands.map((h, hi) => (
        <Seat key={hi} label={split ? `${label} · ${hi + 1}` : label} dim={dim} scoreAt={revealAt}
          score={`${total(h.cards).sum}${h.bust ? ' 💥' : ''}${h.bet > 1 ? ' · 2×' : ''}`} badge={OUTCOME[h.outcome]}>
          {h.cards.map((c, i) => {
            const first = split ? 1 : 2 // cards already on the table before the play-out
            return <DealtCard key={i} c={c} at={i < first ? 0 : 0.3 + (i - first + hi) * STEP} />
          })}
        </Seat>
      ))}
    </>
  )
}

function Seat({ label, children, score, scoreAt, badge, dim }: {
  label: string; children: ReactNode; score: string; scoreAt: number; badge?: { text: string; className: string }; dim?: boolean
}) {
  return (
    <div className={`mt-3 ${dim ? 'opacity-80' : ''}`}>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-xs font-black uppercase tracking-wide text-white/70">{label}</span>
        <span className="fade-in ml-auto text-sm font-black" style={{ animationDelay: `${scoreAt}s` }}>{score}</span>
        {badge && <span className={`fade-in rounded-full px-2 py-0.5 text-[11px] font-black ${badge.className}`} style={{ animationDelay: `${scoreAt + 0.1}s` }}>{badge.text}</span>}
      </div>
      <div className="flex min-h-16 flex-wrap gap-1.5">{children}</div>
    </div>
  )
}

/** A card sliding onto the table at `at` seconds (or flipping over, for the dealer's hidden card). */
function DealtCard({ c, at, flip }: { c: Card; at: number; flip?: boolean }) {
  const red = c.suit === '♥' || c.suit === '♦'
  return (
    <span className={`${at === 0 ? '' : flip ? 'card-flip' : 'card-deal'} flex h-16 w-11 flex-col justify-between rounded-lg bg-white p-1 shadow-md ${red ? 'text-red-600' : 'text-leaf-950'}`}
      style={at ? { animationDelay: `${at}s` } : undefined}>
      <span className="text-sm font-black leading-none">{c.rank}</span>
      <span className="text-center text-lg leading-none">{c.suit}</span>
    </span>
  )
}

/** Just the Hit or Stand badges for a set of totals. */
const hosBadges = (t: HosStats | null) =>
  t ? computeBadges(computeStats([], 0, undefined, 0, t)).filter((b) => b.id.startsWith('hos-')) : []

/** 🏆 Best streaks in your crew. */
function CrewBoard({ crew, people, meId }: { crew: Map<string, HosStats>; people: Profile[]; meId: string }) {
  const ranked = people.filter((p) => (crew.get(p.id)?.hands ?? 0) > 0)
    .map((p) => ({ p, s: crew.get(p.id)! }))
    .sort((a, b) => b.s.best_streak - a.s.best_streak || b.s.right_answers / b.s.hands - a.s.right_answers / a.s.hands)
  if (!ranked.length) return null
  return (
    <section className="card p-4">
      <h2 className="mb-3 font-black">🏆 Beste reeksen van je crew</h2>
      <ol className="space-y-2">
        {ranked.slice(0, 8).map(({ p, s }, i) => (
          <li key={p.id} className={`flex items-center gap-3 rounded-xl px-1 text-sm ${p.id === meId ? 'bg-leaf-50' : ''}`}>
            <span className="w-6 text-center font-black text-leaf-500">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <Avatar profile={p} size="xs" />
            <span className="min-w-0 flex-1 truncate font-bold">{p.id === meId ? 'Jij' : p.display_name || p.username}</span>
            <span className="text-xs font-bold text-leaf-800/50">{Math.round((s.right_answers / s.hands) * 100)}% · {s.hands} handen</span>
            <span className="w-10 text-right font-black text-amber-600">🔥{s.best_streak}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** End of a rondje: who did best, and who rolls the next one. */
function RoundResult({ round, onAgain }: { round: Round; onAgain: () => void }) {
  const score = (p: RoundPlayer) => p.right - p.wrong
  const ranked = [...round.players].sort((a, b) => score(b) - score(a) || b.best - a.best)
  const low = Math.min(...ranked.map(score))
  const losers = ranked.filter((p) => score(p) === low)
  return (
    <div className="space-y-3">
      <section className="card p-5 text-center">
        <p className="text-sm font-bold text-leaf-800/50">Kaartenkoning van dit rondje</p>
        <div className="mt-2 flex flex-col items-center">
          {ranked[0].profile ? <Avatar profile={ranked[0].profile} size="lg" /> : <span className="text-5xl">✍️</span>}
          <h1 className="mt-2 text-3xl font-black">👑 {ranked[0].name}</h1>
          <p className="text-sm text-leaf-800/60">{ranked[0].right} goed · {ranked[0].wrong} fout · beste reeks {ranked[0].best}</p>
        </div>
        <ol className="mt-4 space-y-1.5 text-left">
          {ranked.map((p, i) => (
            <li key={p.key} className="flex items-center gap-2 text-sm">
              <span className="w-6 text-center font-black text-leaf-500">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
              <span className="text-xs text-leaf-800/50">{p.right} goed · {p.wrong} fout · 🔥{p.best}</span>
            </li>
          ))}
        </ol>
      </section>
      {ranked.length > 1 && (
        <section className="card border-violet-300 bg-gradient-to-br from-violet-50 to-white p-5 text-center">
          <p className="text-4xl">🌀</p>
          <p className="mt-1 text-lg font-black leading-tight">{losers.map((p) => p.name).join(' & ')} {losers.length === 1 ? 'luisterde' : 'luisterden'} het slechtst naar het boekje…</p>
          <p className="text-leaf-800/70">{losers.length === 1 ? 'Jij draait' : 'Jullie draaien'} de volgende!</p>
        </section>
      )}
      <button type="button" onClick={onAgain} className="btn btn-primary w-full py-3">🃏 Nog een rondje</button>
    </div>
  )
}

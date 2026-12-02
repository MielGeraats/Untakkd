import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { BadgeCelebration } from '../components/BadgeCelebration'
import { ChevronLeft, TokenIcon } from '../components/Icons'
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
  ACTIONS, DIFFICULTY, MODES, bjAct, bjBook, bjCan, bjDeal, dealFresh, handName, isBlackjack, playOut, situationKey, total,
  type Action, type Bj, type Card, type Hand, type Mode, type PlayOut,
} from '../lib/hitorstand'

const STORAGE = 'untakkd:hitorstand'
/** boekje: guess the strategy card (no Tak Tokens) · blackjack: play the hand yourself, for Tak Tokens */
type Game = 'boekje' | 'blackjack'
type Saved = { game?: Game; mode: Mode; best: number; bets?: boolean; bet?: number } // bets: blackjack for Tak Tokens (on unless switched off)
type Result = { picked: Action | null; right: boolean; poffen: number; keuken?: boolean } // picked null = blackjack
type Coins = { bet: number; net: number; bonus: number; total: number }
/** A blackjack hand in progress (saved, so leaving the page doesn't get you out of a bad hand). */
type Table = { bj: Bj; bet: number; coins?: Coins }
const TABLE_KEY = 'untakkd:hitorstand:table'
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
  const [result, setResult] = useState<Result | null>(null)
  const [score, setScore] = useState({ right: 0, wrong: 0, streak: 0 })
  const me = useMe()
  const { rows } = useFriendships()
  const friends = useMemo(() => splitFriendships(rows, me.id).friends, [rows, me.id])
  const [mine, setMine] = useState<HosStats | null>(null) // your saved totals
  const [crew, setCrew] = useState<Map<string, HosStats>>(new Map())
  const [celebrate, setCelebrate] = useState<Badge[]>([])
  const [openPanel, setOpenPanel] = useState<'wallet' | 'stats' | null>(null) // one panel open at a time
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
  const game: Game = saved.game ?? 'boekje'

  function pick(a: Action | null) {
    if (result) return
    const right = a === null || a === hand.best
    const poffen = a === null ? 3 : right ? (a === 'DOUBLE' || a === 'SPLIT' ? 2 : 1) : 0
    setResult({ picked: a, right, poffen, keuken: keukenHand(right) })
    navigator.vibrate?.(right ? 30 : [60, 40, 60])

    // Rondje: the score goes to whoever's turn it is
    if (round && playing) {
      const streak = right ? playing.streak + 1 : 0
      // (functional update: the guest's coins are updated in the same moment)
      setRound((r) => r && { ...r, players: r.players.map((p, i) => i === r.turn
        ? { ...p, right: p.right + (right ? 1 : 0), wrong: p.wrong + (right ? 0 : 1), streak, best: Math.max(p.best, streak) } : p) })
      if (!playing.userId) return // guests: nothing saved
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
    if (!h) { // seen everything: start over, but never the same one twice in a row
      h = dealFresh(mode, new Set([keyOf(hand)]))!
      setSeen(new Set())
    } else {
      setSeen(had)
    }
    setHand(h)
    setResult(null)
  }
  const setMode = (mode: Mode) => { setSaved((v) => ({ ...v, game: 'boekje', mode })); next(mode, true) }
  const setGame = (g: Game) => { if (!handBusy) setSaved((v) => ({ ...v, game: g })) }
  // after a hand in a rondje: the next player gets a new hand
  const nextPlayer = () => {
    if (!round) return
    setRound({ ...round, turn: (round.turn + 1) % round.players.length })
    if (game === 'blackjack') setTable(null)
    else next()
  }
  // ---- Tak Tokens ----
  const [wallets, setWallets] = useState<Map<string, Wallet>>(new Map())
  const [coinBusy, setCoinBusy] = useState(false)
  useEffect(() => { fetchWallets(crewKey.split(',')).then(setWallets).catch(() => {}) }, [crewKey])
  const betsOn = saved.bets !== false // Tak Tokens are on by default (blackjack only)
  const bettor: BasePlayer & { chips?: number } = playing ?? { key: `u:${me.id}`, userId: me.id, name: 'jou', profile: me }
  const wallet = bettor.userId ? wallets.get(bettor.userId) : undefined
  const balance = bettor.userId ? wallet?.balance ?? COINS.start : bettor.chips ?? COINS.start
  const broke = betsOn && balance < BROKE
  const bet = broke ? 0 : Math.max(1, Math.min(saved.bet ?? 25, balance))
  const putWallet = (w: Wallet) => setWallets((m) => new Map(m).set(w.user_id, w))
  // coin badges (rich, all-in, Saul) come from the wallet: celebrate when they go up
  const coinBadgeCheck = (w: Wallet) => {
    if (w.user_id !== me.id) return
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
    try { const w = await takeLoan(); putWallet(w); coinBadgeCheck(w) } catch { /* not broke */ }
    setCoinBusy(false)
  }
  function guestLoan() { // guests have no wallet: Saul lends them 500 for this rondje
    if (round && playing && !playing.userId) setRound({ ...round, players: round.players.map((p, i) => (i === round.turn ? { ...p, chips: (p.chips ?? COINS.start) + COINS.loan } : p)) })
  }
  /** Boekje: no Tak Tokens, except when you're broke: then good Pro hands earn you some back (de keuken). */
  function keukenHand(right: boolean) {
    if (!bettor.userId || balance >= BROKE) return false
    settleHand(bettor.userId, 0, 0, false, hand.level, right).then(putWallet).catch(() => {})
    return true
  }

  // ---- Blackjack: play it yourself ----
  const [table, setTable] = useState<Table | null>(() => { try { return JSON.parse(localStorage.getItem(TABLE_KEY) ?? 'null') } catch { return null } })
  useEffect(() => { if (table) localStorage.setItem(TABLE_KEY, JSON.stringify(table)); else localStorage.removeItem(TABLE_KEY) }, [table])
  const [bjScore, setBjScore] = useState({ win: 0, lose: 0, push: 0 })
  const handBusy = Boolean(table && !table.bj.result) // can't walk away from a hand you're in
  const stake = table?.bet ?? 0
  const afford = !stake || balance >= 2 * stake // enough for a second bet (double / split)

  function deal() {
    const b = bjDeal()
    const t = { bj: b, bet: betsOn ? bet : 0 }
    setTable(t)
    if (b.result) settleBj(t)
  }
  function act(a: Action) {
    if (!table || !bjCan(table.bj, a, afford)) return
    const t = { ...table, bj: bjAct(table.bj, a) }
    setTable(t)
    if (t.bj.result) settleBj(t)
  }
  /** Hand over: pay out what really happened, + the book bonus when your first move was the book's. */
  function settleBj(t: Table) {
    const net = t.bj.result!.net
    navigator.vibrate?.(net > 0 ? 30 : net < 0 ? [60, 40, 60] : 15)
    const right = t.bj.first !== null && t.bj.first === bjBook(t.bj)
    let coins: Coins | undefined
    if (t.bet) {
      coins = { bet: t.bet, ...payout(net, t.bet, right) }
      if (bettor.userId) {
        settleHand(bettor.userId, t.bet, coins.net, t.bet >= balance, 'blackjack', right).then((w) => { putWallet(w); coinBadgeCheck(w) }).catch(() => {})
      } else if (round) {
        const c = coins.total
        setRound((r) => r && { ...r, players: r.players.map((p, i) => (i === r.turn ? { ...p, chips: (p.chips ?? COINS.start) + c } : p)) })
      }
    }
    setTable({ ...t, coins })
    // score: a won hand counts as "goed", a lost one as "fout"
    if (round && playing) {
      setRound((r) => r && { ...r, players: r.players.map((p, i) => {
        if (i !== r.turn) return p
        const streak = net > 0 ? p.streak + 1 : net < 0 ? 0 : p.streak
        return { ...p, right: p.right + (net > 0 ? 1 : 0), wrong: p.wrong + (net < 0 ? 1 : 0), streak, best: Math.max(p.best, streak) }
      }) })
    } else {
      setBjScore((s) => ({ win: s.win + (net > 0 ? 1 : 0), lose: s.lose + (net < 0 ? 1 : 0), push: s.push + (net === 0 ? 1 : 0) }))
    }
  }

  const upNext = round?.started ? round.players[(round.turn + 1) % round.players.length] : null

  const lvl = DIFFICULTY[hand.level]

  const toggle = (k: 'wallet' | 'stats') => setOpenPanel((o) => (o === k ? null : k))

  return (
    <div className="space-y-3">
      {/* one compact header: back, title, your tokens, settings */}
      <div className="flex items-center gap-2">
        <Link to="/spellen" aria-label="Terug naar spellen" className="btn btn-ghost btn-sm -ml-3 px-2"><ChevronLeft className="size-5" /></Link>
        <h1 className="flex-1 text-xl font-black">🃏 Hit or Stand</h1>
        {betsOn && (
          <button type="button" onClick={() => toggle('wallet')} aria-expanded={openPanel === 'wallet'}
            className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-black shadow-sm ${balance < BROKE ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>
            <TokenIcon className="size-5" /> {fmt(balance)}
            {bettor.userId === me.id && wallet?.can_claim && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-orange-500 ring-2 ring-white" aria-label="Dagelijkse toelage klaar" />}
          </button>
        )}
      </div>

      {/* settings: always open */}
      {(
        <section className="card space-y-3 p-3">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRound(null)} aria-pressed={!round}
              className={`rounded-2xl border-2 px-3 py-2 text-left ${!round ? 'border-leaf-600 bg-white' : 'border-transparent bg-leaf-50'}`}>
              <span className="block text-sm font-black">🙋 Alleen</span><span className="text-[11px] text-leaf-800/55">Eigen telefoon</span>
            </button>
            <button type="button" onClick={() => !round && setRound({ players: [newPlayer({ key: `u:${me.id}`, userId: me.id, name: me.display_name || me.username || 'Ik', profile: me })], turn: 0, started: false })}
              aria-pressed={Boolean(round)}
              className={`rounded-2xl border-2 px-3 py-2 text-left ${round ? 'border-leaf-600 bg-white' : 'border-transparent bg-leaf-50'}`}>
              <span className="block text-sm font-black">👥 Rondje</span><span className="text-[11px] text-leaf-800/55">Telefoon gaat rond</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-leaf-50 p-1">
            {([['boekje', '📖 Boekje', 'Raad de juiste zet'], ['blackjack', '🃏 Blackjack', 'Speel zelf, om tokens']] as const).map(([g, label, sub]) => (
              <button key={g} type="button" onClick={() => setGame(g)} aria-pressed={game === g} disabled={handBusy && game !== g}
                className={`rounded-xl px-3 py-1.5 text-left disabled:opacity-40 ${game === g ? 'bg-white shadow-sm' : ''}`}>
                <span className="block text-sm font-black">{label}</span><span className="text-[11px] text-leaf-800/55">{sub}</span>
              </button>
            ))}
          </div>
          {game === 'boekje' ? (
            <div className="flex gap-1.5">
              {(Object.keys(MODES) as Mode[]).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`chip flex-1 justify-center px-2 ${saved.mode === m ? 'chip-on' : 'chip-off'}`}>{MODES[m].label}</button>
              ))}
            </div>
          ) : (
            <button type="button" role="switch" aria-checked={betsOn} disabled={handBusy} onClick={() => setSaved((v) => ({ ...v, bets: !betsOn }))}
              className="flex w-full items-center gap-3 text-left">
              <span className="flex-1 text-sm font-bold"><TokenIcon /> Met inzet <span className="font-semibold text-leaf-800/50">(speel om Tak Tokens)</span></span>
              <span className={`relative h-6 w-11 rounded-full transition ${betsOn ? 'bg-amber-500' : 'bg-leaf-200'}`}>
                <span className={`absolute top-1 size-4 rounded-full bg-white shadow transition-all ${betsOn ? 'left-6' : 'left-1'}`} />
              </span>
            </button>
          )}
        </section>
      )}

      {betsOn && openPanel === 'wallet' && (
        <WalletBar name={bettor.userId === me.id ? 'jou' : bettor.name} balance={balance} wallet={wallet}
          onClaim={bettor.userId === me.id ? claim : undefined} busy={coinBusy} />
      )}

      {round && !round.started && (
        <section className="card p-4">
          <h2 className="mb-2 font-black">👥 Wie doen er mee? <span className="text-sm font-bold text-leaf-800/50">(in zitvolgorde)</span></h2>
          <PlayerOrder players={round.players} setPlayers={setPlayers} friends={friends} meId={me.id} make={newPlayer} />
          <button type="button" disabled={round.players.length < 2} onClick={() => { setRound({ ...round, started: true, turn: 0 }); if (game === 'blackjack') setTable(null); else next(saved.mode, true) }}
            className="btn btn-primary mt-4 w-full py-3">{round.players.length < 2 ? 'Minstens 2 spelers' : `🃏 Start rondje met ${round.players.length}`}</button>
        </section>
      )}

      {round?.finished && <RoundResult round={round} game={game} onAgain={() => setRound({ players: round.players.map((p) => newPlayer(p)), turn: 0, started: false })} />}

      {(!round || (round.started && !round.finished)) && <>
      {game === 'blackjack' ? (
        <BlackjackTable table={table} who={playing ? playing.name : 'Jij'} whoProfile={playing?.profile}
          betsOn={betsOn} broke={broke} bet={bet} balance={balance} afford={afford}
          onBet={(n) => setSaved((v) => ({ ...v, bet: n }))} onDeal={deal} onAct={act}
          onNext={round && upNext ? nextPlayer : () => setTable(null)} nextLabel={round && upNext ? `Telefoon naar ${upNext.name} ▶` : 'Volgende hand ▶'}
          brokePanel={
            <BrokePanel name={bettor.userId === me.id ? 'Je' : bettor.name} canLoan={bettor.userId === me.id || !bettor.userId}
              onLoan={bettor.userId ? loan : guestLoan} busy={coinBusy}
              keuken={wallet?.keuken_progress ?? 0} onKeuken={() => setMode('pro')} />
          } />
      ) : <>
      {/* the table: dealer left, you right */}
      <section className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-leaf-700 to-leaf-900 p-4 text-white shadow-lg">
        <div className="flex items-center justify-between gap-2">
          {playing
            ? <span className="flex min-w-0 items-center gap-2 text-sm font-black">{playing.profile && <Avatar profile={playing.profile} size="xs" />}<span className="truncate">{playing.name} is aan de beurt</span></span>
            : <span className="text-xs font-bold uppercase tracking-widest text-white/60">{handName(hand.p1.rank, hand.p2.rank)}</span>}
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${lvl.className}`}>{lvl.emoji} {lvl.label}</span>
        </div>
        <p className="mt-3 text-center text-[11px] font-bold uppercase tracking-widest text-white/60">Dealer</p>
        <div className="mt-1 flex justify-center"><PlayingCard c={hand.dealer} /></div>
        <p className="mt-4 text-center text-[11px] font-bold uppercase tracking-widest text-white/60">{playing ? playing.name : 'Jij'}</p>
        <div className="mt-1 flex justify-center gap-1.5"><PlayingCard c={hand.p1} /><PlayingCard c={hand.p2} /></div>
        {playing && <p className="mt-1 text-center text-xs font-bold text-white/70">{handName(hand.p1.rank, hand.p2.rank)}</p>}
      </section>

      {!result ? (
        <>
        {balance < BROKE && bettor.userId && <p className="text-center text-sm font-bold text-leaf-700">🍳 In de keuken: {wallet?.keuken_progress ?? 0}/{COINS.keukenHands} Pro-handen goed</p>}
        {blackjack ? (
          <button type="button" onClick={() => pick(null)} className="btn w-full bg-amber-400 py-4 text-xl text-white shadow-lg">
            🎰 BLACKJACK! Claim je 3 poffen
          </button>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(ACTIONS) as Action[]).map((a) => (
              <button key={a} type="button" onClick={() => pick(a)} className="btn btn-soft flex-col gap-0 px-1 py-2.5">
                <span className="text-xl">{ACTIONS[a].emoji}</span><span className="text-sm">{ACTIONS[a].label}</span>
              </button>
            ))}
          </div>
        )}
        </>
      ) : (
        <section className={`card p-4 text-center ${result.right ? 'border-leaf-400 bg-leaf-50' : 'border-red-300 bg-red-50'}`}>
          <div className="flex items-center justify-center gap-3">
            <p className={`text-2xl font-black ${result.picked === null ? 'text-amber-500' : result.right ? 'text-leaf-700' : 'text-red-600'}`}>
              {result.picked === null ? '🎰 Blackjack!' : result.right ? '✔ Goed!' : '✖ Fout!'}
            </p>
          </div>
          <p className="mt-1 text-sm font-bold">
            {result.picked === null ? 'Neem 3 poffen. Je verdient het.'
              : result.right ? (result.poffen === 2 ? `${ACTIONS[hand.best].label} = 2 poffen!` : 'Neem een pof 💨')
              : <>Jilla time 👮 · het was <b>{ACTIONS[hand.best].emoji} {ACTIONS[hand.best].label}</b></>}
          </p>
          {result.keuken && <p className="mt-1 text-xs font-bold text-leaf-700">🍳 {result.right && hand.level === 'pro' ? 'Weer een stap dichterbij!' : 'Deze telt niet (alleen goede Pro-handen)'}</p>}
          <PlayOutView hand={hand} result={result} />
          {round && upNext
            ? <button type="button" onClick={nextPlayer} className="btn btn-primary mt-3 w-full py-3">Telefoon naar {upNext.name} ▶</button>
            : <button type="button" onClick={() => next()} className="btn btn-primary mt-3 w-full py-3">Volgende hand ▶</button>}
        </section>
      )}

      </>}
      {/* small score line; everything else lives under "Stats & ranglijst" */}
      {round?.started ? (
        <section className="card p-3">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-sm font-black">📊 Stand</h2>
            <button type="button" onClick={() => setRound({ ...round, finished: true })} className="btn btn-ghost btn-sm py-1">🏁 Afronden</button>
          </div>
          <ul className="space-y-1">
            {round.players.map((p, i) => (
              <li key={p.key} className={`flex items-center gap-2 rounded-xl px-2 py-0.5 text-sm ${i === round.turn ? 'bg-leaf-100' : ''}`}>
                {p.profile ? <Avatar profile={p.profile} size="xs" /> : <span className="w-6 text-center">✍️</span>}
                <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                <span className="text-xs text-leaf-800/50">{p.wrong}❌ · 🔥{p.best}</span>
                <span className="w-14 text-right font-black text-leaf-700">{p.right} {game === 'blackjack' ? '🏆' : 'goed'}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : game === 'blackjack' ? (
        <p className="text-center text-sm font-bold text-leaf-800/60">🏆 {bjScore.win} gewonnen · 💀 {bjScore.lose} verloren · 🤝 {bjScore.push} gelijk</p>
      ) : (
        <p className="text-center text-sm font-bold text-leaf-800/60">
          ✔ {score.right} · ✖ {score.wrong} · 🔥 {score.streak} <span className="text-leaf-800/40">(record {Math.max(saved.best, mine?.best_streak ?? 0)})</span>
        </p>
      )}
      </>}

      <button type="button" onClick={() => toggle('stats')} aria-expanded={openPanel === 'stats'}
        className="card flex w-full items-center justify-between px-4 py-3 text-sm font-black">
        📊 Stats, ranglijst en uitleg <span className="text-leaf-600">{openPanel === 'stats' ? '▴' : '▾'}</span>
      </button>
      {openPanel === 'stats' && (
        <div className="space-y-3">
          <CrewBoard crew={crew} people={[me, ...friends]} meId={me.id} />
          {betsOn && <RichList wallets={wallets} people={[me, ...friends]} meId={me.id} />}
          <div className="card space-y-1 p-4 text-sm text-leaf-800/70">
            <p className="font-black text-leaf-900">📖 Boekje</p>
            <p>Je krijgt twee kaarten, de dealer één. Kies de zet uit de blackjack-<b>basisstrategie</b>.</p>
            <p>✔ Goed = 1 pof · goede <b>Double</b> of <b>Split</b> = 2 poffen · <b>Blackjack</b> = 3 poffen · ✖ fout = Jilla. Hier speel je niet om Tak Tokens: goed is goed, ook als de kaarten tegenzitten.</p>
            <p>🟢 Makkelijk = voor de hand liggend · 🟡 Normaal = harde 9 t/m 16 · 🔴 Pro = soft hands, lastige paren en valkuilen.</p>
            <p className="pt-2 font-black text-leaf-900">🃏 Blackjack</p>
            <p>Eerst inzetten, dan speel je de hand helemaal zelf. Je mag van het boekje afwijken. Wat er echt gebeurt, telt.</p>
            <p>Blackjack betaalt 3:2 · dealer stopt op 17 · één keer splitten (azen krijgen één kaart) · niet verdubbelen na een split. Was je eerste zet die van het boekje? Dan krijg je +{COINS.bookBonus * 100}% boekje-bonus.</p>
          </div>
        </div>
      )}

      {celebrate.length > 0 && <BadgeCelebration badges={celebrate} onClose={() => setCelebrate([])} />}
    </div>
  )
}

function PlayingCard({ c }: { c: Card }) {
  const red = c.suit === '♥' || c.suit === '♦'
  return (
    <div className={`flex h-24 w-[4.25rem] flex-col justify-between rounded-xl bg-white p-1.5 shadow-md ${red ? 'text-red-600' : 'text-leaf-950'}`}>
      <span className="text-left text-base font-black leading-none">{c.rank}</span>
      <span className="text-center text-2xl leading-none">{c.suit}</span>
      <span className="rotate-180 text-left text-base font-black leading-none">{c.rank}</span>
    </div>
  )
}

/** 🃏 Blackjack: bet, deal, and play the hand yourself. */
function BlackjackTable({ table, who, whoProfile, betsOn, broke, bet, balance, afford, onBet, onDeal, onAct, onNext, nextLabel, brokePanel }: {
  table: Table | null; who: string; whoProfile?: Profile; betsOn: boolean; broke: boolean; bet: number; balance: number; afford: boolean
  onBet: (n: number) => void; onDeal: () => void; onAct: (a: Action) => void; onNext: () => void; nextLabel: string; brokePanel: ReactNode
}) {
  const bj = table?.bj
  const res = bj?.result
  // when the hand ends: the hole card flips, then the dealer draws one by one, then the results
  const holeAt = 0.15
  const revealAt = res ? holeAt + (res.dealer.cards.length - 1) * STEP + 0.25 : 0
  const split = (bj?.hands.length ?? 0) > 1
  const dealerCards = res ? res.dealer.cards : bj?.dealer.slice(0, 1) ?? []

  return (
    <>
      <section className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-leaf-700 to-leaf-900 p-4 text-white shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 text-sm font-black">{whoProfile && <Avatar profile={whoProfile} size="xs" />}<span className="truncate">{who === 'Jij' ? '🃏 Blackjack' : `${who} is aan de beurt`}</span></span>
          {table && table.bet > 0 && <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-white"><TokenIcon /> {fmt(table.bet)}</span>}
        </div>
        {!bj ? (
          <p className="py-10 text-center text-sm font-bold text-white/70">{betsOn ? 'Kies je inzet en deel de kaarten' : 'Deel de kaarten'}</p>
        ) : (
          <>
            <Seat label="Dealer" scoreAt={revealAt}
              score={res ? (res.dealer.blackjack ? 'Blackjack' : res.dealer.bust ? `${res.dealer.sum} 💥` : String(res.dealer.sum)) : String(total(dealerCards).sum)}
              badge={res?.dealer.bust ? { text: 'Kapot!', className: 'bg-red-500 text-white' } : undefined}>
              {dealerCards.map((c, i) => <DealtCard key={i} c={c} at={i === 0 ? 0 : i === 1 ? holeAt : holeAt + (i - 1) * STEP} flip={i === 1} />)}
              {!res && <span className="h-16 w-11 rounded-lg border-2 border-white/80 bg-gradient-to-br from-red-600 to-red-800 shadow-md" aria-label="Verborgen kaart" />}
            </Seat>
            {(res ? res.hands : bj.hands).map((h, hi) => {
              const live = bj.hands[hi]
              const t = total(h.cards)
              const active = !res && bj.active === hi
              return (
                <div key={hi} className={`rounded-2xl ${active && split ? 'bg-white/10 px-2 pb-1' : ''}`}>
                  <Seat label={split ? `${who} · ${hi + 1}` : who} scoreAt={res ? revealAt : 0}
                    score={`${t.sum > 21 ? `${t.sum} 💥` : t.soft && t.sum < 21 && !res ? `${t.sum - 10}/${t.sum}` : t.sum}${live.bet > 1 ? ' · 2×' : ''}`}
                    badge={res ? OUTCOME[res.hands[hi].outcome] : t.sum > 21 ? { text: 'Kapot!', className: 'bg-red-500 text-white' } : undefined}>
                    {h.cards.map((c, i) => <DealtCard key={i} c={c} at={0} />)}
                  </Seat>
                </div>
              )
            })}
          </>
        )}
      </section>

      {!bj || res ? (
        <>
          {res && (
            <section className={`card p-4 text-center ${res.net > 0 ? 'border-leaf-400 bg-leaf-50' : res.net < 0 ? 'border-red-300 bg-red-50' : ''}`}>
              <div className="fade-in flex items-center justify-center gap-3" style={{ animationDelay: `${revealAt}s` }}>
                <p className={`text-2xl font-black ${res.hands.some((h) => h.outcome === 'blackjack') ? 'text-amber-500' : res.net > 0 ? 'text-leaf-700' : res.net < 0 ? 'text-red-600' : 'text-leaf-800'}`}>
                  {res.hands.some((h) => h.outcome === 'blackjack') ? '🎰 Blackjack!' : res.net > 0 ? '🏆 Gewonnen!' : res.net < 0 ? '💀 Verloren' : '🤝 Gelijk'}
                </p>
                {table?.coins && (
                  <p className={`text-xl font-black ${table.coins.total >= 0 ? 'text-amber-600' : 'text-red-600'}`}>
                    {table.coins.total >= 0 ? '+' : ''}{fmt(table.coins.total)} <TokenIcon />
                  </p>
                )}
              </div>
              {table?.coins && table.coins.bonus > 0 && <p className="mt-1 text-sm font-bold text-leaf-700">Incl. +{table.coins.bonus} boekje-bonus 📖</p>}
              {bj.first && bj.first !== bjBook(bj) && (
                <p className="mt-1 text-xs font-bold text-leaf-800/60">📖 Het boekje zei {ACTIONS[bjBook(bj)].emoji} {ACTIONS[bjBook(bj)].label}</p>
              )}
              <button type="button" onClick={onNext} className="btn btn-primary mt-3 w-full py-3">{nextLabel}</button>
            </section>
          )}
          {!res && (broke ? brokePanel : (
            <>
              {betsOn && <BetPicker bet={bet} balance={balance} onBet={onBet} />}
              <button type="button" onClick={onDeal} className="btn btn-primary w-full py-4 text-lg">🃏 Delen{betsOn ? ` · ${fmt(bet)}` : ''}</button>
            </>
          ))}
        </>
      ) : (
        <div className="grid grid-cols-4 gap-1.5">
          {(Object.keys(ACTIONS) as Action[]).map((a) => (
            <button key={a} type="button" disabled={!bjCan(bj, a, afford)} onClick={() => onAct(a)} className="btn btn-soft flex-col gap-0 px-1 py-2.5 disabled:opacity-30">
              <span className="text-xl">{ACTIONS[a].emoji}</span><span className="text-sm">{ACTIONS[a].label}</span>
            </button>
          ))}
        </div>
      )}
    </>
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
function RoundResult({ round, game, onAgain }: { round: Round; game: Game; onAgain: () => void }) {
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
          <p className="text-sm text-leaf-800/60">{ranked[0].right} {game === 'blackjack' ? 'gewonnen' : 'goed'} · {ranked[0].wrong} {game === 'blackjack' ? 'verloren' : 'fout'} · beste reeks {ranked[0].best}</p>
        </div>
        <ol className="mt-4 space-y-1.5 text-left">
          {ranked.map((p, i) => (
            <li key={p.key} className="flex items-center gap-2 text-sm">
              <span className="w-6 text-center font-black text-leaf-500">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
              <span className="text-xs text-leaf-800/50">{p.right} {game === 'blackjack' ? 'gewonnen' : 'goed'} · {p.wrong} {game === 'blackjack' ? 'verloren' : 'fout'} · 🔥{p.best}</span>
            </li>
          ))}
        </ol>
      </section>
      {ranked.length > 1 && (
        <section className="card border-violet-300 bg-gradient-to-br from-violet-50 to-white p-5 text-center">
          <p className="text-4xl">🌀</p>
          <p className="mt-1 text-lg font-black leading-tight">{losers.map((p) => p.name).join(' & ')} {game === 'blackjack' ? (losers.length === 1 ? 'had' : 'hadden') + ' het minste geluk…' : (losers.length === 1 ? 'luisterde' : 'luisterden') + ' het slechtst naar het boekje…'}</p>
          <p className="text-leaf-800/70">{losers.length === 1 ? 'Jij draait' : 'Jullie draaien'} de volgende!</p>
        </section>
      )}
      <button type="button" onClick={onAgain} className="btn btn-primary w-full py-3">🃏 Nog een rondje</button>
    </div>
  )
}

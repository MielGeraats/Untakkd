import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorBox } from '../components/BugNote'
import { Spinner } from '../components/Spinner'
import { useMe } from '../lib/auth'
import { buildWrapped, wrappedYear, type Wrapped as Data } from '../lib/wrapped'

const nl = (n: number, d = 0) => n.toLocaleString('nl-NL', { maximumFractionDigits: d, minimumFractionDigits: d })

/** Untakkd Wrapped: your year as a story. Tap right for next, left for back. */
export function Wrapped() {
  const me = useMe()
  const navigate = useNavigate()
  const year = wrappedYear()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [i, setI] = useState(0)

  useEffect(() => { buildWrapped(me.id, year, me.created_at).then(setData).catch((e) => setError(e.message)) }, [me.id, year, me.created_at])

  if (error) return <ErrorBox>Wrapped laden lukt niet: {error}</ErrorBox>
  if (!data) return <Spinner label="Je jaar wordt opgerold… 🌀" />
  if (data.total < 3) {
    return (
      <div className="card p-6 text-center">
        <p className="text-5xl">🎁</p>
        <h1 className="mt-2 text-2xl font-black">Untakkd Wrapped {year}</h1>
        <p className="mt-2 text-leaf-800/70">Nog te weinig check-ins voor een Wrapped ({data.total}). Check nog wat vaker in, dan staat ’ie straks klaar!</p>
        <Link to="/" className="btn btn-primary mt-4">Terug naar de feed</Link>
      </div>
    )
  }

  const name = me.display_name?.split(' ')[0] || me.username
  const slides = makeSlides(data, name ?? '')
  const last = slides.length - 1

  return (
    <div className="fixed inset-0 z-50 select-none overflow-hidden text-white" role="dialog" aria-label={`Untakkd Wrapped ${year}`}>
      <div key={i} className={`absolute inset-0 bg-gradient-to-br ${slides[i].bg} transition-colors`} />
      {/* progress */}
      <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 flex gap-1">
        {slides.map((_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k <= i ? 'bg-white' : 'bg-white/30'}`} />)}
      </div>
      <button type="button" onClick={() => navigate(-1)} aria-label="Sluiten"
        className="absolute right-3 top-[max(1.5rem,calc(env(safe-area-inset-top)+0.75rem))] z-20 rounded-full bg-black/20 px-3 py-1 text-sm font-black">✕</button>

      {/* tap zones */}
      <button type="button" aria-label="Vorige" className="absolute inset-y-0 left-0 z-10 w-1/3" onClick={() => setI((x) => Math.max(0, x - 1))} />
      {i < last && <button type="button" aria-label="Volgende" className="absolute inset-y-0 right-0 z-10 w-2/3" onClick={() => setI((x) => Math.min(last, x + 1))} />}

      <div key={`s${i}`} className="relative flex h-full flex-col items-center justify-center px-8 text-center">
        <div className="fade-in w-full max-w-sm">{slides[i].body}</div>
        {i === last && (
          <div className="relative z-20 mt-8 flex w-full max-w-sm flex-col gap-2">
            <button type="button" onClick={() => shareImage(data, name ?? '')} className="btn bg-white py-3 text-lg text-leaf-900">📤 Deel je Wrapped</button>
            <button type="button" onClick={() => setI(0)} className="btn bg-white/20 py-2 text-white">↺ Nog een keer</button>
          </div>
        )}
      </div>
      {i === 0 && <p className="absolute inset-x-0 bottom-10 animate-pulse text-center text-sm font-bold text-white/80">Tik om te beginnen ▶</p>}
    </div>
  )
}

type Slide = { bg: string; body: ReactNode }
const Big = ({ children }: { children: ReactNode }) => <p className="text-7xl font-black leading-none drop-shadow">{children}</p>
const Small = ({ children }: { children: ReactNode }) => <p className="mt-3 text-lg font-bold text-white/85">{children}</p>
const Title = ({ children }: { children: ReactNode }) => <p className="mb-4 text-sm font-black uppercase tracking-widest text-white/70">{children}</p>

function makeSlides(d: Data, name: string): Slide[] {
  const s: Slide[] = [
    { bg: 'from-leaf-600 to-leaf-900', body: <>
      <p className="text-6xl">🎁</p>
      <p className="mt-4 text-4xl font-black leading-tight">Untakkd Wrapped {d.year}</p>
      <Small>Heeey {name}, alles goed? Tijd om terug te kijken op een rokerig jaar.</Small>
    </> },
    { bg: 'from-emerald-500 to-teal-800', body: <>
      <Title>Dit jaar checkte je in</Title>
      <Big>{d.total}×</Big>
      <Small>Dat is {nl(d.perWeek, 1)} keer per week{d.joinedThisYear ? ' sinds je op Untakkd zit' : ''}. {d.total > 150 ? 'Gaat het wel met je? 😅' : d.total > 50 ? 'Lekker bezig.' : 'Rustig aan, met smaak.'}</Small>
    </> },
    { bg: 'from-violet-500 to-indigo-900', body: <>
      <Title>Je hebt {d.strainCount} strains geprobeerd</Title>
      <p className="text-sm font-bold text-white/70">Jouw nummer 1</p>
      <p className="mt-1 text-5xl font-black leading-tight">{d.topStrains[0]?.name}</p>
      <Small>{d.topStrains[0]?.n}× gerookt · gemiddeld {nl(d.topStrains[0]?.avg ?? 0, 1)} ⭐</Small>
      <ol className="mt-6 space-y-1 text-left">
        {d.topStrains.slice(1, 5).map((x, k) => (
          <li key={x.name} className="flex gap-3 rounded-xl bg-white/10 px-3 py-1.5 font-bold"><span className="text-white/60">{k + 2}</span><span className="flex-1 truncate">{x.name}</span><span>{x.n}×</span></li>
        ))}
      </ol>
    </> },
  ]
  if (d.bestRated && d.bestRated.name !== d.topStrains[0]?.name) s.push({ bg: 'from-amber-400 to-orange-700', body: <>
    <Title>Maar je hoogste cijfer ging naar</Title>
    <p className="text-5xl font-black leading-tight">{d.bestRated.name}</p>
    <Small>{nl(d.bestRated.avg, 1)} ⭐ gemiddeld. Bovenste plank.</Small>
  </> })
  if (d.topSpot || d.topShop) s.push({ bg: 'from-sky-500 to-blue-900', body: <>
    {d.topSpot && <><Title>Je favoriete plek</Title><p className="text-4xl font-black leading-tight">📍 {d.topSpot.label}</p><Small>{d.topSpot.n} keer · op {d.spotCount} verschillende plekken gerookt</Small></>}
    {d.topShop && <div className="mt-8"><Title>Je vaste shoppa</Title><p className="text-3xl font-black">🛒 {d.topShop.label}</p><Small>{d.topShop.n} keer gescoord</Small></div>}
  </> })
  if (d.topBuddy) s.push({ bg: 'from-pink-500 to-rose-800', body: <>
    <Title>Je blowmaatje van {d.year}</Title>
    <p className="text-6xl">👯</p>
    <p className="mt-3 text-5xl font-black">{d.topBuddy.label}</p>
    <Small>{d.topBuddy.n} sessies samen{d.rotations ? ` · ${d.rotations}× zelfde rotation` : ''}</Small>
  </> })
  s.push({ bg: 'from-fuchsia-600 to-purple-900', body: <>
    <Title>Aan de vloeitjes</Title>
    <Big>{d.rolled}×</Big>
    <Small>{d.rolled ? 'heb jij gedraaid voor de kring. Held.' : 'gedraaid. Wouter Niet-Draaijer, ben jij het? 🎁'}</Small>
    {d.topRoller && <p className="mt-6 text-base font-bold text-white/80">Meestal draaide <b className="text-white">{d.topRoller.label}</b> voor jou ({d.topRoller.n}×)</p>}
  </> })
  if (d.bestMonth) s.push({ bg: 'from-lime-500 to-green-800', body: <>
    <Title>Je drukste maand</Title>
    <p className="text-5xl font-black capitalize">{d.bestMonth}</p>
    <Small>{d.bestMonthCount} check-ins{d.bestDay ? ` · favoriete dag: ${d.bestDay}` : ''}</Small>
    <div className="mt-6 flex h-28 items-end gap-1">
      {d.perMonth.map((n, m) => (
        <div key={m} className="flex flex-1 flex-col items-center gap-1">
          <div className="w-full rounded-t bg-white/80" style={{ height: `${(n / Math.max(1, ...d.perMonth)) * 100}%` }} />
          <span className="text-[9px] font-bold text-white/70">{'JFMAMJJASOND'[m]}</span>
        </div>
      ))}
    </div>
  </> })
  if (d.topMethod || d.at420 || d.lateNight) s.push({ bg: 'from-cyan-500 to-slate-900', body: <>
    {d.topMethod && <><Title>Favoriete manier</Title><p className="text-6xl">{d.topMethod.emoji}</p><p className="mt-2 text-4xl font-black">{d.topMethod.label}</p><Small>{d.topMethod.n} keer</Small></>}
    {(d.at420 > 0 || d.lateNight > 0) && (
      <p className="mt-8 text-base font-bold text-white/85">
        {d.at420 > 0 && <>🕓 {d.at420}× ingecheckt om 4:20. Nice.<br /></>}
        {d.lateNight > 0 && <>🦉 {d.lateNight}× na middernacht. Wat is slaap?</>}
      </p>
    )}
  </> })
  if (d.badges.length || d.ringGames) s.push({ bg: 'from-yellow-400 to-amber-700', body: <>
    {d.badges.length > 0 && <>
      <Title>Badges verdiend dit jaar</Title>
      <Big>{d.badges.length}</Big>
      <p className="mt-4 text-5xl">{d.badges[0].emoji}</p>
      <Small>Je mooiste: <b>{d.badges[0].name}</b>{d.badges[0].level > 1 ? ` (lvl ${d.badges[0].level})` : ''}</Small>
    </>}
    {d.ringGames > 0 && <p className="mt-8 text-base font-bold text-white/90">💍 {d.ringGames} potjes De Baapring{d.ringPalindromes ? ` · ${d.ringPalindromes} palindromen` : ''}</p>}
  </> })
  s.push({ bg: 'from-leaf-500 to-leaf-950', body: <>
    <Title>Jouw blowtype van {d.year}</Title>
    <p className="text-7xl">{d.personality.emoji}</p>
    <p className="mt-3 text-5xl font-black leading-tight">{d.personality.name}</p>
    <Small>{d.personality.text}</Small>
  </> })
  s.push({ bg: 'from-leaf-700 to-leaf-950', body: <SummaryCard d={d} name={name} /> })
  return s
}

function SummaryCard({ d, name }: { d: Data; name: string }) {
  return (
    <div className="rounded-3xl bg-white/10 p-6 text-left backdrop-blur">
      <p className="text-xs font-black uppercase tracking-widest text-white/60">Untakkd Wrapped {d.year}</p>
      <p className="mt-1 text-3xl font-black">{name}</p>
      <p className="text-lg font-bold">{d.personality.emoji} {d.personality.name}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {[[`${d.total}`, 'check-ins'], [`${d.strainCount}`, 'strains'], [`${d.rolled}`, 'keer gedraaid'], [`${d.badges.length}`, 'badges']].map(([v, l]) => (
          <div key={l}><p className="text-3xl font-black">{v}</p><p className="text-xs font-bold uppercase text-white/60">{l}</p></div>
        ))}
      </div>
      <div className="mt-4 space-y-1 text-sm font-bold">
        {d.topStrains[0] && <p>🌿 {d.topStrains[0].name}</p>}
        {d.topSpot && <p>📍 {d.topSpot.label}</p>}
        {d.topBuddy && <p>👯 {d.topBuddy.label}</p>}
      </div>
    </div>
  )
}

/** Draw the summary as a 1080×1920 image and share it (or download it). */
async function shareImage(d: Data, name: string) {
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = 1920
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 1080, 1920)
  grad.addColorStop(0, '#4f9a4a')
  grad.addColorStop(1, '#14260f')
  g.fillStyle = grad
  g.fillRect(0, 0, 1080, 1920)
  g.fillStyle = '#fff'
  const text = (t: string, y: number, size: number, weight = 900, alpha = 1) => {
    g.globalAlpha = alpha
    g.font = `${weight} ${size}px Nunito, system-ui, sans-serif`
    g.fillText(t, 100, y)
    g.globalAlpha = 1
  }
  text(`UNTAKKD WRAPPED ${d.year}`, 220, 44, 900, 0.7)
  text(name, 330, 110)
  text(`${d.personality.emoji} ${d.personality.name}`, 440, 64, 800)
  const stats: [string, string][] = [[`${d.total}`, 'check-ins'], [`${d.strainCount}`, 'strains'], [`${d.rolled}`, 'keer gedraaid'], [`${d.badges.length}`, 'badges']]
  stats.forEach(([v, l], k) => {
    const x = k % 2 ? 560 : 100, y = 680 + Math.floor(k / 2) * 260
    g.font = '900 140px Nunito, system-ui, sans-serif'
    g.fillText(v, x, y)
    g.globalAlpha = 0.7
    g.font = '800 40px Nunito, system-ui, sans-serif'
    g.fillText(l.toUpperCase(), x, y + 60)
    g.globalAlpha = 1
  })
  let y = 1300
  for (const line of [d.topStrains[0] && `🌿 ${d.topStrains[0].name}`, d.topSpot && `📍 ${d.topSpot.label}`, d.topBuddy && `👯 ${d.topBuddy.label}`, d.bestMonth && `📅 Drukst in ${d.bestMonth}`]) {
    if (!line) continue
    text(line, y, 58, 800)
    y += 100
  }
  text('untakkd 🌿', 1800, 44, 900, 0.6)

  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  if (!blob) return
  const file = new File([blob], `untakkd-wrapped-${d.year}.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `Mijn Untakkd Wrapped ${d.year}` }) } catch { /* cancelled */ }
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
}

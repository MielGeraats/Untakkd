import { Link } from 'react-router-dom'
import { Empty } from '../components/Spinner'
import { useMe } from '../lib/auth'
import { visibleGames } from '../lib/games'

/** 🎮 Pick a game. */
export function Games() {
  const games = visibleGames(useMe())
  return (
    <div className="space-y-3">
      <h1 className="page-title">🎮 Spellen</h1>
      {games.length === 0 ? <Empty emoji="🎮" title="Nog geen spellen">Komt eraan…</Empty> : games.map((g) => (
        <Link key={g.id} to={g.path} className="card flex items-center gap-4 p-5 transition hover:bg-white active:scale-[0.99]">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-3xl bg-leaf-100 text-4xl">{g.emoji}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-black">{g.name}</span>
            <span className="block text-sm text-leaf-800/60">{g.desc}</span>
          </span>
          <span className="text-2xl text-leaf-600">›</span>
        </Link>
      ))}
    </div>
  )
}

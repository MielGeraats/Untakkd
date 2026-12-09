import { isRingbaap, methodKey } from './constants'
import { personKey, personName } from './queries'
import type { Checkin } from './types'

type Counted = { key: string; label: string; count: number }

function tally<T>(items: T[], key: (t: T) => string | null, label: (t: T) => string): Counted[] {
  const map = new Map<string, Counted>()
  for (const it of items) {
    const k = key(it)
    if (!k) continue
    const cur = map.get(k) ?? { key: k, label: label(it), count: 0 }
    cur.count++
    map.set(k, cur)
  }
  return [...map.values()].sort((a, b) => b.count - a.count)
}

const spotKey = (s: string | null) => (s?.trim() ? s.trim().toLowerCase() : null)

export type UserStats = ReturnType<typeof computeStats>

/** checkins: the user's own check-ins. rolledCount: times the user was tagged as roller (by anyone). */
export type GameTotals = { games: number; poffen: number; bouncers: number; palindromen: number; jillas: number }
const NO_GAMES: GameTotals = { games: 0, poffen: 0, bouncers: 0, palindromen: 0, jillas: 0 }

/** game: De Baapring career totals (optional; badges for the game stay at 0 without it). */
export type HosTotals = {
  hands: number; right_answers: number; best_streak: number; pro_right: number; blackjacks: number
  peak?: number; allin_wins?: number; loans?: number // Tak Tokens
}
const NO_HOS: HosTotals = { hands: 0, right_answers: 0, best_streak: 0, pro_right: 0, blackjacks: 0 }

/** hos: Hit or Stand totals (optional, like game). */
export function computeStats(checkins: Checkin[], rolledCount: number, game: GameTotals = NO_GAMES, isoRolled = 0, hos: HosTotals = NO_HOS) {
  const ratings = checkins.map((c) => c.rating)
  const byStrain = new Map<number, { name: string; id: number; ratings: number[] }>()
  for (const c of checkins) {
    const s = byStrain.get(c.strain_id) ?? { id: c.strain_id, name: c.strain?.name ?? '?', ratings: [] }
    s.ratings.push(c.rating)
    byStrain.set(c.strain_id, s)
  }
  const strains = [...byStrain.values()]
    .map((s) => ({ ...s, avg: s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length, count: s.ratings.length }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count)

  const rollers = tally(checkins.flatMap((c) => c.people.filter((p) => p.role === 'roller')), personKey, personName)
  const buddies = tally(checkins.flatMap((c) => c.people.filter((p) => p.role === 'buddy')), personKey, personName)
  const spots = tally(checkins, (c) => spotKey(c.smoked_at), (c) => c.smoked_at!.trim())
  const shops = tally(checkins, (c) => spotKey(c.bought_at), (c) => c.bought_at!.trim())
  const methods = tally(checkins, methodKey, methodKey)
  const types = tally(checkins, (c) => c.strain?.type ?? null, (c) => c.strain?.type ?? '')

  // the group you smoked with: your tagged mates, as one key (no mates = no crew)
  const crewed = checkins
    .map((c) => [...new Set(c.people.filter((p) => p.role === 'buddy').map(personKey))].sort().join('|'))
    .filter(Boolean)

  const hours = checkins.map((c) => {
    const d = new Date(c.created_at)
    return { h: d.getHours(), m: d.getMinutes() }
  })

  // 'ringbaap' = every Ringbaap; 'voorie' and 'joint' include the Ringbaap ones of that kind
  const methodCount = (m: string) => checkins.filter((c) => (m === 'ringbaap' ? isRingbaap(c) : c.method === m)).length
  const when = checkins.map((c) => new Date(c.created_at))

  return {
    game,
    hos,
    isoRolled,
    methodCount,
    photos: checkins.filter((c) => c.photo_path).length,
    withNotes: checkins.filter((c) => c.notes).length,
    // every check-in with a crew (the exact group of tagged mates) you already smoked with before
    rotations: crewed.length - new Set(crewed).size,
    parties: checkins.filter((c) => c.people.filter((p) => p.role === 'buddy').length >= 4).length,
    // every check-in of a strain you'd already checked in before (A 3× + B 13× = 2 + 12 = 14)
    loyalty: checkins.length - byStrain.size,
    harshCount: ratings.filter((r) => r <= 1).length,
    weekend: when.filter((d) => d.getDay() === 0 || d.getDay() === 6).length,
    mondayMornings: when.filter((d) => d.getDay() === 1 && d.getHours() >= 6 && d.getHours() < 12).length,
    total: checkins.length,
    uniqueStrains: byStrain.size,
    avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0,
    fiveStars: ratings.filter((r) => r === 5).length,
    harshest: ratings.length ? Math.min(...ratings) : null,
    strains,
    rollers,
    buddies,
    spots,
    shops,
    methods,
    typeCount: (t: string) => types.find((x) => x.key === t)?.count ?? 0,
    sessionsWithBuddies: checkins.filter((c) => c.people.some((p) => p.role === 'buddy')).length,
    rolledCount,
    at420: hours.filter(({ h, m }) => (h === 4 || h === 16) && m >= 20 && m < 30).length,
    nightOwl: hours.filter(({ h }) => h >= 2 && h < 5).length,
    wakeAndBake: hours.filter(({ h }) => h >= 9 && h < 14).length,
  }
}

export type Badge = {
  id: string
  emoji: string
  name: string // title for the level you're at (or level 1 when not earned yet)
  desc: string
  level: number // 0 = not earned yet
  maxLevel: number
  current: number // your raw score
  from: number // threshold of your current level (0 when not earned)
  next: number | null // threshold of the next level, null when maxed out
  earned: boolean
  special?: boolean
  /** every level with its title and the number you need (for the level list) */
  ladder: { level: number; at: number; title: string }[]
}

type Def = {
  id: string
  emoji: string
  /** One title per level; a badge with fewer titles than levels reuses the last one. */
  titles: string[]
  /** Description; {n} becomes the target for the next level (or the last one when maxed). */
  desc: string
  levels: number[]
  metric: (s: UserStats) => number
}

// Each badge keeps going after you earn it: hit the next number and you level up (like Untappd).
const DEFS: Def[] = [
  { id: 'first', emoji: '🌱', titles: ['Eerste Kiemplantje'], desc: 'Je allereerste check-in. Mama is trots.', levels: [1], metric: (s) => s.total },

  { id: 'checkins', emoji: '🌿', titles: ['Padawan', 'Jedi Knight', 'Jedi Master', 'Gandalf de Grijze', 'Gandalf de Witte', 'Fillmore', 'Snoop Dogg'],
    desc: '{n} check-ins', levels: [10, 25, 50, 100, 200, 350, 500], metric: (s) => s.total },

  { id: 'strains', emoji: '🧭', titles: ['Hobbit op Avontuur', 'Fellowship-lid', 'Aan de Raad van Elrond', 'In de Bilbo + Gandalf pipe-weed rotatie', 'Treebeard'],
    desc: '{n} verschillende strains', levels: [5, 10, 25, 50, 100], metric: (s) => s.uniqueStrains },

  { id: 'roller', emoji: '🌀', titles: ['Draaitalent', 'Mallorn Blad Master', 'Gamwise Samgee', 'Sauron, Heer der Vloeitjes', 'Celebrimbor de Baapsmid'],
    desc: '{n} keer de draaier geweest', levels: [5, 10, 25, 50, 100], metric: (s) => s.rolledCount },

  { id: 'iso', emoji: '🔄', titles: ['Binnenstebuiten-baas', 'The Upside Down', 'Doctor Strange', 'Inception', 'Draait zelfs z’n sokken inside out'],
    desc: '{n} keer inside out (iso) gedraaid', levels: [1, 5, 10, 25, 50], metric: (s) => s.isoRolled },

  { id: 'social', emoji: '👯', titles: ['Puff Puff Pass', 'Fellowship of the Joint', 'Dumbledore’s Army', 'Karel Kerk', 'Nachburgemeister van de Kring'],
    desc: '{n} sessies met gezelschap', levels: [5, 10, 25, 50, 100], metric: (s) => s.sessionsWithBuddies },

  { id: 'rotation', emoji: '🔄', titles: ['Zit in de Rotation', 'Ridder van de Ronde Tafel', 'Lid van de Gaang','Dom Toretto', 'Never change a Winning Team'],
    desc: '{n}× opnieuw met dezelfde crew', levels: [3, 10, 25, 50, 100], metric: (s) => s.rotations },

  { id: 'party', emoji: '🎉', titles: ['Vobaas', 'Matrix Grot-Rave' ,'Project X', 'The Hangover', 'Adri Kelder Meubilair'],
    desc: '{n} sessies met 4+ maten', levels: [1, 5, 10, 25, 50], metric: (s) => s.parties },

  { id: 'nomad', emoji: '🗺️', titles: ['Zwerver', 'Strider de Rondtrekker', 'This Is The Way', 'Lightning McQueen op Route 66', 'Nieuwe Petra'],
    desc: 'Op {n} verschillende plekken gerookt', levels: [3, 5, 10, 25, 50], metric: (s) => s.spots.length },

  { id: 'shopper', emoji: '🛍️', titles: ['Shopaholic', 'Klant van Saul Goodman', 'Diagon Alley Uitgespeeld', 'Shoppa Golf Baas', 'Cabbage Guy'],
    desc: 'Op {n} verschillende plekken gescoord', levels: [3, 5, 10, 20, 50], metric: (s) => s.shops.length },

  { id: 'methods', emoji: '🧪', titles: ['Walter White Jr.', 'Meester van alle 4 de Elementen','Jesse Pinkman', 'Walter White', 'Heisenberg'],
    desc: '{n} verschillende methodes geprobeerd', levels: [2, 4, 6, 8, 10], metric: (s) => s.methods.length },

  { id: 'loyal', emoji: '💞', titles: ['Trouwe Partner', 'Momo','Bend The Knee', 'Appa', 'Ned Stark'],
    desc: '{n}× een strain opnieuw gerookt', levels: [5, 10, 25, 50, 100], metric: (s) => s.loyalty },

  { id: 'indica', emoji: '🛋️', titles: ['Indica? In-da-couch!', 'Crush', 'Munchlax', 'Snorlax', 'Mattie op White Woman'],
    desc: '{n} indica check-ins', levels: [5, 10, 25, 50, 100], metric: (s) => s.typeCount('indica') },

  { id: 'sativa', emoji: '⚡', titles: ['SatiVO', 'William Sativa', 'The Flash', 'Kachow! ⚡', 'Kachigga! ⚡'],
    desc: '{n} sativa check-ins', levels: [5, 10, 25, 50, 100], metric: (s) => s.typeCount('sativa') },

  { id: 'hybrid', emoji: '🧬', titles: ['Hannah Montana', 'Dr. Jekyll & Mr. Hyde','Bruce Banner & De Hulk', 'Anakin én Vader', 'In de Avatar State'],
    desc: '{n} hybrid check-ins', levels: [5, 10, 25, 50, 100], metric: (s) => s.typeCount('hybrid') },

  { id: 'voorie', emoji: '🎁', titles: ['Wouter Niet-Draaijer', 'Timmy Niet-Turner', 'Elizabeth Niet-Turner','William Niet-Turner', 'Bootstrap Bill'],
    desc: '{n} voories', levels: [5, 10, 25, 50, 100], metric: (s) => s.methodCount('voorie') },

  { id: 'ringbaap', emoji: '💍', titles: ['Ringdrager', 'Frodo Baapins', 'Fellowship of the Ringbaap', 'Lord of the Ringbaaps', 'Avatarbaap'],
    desc: '{n} ringbaaps', levels: [1, 5, 10, 25, 50], metric: (s) => s.methodCount('ringbaap') },

  { id: 'edible', emoji: '🍪', titles: ['Koekiemonster', 'Sokka op Cactussap', 'Lembas Brood Chapper', 'Space Chef', 'Where is My Mind?'],
    desc: '{n} spacecakes', levels: [1, 3, 5, 10, 25], metric: (s) => s.methodCount('edible') },

  { id: 'gummy', emoji: '🍬', titles: ['Gummybeer', 'Pathé Abonnement?', 'Saskia', 'Augustus Gloop', 'Willy Wonka'],
    desc: '{n} gummies', levels: [1, 3, 5, 10, 25], metric: (s) => s.methodCount('gummy') },

  { id: 'topshelf', emoji: '⭐', titles: ['Funs', 'Altijd Bomba', 'Connoisseur', '@jeanjacques.baap', 'Anton Ego'],
    desc: '{n}× de volle 5 sterren gegeven', levels: [1, 3, 5, 10, 25], metric: (s) => s.fiveStars },

  { id: 'critic', emoji: '🧐', titles: ['You Shall Not Pass', 'Azula', 'Gordon Ramsay', 'Simon Cowell', 'POV: De Falstaff Keuken in 2026'],
    desc: '{n}× 1 ster of minder gegeven. Au.', levels: [1, 3, 5, 10, 25], metric: (s) => s.harshCount },

  { id: 'photo', emoji: '📸', titles: ['Paparazzi', 'Picca met Vicca?', 'Jimmy Olsen', 'Peter Parker', 'Spider Man'],
    desc: '{n} check-ins met foto', levels: [5, 10, 25, 50, 100], metric: (s) => s.photos },

  { id: 'notes', emoji: '✍️', titles: ['Het Leven van een Loser', 'Geronimo Stilton', 'Tom Riddle', 'Anne Frank', 'Wan Shi Tong'],
    desc: '{n} check-ins met notities', levels: [5, 10, 25, 50, 100], metric: (s) => s.withNotes },

  { id: '420', emoji: '🕓', titles: ['Blaze It', 'Klokkenluider', 'Leeft op 4:20-tijd', '42: The Answer', 'Nice.'],
    desc: '{n}× inchecken tussen 4:20 en 4:29', levels: [1, 4, 20, 42, 69], metric: (s) => s.at420 },

  { id: 'owl', emoji: '🦉', titles: ['Slapeloze Nachten', 'Hedwig', 'The Blue Spirit', 'Batman', 'Nachburgemeister Gila'],
    desc: '{n}× inchecken tussen 2 en 5 uur ’s nachts', levels: [1, 5, 10, 25, 50], metric: (s) => s.nightOwl },

  { id: 'wake', emoji: '☀️', titles: ['Ochtendmeditatie met Aang', 'Wake & Bake', 'Second Breakfast', 'Elevenses', 'Hobbit-ontbijtschema'],
    desc: '{n}× inchecken tussen 9 en 2 uur ’s middags. Collegeklaar.', levels: [1, 5, 10, 25, 50], metric: (s) => s.wakeAndBake },

  { id: 'weekend', emoji: '🍻', titles: ['Weekendstrijder', 'Zaterdagkoning', 'Ba Sing Se Feestbeest', 'Abel Tesfaye', 'Hymn for the Weekend'],
    desc: '{n} check-ins in het weekend', levels: [5, 10, 25, 50, 100], metric: (s) => s.weekend },

  // De Baapring
  { id: 'ring-games', emoji: '💍', titles: ['In de Ban van de Ring','Ringdrager', 'Ringmeester', 'Heer van de Ring', 'Sauron'],
    desc: '{n} potjes De Baapring', levels: [1, 5, 10, 25, 50], metric: (s) => s.game.games },

  { id: 'ring-palindromen', emoji: '🪞', titles: ['Palindroom-prins', 'Spiegel van Erised', 'Racecar', 'Kajak-kampioen', 'Legende van de Lepel'],
    desc: '{n} palindromen in De Baapring', levels: [1, 5, 10, 25, 50], metric: (s) => s.game.palindromen },

  { id: 'ring-bouncers', emoji: '🔁', titles: ['Bouncer-baas', 'Boemerang', 'Jojo', 'Sokka', 'Sokka’s Boomerang Komt Altijd Terug'],
    desc: '{n} bouncers in De Baapring', levels: [1, 5, 10, 25, 50], metric: (s) => s.game.bouncers },

  { id: 'ring-poffen', emoji: '💨', titles: ['Airbender', 'Poffer', 'Stoomlocomotief', 'Longen van Staal', 'Smaug-adem', 'Avatar Aang'],
    desc: '{n} poffen in De Baapring', levels: [5, 10, 25, 50, 100], metric: (s) => s.game.poffen },

  { id: 'ring-jilla', emoji: '👮', titles: ['Jilla-magneet', 'Azkaban-gast', 'Vaste Klant bij de Jilla', 'The Boiling Rock', 'Michael Scofield'],
    desc: '{n} keer Jilla. Trots op?', levels: [1, 5, 10, 25, 50], metric: (s) => s.game.jillas },

  // Hit or Stand
  { id: 'hos-streak', emoji: '🔥', titles: ['Lucky Bastard', 'Kaartenteller', 'Rain Man', 'Casinoverbod', '21'],
    desc: 'Reeks van {n} goed in Hit or Stand', levels: [5, 10, 20, 35, 50], metric: (s) => s.hos.best_streak },

  { id: 'hos-right', emoji: '🃏', titles: ['Boekjeslezer', 'Croupier-stagiair', 'Pitboss', 'Danny Ocean', 'Het Huis van Zwart en Rood'],
    desc: '{n} handen goed in Hit or Stand', levels: [5, 10, 25, 50, 100], metric: (s) => s.hos.right_answers },

  { id: 'hos-pro', emoji: '🎩', titles: ['Poker Face', 'Kevin Spacey', 'Casino Royale', 'Le Chiffre', 'Bond, James Bond'],
    desc: '{n} Pro-handen goed', levels: [5, 10, 25, 50, 100], metric: (s) => s.hos.pro_right },

  { id: 'hos-blackjack', emoji: '🎰', titles: ['Natural', 'Jackpot', 'Pai Sho-meester', 'Lucky Luke', 'Conor McGregor made us Rich!'],
    desc: '{n} keer blackjack', levels: [1, 5, 10, 25, 50], metric: (s) => s.hos.blackjacks },
    
  // Tak Tokens
  { id: 'hos-rich', emoji: '💰', titles: ['Kleine Garnaal', 'Scrooge McDuck', 'Gringotts-kluis', 'Smaug op z’n Goudberg', 'Koning Bumi'],
    desc: 'Ooit {n} Tak Tokens gehad', levels: [2500, 5000, 10000, 25000, 50000], metric: (s) => (s.hos.peak ?? 0) },
  { id: 'hos-allin', emoji: '🎲', titles: ['YOLO', 'All-in Andy', 'Combustion Man', 'Leeroy Jenkins', 'I Am The One Who Knocks'],
    desc: '{n}× all-in gegaan en gewonnen', levels: [1, 5, 10, 25, 50], metric: (s) => s.hos.allin_wins ?? 0 },
  { id: 'hos-saul', emoji: '🧑‍⚖️', titles: ['Better Call Saul', 'MY CABBAGES!', 'De Basta', 'Een Lannister Betaalt z’n Schulden (niet)', 'Slippin’ Jimmy'],
    desc: '{n}× geld geleend bij Saul', levels: [1, 3, 5, 10, 20], metric: (s) => s.hos.loans ?? 0 },
  { id: 'monday', emoji: '😩', titles: ['Breek de Week', 'Haat Maandagen', 'Office Space', 'There is no war in Ba Sing Se', 'Garfield'],
    desc: '{n}× op maandagochtend ingecheckt', levels: [1, 3, 5, 10, 20], metric: (s) => s.mondayMornings },
]

export function computeBadges(stats: UserStats): Badge[] {
  return DEFS.map((d) => {
    const current = d.metric(stats)
    const level = d.levels.filter((t) => current >= t).length
    const next = d.levels[level] ?? null
    // more levels than titles? then the last title sticks
    const titleAt = (l: number) => d.titles[Math.min(Math.max(l, 1), d.titles.length) - 1]
    const title = titleAt(level)
    return {
      ladder: d.levels.map((at, i) => ({ level: i + 1, at, title: titleAt(i + 1) })),
      id: d.id, emoji: d.emoji, name: title,
      desc: d.desc.replace('{n}', String(next ?? d.levels[d.levels.length - 1])),
      level, maxLevel: d.levels.length, current,
      from: level ? d.levels[level - 1] : 0, next, earned: level > 0,
    }
  })
}

// Hand-out badges, stored on the profile (profiles.special_badges). Only the database admin can give them.
const SPECIAL: Record<string, Pick<Badge, 'emoji' | 'name' | 'desc'>> = {
  maker: { emoji: '👑', name: 'De Grote Baas', desc: 'Heeft deze app gebouwd in plaats van te studeren. Bugs? Zijn features.' },
  ringbaap1: { emoji: '💍', name: 'The One Ringbaap to Rule Them All', desc: 'Was erbij toen de allereerste Ringbaap op Untakkd werd ingecheckt. My precious.' },
  wonka: { emoji: '🧙‍♀️', name: 'Willie Wonka', desc: 'Heeft het gouden ticket gevonden. Welkom in een wereld van pure imagination (en pure wiet).' },
  og: { emoji: '🦖', name: 'OG Alpha-blower', desc: 'Een van de eerste 5. Was erbij toen Untakkd nog aan elkaar hing van plakband en vloeitjes.' },
}

export function specialBadges(ids: string[] | null | undefined): Badge[] {
  return (ids ?? []).filter((id) => SPECIAL[id]).map((id) => ({
    id: `special-${id}`, ...SPECIAL[id], level: 1, maxLevel: 1, current: 1, from: 1, next: null, earned: true, special: true, ladder: [],
  }))
}

import { supabase } from './supabase'
import type { Profile } from './types'

/**
 * Test phase: only the admin (the 'maker' badge) sees and plays De Baapring.
 * To open it up for everyone, set this to true.
 */
export const BAAPRING_FOR_EVERYONE = true
export const canSeeBaapring = (me: Pick<Profile, 'special_badges'> | null | undefined) =>
  BAAPRING_FOR_EVERYONE || Boolean(me?.special_badges?.includes('maker'))

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

/** Written by Lars for his BomBomBaap (github.com/LarsvdBrandt/BomBomBaap). */
const LARS: string[] = [
  'Iets zachts', 'Iets keihards', 'Iets belachelijk duurs', 'Iets verdacht goedkoops', 'Iets heel snel', 'Iets heel traag',
  'Iets dat lawaai maakt', 'Iets dat muisstil is', 'Iets zoets', 'Iets zuurs', 'Iets pittigs', 'Iets groens', 'Iets roods',
  'Iets zwarts', 'Iets wits', 'Iets gouds', 'Iets doorzichtigs', 'Iets dat glinstert', 'Iets waar je gegarandeerd over uitglijdt',
  'Iets dat er duur uitziet maar dat niet is', 'Iets dat in je portemonnee past', 'Iets dat je liever niet in je broekzak hebt',
  'Iets dat je verder dan 5 meter kunt trappen', 'Iets dat pijn doet als je erop gaat zitten', 'Iets dat elektrisch is',
  'Iets dat werkt zonder dat iemand weet hoe', 'Iets dat je vroeger cool vond', 'Iets dat alleen oude mensen gebruiken',
  'Iets dat kinderen veel te leuk vinden', 'Iets dat je stiekem verzamelt', 'Iets dat je kwijtraakt als je het nodig hebt',
  'Iets dat je alleen in sprookjes tegenkomt', 'Iets dat je niet mag aanraken', 'Iets dat je absoluut niet mag googelen op werk',
  'Iets dat je alleen per ongeluk tegenkomt', 'Iets dat gevaarlijk is', 'Iets waarbij iemand ooit zei: hold my beer',
  'Iets dat levensgevaarlijk is als het van een lantaarnpaal op je hoofd valt', 'Iets dat je in je eentje kunt tillen',
  'Iets dat je permanent rugschade geeft', 'Iets dat lekker ruikt', 'Iets dat verdacht ruikt', 'Iets dat je gelukkig maakt',
  'Iets dat je meteen spijt geeft', 'Iets dat beter lijkt dan het is',
]

/** Lars's Maastricht mode. */
export const MAASTRICHT: string[] = [
  'Iets typisch Maastrichts', 'Een dispuut uit Maas', 'Een café in Maas', 'Een restaurant in Maas', 'Een henk uit Maas',
  'Een drankje bij de Falstaff', 'Een lekkere chick uit Maas', 'Een huis in Maas', 'Een straatnaam in Maas', 'Een feest in Maas',
  'Een goon die te vaak in de roto staat', 'Een Maas-npc/zwerver', 'Iemand die bij de Falstaff werkt', 'Iemand die bij de Falstaff werkte',
  'Iemand die je hebt geregeld in Maas', 'Een plank uit Maas', 'Iemand met dikke tieten uit Maas', 'Iemand uit Maas die z’n bek moet houden',
  'Een Maastricht-celebrity', 'Een echte sjeng', 'Een alcoholist uit Maas', 'Een drugsverslaafde uit Maas',
]

const GENERAL: string[] = [
  'Een land', 'Een hoofdstad', 'Een stad in Nederland', 'Een automerk', 'Een voetbalclub', 'Een voetballer', 'Een sport',
  'Een muziekinstrument', 'Een Nederlandse artiest', 'Een rapper', 'Een DJ', 'Een beroep', 'Een studie', 'Een meisjesnaam',
  'Een achternaam', 'Een kleur', 'Een emoji', 'Een snoepje', 'Een pizzatopping', 'Iets wat in een tosti kan', 'Een kaassoort',
  'Een cocktail', 'Een biermerk', 'Een snack uit de snackbar', 'Een fastfoodketen', 'Iets wat je in de Action koopt',
  'Iets wat je bij de Albert Heijn koopt', 'Iets in een IKEA', 'Iets in een badkamer', 'Iets op een camping', 'Iets op de kermis',
  'Iets in een ziekenhuis', 'Iets in een gevangenis', 'Iets op een verjaardag', 'Een feestdag', 'Een bordspel', 'Een drankspelletje',
  'Iets met wielen', 'Iets wat vliegt', 'Iets wat zwemt', 'Een insect', 'Een vogel', 'Een boom of bloem', 'Iets van hout',
  'Iets van glas', 'Iets van plastic', 'Iets wat rond is', 'Iets met een batterij', 'Iets wat je kunt opblazen', 'Een gevoel',
  'Een dans', 'Een geluid', 'Een realityshow', 'Een TikTokker of YouTuber', 'Een Disney-film', 'Een tekenfilmfiguur',
  'Iets wat je op een eerste date zegt', 'Een reden om iemand te dumpen', 'Een smoesje als je te laat bent',
  'Iets wat je niet tegen je moeder zegt', 'Iets wat misgaat bij de NS', 'Iets wat je op Marktplaats verkoopt',
  'Iets op je bucketlist', 'Een reden om naar de huisarts te gaan', 'Iets wat je op een festival vindt', 'Een merk',
  'Iets wat je met je handen doet', 'Iets wat je kunt verliezen', 'Iets wat je om 4 uur ’s nachts eet', 'Een excuus om niet naar college te gaan',
  'Iets in een studentenhuis', 'Iets op de vloer van een studentenhuis', 'Een reden om de afwas niet te doen', 'Een tentamenvak dat je gaat herkansen',
  'Een slaapplek als je de laatste trein mist', 'Iets wat je om 3 uur ’s nachts bestelt', 'Iets wat je in een kroeg hoort',
]

const WEED: string[] = [
  'Een strain', 'Iets wat je eet met de munchies', 'Een plek om te blowen', 'Een woord voor stoned', 'Een woord voor een joint',
  'Een stonerfilm of -serie', 'Iets wat je bij je hebt als je gaat blowen', 'Een paranoïde gedachte', 'Iets wat je om 4:20 doet',
  'Een coffeeshopsnack', 'Iets wat je googelt als je high bent', 'Een munchie-combinatie die eigenlijk niet kan',
  'Iets wat je zegt als de politie langskomt', 'Een smoes voor je huisgenoten', 'Iets wat ineens heel grappig is als je stoned bent',
  'Iets wat je beter niet kunt doen als je high bent', 'Iets wat je kwijt bent als je stoned bent', 'Een kleur van een aansteker',
]

// Broad on purpose: "Iets of iemand uit X" works for almost every letter.
const NERD: string[] = [
  'Iets of iemand uit Lord of the Rings of The Hobbit', 'Iets of iemand uit Harry Potter', 'Iets of iemand uit Game of Thrones',
  'Iets of iemand uit Star Wars', 'Iets of iemand uit Dune', 'Iets of iemand uit Marvel of DC', 'Iets of iemand uit Pokémon',
  'Iets of iemand uit een Disney- of Pixarfilm', 'Iets of iemand uit een videogame', 'Iets of iemand uit Minecraft',
  'Iets of iemand uit The Simpsons of Family Guy', 'Iets of iemand uit een tekenfilm van vroeger',
  'Een serie met meer dan 5 seizoenen', 'Een serie op Netflix', 'Een film met een vervolg', 'Een fantasy- of sciencefictionfilm',
  'Een boek dat verfilmd is', 'Een anime', 'Een superkracht', 'Een mythisch wezen', 'Een dinosaurus', 'Een Nintendo-game',
]

export const BUILT_IN: string[] = [...LARS, ...GENERAL, ...WEED, ...NERD]

// ---------------------------------------------------------------------------
// Bonus cards
// ---------------------------------------------------------------------------

/**
 * What the app does with a card. Cards without an effect are instructions for the group
 * (act it out, sing it, ...): the app only shows them.
 */
export type BonusEffect =
  | 'reverse' | 'skip' | 'half' | 'double' // change the turn order or the timer
  | 'sniper' | 'onering' | 'nopass'          // something happens after a right answer
  | 'freeze' | 'coin' | 'king' | 'duel'      // a button/tool on the card during the turn
  | 'redwedding' | 'spice'                   // happens straight away when the card appears
export type Bonus = { emoji: string; name: string; text: string; effect?: BonusEffect }

export const BONUSES: Bonus[] = [
  { emoji: '🔄', name: 'Omdraaien', text: 'De speelrichting draait om.', effect: 'reverse' },
  { emoji: '⏭️', name: 'Overslaan', text: 'Na jou wordt de volgende speler overgeslagen.', effect: 'skip' },
  { emoji: '⚡', name: 'Snelkookpan', text: 'Je hebt deze beurt maar de helft van de tijd.', effect: 'half' },
  { emoji: '🐢', name: 'Slowmo', text: 'Je krijgt deze beurt dubbel zoveel tijd.', effect: 'double' },
  { emoji: '🤐', name: 'Pantomime', text: 'Je mag je antwoord alleen uitbeelden. Niet praten!' },
  { emoji: '🎤', name: 'Idols', text: 'Je moet je antwoord zingen.' },
  { emoji: '🔤', name: 'Spellingskampioen', text: 'Spel je antwoord letter voor letter.' },
  { emoji: '🐍', name: 'Sisseltong', text: 'Je antwoord moet in een accent naar keuze. Hoe slechter, hoe beter.' },
  { emoji: '🫂', name: 'Hulplijn', text: 'Je mag je linkerbuur om hulp vragen.' },
  { emoji: '🎯', name: 'Sluipschutter', text: 'Bij een goed antwoord wijs je iemand aan die óók een pof neemt.', effect: 'sniper' },
  { emoji: '🧊', name: 'Bevroren', text: 'Niemand behalve jij mag praten tot je beurt voorbij is. Wie praat, neemt een pof.', effect: 'freeze' },
  { emoji: '🪙', name: 'Kop of munt', text: 'Gooi de munt. Kop: dubbele poffen bij goed. Munt: niks extra.', effect: 'coin' },
  { emoji: '👑', name: 'Koning van de Ring', text: 'Verzin een nieuwe regel die de rest van het spel geldt.', effect: 'king' },
  { emoji: '⚔️', name: 'Duel', text: 'Daag iemand uit: wie het eerst een goed woord zegt, wint. Verliezer gaat Jilla.', effect: 'duel' },
  { emoji: '💍', name: 'De Ene Ring', text: 'Goed antwoord? Dan bepaal jij wie er na jou aan de beurt is.', effect: 'onering' },
  { emoji: '🧙', name: 'You shall not pass', text: 'Goed antwoord? Dan moet de volgende speler óók een woord uit deze categorie noemen.', effect: 'nopass' },
  { emoji: '🩸', name: 'Rode Bruiloft', text: 'Iedereen die nu in Jilla zit, is meteen weer vrij.', effect: 'redwedding' },
  { emoji: '🏜️', name: 'The spice must flow', text: 'Iedereen neemt een pof. Ja, iedereen.', effect: 'spice' },
  { emoji: '🌌', name: 'Use the Force', text: 'Doe je ogen dicht tijdens je beurt.' },
  { emoji: '🪄', name: 'Expelliarmus', text: 'Wijs iemand aan die zijn telefoon de rest van de ronde moet wegleggen.' },
]

export const BONUS_CHANCE = 1 / 6

// Letters that are fair to start with (no Q, X or Y).
const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVWZ'
export const randomLetter = () => LETTERS[Math.floor(Math.random() * LETTERS.length)]

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

export type Score = { poffen: number; beurten: number; bouncers: number; palindromen: number; jillas: number }
export const EMPTY_SCORE: Score = { poffen: 0, beurten: 0, bouncers: 0, palindromen: 0, jillas: 0 }

/**
 * Points for one game: every pof 4.2, every bouncer 4.2 extra, every palindrome 4.2 extra, every Jilla −20.4.
 * (Based on Lars's weights; bouncers and palindromes were made equal.)
 * Decides the final standings of a game (and with that, the ELO).
 */
export const points = (s: Score) => s.poffen * 4.2 + s.bouncers * 4.2 + s.palindromen * 4.2 - s.jillas * 20.4

export type Career = Score & { games: number }

export const addScores = (a: Score, b: Score): Score => ({
  poffen: a.poffen + b.poffen, beurten: a.beurten + b.beurten, bouncers: a.bouncers + b.bouncers,
  palindromen: a.palindromen + b.palindromen, jillas: a.jillas + b.jillas,
})

/** Career totals per user from the saved games (for stats and badges). */
export async function fetchCareers(userIds: string[]): Promise<Map<string, Career>> {
  const out = new Map<string, Career>()
  if (!userIds.length) return out
  const { data, error } = await supabase.from('baapring_results')
    .select('user_id, poffen, beurten, bouncers, palindromen, jillas').in('user_id', userIds)
  if (error) throw error
  for (const r of data ?? []) {
    const cur = out.get(r.user_id) ?? { ...EMPTY_SCORE, games: 0 }
    out.set(r.user_id, { ...addScores(cur, r), games: cur.games + 1 })
  }
  return out
}

// ---------------------------------------------------------------------------
// ELO (like chess): everyone starts at 1000; after each game every player is compared with every other
// player in that game. Finishing above someone stronger earns a lot, finishing below someone weaker
// costs a lot. What one wins, the others lose.
// ---------------------------------------------------------------------------

export const ELO_START = 1000
const K = 32 // how fast ratings move
const K_NEW = 48 // a bit faster for your first 5 games, so new players find their level quickly

export type EloRow = { game_id: number; played_at: string; user_id: string | null; guest_name: string | null } & Score
export type Rating = { elo: number; games: number; peak: number; last: number }

/**
 * Replays every saved game in order. Guests play along at a fixed 1000 (they have no account to keep a rating).
 * Returns everyone's rating and, per game, how much each player went up or down.
 */
export function computeElo(rows: EloRow[]) {
  const ratings = new Map<string, Rating>()
  const deltas = new Map<number, Map<string, number>>()
  const games = new Map<number, EloRow[]>()
  for (const r of rows) games.set(r.game_id, [...(games.get(r.game_id) ?? []), r])
  const ordered = [...games.values()].sort((a, b) => a[0].played_at.localeCompare(b[0].played_at) || a[0].game_id - b[0].game_id)

  for (const players of ordered) {
    if (players.length < 2) continue
    const ratingOf = (p: EloRow) => (p.user_id ? ratings.get(p.user_id)?.elo ?? ELO_START : ELO_START)
    const before = players.map(ratingOf)
    const pts = players.map(points)
    const change = new Map<string, number>()
    players.forEach((p, i) => {
      if (!p.user_id) return
      const played = ratings.get(p.user_id)?.games ?? 0
      let sum = 0
      players.forEach((_, j) => {
        if (i === j) return
        const expected = 1 / (1 + 10 ** ((before[j] - before[i]) / 400))
        const actual = pts[i] > pts[j] ? 1 : pts[i] < pts[j] ? 0 : 0.5
        sum += actual - expected
      })
      change.set(p.user_id, ((played < 5 ? K_NEW : K) / (players.length - 1)) * sum)
    })
    for (const [uid, d] of change) {
      const cur = ratings.get(uid) ?? { elo: ELO_START, games: 0, peak: ELO_START, last: 0 }
      const elo = cur.elo + d
      ratings.set(uid, { elo, games: cur.games + 1, peak: Math.max(cur.peak, elo), last: d })
    }
    deltas.set(players[0].game_id, change)
  }
  return { ratings, deltas }
}

/** Every saved game (they're public, like the other stats), replayed into ratings. */
export async function fetchElo() {
  const { data, error } = await supabase.from('baapring_results')
    .select('game_id, user_id, guest_name, poffen, beurten, bouncers, palindromen, jillas, game:baapring_games!inner(created_at)')
    .limit(10000)
  if (error) throw error
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: EloRow[] = (data ?? []).map((r: any) => ({ ...r, played_at: (Array.isArray(r.game) ? r.game[0] : r.game).created_at }))
  return computeElo(rows)
}

// ---------------------------------------------------------------------------
// Your group's own categories
// ---------------------------------------------------------------------------

export type CustomCategory = { id: number; text: string; created_by: string; profile: Profile | null }

export async function fetchCustomCategories(): Promise<CustomCategory[]> {
  const { data, error } = await supabase.from('baapring_categories')
    .select('id, text, created_by, profile:profiles!baapring_categories_created_by_fkey(*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as CustomCategory[]
}

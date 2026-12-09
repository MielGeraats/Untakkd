import { canSeeBaapring } from './baapring'
import { canSeeHitOrStand } from './games'
import { canSeeWrapped } from './wrapped'
import type { Profile } from './types'

/**
 * "Wat is er nieuw": newest first. Add an entry at the top when you ship something.
 * `id` must be unique and only ever go up (it decides what counts as unseen).
 */
export type Update = {
  id: number
  date: string // YYYY-MM-DD
  emoji: string
  title: string
  text: string
  link?: string
  visible?: (me: Pick<Profile, 'special_badges'>) => boolean // hide features that are still in test
}

export const UPDATES: Update[] = [
  { id: 20, date: '2026-12-09', emoji: '🏅', title: 'Badge-update: gefeliciteerd, amice!', text: 'Alle badges kregen nieuwe namen en lagere levels. Grote kans dat je er net een paar levels bij hebt gekregen: gefeliciteerd met je nieuwe badges, amice! 🎉 Check je meldingen of je profiel.', link: '/u/' },
  { id: 19, date: '2026-12-09', emoji: '📈', title: 'Badge-voortgang na elke check-in', text: 'Geen nieuwe badge? Je ziet nu toch meteen hoe dicht je bij je volgende levels bent gekomen.', link: '/checkin/new' },
  { id: 18, date: '2026-11-30', emoji: '💍', title: 'Ringbaap: gedraaid of voorie', text: 'Kies Ringbaap en daarna of ’ie gedraaid is (normaal of iso, met draaier) of een voorie. Telt allemaal mee in je stats, plus een nieuwe badge: Frodo Baapins.', link: '/checkin/new' },
  { id: 17, date: '2026-11-30', emoji: '🎁', title: 'Untakkd Wrapped', text: 'Je jaar als story: top-strains, favoriete plek, blowmaatje, hoe vaak je draaide en je blowtype. Deel ’m als plaatje!', link: '/wrapped', visible: canSeeWrapped },
  { id: 16, date: '2026-11-30', emoji: 'TOKEN', title: 'Tak Tokens', text: 'Zet in bij Hit or Stand. Verdien tokens met check-ins, badges en De Baapring, haal je dagelijkse toelage op, en blut? Better Call Saul.', link: '/hitorstand', visible: canSeeHitOrStand },
  { id: 15, date: '2026-11-30', emoji: '👥', title: 'Hit or Stand: rondje', text: 'Speel met de hele kring op één telefoon: sleep de volgorde goed, ieder één hand, en wie het slechtst naar het boekje luistert draait de volgende.', link: '/hitorstand', visible: canSeeHitOrStand },
  { id: 14, date: '2026-11-30', emoji: '🧙', title: 'Badges met nerd-namen', text: 'Alle badges kregen een upgrade: van Padawan tot Gandalf de Witte, Bilbo Draaiggins, Gamwise Samgee, Heisenberg, Snorlax en Kachigga!', link: '/u/' },
  { id: 13, date: '2026-11-30', emoji: '🃏', title: 'Hit or Stand', text: 'Raad de juiste blackjack-zet. Met moeilijkheden, geen herhaalde situaties, uitgespeelde handen, stats en badges.', link: '/hitorstand', visible: canSeeHitOrStand },
  { id: 12, date: '2026-11-30', emoji: '📅', title: 'Agenda', text: 'Plan een sessie, nodig al je maten of een paar uit, en zie wie erbij is. Zet hem met één tik in je eigen agenda.', link: '/agenda' },
  { id: 11, date: '2026-11-30', emoji: '👆', title: 'Klikbare profielcijfers', text: 'Tik op Check-ins, Strains, Badges of het aantal maten op een profiel en je springt naar dat tabblad.' },
  { id: 10, date: '2026-11-28', emoji: '🎉', title: 'Badge-feestscherm', text: 'Verdien je een badge of level? Dan krijg je eerst confetti. En alles staat in je meldingen.' },
  { id: 9, date: '2026-11-28', emoji: '🔄', title: 'Inside out draaien', text: 'Geef aan of de joint normaal of iso is gedraaid. Met een eigen badge.' },
  { id: 8, date: '2026-11-28', emoji: '💍', title: 'De Baapring', text: 'Het woordspel van de kring, met ELO-ranglijst, eigen vragen en spek-en-bonen-potjes.', link: '/baapring', visible: canSeeBaapring },
  { id: 7, date: '2026-11-27', emoji: '🔔', title: 'Meldingen-geschiedenis', text: 'Tags, aansteken, reacties, rotations, vriendschappen, uitnodigingen en badges, met nieuwe uitgelicht.', link: '/meldingen' },
  { id: 6, date: '2026-11-27', emoji: '🔥', title: 'Zien wie aanstak', text: 'Onder elke post: “Aangestoken door Axel, Jan en 3 anderen”. Tik voor de hele lijst.' },
  { id: 5, date: '2026-11-27', emoji: '🏅', title: 'Badges met levels', text: 'Badges gaan nu door: haal level 2, 3, … tot MAX 👑. Plus een hoop nieuwe.' },
  { id: 4, date: '2026-11-26', emoji: '📸', title: 'Profielfoto’s en uitklapbare stats', text: 'Zet een profielfoto in Instellingen. Bij Stats zie je je nummer 1, tik op de pijl voor alles.', link: '/settings' },
  { id: 3, date: '2026-11-26', emoji: '📍', title: 'Pagina per plek en shop', text: 'Tik op een blowplek of shop voor de stats, vaste gasten en check-ins daar.' },
  { id: 2, date: '2026-11-25', emoji: '🔄', title: 'Zelfde rotation', text: 'Zat je erbij? Eén tik en je check-in staat klaar met strain, plek, draaier en gezelschap.' },
  { id: 1, date: '2026-11-25', emoji: '🎁', title: 'Voorie, Ringbaap en Gummies', text: 'Nieuwe categorieën bij het inchecken. Voorie en gummies zonder draaier, natuurlijk.' },
]

const KEY = 'untakkd:updates-seen'
type Viewer = Pick<Profile, 'special_badges'>

export const visibleUpdates = (me: Viewer) => UPDATES.filter((u) => !u.visible || u.visible(me))

/**
 * Which updates you've actually seen (by id). Updates that were hidden from you (a game still in test)
 * aren't marked seen, so they still show up as new once that game opens for everyone.
 */
export function seenUpdates(me: Viewer): Set<number> {
  const raw = localStorage.getItem(KEY)
  if (!raw) return new Set()
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return new Set(parsed.map(Number))
    // older versions stored "everything up to this id": only count the ones you could see
    return new Set(visibleUpdates(me).filter((u) => u.id <= Number(parsed)).map((u) => u.id))
  } catch { return new Set() }
}
export const markUpdatesSeen = (me: Viewer) =>
  localStorage.setItem(KEY, JSON.stringify([...new Set([...seenUpdates(me), ...visibleUpdates(me).map((u) => u.id)])]))
export const unseenUpdates = (me: Viewer) => { const seen = seenUpdates(me); return visibleUpdates(me).filter((u) => !seen.has(u.id)) }

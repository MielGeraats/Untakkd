import { canSeeBaapring } from './baapring'
import { canSeeHitOrStand } from './games'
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
export const visibleUpdates = (me: Pick<Profile, 'special_badges'>) => UPDATES.filter((u) => !u.visible || u.visible(me))
export const lastSeenUpdate = () => Number(localStorage.getItem(KEY) ?? 0)
export const markUpdatesSeen = () => localStorage.setItem(KEY, String(Math.max(...UPDATES.map((u) => u.id))))
export const unseenUpdates = (me: Pick<Profile, 'special_badges'>) => visibleUpdates(me).filter((u) => u.id > lastSeenUpdate())

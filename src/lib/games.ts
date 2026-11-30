import { canSeeBaapring } from './baapring'
import type { Profile } from './types'

/**
 * Test phase: only the admin sees Hit or Stand. Set to true to open it for everyone.
 * (De Baapring has its own switch in baapring.ts.)
 */
export const HITORSTAND_FOR_EVERYONE = false
export const canSeeHitOrStand = (me: Pick<Profile, 'special_badges'> | null | undefined) =>
  HITORSTAND_FOR_EVERYONE || Boolean(me?.special_badges?.includes('maker'))

type Viewer = Pick<Profile, 'special_badges'> | null | undefined

export const GAMES: { id: string; emoji: string; name: string; desc: string; path: string; visible: (me: Viewer) => boolean }[] = [
  { id: 'baapring', emoji: '💍', name: 'De Baapring', desc: 'Het woordspel van de kring. Wie wordt Ringmeester?', path: '/baapring', visible: canSeeBaapring },
  { id: 'hitorstand', emoji: '🃏', name: 'Hit or Stand', desc: 'Raad de juiste blackjack-zet. Goed = pof, fout = Jilla.', path: '/hitorstand', visible: canSeeHitOrStand },
]

export const visibleGames = (me: Viewer) => GAMES.filter((g) => g.visible(me))

/** Game badges stay hidden for people who can't see that game yet (test phase). */
export const badgeVisible = (me: Viewer, badgeId: string) =>
  (!badgeId.startsWith('ring-') || canSeeBaapring(me)) && (!badgeId.startsWith('hos-') || canSeeHitOrStand(me))

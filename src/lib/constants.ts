import type { Method, StrainType } from './types'

export const METHODS: { id: Method; label: string; emoji: string }[] = [
  { id: 'joint', label: 'Joint', emoji: '🚬' },
  { id: 'voorie', label: 'Voorie', emoji: '🎁' },
  { id: 'ringbaap', label: 'Ringbaap', emoji: '💍🇫' },
  { id: 'blunt', label: 'Blunt', emoji: '🌯' },
  { id: 'spliff', label: 'Spliff', emoji: '🍃' },
  { id: 'bong', label: 'Bong', emoji: '🫧' },
  { id: 'pipe', label: 'Pijp', emoji: '🪈' },
  { id: 'vape', label: 'Vape', emoji: '💨' },
  { id: 'edible', label: 'Spacecake', emoji: '🍪' },
  { id: 'gummy', label: 'Gummies', emoji: '🍬' },
  { id: 'other', label: 'Anders', emoji: '✨' },
]
export const methodInfo = (m: Method) => METHODS.find((x) => x.id === m) ?? METHODS[METHODS.length - 1]

/**
 * A Ringbaap is a joint that's either rolled ('joint') or a voorie, with the ringbaap flag on top.
 * (Old check-ins with method 'ringbaap' and no flag count as a rolled one.)
 */
type HasMethod = { method: Method; ringbaap?: boolean | null }
export const isRingbaap = (c: HasMethod) => Boolean(c.ringbaap) || c.method === 'ringbaap'
/** For stats: Ringbaap (Gedraaid) and Ringbaap (Voorie) are their own rows. */
export const methodKey = (c: HasMethod) => (isRingbaap(c) ? (c.method === 'voorie' ? 'ringbaap-voorie' : 'ringbaap') : c.method)
export const methodKeyInfo = (key: string) =>
  key === 'ringbaap-voorie' ? { emoji: '💍🇫', label: 'Ringbaap (Voorie)' }
  : key === 'ringbaap' ? { emoji: '💍🇫', label: 'Ringbaap (Gedraaid)' }
  : methodInfo(key as Method)
/** What to show on a check-in, e.g. "💍🇫 Ringbaap (Voorie)". */
export const checkinMethod = (c: HasMethod) => methodKeyInfo(methodKey(c))

export const STRAIN_TYPES: { id: StrainType; label: string; className: string }[] = [
  { id: 'indica', label: 'Indica', className: 'bg-violet-100 text-violet-800' },
  { id: 'sativa', label: 'Sativa', className: 'bg-amber-100 text-amber-800' },
  { id: 'hybrid', label: 'Hybrid', className: 'bg-leaf-100 text-leaf-800' },
  { id: 'unknown', label: 'Geen idee', className: 'bg-stone-100 text-stone-600' },
]
export const strainTypeInfo = (t: StrainType) => STRAIN_TYPES.find((x) => x.id === t) ?? STRAIN_TYPES[3]

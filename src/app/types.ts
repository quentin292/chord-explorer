import type { Latency, Sound } from '../audio/engine'
import type { Keymap, Layout } from '../input/computer'
import type { Kind } from '../search/search'
import type { Chord, Family, MoodId, VoicingId } from '../theory/chords'
import type { GenerateOptions } from '../theory/generate'
import type { Colors } from './palettes'
import type { ShortcutId } from './shortcuts'

export type Page = 'studio' | 'chords' | 'library' | 'lessons' | 'projects' | 'settings'

export type ChordFilters = { root: string; family: Family | ''; mood: MoodId | ''; size: number; difficulty: number; inKey: boolean; favorites: boolean }
/** Derniers réglages de chaque outil. Ils survivent à la fermeture du logiciel. */
export type Tools = {
  chord: Chord & { octave: number; inversion: number; voicing: VoicingId }
  filters: ChordFilters
  compare: Chord[]
  /** Idées de suites du Studio. Leur mesure est celle de la suite ouverte. */
  mood: Omit<GenerateOptions, 'meter'>
  article: string
  lesson: string
  search: { text: string; kind: Kind | null }
}
export type Settings = {
  page: Page
  palette: string
  custom: Colors
  zoom: number
  middleC: 4 | 5
  sound: Sound
  latency: Latency
  device: string
  midi: string
  layout: Layout | null
  keymap: Keymap
  octave: number
  autoUpdate: boolean
  shortcuts: Partial<Record<ShortcutId, string>>
  current: { project: string; progression: string }
  tools: Tools
}
export type Profile = {
  chords: Chord[]
  /** Progressions favorites, par identifiant. */
  progressions: string[]
  lessons: Record<string, number>
  exercises: Record<string, number>
  /** Venaient de la page « Mon profil », retirée. Gardés tels quels : une mise à jour n'efface rien. */
  name: string
  history: unknown[]
}

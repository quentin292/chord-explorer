import type { Latency, Sound } from '../audio/engine'
import type { InstrumentId } from '../audio/instruments'
import type { Keymap, Layout } from '../input/computer'
import type { Kind } from '../search/search'
import type { Chord, Family, MoodId, VoicingId } from '../theory/chords'
import type { GenerateOptions } from '../theory/generate'
import type { BassStyle, Passing } from '../theory/melody'
import type { Colors } from './palettes'
import type { ShortcutId } from './shortcuts'

export type Page = 'home' | 'chords' | 'keyboard' | 'studio' | 'moods' | 'scales' | 'melody' | 'bass' | 'library' | 'lessons' | 'projects' | 'settings' | 'profile'

export type ChordFilters = { root: string; family: Family | ''; mood: MoodId | ''; size: number; difficulty: number; inKey: boolean; favorites: boolean }
/** Derniers réglages de chaque outil. Ils survivent à la fermeture du logiciel. */
export type Tools = {
  chord: Chord & { octave: number; inversion: number; voicing: VoicingId }
  filters: ChordFilters
  compare: Chord[]
  scale: { root: string; scale: string; mood: MoodId | ''; size: 3 | 4 }
  mood: GenerateOptions
  melody: { bars: number; density: number; complexity: number; low: number; high: number }
  bass: { style: BassStyle; octave: number; passing: Passing }
  /** Touches à montrer sur la page Clavier. */
  keyboard: { show: number[] }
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
  parts: { melody: InstrumentId; bass: InstrumentId }
  latency: Latency
  device: string
  midi: string
  layout: Layout | null
  keymap: Keymap
  octave: number
  quickKeys: boolean
  exportMode: 'one' | 'many'
  autoUpdate: boolean
  shortcuts: Partial<Record<ShortcutId, string>>
  current: { project: string; progression: string }
  recent: string[]
  tools: Tools
}
export type HistoryEntry = { title: string; page: Page; tools: Partial<Tools>; at: number }
export type Profile = {
  name: string
  chords: Chord[]
  /** Progressions favorites, par identifiant. */
  progressions: string[]
  lessons: Record<string, number>
  exercises: Record<string, number>
  history: HistoryEntry[]
}

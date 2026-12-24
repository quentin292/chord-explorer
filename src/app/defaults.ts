import { DEFAULT_KEYMAP } from '../input/computer'
import { PALETTES } from './palettes'
import type { Profile, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  page: 'studio',
  palette: 'analog',
  custom: PALETTES.analog.colors,
  zoom: 1,
  middleC: 4,
  sound: { instrument: 'piano', volume: 0.7 },
  latency: 'interactive',
  device: '',
  midi: '',
  layout: null,
  keymap: DEFAULT_KEYMAP,
  octave: 3,
  autoUpdate: true,
  shortcuts: {},
  current: { project: '', progression: '' },
  tools: {
    chord: { root: 'C', type: 'm7', octave: 4, inversion: 0, voicing: 'close' },
    filters: { root: '', family: '', mood: '', size: 0, difficulty: 0, inKey: false, favorites: false },
    compare: [],
    mood: { mood: 'melancholic', root: 'C', scale: null, count: 4, complexity: 1, density: 1, notes: 4, richness: 0 },
    article: '',
    lesson: '',
    search: { text: '', kind: null },
  },
}
export const DEFAULT_PROFILE: Profile = { chords: [], progressions: [], lessons: {}, exercises: {}, name: '', history: [] }

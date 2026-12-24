import { DEFAULT_KEYMAP } from '../input/computer'
import { PALETTES } from './palettes'
import type { Profile, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  page: 'home',
  palette: 'analog',
  custom: PALETTES.analog.colors,
  zoom: 1,
  middleC: 4,
  sound: { instrument: 'piano', volume: 0.7, velocity: 90, attack: null, release: null, reverb: 0.2, sustain: false },
  parts: { melody: 'electric', bass: 'analog' },
  latency: 'interactive',
  device: '',
  midi: '',
  layout: null,
  keymap: DEFAULT_KEYMAP,
  octave: 3,
  quickKeys: false,
  exportMode: 'one',
  autoUpdate: true,
  shortcuts: {},
  current: { project: '', progression: '' },
  recent: [],
  tools: {
    chord: { root: 'C', type: 'm7', octave: 4, inversion: 0, voicing: 'close' },
    filters: { root: '', family: '', mood: '', size: 0, difficulty: 0, inKey: false, favorites: false },
    compare: [],
    scale: { root: 'C', scale: 'minor', mood: '', size: 4 },
    mood: { mood: 'melancholic', root: 'C', scale: null, count: 4, complexity: 1, density: 1, tensions: 0.4, richness: 0, meter: [4, 4] },
    melody: { bars: 4, density: 0.5, complexity: 0.35, low: 60, high: 79 },
    bass: { style: 'held', octave: 2, passing: 'none' },
    keyboard: { show: [] },
    article: '',
    lesson: '',
    search: { text: '', kind: null },
  },
}
export const DEFAULT_PROFILE: Profile = { name: '', chords: [], progressions: [], lessons: {}, exercises: {}, history: [] }

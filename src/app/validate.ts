import { CHORD_TYPES, VOICINGS, type Chord } from '../theory/chords'
import { newId, type Block, type Meter, type Note, type Progression, type Project } from '../theory/music'
import { SCALES, type Key } from '../theory/scales'
import { isColor } from './palettes'
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from './defaults'
import type { Profile, Settings } from './types'

// Tout ce qui vient d'un fichier passe ici : un champ absent ou abîmé reprend une valeur sûre, au lieu de faire planter une page.

type Raw = Record<string, unknown>
const object = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {})
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const number = (value: unknown, min: number, max: number, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback)
const text = (value: unknown, fallback: string, max = 200) => (typeof value === 'string' ? value.slice(0, max) : fallback)
const id = (value: unknown) => (typeof value === 'string' && /^[\w-]{1,64}$/.test(value) ? value : newId())
const isRoot = (value: unknown): value is string => typeof value === 'string' && /^[A-G](##?|bb?)?$/.test(value)

const isChord = (value: unknown): value is Chord => isRoot(object(value).root) && CHORD_TYPES.some((type) => type.id === object(value).type)
const chordOf = (value: Chord): Chord => ({ root: value.root, type: value.type })
function key(value: unknown): Key {
  const raw = object(value)
  return isRoot(raw.root) && SCALES.some((scale) => scale.id === raw.scale) ? { root: raw.root, scale: raw.scale as string } : { root: 'C', scale: 'minor' }
}
export const METERS: Meter[] = [[4, 4], [3, 4], [2, 4], [5, 4], [7, 4], [6, 8], [9, 8], [12, 8], [7, 8]]
function meter(value: unknown): Meter {
  const [top, bottom] = list(value)
  return typeof top === 'number' && Number.isInteger(top) && top >= 1 && top <= 32 && [1, 2, 4, 8, 16, 32].includes(bottom as number) ? [top, bottom as number] : [4, 4]
}
const notes = (value: unknown): Note[] => list(value).map(object).filter((n) => [n.midi, n.start, n.beats].every((v) => typeof v === 'number' && Number.isFinite(v)) && (n.beats as number) > 0 && (n.start as number) >= 0)
  .map((n) => ({ midi: Math.round(number(n.midi, 0, 127, 60)), start: n.start as number, beats: n.beats as number, velocity: Math.round(number(n.velocity, 1, 127, 90)) }))
const blocks = (value: unknown): Block[] => list(value).filter(isChord).map((chord) => {
  const raw = object(chord)
  return { ...chordOf(chord), id: id(raw.id), octave: Math.round(number(raw.octave, 0, 8, 4)), inversion: Math.round(number(raw.inversion, 0, 6, 0)), voicing: (Object.hasOwn(VOICINGS, String(raw.voicing)) ? raw.voicing : 'close') as Block['voicing'], beats: number(raw.beats, 0.25, 64, 4), velocity: Math.round(number(raw.velocity, 1, 127, 90)) }
})
function progression(value: unknown): Progression {
  const raw = object(value)
  return { id: id(raw.id), name: text(raw.name, 'Sans titre') || 'Sans titre', key: key(raw.key), bpm: number(raw.bpm, 20, 300, 90), meter: meter(raw.meter), chords: blocks(raw.chords), melody: notes(raw.melody), bass: notes(raw.bass), notes: text(raw.notes, '', 20000) }
}

/** null si ce n'est pas un projet. */
export function parseProject(value: unknown): Project | null {
  const raw = object(value)
  if (typeof raw.name !== 'string' || !Array.isArray(raw.progressions)) return null
  const progressions = raw.progressions.map(progression)
  return { id: id(raw.id), name: text(raw.name, '') || 'Sans titre', description: text(raw.description, '', 5000), progressions: progressions.length ? progressions : [progression({ name: 'Progression 1' })], created: number(raw.created, 0, 1e14, Date.now()), updated: number(raw.updated, 0, 1e14, Date.now()) }
}

/** Reprend la forme de `base` : seules les valeurs du bon type sont gardées. */
function merge<T>(base: T, value: unknown): T {
  if (Array.isArray(base)) return (Array.isArray(value) ? value : base) as T
  if (base && typeof base === 'object') {
    const raw = object(value)
    return Object.fromEntries(Object.entries(base).map(([name, entry]) => [name, merge(entry, raw[name])])) as T
  }
  if (base === null) return (value === undefined || typeof value === 'object' ? null : value) as T
  return (typeof value === typeof base && (typeof value !== 'number' || Number.isFinite(value)) ? value : base) as T
}

export function parseSettings(value: unknown): Settings {
  const raw = object(value)
  const settings = merge(DEFAULT_SETTINGS, raw)
  const { tools } = settings
  if (!isChord(tools.chord)) tools.chord = DEFAULT_SETTINGS.tools.chord
  if (!Object.hasOwn(VOICINGS, tools.chord.voicing)) tools.chord.voicing = 'close'
  if (!SCALES.some((scale) => scale.id === tools.scale.scale) || !isRoot(tools.scale.root)) tools.scale = DEFAULT_SETTINGS.tools.scale
  if (tools.mood.scale && !SCALES.some((scale) => scale.id === tools.mood.scale)) tools.mood.scale = null
  if (!isRoot(tools.mood.root)) tools.mood.root = 'C'
  tools.mood.meter = meter(tools.mood.meter)
  tools.compare = tools.compare.filter(isChord).slice(0, 4)
  tools.keyboard.show = tools.keyboard.show.filter((midi) => Number.isInteger(midi) && midi >= 0 && midi < 128)
  settings.recent = settings.recent.filter((entry) => typeof entry === 'string')
  if (!Object.values(settings.custom).every(isColor)) settings.custom = DEFAULT_SETTINGS.custom
  settings.sound.volume = number(settings.sound.volume, 0, 1, 0.7)
  settings.sound.velocity = number(settings.sound.velocity, 1, 127, 90)
  settings.zoom = number(settings.zoom, 0.8, 1.5, 1)
  settings.octave = Math.round(number(settings.octave, 0, 7, 3))
  // Ces deux tables n'ont pas de forme fixe : chaque entrée est vérifiée.
  const keymap = Object.entries(object(raw.keymap)).filter(([, step]) => typeof step === 'number' && Number.isInteger(step) && step >= 0 && step <= 48) as [string, number][]
  settings.keymap = keymap.length ? Object.fromEntries(keymap) : DEFAULT_SETTINGS.keymap
  settings.shortcuts = Object.fromEntries(Object.entries(object(raw.shortcuts)).filter(([, combo]) => typeof combo === 'string'))
  return settings
}

export function parseProfile(value: unknown): Profile {
  const raw = object(value)
  const dates = (table: unknown) => Object.fromEntries(Object.entries(object(table)).filter(([, at]) => typeof at === 'number')) as Record<string, number>
  return {
    name: text(raw.name, DEFAULT_PROFILE.name, 40),
    chords: list(raw.chords).filter(isChord).map(chordOf),
    progressions: list(raw.progressions).filter((entry): entry is string => typeof entry === 'string'),
    lessons: dates(raw.lessons),
    exercises: dates(raw.exercises),
    history: list(raw.history).filter((entry): entry is Profile['history'][number] => typeof object(entry).title === 'string' && typeof object(entry).page === 'string' && typeof object(entry).at === 'number').slice(0, 40),
  }
}

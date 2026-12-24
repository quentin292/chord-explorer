import { chordName, detectChords, placementOf, voiceChord, type Chord, type Placement } from './chords'
import { pitchClass } from './notes'
import type { Key } from './scales'

/** Une note. Le temps se compte en noires, la vélocité de 1 à 127. */
export type Note = { midi: number; start: number; beats: number; velocity: number }
export type Block = Chord & Placement & {
  id: string
  beats: number
  velocity: number
  /** Touches choisies une par une, de la plus grave à la plus aiguë. Sans elles : celles de l'accord. */
  keys?: number[]
}
export type Meter = [number, number]
export type Progression = {
  id: string
  name: string
  key: Key
  bpm: number
  meter: Meter
  chords: Block[]
  /** Mélodie et basse des versions 1.0 : gardées dans le fichier, ni jouées ni exportées. */
  melody: Note[]
  bass: Note[]
  notes: string
}
export type Project = { id: string; name: string; description: string; progressions: Progression[]; created: number; updated: number }

export const newId = () => crypto.randomUUID()
/** Mesure sûre : une valeur impossible, comme 0/4 dans un fichier abîmé, devient 4/4. */
export function safeMeter(value: unknown): Meter {
  const [top, bottom] = Array.isArray(value) ? value : []
  return Number.isInteger(top) && top >= 1 && top <= 32 && [1, 2, 4, 8, 16, 32].includes(bottom) ? [top, bottom] : [4, 4]
}
export const barBeats = ([top, bottom]: Meter) => (top * 4) / bottom
export const totalBeats = (blocks: { beats: number }[]) => blocks.reduce((sum, block) => sum + block.beats, 0)
export const lastBeat = (notes: Note[]) => notes.reduce((end, note) => Math.max(end, note.start + note.beats), 0)

export function newBlock(chord: Chord, options: Partial<Block> = {}): Block {
  return { octave: 4, inversion: 0, voicing: 'close', beats: 4, velocity: 90, ...options, ...chord, id: newId() }
}

export function newProgression(options: Partial<Progression> = {}): Progression {
  return { name: 'Progression 1', key: { root: 'C', scale: 'minor' }, bpm: 90, meter: [4, 4], chords: [], melody: [], bass: [], notes: '', ...options, id: newId() }
}

export function newProject(name: string, progressions = [newProgression()]): Project {
  const now = Date.now()
  return { id: newId(), name, description: '', progressions, created: now, updated: now }
}

export const blockKeys = (block: Block) => block.keys ?? voiceChord(block, block)

const named = (keys: number[]) => detectChords(keys).find((chord) => chord.exact)
/** « Cm7* » : ses notes ont été changées, et aucun accord connu ne leur correspond. */
export const blockName = (block: Block) => chordName(block) + (block.keys && !named(block.keys) ? '*' : '')

/** Change les notes d'un accord une par une. Son nom suit, dès qu'un accord connu correspond. */
export function withKeys(block: Block, notes: number[]): Block {
  const keys = [...new Set(notes)].filter((midi) => midi >= 0 && midi < 128).sort((a, b) => a - b)
  if (!keys.length) return block
  const found = named(keys)
  if (!found) return { ...block, keys }
  const chord = { root: pitchClass(found.root) === pitchClass(block.root) ? block.root : found.root, type: found.type }
  const next = { ...block, ...chord, ...placementOf(chord, keys, block.octave) }
  // Revenu à une forme connue : les réglages de l'accord suffisent.
  return { ...next, keys: voiceChord(next, next).join() === keys.join() ? undefined : keys }
}

/** Début de chaque accord, en noires. */
export function blockStarts(blocks: { beats: number }[]): number[] {
  let start = 0
  return blocks.map((block) => (start += block.beats) - block.beats)
}

export function blocksToNotes(blocks: Block[]): Note[] {
  const starts = blockStarts(blocks)
  return blocks.flatMap((block, i) => blockKeys(block).map((midi) => ({ midi, start: starts[i], beats: block.beats, velocity: block.velocity })))
}

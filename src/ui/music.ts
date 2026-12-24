import { useEffect, useSyncExternalStore } from 'react'
import { allNotesOff, noteOff, noteOn } from '../audio/engine'
import type { InstrumentId } from '../audio/instruments'
import { onPlayer, play, playingId, stop, type Piece, type Track } from '../audio/player'
import { onFrame, showPlayed } from '../audio/watch'
import { currentProgression, get, toast } from '../app/store'
import type { Example } from '../content/library'
import { parseChord, smoothPlacement, voiceChord, type Chord, type Placement } from '../theory/chords'
import { barBeats, blocksToNotes, lastBeat, totalBeats, type Block, type Note, type Progression } from '../theory/music'
import { interval, pitchClass } from '../theory/notes'
import { getScale, type Key } from '../theory/scales'

export const usePlaying = () => useSyncExternalStore(onPlayer, playingId)

/** Garde les claviers allumés sur les notes de la lecture en cours. */
let current: Track[] = []
export function usePlayedKeys() {
  useEffect(() => onFrame((beat) => showPlayed(current.flatMap((track) => track.notes.filter((n) => n.start <= beat && n.start + n.beats > beat + 0.02).map((n) => n.midi)))), [])
}
/** Lance ou arrête une lecture. `piece` est relue sans cesse, donc les modifications s'entendent tout de suite. */
export function toggle(id: string, piece: () => Piece | null, from = 0) {
  if (playingId() === id) return stop()
  halt()
  play(id, () => { const next = piece(); current = next?.tracks ?? []; return next }, from)
}

// ---- Écoute d'un accord ou d'une note
let ringing: number[] = []
let timer: ReturnType<typeof setTimeout> | undefined
function halt() { clearTimeout(timer); ringing.forEach(noteOff); ringing = [] }
export function strike(keys: number[], seconds = 1.6, velocity?: number) {
  stop()
  halt()
  ringing = keys
  keys.forEach((key) => noteOn(key, velocity))
  timer = setTimeout(halt, seconds * 1000)
}
export const silence = () => { stop(); halt(); allNotesOff() }

export const closeKeys = (chord: Chord, octave = 4) => voiceChord(chord, { octave, inversion: 0, voicing: 'close' })
/** Suite d'accords dont les doigts bougent peu : plus agréable à écouter que des positions fondamentales. */
export function smoothPlacements(chords: Chord[], octave = 4): Placement[] {
  let previous: number[] = []
  return chords.map((chord) => {
    const placement = smoothPlacement(previous, chord, 'close', octave)
    previous = voiceChord(chord, placement)
    return placement
  })
}
export function chordsToNotes(chords: Chord[], beats = 2): Note[] {
  const placements = smoothPlacements(chords)
  return chords.flatMap((chord, i) => voiceChord(chord, placements[i]).map((midi) => ({ midi, start: i * beats, beats, velocity: 88 })))
}
export const scaleKeys = (key: Key, octave = 4) => [...getScale(key.scale).formula.map((token) => interval(token).semitones), 12].map((step) => 12 * (octave + 1) + pitchClass(key.root) + step)

export function exampleNotes(example: Example): Note[] {
  if (example.kind === 'chords') return chordsToNotes(example.chords.map((symbol) => parseChord(symbol)!))
  const keys = example.kind === 'scale' ? scaleKeys(example.key) : example.notes
  return keys.map((midi, i) => (example.kind === 'notes' && example.together ? { midi, start: 0, beats: 3, velocity: 88 } : { midi, start: i * 0.75, beats: 0.75, velocity: 92 }))
}
export const playNotes = (id: string, notes: Note[], bpm = 92, instrument?: InstrumentId) => toggle(id, () => ({ tracks: [{ notes, instrument }], bpm, beats: lastBeat(notes), loop: false }))

// ---- Lecture de la progression ouverte
export const progressionBeats = (p: Progression) => {
  const bar = barBeats(p.meter)
  const end = Math.max(totalBeats(p.chords), lastBeat(p.melody), lastBeat(p.bass))
  return p.chords.length && end <= totalBeats(p.chords) + 1e-6 ? totalBeats(p.chords) : Math.ceil(end / bar - 1e-6) * bar
}
// Les accords ne sont recalculés que s'ils ont changé : le lecteur relit cette valeur quarante fois par seconde.
let cache: { blocks: Block[]; notes: Note[] } = { blocks: [], notes: [] }
const chordNotes = (blocks: Block[]) => { if (cache.blocks !== blocks) cache = { blocks, notes: blocksToNotes(blocks) }; return cache.notes }
export function currentPiece(): Piece {
  const { settings, loop } = get()
  const p = currentProgression()
  return { bpm: p.bpm, beats: progressionBeats(p), loop, tracks: [{ notes: chordNotes(p.chords) }, { notes: p.melody, instrument: settings.parts.melody }, { notes: p.bass, instrument: settings.parts.bass }] }
}
export function toggleProgression(from = 0) {
  if (!progressionBeats(currentProgression())) return toast('Cette progression est vide. Ajoute un accord pour l’écouter.')
  toggle('progression', currentPiece, from)
}

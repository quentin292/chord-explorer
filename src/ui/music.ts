import { useEffect, useSyncExternalStore } from 'react'
import { allNotesOff, endNote, noteOn } from '../audio/engine'
import { onPlayer, play, playingId, stop, type Piece } from '../audio/player'
import { onFrame, showPlayed } from '../audio/watch'
import { currentProgression, get, toast } from '../app/store'
import type { Example } from '../content/library'
import { parseChord, smoothPlacement, voiceChord, type Chord, type Placement } from '../theory/chords'
import { blocksToNotes, lastBeat, totalBeats, type Block, type Note } from '../theory/music'
import { interval, pitchClass } from '../theory/notes'
import { getScale, type Key } from '../theory/scales'

export const usePlaying = () => useSyncExternalStore(onPlayer, playingId)

/** Garde les claviers allumés sur les notes de la lecture en cours. */
let current: Note[] = []
export function usePlayedKeys() {
  useEffect(() => onFrame((beat) => showPlayed(current.filter((n) => n.start <= beat && n.start + n.beats > beat + 0.02).map((n) => n.midi))), [])
}
/** Lance ou arrête une lecture. `piece` est relue sans cesse, donc les modifications s'entendent tout de suite. */
export function toggle(id: string, piece: () => Piece | null, from = 0) {
  if (playingId() === id) return stop()
  halt()
  play(id, () => { const next = piece(); current = next?.notes ?? []; return next }, from)
}

// ---- Écoute d'un accord ou d'une note
let ringing: number[] = []
let timer: ReturnType<typeof setTimeout> | undefined
function halt() { clearTimeout(timer); ringing.forEach(endNote); ringing = [] }
export function strike(keys: number[], seconds = 1.6, velocity?: number) {
  stop()
  halt()
  ringing = keys
  keys.forEach((key) => noteOn(key, velocity))
  timer = setTimeout(halt, seconds * 1000)
}
/** Bouton Stop : lecture, accords cliqués, notes tenues, tout s'arrête. */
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
export const playNotes = (id: string, notes: Note[], bpm = 92) => toggle(id, () => ({ notes, bpm, beats: lastBeat(notes), loop: false }))

// ---- Lecture de la progression ouverte
// Les accords ne sont recalculés que s'ils ont changé : le lecteur relit cette valeur quarante fois par seconde.
let cache: { blocks: Block[]; notes: Note[] } = { blocks: [], notes: [] }
const chordNotes = (blocks: Block[]) => { if (cache.blocks !== blocks) cache = { blocks, notes: blocksToNotes(blocks) }; return cache.notes }
export function currentPiece(): Piece {
  const p = currentProgression()
  return { bpm: p.bpm, beats: totalBeats(p.chords), loop: get().loop, notes: chordNotes(p.chords) }
}
export function toggleProgression(from = 0) {
  if (!currentProgression().chords.length) return toast('Cette suite est vide. Ajoute un accord pour l’écouter.')
  toggle('progression', currentPiece, from)
}

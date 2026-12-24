import midiPackage from '@tonejs/midi'
import { detectChords, placementOf } from '../theory/chords'
import { detectKey } from '../theory/harmony'
import { barBeats, lastBeat, newBlock, newProgression, safeMeter, type Block, type Meter, type Note, type Progression } from '../theory/music'
import { mod12, pitchClass } from '../theory/notes'

const { Midi } = midiPackage

export type MidiTrack = { name: string; notes: Note[] }

/** Fichier MIDI de type 1 : une piste et un canal par partie, comme FL Studio les attend. */
export function writeMidi(tracks: MidiTrack[], bpm: number, meter: Meter, title: string): Uint8Array {
  const midi = new Midi()
  midi.header.setTempo(bpm)
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: meter })
  // Les noms sont écrits en ASCII : le format MIDI ne prévoit pas d'accents.
  midi.header.name = ascii(title)
  const ticks = (beats: number) => Math.round(beats * midi.header.ppq)
  tracks.forEach(({ name, notes }, index) => {
    const track = midi.addTrack()
    track.name = ascii(name)
    track.channel = index < 9 ? index : index + 1 // le canal 10 est réservé à la batterie
    for (const note of [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi)) {
      const start = ticks(note.start)
      track.addNote({
        midi: note.midi,
        ticks: start,
        durationTicks: Math.max(1, ticks(note.start + note.beats) - start),
        // La bibliothèque arrondit vers le bas : sans le demi-pas, 90 devient 89.
        velocity: Math.min(1, (note.velocity + 0.5) / 127),
      })
    }
  })
  return midi.toArray()
}

const ascii = (text: string) => text.normalize('NFD').replace(/[^\x20-\x7e]/g, '')

export type MidiContent = { name: string; bpm: number; meter: Meter; tracks: MidiTrack[] }

export function readMidi(data: Uint8Array): MidiContent {
  let midi
  try {
    midi = new Midi(data)
  } catch {
    throw new Error('Ce fichier n’est pas un fichier MIDI valide.')
  }
  const beats = (ticks: number) => ticks / midi.header.ppq
  const tracks = midi.tracks
    .filter((track) => track.channel !== 9 && track.notes.length)
    .map((track) => ({
      name: track.name,
      notes: track.notes.map((note) => ({ midi: note.midi, start: beats(note.ticks), beats: Math.max(1 / 32, beats(note.durationTicks)), velocity: Math.max(1, Math.round(note.velocity * 127)) })),
    }))
  if (!tracks.length) throw new Error('Ce fichier MIDI ne contient aucune note.')
  return { name: midi.header.name, bpm: Math.round((midi.header.tempos[0]?.bpm ?? 120) * 100) / 100, meter: safeMeter(midi.header.timeSignatures[0]?.timeSignature), tracks }
}

const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
/** Nombre moyen de notes tenues ensemble : 1 pour une mélodie, 3 ou plus pour des accords. */
function polyphony(notes: Note[]): number {
  const starts = notes.map((note) => note.start).sort((a, b) => a - b)
  const ends = notes.map((note) => note.start + note.beats).sort((a, b) => a - b)
  let begun = 0, over = 0
  return average(starts.map((start) => {
    while (starts[begun] <= start + 0.02) begun++
    while (ends[over] <= start + 0.02) over++
    return begun - over
  }))
}

/** Retrouve la suite d'accords d'un ensemble de notes. */
export function analyseChords(notes: Note[], bar: number): Block[] {
  if (!notes.length) return []
  const snap = (beat: number) => Math.round(beat * 4) / 4
  const end = snap(lastBeat(notes))
  // On découpe là où plusieurs notes démarrent ensemble, et à chaque mesure pour les arpèges.
  const onsets = new Map<number, number>()
  for (const note of notes) onsets.set(snap(note.start), (onsets.get(snap(note.start)) ?? 0) + 1)
  const cuts = new Set([...onsets].filter(([, count]) => count > 1).map(([beat]) => beat))
  for (let beat = 0; beat < end; beat += bar) cuts.add(beat)
  const edges = [...cuts].filter((beat) => beat < end).sort((a, b) => a - b).concat(end)

  const blocks: Block[] = []
  // On avance dans les notes triées avec le découpage : seules les notes proches sont comparées.
  const sorted = [...notes].sort((a, b) => a.start - b.start)
  let next = 0
  let near: Note[] = []
  for (let i = 0; i < edges.length - 1; i++) {
    const [from, to] = [edges[i], edges[i + 1]]
    const length = to - from
    near = near.filter((note) => note.start + note.beats > from)
    while (next < sorted.length && sorted[next].start < to) near.push(sorted[next++])
    const inside = near.filter((note) => Math.min(note.start + note.beats, to) - Math.max(note.start, from) > Math.min(0.2, length / 4))
    const keys = [...new Set(inside.map((note) => note.midi))].sort((a, b) => a - b)
    const found = detectChords(keys)[0]
    const previous = blocks.at(-1)
    if (!found) {
      if (previous) previous.beats += length
      continue
    }
    const chord = { root: found.root, type: found.type }
    if (previous && previous.root === chord.root && previous.type === chord.type && (length < bar || previous.beats < bar)) {
      previous.beats += length
      continue
    }
    blocks.push(newBlock(chord, { ...placementOf(chord, keys, 4), beats: length, velocity: Math.round(average(inside.map((note) => note.velocity))) }))
  }
  return blocks
}

/** Transforme un fichier MIDI en suite d'accords. `ignored` : les pistes à une seule note à la fois (mélodie, basse), laissées de côté. */
export function importMidi(data: Uint8Array, fileName: string): { progression: Progression; ignored: string[] } {
  const { bpm, meter, tracks } = readMidi(data)
  const poly = tracks.filter((track) => polyphony(track.notes) >= 1.8)
  const all = tracks.flatMap((track) => track.notes)
  const chords = analyseChords(poly.length ? poly.flatMap((track) => track.notes) : all, barBeats(meter))

  const weights = Array<number>(12).fill(0)
  for (const note of all) weights[mod12(note.midi)] += note.beats
  // C mineur et Eb majeur ont les mêmes notes : l'accord de départ indique le plus souvent la tonique.
  if (chords.length) weights[pitchClass(chords[0].root)] += 0.1 * weights.reduce((a, b) => a + b)
  const progression = newProgression({
    name: fileName.replace(/\.midi?$/i, ''),
    key: detectKey(weights),
    bpm: Math.min(300, Math.max(20, bpm)),
    meter,
    chords,
  })
  return { progression, ignored: poly.length ? tracks.filter((track) => !poly.includes(track)).map((track) => track.name || 'sans nom') : [] }
}

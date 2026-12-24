import { describe, expect, test } from 'vitest'
import { chordName, parseChord } from '../src/theory/chords'
import { analyseChords, importMidi, partNotes, readMidi, writeMidi } from '../src/midi/file'
import { blocksToNotes, newBlock, newProgression, type Note } from '../src/theory/music'
import { generateBass, generateMelody } from '../src/theory/melody'

/** Lecteur MIDI minimal, indépendant de la bibliothèque qui écrit le fichier. */
function parse(bytes: Uint8Array) {
  let at = 0
  const read = (n: number) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + bytes[at++]; return v }
  const text = (n: number) => String.fromCharCode(...bytes.subarray(at, (at += n)))
  const variable = () => { let v = 0, b; do { b = bytes[at++]; v = (v << 7) | (b & 127) } while (b & 128); return v }
  expect(text(4)).toBe('MThd'); read(4)
  const format = read(2), count = read(2), ppq = read(2)
  const tracks = Array.from({ length: count }, () => {
    expect(text(4)).toBe('MTrk')
    const end = read(4) + at
    const events: { tick: number; kind: string; channel?: number; a?: number; b?: number; value?: number; name?: string }[] = []
    let tick = 0, status = 0
    while (at < end) {
      tick += variable()
      if (bytes[at] & 128) status = bytes[at++]
      if (status === 0xff) {
        const type = bytes[at++], length = variable()
        if (type === 3) events.push({ tick, kind: 'name', name: text(length) })
        else if (type === 0x51) events.push({ tick, kind: 'tempo', value: read(length) })
        else if (type === 0x58) { events.push({ tick, kind: 'meter', a: bytes[at], b: 2 ** bytes[at + 1] }); at += length }
        else at += length
      } else {
        const kind = status >> 4, channel = status & 15, a = bytes[at++], b = kind === 12 || kind === 13 ? 0 : bytes[at++]
        events.push({ tick, kind: kind === 9 && b > 0 ? 'on' : kind === 8 || kind === 9 ? 'off' : 'other', channel, a, b })
      }
    }
    return events
  })
  return { format, ppq, tracks }
}

const chords = ['Cm7', 'Abmaj7', 'Ebmaj7', 'Bb7'].map((s, i) => newBlock(parseChord(s)!, { beats: i === 3 ? 2 : 4, velocity: 90, inversion: i }))
const key = { root: 'C', scale: 'minor' }
const progression = newProgression({
  bpm: 92, chords, bass: generateBass(chords, key, 'eighths', 2, 'chromatic'),
  melody: generateMelody({ key, blocks: chords, bar: 4, bars: 3, density: 0.6, complexity: 0.5, low: 67, high: 84 }, 5),
})
const parts = (['chords', 'melody', 'bass'] as const).map((part) => ({ name: part, notes: partNotes(progression, part) }))

describe('export MIDI', () => {
  const file = parse(writeMidi(parts, 92, [3, 4], 'Été à Paris'))
  test('type 1, tempo, mesure, noms et canaux', () => {
    expect(file.format).toBe(1)
    const all = file.tracks.flat()
    expect(60000000 / all.find((e) => e.kind === 'tempo')!.value!).toBeCloseTo(92, 2)
    expect(all.find((e) => e.kind === 'meter')).toMatchObject({ a: 3, b: 4 })
    expect(all.filter((e) => e.kind === 'name').map((e) => e.name)).toEqual(['Ete a Paris', 'chords', 'melody', 'bass'])
    expect(file.tracks.slice(1).map((track) => new Set(track.filter((e) => e.kind === 'on').map((e) => e.channel)))).toEqual([new Set([0]), new Set([1]), new Set([2])])
  })
  test('hauteurs, débuts, durées et vélocités exacts', () => {
    parts.forEach(({ notes }, i) => {
      const read: Note[] = []
      const open = new Map<number, { tick: number; velocity: number }>()
      for (const event of file.tracks[i + 1]) {
        if (event.kind === 'on') { expect(open.has(event.a!)).toBe(false); open.set(event.a!, { tick: event.tick, velocity: event.b! }) }
        if (event.kind === 'off') { const on = open.get(event.a!)!; open.delete(event.a!); read.push({ midi: event.a!, start: on.tick / file.ppq, beats: (event.tick - on.tick) / file.ppq, velocity: on.velocity }) }
      }
      expect(open.size).toBe(0)
      const sort = (list: Note[]) => [...list].sort((a, b) => a.start - b.start || a.midi - b.midi)
      expect(sort(read)).toEqual(sort(notes))
    })
  })
  test('toutes les vélocités survivent', () => {
    const notes = Array.from({ length: 127 }, (_, i) => ({ midi: 60, start: i, beats: 0.5, velocity: i + 1 }))
    expect(readMidi(writeMidi([{ name: 'v', notes }], 120, [4, 4], '')).tracks[0].notes.map((n) => n.velocity)).toEqual(notes.map((n) => n.velocity))
  })
})

describe('import MIDI', () => {
  test('retrouve accords, placement, mélodie, basse, tonalité et tempo', () => {
    const { progression: result, ignored } = importMidi(writeMidi(parts, 92, [4, 4], 'x'), 'Mon idée.mid')
    expect(ignored).toEqual([])
    expect(result.name).toBe('Mon idée')
    expect(result.chords.map(chordName)).toEqual(['Cm7', 'Abmaj7', 'Ebmaj7', 'Bb7'])
    expect(result.chords.map((b) => b.beats)).toEqual([4, 4, 4, 2])
    expect(blocksToNotes(result.chords)).toEqual(blocksToNotes(chords))
    expect(result.melody).toEqual(progression.melody)
    expect(result.bass).toEqual(progression.bass)
    expect(result.bpm).toBe(92)
    expect(result.key).toEqual(key)
  })
  test('sans piste d’accords, la mélodie et la basse restent', () => {
    const [, melody, bass] = parts
    const both = importMidi(writeMidi([melody, bass], 92, [4, 4], 'x'), 'x.mid').progression
    expect([both.melody, both.bass]).toEqual([progression.melody, progression.bass])
    const alone = importMidi(writeMidi([melody], 92, [4, 4], 'x'), 'x.mid').progression
    expect([alone.melody, alone.bass]).toEqual([progression.melody, []])
  })
  test('une piste en trop est signalée', () => {
    const second = { name: 'Contrechant', notes: progression.melody.map((note) => ({ ...note, midi: note.midi - 7 })) }
    expect(importMidi(writeMidi([...parts, second], 92, [4, 4], 'x'), 'x.mid').ignored).toEqual(['Contrechant'])
  })
  test('mesure impossible : 4/4, sans tourner sans fin', () => {
    expect(readMidi(writeMidi(parts, 92, [0, 4], 'x')).meter).toEqual([4, 4])
    expect(readMidi(writeMidi(parts, 92, [6, 8], 'x')).meter).toEqual([6, 8])
  })
  // Avant, 20 000 notes figeaient l'écran plus de trois secondes. La limite est large : le PC de GitHub est plus lent.
  test('gros fichier : lu sans longue attente', () => {
    const notes = Array.from({ length: 20000 }, (_, i) => ({ midi: 48 + (i % 4) * 4, start: Math.floor(i / 4), beats: 1, velocity: 90 }))
    const file = writeMidi([{ name: 'x', notes }], 92, [4, 4], 'x')
    const start = performance.now()
    importMidi(file, 'x.mid')
    expect(performance.now() - start).toBeLessThan(2500)
  })
  test('arpège : l’accord est reconnu mesure par mesure', () => {
    const arpeggio = [60, 63, 67, 70].map((midi, i) => ({ midi, start: i, beats: 1, velocity: 80 })).concat([56, 60, 63, 67].map((midi, i) => ({ midi, start: 4 + i, beats: 1, velocity: 80 })))
    expect(analyseChords(arpeggio, 4).map(chordName)).toEqual(['Cm7', 'Abmaj7'])
  })
  test('fichier invalide : erreur claire', () => {
    expect(() => readMidi(new Uint8Array([1, 2, 3]))).toThrow('pas un fichier MIDI')
    expect(() => readMidi(writeMidi([], 120, [4, 4], ''))).toThrow('aucune note')
  })
})

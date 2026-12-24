import { describe, expect, test } from 'vitest'
import { CHORD_TYPES, chordName, chordNotes, chordType, detectChords, movement, parseChord, similarChords, smoothPlacement, voiceChord, voicingsFor, inversionCount } from '../src/theory/chords'
import { interval, intervalName, mod12, pitchClass, ROOTS, transpose } from '../src/theory/notes'
import { degreeChord, fitsScale, SCALES, scaleNotes } from '../src/theory/scales'

const notes = (symbol: string) => chordNotes(parseChord(symbol)!).join(' ')

describe('notes et intervalles', () => {
  test('orthographe exacte', () => {
    expect([transpose('Ab', 'b7'), transpose('C#', '3'), transpose('Gb', '4'), transpose('G#', '7'), transpose('C', 'bb7')]).toEqual(['Gb', 'E#', 'Cb', 'F##', 'Bbb'])
  })
  test('noms français', () => {
    expect(['1', 'b3', '5', 'b5', '#5', 'bb7', '7', '9', '#11', 'b13'].map(intervalName)).toEqual(
      ['Fondamentale', 'Tierce mineure', 'Quinte juste', 'Quinte diminuée', 'Quinte augmentée', 'Septième diminuée', 'Septième majeure', 'Neuvième majeure', 'Onzième augmentée', 'Treizième mineure'])
  })
  test('chaque intervalle utilisé a un nom complet', () => {
    for (const { formula } of [...CHORD_TYPES, ...SCALES]) for (const token of formula) expect(intervalName(token)).not.toContain('undefined')
  })
})

describe('accords', () => {
  test.each([
    ['C', 'C E G'], ['Cm7', 'C Eb G Bb'], ['Abmaj7', 'Ab C Eb G'], ['Ebmaj7', 'Eb G Bb D'], ['Bb7', 'Bb D F Ab'],
    ['F#dim7', 'F# A C Eb'], ['Bm7b5', 'B D F A'], ['Gbmaj9', 'Gb Bb Db F Ab'], ['E7#9', 'E G# B D F##'], ['Dm11', 'D F A C E G'],
    ['Caug', 'C E G#'], ['G13', 'G B D F A E'], ['Asus4', 'A D E'], ['C6/9', 'C E G A D'], ['Fm(maj7)', 'F Ab C E'], ['Dbmaj7#11', 'Db F Ab C G'],
  ])('%s', (symbol, expected) => expect(notes(symbol)).toBe(expected))

  test('identifiants, symboles et ensembles valides', () => {
    expect(new Set(CHORD_TYPES.map((t) => t.id)).size).toBe(CHORD_TYPES.length)
    expect(new Set(CHORD_TYPES.map((t) => t.symbol)).size).toBe(CHORD_TYPES.length)
  })
  test('tout nom affiché se relit', () => {
    for (const root of ROOTS) for (const { id } of CHORD_TYPES) expect(parseChord(chordName({ root, type: id }))).toEqual({ root, type: id })
  })
  test('écritures courantes et texte invalide', () => {
    expect(['CM7', 'C-7', 'Bø', 'B°7', 'G+', 'E♭maj7'].map((s) => chordName(parseChord(s)!))).toEqual(['Cmaj7', 'Cm7', 'Bm7b5', 'Bdim7', 'Gaug', 'Ebmaj7'])
    expect([parseChord('H7'), parseChord('Cxyz'), parseChord('')]).toEqual([null, null, null])
  })
  test('équivalences citées dans les fiches', () => {
    const set = (s: string) => [...new Set(chordNotes(parseChord(s)!).map(pitchClass))].sort().join()
    for (const [a, b] of [['C6', 'Am7'], ['Cm6', 'Am7b5'], ['Cm(b6)', 'Abmaj7'], ['C7b5', 'Gb7b5']]) expect(set(a)).toBe(set(b))
    expect([7, ...chordNotes(parseChord('Dm7')!).map(pitchClass)].sort().join()).toBe(chordNotes(parseChord('G9sus4')!).map(pitchClass).sort().join())
  })
})

describe('voicings et renversements', () => {
  test('accord simple', () => {
    const c = parseChord('C')!
    expect([0, 1, 2].map((inversion) => voiceChord(c, { octave: 4, inversion, voicing: 'close' }))).toEqual([[60, 64, 67], [64, 67, 72], [67, 72, 76]])
    expect(voiceChord(parseChord('Cmaj7')!, { octave: 4, inversion: 0, voicing: 'drop2' })).toEqual([55, 60, 64, 71])
    expect(voiceChord(parseChord('Cb')!, { octave: 4, inversion: 0, voicing: 'close' })[0]).toBe(59)
  })
  test('tous les cas : bonnes notes, bonne basse, touches valides', () => {
    for (const root of ROOTS) for (const { id, formula } of CHORD_TYPES) for (const voicing of voicingsFor(id)) {
      const chord = { root, type: id }
      const allowed = formula.map((t) => mod12(pitchClass(root) + interval(t).semitones))
      for (let inversion = 0; inversion < inversionCount(chord, voicing); inversion++) for (const octave of [0, 4, 8]) {
        const keys = voiceChord(chord, { octave, inversion, voicing })
        expect(keys.every((k) => k >= 0 && k <= 127 && allowed.includes(mod12(k)))).toBe(true)
        if (voicing === 'close') {
          expect(mod12(keys[0])).toBe(allowed[inversion])
          expect(new Set(keys.map(mod12)).size).toBe(new Set(allowed).size)
        }
      }
    }
  })
  test('conduite des voix : au plus proche', () => {
    const from = voiceChord(parseChord('Cm7')!, { octave: 4, inversion: 0, voicing: 'close' })
    const to = voiceChord(parseChord('Abmaj7')!, smoothPlacement(from, parseChord('Abmaj7')!, 'close', 4))
    expect(to).toEqual([60, 63, 67, 68])
    expect(movement(from, from)).toBe(0)
  })
})

describe('reconnaissance', () => {
  test('retrouve chaque accord joué en position fondamentale', () => {
    for (const { id } of CHORD_TYPES) for (const root of ['C', 'F#', 'Bb']) {
      const best = detectChords(voiceChord({ root, type: id }, { octave: 4, inversion: 0, voicing: 'close' }))[0]
      expect(best.exact).toBe(true)
      expect(mod12(pitchClass(best.root))).toBe(pitchClass(root))
      expect(best.type).toBe(id)
    }
  })
  test('la basse départage C6 et Am7', () => {
    expect(chordName(detectChords([60, 64, 67, 69])[0])).toBe('C6')
    expect(chordName(detectChords([57, 60, 64, 67])[0])).toBe('Am7')
  })
  test('accords similaires', () => expect(similarChords(parseChord('Cm7')!, 12).map(chordName)).toContain('Eb'))
})

describe('gammes', () => {
  test.each([
    ['C', 'minor', 'C D Eb F G Ab Bb'], ['F#', 'major', 'F# G# A# B C# D# E#'], ['A', 'harmonicMinor', 'A B C D E F G#'], ['D', 'dorian', 'D E F G A B C'],
    ['E', 'phrygian', 'E F G A B C D'], ['F', 'lydian', 'F G A B C D E'], ['A', 'blues', 'A C D Eb E G'], ['G', 'altered', 'G Ab Bb Cb Db Eb F'], ['C', 'pentatonicMajor', 'C D E G A'],
  ])('%s %s', (root, scale, expected) => expect(scaleNotes({ root, scale }).join(' ')).toBe(expected))
  test('gammes croissantes, dans une octave', () => {
    for (const { formula } of SCALES) {
      const steps = formula.map((t) => interval(t).semitones)
      expect(steps).toEqual([...new Set(steps)].sort((a, b) => a - b))
      expect(steps.at(-1)).toBeLessThan(12)
    }
  })
  test('accords des degrés', () => {
    const degrees = (scale: string, root = 'C') => Array.from({ length: 7 }, (_, d) => chordName(degreeChord({ root, scale }, d, 4)!)).join(' ')
    expect(degrees('major')).toBe('Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7b5')
    expect(degrees('minor')).toBe('Cm7 Dm7b5 Ebmaj7 Fm7 Gm7 Abmaj7 Bb7')
    expect(degrees('harmonicMinor')).toBe('Cm(maj7) Dm7b5 Ebmaj7#5 Fm7 G7 Abmaj7 Bdim7')
    expect(degreeChord({ root: 'C', scale: 'major' }, 6, 3)).toEqual({ root: 'B', type: 'dim' })
  })
  test('appartenance à une tonalité', () => {
    expect(fitsScale(parseChord('Fm9')!, { root: 'C', scale: 'minor' })).toBe(true)
    expect(fitsScale(parseChord('G7')!, { root: 'C', scale: 'minor' })).toBe(false)
  })
})
test('type inconnu : erreur claire', () => expect(() => chordType('zzz')).toThrow('inconnu'))

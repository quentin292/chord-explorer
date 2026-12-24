import { describe, expect, test } from 'vitest'
import { CHORD_TYPES, chordName, chordNotes, chordType, detectChords, inversionCount, isDominant, movement, parseChord, similarChords, smoothPlacement, voiceChord, voicingsFor, type VoicingId } from '../src/theory/chords'
import { interval, intervalName, midiName, createRandom, mod12, pitchClass, ROOTS, transpose } from '../src/theory/notes'
import { degreeChord, fitsScale, harmonicScale, isMinorKey, SCALES, scaleNotes } from '../src/theory/scales'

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

// Tables écrites à la main, en demi-tons, sans passer par le code testé.
const CHORD_TABLE: Record<string, number[]> = {
  maj: [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], 5: [0, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], sus24: [0, 2, 5, 7],
  '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], '13sus4': [0, 5, 7, 10, 14, 21], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], add11: [0, 4, 7, 17],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 69: [0, 4, 7, 9, 14], m69: [0, 3, 7, 9, 14], mb6: [0, 3, 7, 8], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10],
  m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], mmaj7: [0, 3, 7, 11], 'maj7#5': [0, 4, 8, 11], maj7b5: [0, 4, 6, 11], dimmaj7: [0, 3, 6, 11],
  maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14], mmaj9: [0, 3, 7, 11, 14], m9b5: [0, 3, 6, 10, 14], m7add11: [0, 3, 7, 10, 17],
  m11: [0, 3, 7, 10, 14, 17], 11: [0, 4, 7, 10, 14, 17], 'maj9#11': [0, 4, 7, 11, 14, 18], 'maj7#11': [0, 4, 7, 11, 18], 13: [0, 4, 7, 10, 14, 21],
  m13: [0, 3, 7, 10, 14, 21], maj13: [0, 4, 7, 11, 14, 21], '7#5': [0, 4, 8, 10], '7b5': [0, 4, 6, 10], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15],
  '7#11': [0, 4, 7, 10, 18], '9#11': [0, 4, 7, 10, 14, 18], '7b13': [0, 4, 7, 10, 20], '7alt': [0, 4, 10, 15, 20],
}
const SCALE_TABLE: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonicMinor: [0, 2, 3, 5, 7, 8, 11], melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  pentatonicMajor: [0, 2, 4, 7, 9], pentatonicMinor: [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10], bluesMajor: [0, 2, 3, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10], lydianDominant: [0, 2, 4, 6, 7, 9, 10], altered: [0, 1, 3, 4, 6, 8, 10], harmonicMajor: [0, 2, 4, 5, 7, 8, 11],
  doubleHarmonic: [0, 1, 4, 5, 7, 8, 11], hungarianMinor: [0, 2, 3, 6, 7, 8, 11], hirajoshi: [0, 2, 3, 7, 8], wholeTone: [0, 2, 4, 6, 8, 10],
  diminishedHalfWhole: [0, 1, 3, 4, 6, 7, 9, 10], diminishedWholeHalf: [0, 2, 3, 5, 6, 8, 9, 11],
}
const semitones = (list: { id: string; formula: string[] }[]) => Object.fromEntries(list.map(({ id, formula }) => [id, formula.map((token) => interval(token).semitones)]))

test('contenu exact de chaque accord et de chaque gamme', () => {
  expect(semitones(CHORD_TYPES)).toEqual(CHORD_TABLE)
  expect(semitones(SCALES)).toEqual(SCALE_TABLE)
})

test('nom des touches', () => {
  expect([60, 21, 63, 66, 71, 108].map((midi) => midiName(midi)).concat(midiName(60, 5))).toEqual(['C4', 'A0', 'D#4', 'F#4', 'B4', 'C8', 'C5'])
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
    expect(['C#b5', 'C7sus', 'Cma9', 'Cmin(maj7)', 'C/E', 'C6/9', 'Bbb', 'Am7/G'].map((s) => parseChord(s))).toEqual([
      null, { root: 'C', type: '7sus4' }, { root: 'C', type: 'maj9' }, { root: 'C', type: 'mmaj7' }, { root: 'C', type: 'maj' }, { root: 'C', type: '69' }, { root: 'Bbb', type: 'maj' }, { root: 'A', type: 'm7' }])
    expect(['H7', 'Cxyz', '', 'CtoString', 'Cconstructor'].map((s) => parseChord(s))).toEqual([null, null, null, null, null])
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
  test.each<[VoicingId, number, string, number[]]>([
    ['open', 0, 'Cmaj7', [60, 67, 76, 83]], ['drop2', 0, 'Cmaj7', [55, 60, 64, 71]], ['drop3', 0, 'Cmaj7', [52, 60, 67, 71]], ['shell', 0, 'Cm9', [60, 63, 70]],
    ['shell', 0, 'C6', [60, 64, 69]], ['rootless', 0, 'Cm9', [63, 67, 70, 74]], ['bass', 0, 'C', [48, 60, 64, 67]], ['bass', 1, 'C', [48, 64, 67, 72]],
  ])('%s, renversement %i, %s', (voicing, inversion, symbol, keys) => expect(voiceChord(parseChord(symbol)!, { octave: 4, inversion, voicing })).toEqual(keys))
  test('nombre de renversements', () => {
    const count = (symbol: string, voicing: VoicingId) => inversionCount(parseChord(symbol)!, voicing)
    expect([count('C', 'close'), count('C', 'shell'), count('Cm9', 'shell'), count('Cm9', 'rootless'), count('C', 'rootless'), count('Cm9', 'bass')]).toEqual([3, 3, 3, 4, 3, 5])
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
    // Cm(b6) a les mêmes notes qu'Abmaj7 : c'est ce nom courant qui est rendu.
    for (const { id } of CHORD_TYPES.filter((t) => t.id !== 'mb6')) for (const root of ['C', 'F#', 'Bb']) {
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
  test('les renversements gardent leur nom', () => {
    for (const root of ROOTS) for (const id of ['maj', 'm', 'maj7', '7', 'm7b5', 'aug']) for (let inversion = 0; inversion < chordType(id).formula.length; inversion++) {
      const [best] = detectChords(voiceChord({ root, type: id }, { octave: 4, inversion, voicing: 'close' }))
      if (id === 'aug' || (id === 'm7b5' && inversion === 1)) continue // aug est symétrique ; m7b5 sur sa tierce est un m6
      expect([root, inversion, pitchClass(best.root), best.type]).toEqual([root, inversion, pitchClass(root), id])
    }
    expect(chordName(detectChords([52, 60, 67])[0])).toBe('C')
  })
  test('amas de notes ou note seule : aucun accord inventé', () => {
    expect(detectChords([60])).toEqual([])
    expect(detectChords([60, 61, 62, 63, 64, 65, 66, 67])).toEqual([])
  })
  test('accords similaires', () => {
    expect(similarChords(parseChord('Cm7')!, 12).map(chordName)).toContain('Eb')
    expect(similarChords(parseChord('C6')!, 1).map(chordName)).toEqual(['Am7'])
  })
  test('dominantes', () => expect(CHORD_TYPES.filter((t) => isDominant(t.id)).map((t) => t.id).join(' ')).toBe('7 9 11 13 7#5 7b5 7b9 7#9 7#11 9#11 7b13 7alt'))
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
  test('gammes mères', () => {
    expect(['pentatonicMinor', 'blues', 'hirajoshi', 'pentatonicMajor', 'bluesMajor', 'dorian', 'wholeTone', 'diminishedHalfWhole', 'diminishedWholeHalf'].map(harmonicScale)).toEqual(
      ['minor', 'minor', 'minor', 'major', 'major', 'dorian', null, null, null])
    expect(degreeChord({ root: 'C', scale: 'wholeTone' }, 0, 3)).toBeNull()
    expect(['minor', 'dorian', 'blues', 'diminishedWholeHalf', 'major', 'bluesMajor', 'wholeTone', 'mixolydian'].map((scale) => isMinorKey({ root: 'C', scale }))).toEqual([true, true, true, true, false, false, false, false])
  })
  test('appartenance à une tonalité', () => {
    expect(fitsScale(parseChord('Fm9')!, { root: 'C', scale: 'minor' })).toBe(true)
    expect(fitsScale(parseChord('G7')!, { root: 'C', scale: 'minor' })).toBe(false)
  })
})
test('type inconnu : erreur claire', () => expect(() => chordType('zzz')).toThrow('inconnu'))

test('garde-fous : ambiances connues, accords voisins vraiment proches, hasard entre 0 et 1', () => {
  const known = 'melancholic sad dreamy dark nostalgic chill ambient romantic euphoric cinematic jazz experimental'.split(' ')
  for (const type of CHORD_TYPES) for (const mood of type.moods) expect(known, type.id).toContain(mood)
  for (const other of similarChords(parseChord('Cm7')!, 500)) expect(4 + chordNotes(other).length - 2 * other.common, chordName(other)).toBeLessThanOrEqual(2)
  const random = createRandom(1)
  const values = Array.from({ length: 1000 }, random)
  expect(Math.max(...values)).toBeLessThan(1)
  expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
})

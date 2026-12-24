import { describe, expect, test } from 'vitest'
import { chordName, chordType, parseChord, voiceChord } from '../src/theory/chords'
import { generateMany, generateProgression, MOODS, type GenerateOptions } from '../src/theory/generate'
import { candidates, detectKey, dissonance, harmonicFunction, roman, substitutes, suggest } from '../src/theory/harmony'
import { barBeats, totalBeats, type Block, type Meter } from '../src/theory/music'
import { mod12, pitchClass, ROOTS } from '../src/theory/notes'
import { fitsScale, isMinorKey, scalePitchClasses, SCALES, type Key } from '../src/theory/scales'

const chord = (symbol: string) => parseChord(symbol)!
const Cm: Key = { root: 'C', scale: 'minor' }
const C: Key = { root: 'C', scale: 'major' }

describe('harmonie', () => {
  test('chiffrage romain', () => {
    expect(['C', 'Dm7', 'G7', 'Bm7b5', 'Abmaj7', 'Fm', 'Db7', 'F#dim7'].map((s) => roman(chord(s), C))).toEqual(['I', 'ii7', 'V7', 'vii7b5', 'bVImaj7', 'iv', 'bII7', '#ivdim7'])
    expect(['Cm7', 'Abmaj7', 'Ebmaj7', 'Bb7', 'G7', 'F'].map((s) => roman(chord(s), Cm))).toEqual(['i7', 'VImaj7', 'IIImaj7', 'VII7', 'V7', 'IV'])
  })
  test('fonctions', () => {
    expect(['C', 'Dm', 'Em', 'F', 'G7', 'Am', 'Bdim'].map((s) => harmonicFunction(chord(s), C)).join('')).toBe('TSTSDTD')
    expect(['Cm7', 'Dm7b5', 'Eb', 'Fm', 'G7', 'Ab', 'Bb7'].map((s) => harmonicFunction(chord(s), Cm)).join('')).toBe('TSTSDSD')
  })
  test('la dissonance va du plus calme au plus tendu', () => {
    const values = ['C', 'Cmaj7', 'C7', 'C7b9'].map((s) => dissonance(chord(s)))
    // Un accord augmenté n'a que des tierces, mais il n'est pas calme pour autant.
    expect(dissonance(chord('Caug'))).toBeGreaterThan(dissonance(chord('Csus4')))
    expect(dissonance(chord('Caug'))).toBeGreaterThan(0.2)
    expect(values).toEqual([...values].sort((a, b) => a - b))
    expect(values[0]).toBe(0)
  })
  test('après G7, C arrive en tête ; après Cm7, des accords de la tonalité', () => {
    expect(chordName(suggest(chord('G7'), C, false)[0])).toBe('C')
    expect(chordName(suggest(chord('G7'), Cm, true)[0])).toBe('Cm7')
    for (const s of suggest(chord('Cm7'), Cm, true)) expect(s.reason).not.toBe('')
  })
  test('substituts', () => {
    expect(substitutes(chord('G7'), C).map(chordName)).toContain('Db7')
    expect(substitutes(chord('C'), C).map(chordName)).toEqual(expect.arrayContaining(['Em', 'Am']))
  })
  test('emprunts attendus en majeur', () => {
    const borrowed = candidates(C).filter((c) => c.kind === 'borrowed').map(chordName)
    expect(borrowed).toEqual(expect.arrayContaining(['Fm', 'Ab', 'Bb', 'Eb', 'Db']))
  })
  test('tout accord proposé vient bien de sa gamme d’origine', () => {
    for (const root of ROOTS) for (const scale of ['major', 'minor', 'dorian', 'phrygian']) for (const c of candidates({ root, scale }))
      expect([chordName(c), c.kind, fitsScale(c, c.source)]).toEqual([chordName(c), c.kind, true])
  })
  test('détection de tonalité', () => {
    const weights = (key: Key) => Array.from({ length: 12 }, (_, pc) => (pc === pitchClass(key.root) ? 3 : scalePitchClasses(key)[4] === pc ? 2 : scalePitchClasses(key).includes(pc) ? 1 : 0))
    for (const root of ['C', 'Eb', 'A']) for (const scale of ['major', 'minor']) expect(detectKey(weights({ root, scale }))).toEqual({ root, scale })
  })
})

const options = (extra: Partial<GenerateOptions>): GenerateOptions => ({ mood: 'melancholic', root: 'C', scale: null, count: 4, complexity: 1, density: 1, notes: 4, richness: 0, meter: [4, 4], ...extra })

describe('générateur d’ambiances', () => {
  test('toutes les ambiances, dans tous les réglages, donnent des progressions valides', () => {
    for (const mood of MOODS) for (const complexity of [0, 1, 2, 3]) for (const [density, notes, richness, meter] of [[0, 3, 0, [4, 4]], [1, 5, 1, [3, 4]], [2, 6, 2, [6, 8]], [2, 4, 1, [5, 4]]] as [number, number, number, Meter][]) for (let seed = 1; seed <= 6; seed++) {
      const settings = options({ mood: mood.id, complexity, density, notes, richness, meter, count: 3 + seed, root: ROOTS[seed] })
      const result = generateProgression(settings, seed)
      expect(result.blocks).toHaveLength(settings.count)
      // Le nombre de notes demandé est toujours respecté.
      for (const block of result.blocks) expect([chordName(block), chordType(block.type).formula.length]).toEqual([chordName(block), notes])
      expect(totalBeats(result.blocks) % barBeats(meter)).toBeCloseTo(0)
      expect(mood.scales).toContain(result.key.scale)
      expect(pitchClass(result.blocks[0].root)).toBe(pitchClass(settings.root))
      for (const block of result.blocks) for (const key of voiceChord(block, block)) expect([chordName(block), key, key >= 28 && key <= 96]).toEqual([chordName(block), key, true])
      const home = [result.key, ...(isMinorKey(result.key) ? [{ root: result.key.root, scale: 'harmonicMinor' }] : [])]
      if (complexity === 0) for (const block of result.blocks) expect([chordName(block), home.some((key) => fitsScale(block, key))]).toEqual([chordName(block), true])
    }
  })
  test('une dominante secondaire se résout toujours', () => {
    for (let seed = 1; seed < 80; seed++) {
      const { key, blocks } = generateProgression(options({ mood: 'jazz', complexity: 3, count: 8, scale: 'major' }), seed)
      const targets = candidates(key).filter((c) => c.kind === 'secondary')
      blocks.slice(0, -1).forEach((block, i) => {
        const secondary = targets.find((c) => pitchClass(c.root) === pitchClass(block.root))
        if (!secondary || !block.type.startsWith('7') || block.type.includes('sus') || pitchClass(block.root) === mod12(pitchClass(key.root) + 7) || pitchClass(block.root) === mod12(pitchClass(key.root) + 1)) return
        expect(pitchClass(blocks[i + 1].root)).toBe(secondary.target)
      })
    }
  })
  test('même graine, même résultat ; propositions différentes entre elles', () => {
    const strip = (list: Block[]) => list.map(({ id: _, ...rest }) => rest)
    expect(strip(generateProgression(options({}), 7).blocks)).toEqual(strip(generateProgression(options({}), 7).blocks))
  })
  test('chaque ambiance donne douze idées différentes', () => {
    for (const mood of MOODS) for (const notes of [3, 4, 5, 6]) {
      const many = generateMany(options({ mood: mood.id, notes }), notes)
      expect([mood.id, notes, new Set(many.map((p) => p.romans.join())).size]).toEqual([mood.id, notes, 12])
    }
  })
})

test('gammes sans accords : le générateur retombe sur une gamme utilisable', () => {
  for (const { id } of SCALES) expect(generateProgression(options({ scale: id }), 1).blocks).toHaveLength(4)
})

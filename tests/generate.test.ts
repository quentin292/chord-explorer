import { describe, expect, test } from 'vitest'
import { chordName, chordPitchClasses, parseChord, voiceChord } from '../src/theory/chords'
import { generateMany, generateProgression, MOODS, type GenerateOptions } from '../src/theory/generate'
import { candidates, detectKey, dissonance, harmonicFunction, roman, substitutes, suggest } from '../src/theory/harmony'
import { BASS_STYLES, generateBass, generateMelody, type BassStyle, type MelodyOptions } from '../src/theory/melody'
import { barBeats, blockStarts, newBlock, totalBeats, type Block, type Meter } from '../src/theory/music'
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

const options = (extra: Partial<GenerateOptions>): GenerateOptions => ({ mood: 'melancholic', root: 'C', scale: null, count: 4, complexity: 1, density: 1, tensions: 0.4, richness: 0, meter: [4, 4], ...extra })

describe('générateur d’ambiances', () => {
  test('toutes les ambiances, dans tous les réglages, donnent des progressions valides', () => {
    for (const mood of MOODS) for (const complexity of [0, 1, 2, 3]) for (const [density, tensions, richness, meter] of [[0, 0, 0, [4, 4]], [1, 0.5, 1, [3, 4]], [2, 1, 2, [6, 8]], [2, 0.4, 1, [5, 4]]] as [number, number, number, Meter][]) for (let seed = 1; seed <= 6; seed++) {
      const settings = options({ mood: mood.id, complexity, density, tensions, richness, meter, count: 3 + seed, root: ROOTS[seed] })
      const result = generateProgression(settings, seed)
      expect(result.blocks).toHaveLength(settings.count)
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
    const many = generateMany(options({ complexity: 2 }), 3)
    expect(new Set(many.map((p) => p.romans.join())).size).toBe(4)
  })
})

const blocks = ['Cm7', 'Abmaj7', 'Ebmaj7', 'G7'].map((s) => newBlock(chord(s), { beats: 4 }))
const melody = (extra: Partial<MelodyOptions> = {}): MelodyOptions => ({ key: Cm, blocks, bar: 4, bars: 4, density: 0.5, complexity: 0.4, low: 60, high: 79, ...extra })

describe('mélodie', () => {
  test('reste dans la gamme ou l’accord, dans le registre, sans chevauchement', () => {
    for (const density of [0, 0.5, 1]) for (const complexity of [0, 0.5, 1]) for (let seed = 1; seed <= 12; seed++) {
      const notes = generateMelody(melody({ density, complexity }), seed)
      expect(notes.length).toBeGreaterThan(3)
      notes.forEach((note, i) => {
        const pcs = [...scalePitchClasses(Cm), ...chordPitchClasses(blocks[Math.floor(note.start / 4) % 4])]
        expect(pcs).toContain(mod12(note.midi))
        expect(note.midi >= 60 && note.midi <= 79).toBe(true)
        expect(note.start + note.beats).toBeLessThanOrEqual((notes[i + 1]?.start ?? 16) + 1e-6)
      })
    }
  })
  test('le premier temps porte presque toujours une note de l’accord', () => {
    let good = 0, total = 0
    for (let seed = 1; seed <= 40; seed++) for (const note of generateMelody(melody(), seed)) if (note.start % 4 === 0) { total++; if (chordPitchClasses(blocks[note.start / 4]).includes(mod12(note.midi))) good++ }
    expect(good / total).toBeGreaterThan(0.95)
  })
  test('plus dense, plus de notes ; surtout des mouvements conjoints', () => {
    const count = (density: number) => Array.from({ length: 20 }, (_, i) => generateMelody(melody({ density }), i + 1).length).reduce((a, b) => a + b)
    expect(count(1)).toBeGreaterThan(count(0.5))
    expect(count(0.5)).toBeGreaterThan(count(0))
    const steps = Array.from({ length: 20 }, (_, i) => generateMelody(melody(), i + 1)).flatMap((notes) => notes.slice(1).map((n, i) => Math.abs(n.midi - notes[i].midi)))
    expect(steps.filter((s) => s <= 4).length / steps.length).toBeGreaterThan(0.7)
  })
  test('régénère seulement les mesures choisies', () => {
    const first = generateMelody(melody(), 1)
    const second = generateMelody(melody(), 2, first, [1, 2])
    const outside = (notes: typeof first) => notes.filter((n) => n.start < 4 || n.start >= 8)
    expect(outside(second)).toEqual(outside(first))
    expect(second).not.toEqual(first)
  })
  test('sans accord : aucune note', () => expect(generateMelody(melody({ blocks: [] }), 1)).toEqual([]))
})

describe('basse', () => {
  test('la fondamentale ouvre chaque accord, dans tous les styles', () => {
    for (const style of Object.keys(BASS_STYLES) as BassStyle[]) for (const passing of ['none', 'diatonic', 'chromatic'] as const) {
      const notes = generateBass(blocks, Cm, style, 2, passing)
      blockStarts(blocks).forEach((start, i) => expect(mod12(notes.find((n) => n.start === start)!.midi)).toBe(pitchClass(blocks[i].root)))
      notes.forEach((note, i) => {
        expect(note.beats).toBeGreaterThan(0)
        expect(note.start + note.beats).toBeLessThanOrEqual((notes[i + 1]?.start ?? 16) + 1e-6)
      })
    }
  })
  test('syncopée : le même rythme à chaque mesure, même à trois temps', () => {
    const rhythm = (beats: number, bar: number) => generateBass([newBlock(chord('Cm7'), { beats })], Cm, 'syncopated', 2, 'none', bar).map((n) => [n.start, n.beats])
    expect(rhythm(6, 3)).toEqual([[0, 1.5], [1.5, 1], [2.5, 0.5], [3, 1.5], [4.5, 1], [5.5, 0.5]])
    expect(rhythm(8, 4)).toEqual([[0, 1.5], [1.5, 1], [2.5, 0.5], [3, 1], [4, 1.5], [5.5, 1], [6.5, 0.5], [7, 1]])
  })
  test('la note de passage est à un ou deux demi-tons de l’accord suivant', () => {
    const notes = generateBass(blocks, Cm, 'pulse', 2, 'chromatic')
    blockStarts(blocks).slice(1).forEach((start) => {
      const arrival = notes.find((n) => n.start === start)!
      const before = notes.filter((n) => n.start < start).at(-1)!
      expect(Math.abs(arrival.midi - before.midi)).toBe(1)
    })
    for (const note of generateBass(blocks, Cm, 'pulse', 2, 'diatonic')) expect(scalePitchClasses(Cm)).toContain(mod12(note.midi))
  })
})
test('gammes sans accords : le générateur retombe sur une gamme utilisable', () => {
  for (const { id } of SCALES) expect(generateProgression(options({ scale: id }), 1).blocks).toHaveLength(4)
})

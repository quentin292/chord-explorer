import { describe, expect, it } from 'vitest'
import { comboOf, isUsableCombo, SHORTCUTS } from '../src/app/shortcuts'
import { DEFAULT_SETTINGS } from '../src/app/defaults'
import { contrast, PALETTES } from '../src/app/palettes'
import { parseProfile, parseProject, parseSettings } from '../src/app/validate'
import { answer } from '../src/pages/Lessons'
import { LESSONS } from '../src/content/lessons'
import { parseChord, voiceChord } from '../src/theory/chords'
import { blockKeys, blockName, newBlock, withKeys, type Progression } from '../src/theory/music'
import { mod12, pitchClass } from '../src/theory/notes'
import { smoothBlocks, transposeProgression } from '../src/theory/voices'

const blocks = (symbols: string) => symbols.split(' ').map((s) => newBlock(parseChord(s)!, { octave: 4 }))
/** Demi-tons parcourus : chaque note va vers la plus proche de l'accord suivant. */
const travel = (list: ReturnType<typeof blocks>) => list.slice(1).reduce((sum, b, i) => sum + voiceChord(b, b).reduce((s, midi) => s + Math.min(...voiceChord(list[i], list[i]).map((before) => Math.abs(before - midi))), 0), 0)

describe('voix', () => {
  it('lisse : même accords, moins de mouvement', () => {
    const before = blocks('Cm7 Abmaj7 Ebmaj7 Bb7 Fm9')
    const after = smoothBlocks(before)
    expect(after.map((b) => b.root + b.type)).toEqual(before.map((b) => b.root + b.type))
    expect(after[0]).toEqual(before[0])
    expect(travel(after)).toBeLessThan(travel(before) / 2)
  })
  it('transpose tout du même intervalle, au plus court', () => {
    const p = { key: { root: 'C', scale: 'minor' }, chords: smoothBlocks(blocks('Cm7 Abmaj7 Fm9 G7')), melody: [{ midi: 72, start: 0, beats: 1, velocity: 90 }], bass: [{ midi: 36, start: 0, beats: 1, velocity: 90 }] } as unknown as Progression
    for (const root of ['Db', 'F', 'F#', 'G', 'B', 'A']) {
      const next = transposeProgression(p, root)
      const shift = next.melody[0].midi - 72
      expect(Math.abs(shift)).toBeLessThanOrEqual(6)
      expect(mod12(shift)).toBe(mod12(pitchClass(root)))
      expect(next.bass[0].midi - 36).toBe(shift)
      next.chords.forEach((b, i) => expect(voiceChord(b, b)).toEqual(voiceChord(p.chords[i], p.chords[i]).map((midi) => midi + shift)))
    }
  })
})

describe('note par note', () => {
  const cm7 = newBlock(parseChord('Cm7')!, { octave: 4 })
  it('le nom suit les notes', () => {
    expect(blockKeys(cm7)).toEqual([60, 63, 67, 70])
    expect(blockName(withKeys(cm7, [60, 63, 67]))).toBe('Cm')
    expect(blockName(withKeys(cm7, [60, 64, 67, 70]))).toBe('C7')
    expect(blockName(withKeys(cm7, [60, 63, 67, 70, 74]))).toBe('Cm9')
    // Aucun accord connu : l'ancien nom reste, marqué, et les notes sont bien celles choisies.
    const odd = withKeys(cm7, [60, 61, 62, 63])
    expect([blockName(odd), blockKeys(odd)]).toEqual(['Cm7*', [60, 61, 62, 63]])
  })
  it('garde les notes exactes, jamais zéro note, et revient à la forme connue', () => {
    const wide = withKeys(cm7, [36, 63, 67, 70, 84])
    expect(blockKeys(wide)).toEqual([36, 63, 67, 70, 84])
    expect(withKeys(cm7, [])).toBe(cm7)
    expect(withKeys(wide, [70, 60, 63, 67, 67]).keys).toBeUndefined()
    expect(blockKeys(withKeys(wide, [60, 63, 67, 70]))).toEqual([60, 63, 67, 70])
  })
  it('suit la tonalité, n’est pas déplacé par « Lisser », et survit à l’enregistrement', () => {
    const wide = withKeys(cm7, [36, 63, 67, 70, 84])
    const p = { key: { root: 'C', scale: 'minor' }, chords: [cm7, wide], melody: [], bass: [] } as unknown as Progression
    expect(blockKeys(transposeProgression(p, 'D').chords[1])).toEqual([38, 65, 69, 72, 86])
    expect(blockKeys(smoothBlocks([cm7, wide])[1])).toEqual(blockKeys(wide))
    const saved = JSON.parse(JSON.stringify({ name: 'A', progressions: [{ chords: [wide, { ...cm7, keys: [61, 'x', 999, 60, 60] }, { ...cm7, keys: [] }] }] }))
    const read = parseProject(saved)!.progressions[0].chords
    expect(read.map(blockKeys)).toEqual([[36, 63, 67, 70, 84], [60, 61], [60, 63, 67, 70]])
  })
})

describe('fichiers abîmés', () => {
  it('refuse ce qui n’est pas un projet', () => {
    for (const bad of [null, 3, 'x', [], {}, { name: 'a' }, { name: 3, progressions: [] }]) expect(parseProject(bad)).toBeNull()
  })
  it('répare un projet sans perdre ce qui est bon', () => {
    const p = parseProject({ id: '../../x', name: 'A', progressions: [{ bpm: 1e9, meter: [4, 3], key: { root: 'H' }, chords: [{ root: 'C', type: 'm7', octave: 99, beats: 4 }, { root: 'C', type: 'nul' }, null], melody: [{ midi: 60, start: 0, beats: 1 }, { midi: 60, start: NaN, beats: 1 }, { midi: 60, start: 0, beats: 0 }] }] })!
    expect(p.id).toMatch(/^[\w-]+$/)
    expect(p.progressions[0]).toMatchObject({ bpm: 300, meter: [4, 4], key: { root: 'C', scale: 'minor' } })
    expect(p.progressions[0].chords).toHaveLength(1)
    expect(p.progressions[0].chords[0].octave).toBe(8)
    expect(p.progressions[0].melody).toHaveLength(1)
    expect(parseProject({ name: 'Vide', progressions: [] })!.progressions).toHaveLength(1)
  })
  it('des réglages faux redonnent ceux de départ, sans les modifier', () => {
    const copy = structuredClone(DEFAULT_SETTINGS)
    for (const bad of [null, [], 'x', { tools: 3, sound: { volume: 'fort' }, custom: { background: 'url(x)' }, keymap: { KeyQ: 'a' }, tools2: {} }]) expect(parseSettings(bad)).toEqual(DEFAULT_SETTINGS)
    parseSettings({ tools: { chord: { root: 'Z' } } }).tools.mood.root = 'D'
    expect(DEFAULT_SETTINGS).toEqual(copy)
    expect(parseSettings({ zoom: 1.25, keymap: { KeyA: 3 } })).toMatchObject({ zoom: 1.25, keymap: { KeyA: 3 } })
    expect(parseProfile({ chords: [{ root: 'C', type: 'm7' }, 3], lessons: { a: 'x', b: 2 }, history: 3 })).toMatchObject({ chords: [{ root: 'C', type: 'm7' }], lessons: { b: 2 }, history: [] })
  })
  it('réglages et profil de la version 1.0.0 : la page retirée ouvre le Studio, « Maintien » disparaît, rien d’autre ne se perd', () => {
    const old = { page: 'melody', palette: 'analog', octave: 4, quickKeys: true, exportMode: 'many', recent: ['a'], sound: { instrument: 'electric', volume: 0.4, velocity: 90, attack: null, release: 2, reverb: 0.9, sustain: true }, tools: { mood: { mood: 'jazz', meter: [3, 4] }, melody: { bars: 4 } } }
    const now = parseSettings(old)
    expect(now).toMatchObject({ page: 'studio', octave: 4, sound: { instrument: 'electric', volume: 0.4 } })
    expect(now.sound).not.toHaveProperty('sustain')
    expect(now.tools.mood).toMatchObject({ mood: 'jazz', count: 4, notes: 4 })
    expect(parseSettings({ tools: { mood: { count: 1e9, notes: 0 } } }).tools.mood).toMatchObject({ count: 16, notes: 3 })
    expect(parseSettings({ sound: { instrument: 'toString' } }).sound.instrument).toBe('piano')
    const history = [{ title: 'Accord C', page: 'chords', tools: {}, at: 1 }]
    expect(parseProfile({ name: 'Moi', history })).toMatchObject({ name: 'Moi', history })
  })
})

describe('raccourcis', () => {
  const press = (key: string, more = {}) => comboOf({ key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...more })
  it('écrit la combinaison', () => {
    expect(press('Control', { ctrlKey: true })).toBeNull()
    expect(press('z', { ctrlKey: true })).toBe('Ctrl+Z')
    expect(press('Z', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+Maj+Z')
    expect(press(' ')).toBe('Espace')
    expect(press('?', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+?')
  })
  it('aucun doublon, et une lettre seule reste au clavier musical', () => {
    const all = Object.values(SHORTCUTS).map((s) => s.keys)
    expect(new Set(all).size).toBe(all.length)
    expect(all.every(isUsableCombo)).toBe(true)
    expect(['A', 'Maj+A', '3'].some(isUsableCombo)).toBe(false)
  })
})

describe('exercices', () => {
  it('dans l’ordre : une erreur recommence, sauf si elle ouvre la suite', () => {
    expect(answer([5, 9], true, [5], 9)).toEqual({ found: [5, 9], ok: true })
    expect(answer([5, 9], true, [5], 5)).toEqual({ found: [5], ok: false })
    expect(answer([5, 9], true, [5], 1)).toEqual({ found: [], ok: false })
  })
  it('sans ordre : une erreur ne fait rien perdre, un doublon ne compte pas deux fois', () => {
    expect(answer([0, 4, 7], false, [0], 1)).toEqual({ found: [0], ok: false })
    expect(answer([0, 4, 7], false, [0], 0)).toEqual({ found: [0], ok: true })
  })
  it('tous les exercices joués peuvent être réussis', () => {
    for (const lesson of LESSONS) for (const e of lesson.exercises) if (e.kind === 'play') {
      const expected = e.notes.map(pitchClass)
      const found = expected.reduce<number[]>((f, pc) => answer(expected, !!e.ordered, f, pc).found, [])
      expect(found, `${lesson.id} : ${e.question}`).toHaveLength(e.ordered ? expected.length : new Set(expected).size)
      if (!e.ordered) expect(new Set(expected).size, e.question).toBe(expected.length)
    }
  })
})

it('toutes les palettes se lisent', () => {
  for (const { name, colors } of Object.values(PALETTES)) {
    expect(contrast(colors.text, colors.background), name).toBeGreaterThan(7)
    for (const color of [colors.rest, colors.tension]) expect(contrast(color, colors.background), name).toBeGreaterThan(3)
  }
})

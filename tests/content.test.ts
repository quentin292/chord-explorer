import { describe, expect, test } from 'vitest'
import { ARTICLES, getArticle, SOURCES, type Example } from '../src/content/library'
import { LESSONS } from '../src/content/lessons'
import { moveNote, PROGRESSIONS, progressionChords } from '../src/content/progressions'
import { DAILY_TIPS, tipOfTheDay, tipsFor } from '../src/content/tips'
import { search, similarity, understand } from '../src/search/search'
import { CHORD_TYPES, chordName, chordNotes, parseChord } from '../src/theory/chords'
import { roman } from '../src/theory/harmony'
import { newBlock, newProgression, newProject } from '../src/theory/music'
import { mod12, pitchClass, ROOTS } from '../src/theory/notes'
import { getScale } from '../src/theory/scales'
import { exampleMarks } from '../src/ui/chord'
import { exampleNotes } from '../src/ui/music'

const checkExample = (example: Example) => {
  if (example.kind === 'chords') for (const symbol of example.chords) expect([symbol, parseChord(symbol) !== null]).toEqual([symbol, true])
  if (example.kind === 'notes') for (const midi of example.notes) expect(midi >= 24 && midi <= 96).toBe(true)
  if (example.kind === 'scale') expect(getScale(example.key.scale)).toBeDefined()
}

describe('contenu', () => {
  test('bibliothèque : identifiants, liens, sources et exemples valides', () => {
    expect(new Set(ARTICLES.map((a) => a.id)).size).toBe(ARTICLES.length)
    for (const article of ARTICLES) {
      expect(article.sources.length).toBeGreaterThan(0)
      for (const source of article.sources) expect(SOURCES[source].url).toMatch(/^https:/)
      for (const id of article.related) expect([article.id, id, !!getArticle(id)]).toEqual([article.id, id, true])
      article.examples.forEach(checkExample)
    }
  })
  test('cours : les 22 leçons du programme, avec exercices jouables', () => {
    expect([1, 2, 3].map((level) => LESSONS.filter((l) => l.level === level).length)).toEqual([7, 8, 7])
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(22)
    for (const lesson of LESSONS) {
      expect(getArticle(lesson.article)).toBeDefined()
      expect(lesson.exercises.length).toBeGreaterThanOrEqual(2)
      for (const { example } of lesson.steps) if (example) checkExample(example)
      for (const exercise of lesson.exercises) {
        if (exercise.kind === 'choice') { expect(exercise.options[exercise.answer]).toBeDefined(); expect(new Set(exercise.options).size).toBe(exercise.options.length) }
        else for (const note of exercise.notes) expect(note).toMatch(/^[A-G][#b]?$/)
      }
    }
  })
  test.each([
    ['Joue Cmaj7.', 'Cmaj7'], ['Joue Am7.', 'Am7'], ['Joue Dm9.', 'Dm9'], ['Joue D mineur.', 'Dm'], ['Joue A majeur.', 'A'], ['Joue F majeur.', 'F'], ['Joue Cadd9.', 'Cadd9'], ['Joue C mineur.', 'Cm'],
    ['Joue le iv emprunté de G majeur.', 'Cm'], ['Joue la dominante secondaire de G majeur.', 'D7'], ['Joue le degré V de C majeur.', 'G'],
  ])('réponse exacte : %s', (question, symbol) => {
    const exercise = LESSONS.flatMap((l) => l.exercises).find((e) => e.question === question)!
    expect(exercise.kind === 'play' && exercise.notes).toEqual(chordNotes(parseChord(symbol)!))
  })
  test('conseils : textes complets et articles existants, pour tous les accords', () => {
    for (const tip of DAILY_TIPS) expect(getArticle(tip.article)).toBeDefined()
    expect(tipOfTheDay(new Date(2026, 0, 1))).not.toBe(tipOfTheDay(new Date(2026, 0, 2)))
    for (const { id } of CHORD_TYPES) for (const root of ['C', 'F#', 'Eb']) for (const tip of tipsFor({ root, type: id }, { root: 'C', scale: 'minor' })) {
      expect(getArticle(tip.article)).toBeDefined()
      expect(tip.text).not.toMatch(/undefined|null| {2}/)
    }
    expect(tipsFor(parseChord('Am7')!)[0].text).toContain('Am9')
    expect(tipsFor(parseChord('G7')!, { root: 'C', scale: 'minor' }).map((t) => t.text).join()).toContain('B sort de C mineur')
  })
})

describe('progressions connues', () => {
  test('les chiffres annoncés correspondent aux accords', () => {
    const numerals = (id: string) => { const p = PROGRESSIONS.find((x) => x.id === id)!; return progressionChords(p).map((c) => roman(c, p.key)).join(' ') }
    expect(numerals('pop')).toBe('I V vi IV')
    expect(numerals('minor-epic')).toBe('i VI III VII')
    expect(numerals('andalusian')).toBe('i VII VI V')
    expect(numerals('heroic')).toBe('bVI bVII I I')
    expect(numerals('canon')).toBe('I V vi iii IV I IV V')
    expect(numerals('mixolydian')).toBe('I VII IV I')
  })
  test('transposition : mêmes distances dans toutes les tonalités', () => {
    expect([moveNote('A', 'C', 'Eb'), moveNote('Bb', 'C', 'E'), moveNote('Ab', 'C', 'Gb')]).toEqual(['C', 'D', 'D'])
    for (const p of PROGRESSIONS) for (const root of ROOTS) progressionChords(p, root).forEach((chord, i) => {
      const original = progressionChords(p)[i]
      expect(chord.root).toMatch(/^[A-G][#b]?$/)
      expect(chord.type).toBe(original.type)
      expect(mod12(pitchClass(chord.root) - pitchClass(root))).toBe(mod12(pitchClass(original.root) - pitchClass(p.key.root)))
    })
  })
})

describe('recherche', () => {
  const titles = (text: string, n = 6) => search(text).slice(0, n).map((r) => r.title)
  test('« Accords mélancoliques en C minor »', () => {
    const results = search('Accords mélancoliques en C minor').slice(0, 8)
    expect(results.every((r) => r.kind === 'chord')).toBe(true)
    expect(results.map((r) => r.title)).toEqual(expect.arrayContaining(['Cm', 'Cm(add9)', 'Cm7']))
  })
  test('« Accords qui contiennent une neuvième »', () => {
    const results = search('Accords qui contiennent une neuvième').slice(0, 8)
    for (const r of results) { expect(r.kind).toBe('chord'); expect(r.target.page === 'chords' && CHORD_TYPES.find((t) => t.id === (r.target as { chord: { type: string } }).chord.type)!.formula.some((f) => f.includes('9'))).toBe(true) }
    expect(results.length).toBe(8)
  })
  test('« Gamme utilisée pour créer une ambiance dark »', () => {
    const results = search('Gamme utilisée pour créer une ambiance dark').slice(0, 6)
    expect(results.every((r) => r.kind === 'scale')).toBe(true)
    expect(results.map((r) => r.title).join()).toContain('phrygien')
  })
  test('« Progression avec Cm7 et Abmaj7 »', () => {
    const results = search('Progression avec Cm7 et Abmaj7')
    expect(results[0].kind).toBe('progression')
    expect(results.filter((r) => r.kind === 'progression').slice(0, 2).map((r) => r.title)).toEqual(expect.arrayContaining(['Cm7  Abmaj7  Ebmaj7  Bb7']))
  })
  test('« Comment fonctionne un accord diminué ? »', () => expect(titles('Comment fonctionne un accord diminué ?', 1)).toEqual(['Comment fonctionne un accord diminué']))
  test('symboles, minuscules, notes françaises', () => {
    expect(titles('Cm7', 1)).toEqual(['Cm7'])
    expect(titles('abmaj7', 1)).toEqual(['Abmaj7'])
    expect(titles('do mineur', 1)).toEqual(['Gamme de C mineur'])
    expect(titles('fa dièse mineur harmonique', 1)).toEqual(['Gamme de F# mineure harmonique'])
    expect(titles('fa#', 3).join()).toContain('F#')
    expect(search('ré')[0].title).toBe('Note D')
  })
  test('fautes de frappe', () => {
    expect(titles('acord diminuer').join()).toMatch(/dim/i)
    expect(titles('renversemant').join()).toContain('renversements')
    expect(titles('dominante secondère').join()).toContain('dominantes secondaires')
    expect(titles('gamme phrigien', 1)).toEqual(['Gamme de C phrygien'])
    expect(similarity('cadance', 'cadence')).toBeGreaterThan(0.6)
    expect(similarity('basse', 'gamme')).toBe(0)
  })
  test('cours, intervalles, filtre et texte sans résultat', () => {
    expect(search('cours sur les inversions')[0]).toMatchObject({ kind: 'lesson', title: 'Les renversements' })
    expect(titles('quinte juste').join()).toContain('Quinte juste')
    expect(search('triton').length).toBeGreaterThan(0)
    expect(search('cadence', [], 'lesson').every((r) => r.kind === 'lesson')).toBe(true)
    expect(search('xyzzyqwv')).toEqual([])
    expect(search('   ')).toEqual([])
  })
  test('projets de l’utilisateur', () => {
    const project = newProject('Nuit d’hiver', [newProgression({ name: 'Refrain', chords: ['Cm7', 'Fm9'].map((s) => newBlock(parseChord(s)!)) })])
    expect(search('nuit hiver', [project])[0]).toMatchObject({ kind: 'project', title: 'Refrain' })
    expect(search('Cm7 Fm9', [project]).some((r) => r.kind === 'project')).toBe(true)
  })
  test('la phrase est bien comprise', () => {
    expect(understand('Accords mélancoliques en C minor')).toMatchObject({ key: { root: 'C', scale: 'minor' }, moods: ['melancholic'], hint: 'chord', chords: [] })
    expect(understand('accords avec une tierce mineure').interval).toEqual({ degree: 3, token: 'b3' })
    expect(understand('si bémol majeur').key).toEqual({ root: 'Bb', scale: 'major' })
    expect(understand('do ré mi').chords.map(chordName)).toEqual([])
  })
  test('rapide', () => {
    search('Accords mélancoliques en C minor')
    const start = performance.now()
    for (let i = 0; i < 20; i++) search('Accords mélancoliques avec une neuvième en C minor')
    expect((performance.now() - start) / 20).toBeLessThan(40)
  })
})

test('sur le clavier, chaque exemple écrit les mêmes noms que l’accord ou la gamme', () => {
  const all = [...LESSONS.flatMap((lesson) => lesson.steps.map((step) => step.example)), ...ARTICLES.flatMap((article) => article.examples ?? [])].filter((e): e is Example => !!e)
  expect(all.length).toBeGreaterThan(50)
  for (const example of all) {
    const notes = exampleNotes(example)
    const starts = [...new Set(notes.map((note) => note.start))]
    const steps = example.kind === 'chords' ? starts : [null]
    steps.forEach((start, i) => {
      const keys = notes.filter((note) => start === null || note.start === start).map((note) => note.midi)
      for (const [midi, name] of exampleMarks(example, keys, i)) expect([example.caption, midi, name && pitchClass(name)]).toEqual([example.caption, midi, mod12(midi)])
    })
  }
  const c7: Example = { kind: 'chords', chords: ['F', 'C7'], caption: '' }
  expect([...exampleMarks(c7, [60, 64, 67, 70], 1).values()]).toEqual(['C', 'E', 'G', 'Bb'])
  expect([...exampleMarks({ kind: 'notes', notes: [], caption: 'Triton : C et F#' }, [60, 66]).values()]).toEqual(['C', 'F#'])
  expect([...exampleMarks({ kind: 'notes', notes: [], caption: 'Cm7 serré' }, [60, 63]).values()]).toEqual(['C', 'Eb'])
})

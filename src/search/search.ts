import { ARTICLES } from '../content/library'
import { LESSONS, LEVELS } from '../content/lessons'
import { PROGRESSIONS, progressionChords } from '../content/progressions'
import { CHORD_TYPES, chordName, chordNotes, chordType, isMinorish, parseChord, voiceChord, type Chord, type MoodId } from '../theory/chords'
import { MOODS } from '../theory/generate'
import { suggest } from '../theory/harmony'
import type { Project } from '../theory/music'
import { interval, intervalName, pitchClass, ROOTS, transpose } from '../theory/notes'
import { degreeChord, fitsScale, getScale, harmonicScale, keyName, SCALES, scaleNotes, type Key } from '../theory/scales'

// Recherche locale, sans service externe. On comprend d'abord la phrase (accords, tonalité, ambiance,
// intervalle, sorte de résultat voulue), puis on complète par une recherche de mots tolérante aux fautes.

export type Kind = 'chord' | 'scale' | 'progression' | 'mood' | 'article' | 'lesson' | 'interval' | 'note' | 'project'
export const KINDS: Record<Kind, string> = { chord: 'Accords', scale: 'Gammes', progression: 'Progressions', mood: 'Ambiances', article: 'Bibliothèque', lesson: 'Cours', interval: 'Intervalles', note: 'Notes', project: 'Projets' }
export type Target =
  | { page: 'chords'; chord: Chord }
  | { page: 'scales'; key: Key }
  | { page: 'studio'; draft: { name: string; key: Key; chords: Chord[] } }
  | { page: 'moods'; mood: MoodId }
  | { page: 'library'; article: string }
  | { page: 'lessons'; lesson: string }
  | { page: 'keyboard'; show: number[] }
  | { page: 'studio'; project: string; progression: string }
export type Result = { id: string; kind: Kind; title: string; detail: string; score: number; target: Target; sound?: number[] }

export const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replaceAll('♯', '#').replaceAll('♭', 'b')
const words = (text: string) => normalize(text).split(/[^a-z0-9#]+/).filter(Boolean)

const STOP = new Set('le la les l un une des de du d qui que quoi dans en et ou a au aux pour avec sans est ce c cette ces se s son sa ses sur par plus comment pourquoi quand quel quelle quels quelles fonctionne marche utilise utilisee utiliser cree creer faire fait contient contiennent contenant ayant avoir je tu il elle on j ai mes mon ma the of in with to for how do does ambiance ambiances type'.split(' '))

/** Nombre de fautes entre deux mots (lettre ajoutée, oubliée, changée ou inversée), limité à `max`. */
export function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = [], previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > max) return max + 1
    ;[before, previous] = [previous, row]
  }
  return previous[b.length]
}
const stem = (word: string) => (word.length > 3 ? word.replace(/(es|s|x)$/, '') : word)

/** De 0 (rien à voir) à 1 (identique). */
export function similarity(query: string, word: string): number {
  if (query === word) return 1
  const [q, w] = [stem(query), stem(word)]
  if (q === w) return 0.95
  if (q.length >= 3 && w.startsWith(q)) return 0.8
  const allowed = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0
  if (!allowed) return 0
  const count = typos(q, w, allowed)
  return count <= allowed ? 0.75 - 0.1 * count : 0
}
const best = (query: string, list: string[]) => list.reduce((top, word) => Math.max(top, similarity(query, word)), 0)

// ---- Vocabulaire
const HINTS: [Kind, string[]][] = [
  ['chord', ['accord', 'accords', 'chord', 'chords']], ['scale', ['gamme', 'gammes', 'scale', 'mode', 'modes']],
  ['progression', ['progression', 'progressions', 'suite', 'grille', 'enchainement', 'boucle']], ['lesson', ['cours', 'lecon', 'lecons', 'tutoriel', 'tuto', 'apprendre', 'exercice']],
  ['article', ['notion', 'definition', 'theorie', 'bibliotheque', 'explication']], ['interval', ['intervalle', 'intervalles']], ['note', ['note', 'notes']], ['project', ['projet', 'projets']],
]
const MOOD_WORDS: Record<MoodId, string> = {
  melancholic: 'melancolique melancolie melancholic', sad: 'triste tristesse sad', dreamy: 'reveur reve onirique dreamy', dark: 'dark sombre menacant noir', nostalgic: 'nostalgique nostalgie nostalgic',
  chill: 'chill detendu calme relax lofi', ambient: 'ambient atmospherique planant', romantic: 'romantique romantic amour', euphoric: 'euphorique joyeux euphoric heureux', cinematic: 'cinematique cinematic cinema film epique',
  jazz: 'jazz jazzy', experimental: 'experimental bizarre etrange',
}
const DEGREES: Record<string, number> = { seconde: 2, tierce: 3, quarte: 4, quinte: 5, sixte: 6, septieme: 7, neuvieme: 9, onzieme: 11, treizieme: 13, '9e': 9, '7e': 7, '11e': 11, '13e': 13 }
const LATIN: Record<string, string> = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' }
const FRENCH = Object.fromEntries(Object.entries(LATIN).map(([latin, letter]) => [letter, { re: 'ré' }[latin] ?? latin]))
const INTERVALS = ['b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7', '8', 'b9', '9', '11', '#11', 'b13', '13']
const tokenName = (token: string) => (token === '8' ? 'Octave' : intervalName(token))

type Query = { text: string; words: string[]; chords: Chord[]; key: Key | null; moods: MoodId[]; interval: { degree: number; token: string | null } | null; hint: Kind | null }

const SCALE_WORDS: [string, string][] = [...SCALES.map((s): [string, string] => [normalize(s.name), s.id]), ['majeur', 'major'], ['major', 'major'], ['mineur harmonique', 'harmonicMinor'], ['mineur melodique', 'melodicMinor'], ['mineur', 'minor'], ['minor', 'minor'], ['mineure', 'minor'], ['pentatonique mineur', 'pentatonicMinor'], ['pentatonique majeur', 'pentatonicMajor'], ['pentatonique', 'pentatonicMinor'], ['dorian', 'dorian'], ['lydian', 'lydian'], ['phrygian', 'phrygian']]
SCALE_WORDS.sort((a, b) => b[0].length - a[0].length)
const KEY_PATTERN = new RegExp(`(?:^|[^a-z#])(do|re|mi|fa|sol|la|si|[a-g])\\s?(#|b(?![a-z])|diese|bemol)?\\s+(${SCALE_WORDS.map(([name]) => name.replace(/[()]/g, '\\$&')).join('|')})(?![a-z])`)

export function understand(text: string): Query {
  const plain = normalize(text)
  const found = KEY_PATTERN.exec(plain)
  const key = found && { root: (LATIN[found[1]] ?? found[1].toUpperCase()) + ({ diese: '#', bemol: 'b', undefined: '' }[String(found[2])] ?? found[2]), scale: SCALE_WORDS.find(([name]) => name === found[3])![1] }

  // Les symboles d'accords se lisent dans le texte d'origine : la casse compte (m et M).
  const chords: Chord[] = []
  const rest = text.normalize('NFC')
  const used = new Set<string>()
  if (!key) for (const raw of rest.split(/[\s,;:?!]+/)) {
    const lower = raw.toLowerCase()
    if (!raw || lower === 'do' || /^b\d/.test(raw) || (/^[a-g]$/.test(raw) && rest.trim().length > 1) || (raw === 'A' && rest.trim().length > 2)) continue
    const chord = parseChord(raw) ?? (/^[a-g]/.test(raw) ? parseChord(raw[0].toUpperCase() + raw.slice(1)) : null)
    if (chord) { chords.push(chord); words(raw).forEach((word) => used.add(word)) }
  }

  const list = words(plain).filter((word) => !used.has(word))
  const hint = list.map((word) => HINTS.find(([, names]) => names.some((name) => name === word || (word.length > 4 && typos(word, name, 1) <= 1)))?.[0]).find(Boolean) ?? null
  const moods = (Object.keys(MOOD_WORDS) as MoodId[]).filter((mood) => list.some((word) => word.length > 3 && MOOD_WORDS[mood].split(' ').some((name) => similarity(word, name) >= 0.6)))
  let wanted: Query['interval'] = null
  for (const [i, word] of list.entries()) {
    const name = Object.keys(DEGREES).find((d) => d === word || (word.length > 4 && typos(stem(word), d, 1) <= 1))
    if (!name) continue
    const next = list[i + 1] ?? ''
    const token = INTERVALS.find((t) => { const [, quality] = normalize(tokenName(t)).split(' '); return interval(t).degree === DEGREES[name] && quality && similarity(next, quality) >= 0.6 }) ?? null
    wanted = { degree: DEGREES[name], token }
  }
  const altered = /(?:^|\s)([#b](?:5|9|11|13))(?=\s|$)/.exec(plain)
  if (altered && !chords.length) wanted = { degree: interval(altered[1]).degree, token: altered[1] }

  const keyWords = new Set(found ? words(found[0]) : [])
  return { text, words: list.filter((word) => !STOP.has(word) && !keyWords.has(word) && !HINTS.some(([, names]) => names.includes(word))), chords, key, moods, interval: wanted, hint }
}

const voiced = (chord: Chord) => voiceChord(chord, { octave: 4, inversion: 0, voicing: 'close' })
function chordResult(chord: Chord, score: number, detail = chordType(chord.type).name): Result {
  return { id: `chord-${chord.root}-${chord.type}`, kind: 'chord', title: chordName(chord), detail: `${detail} : ${chordNotes(chord).join(' ')}`, score, target: { page: 'chords', chord }, sound: voiced(chord) }
}
function scaleResult(key: Key, score: number): Result {
  return { id: `scale-${key.root}-${key.scale}`, kind: 'scale', title: `Gamme de ${keyName(key)}`, detail: `${scaleNotes(key).join(' ')}. ${getScale(key.scale).character}`, score, target: { page: 'scales', key }, sound: getScale(key.scale).formula.map((token) => 60 + pitchClass(key.root) + interval(token).semitones) }
}

function chordResults({ chords, key, moods, interval: wanted, hint, words: list }: Query): Result[] {
  const results = chords.map((chord, i) => chordResult(chord, (hint === 'progression' ? 70 : 100) - i))
  const root = key?.root ?? 'C'
  if (moods.length || wanted) {
    const base = hint && hint !== 'chord' ? 30 : 78
    const roots = key ? (harmonicScale(key.scale) ? scaleNotes({ root: key.root, scale: harmonicScale(key.scale)! }) : scaleNotes(key)) : [root]
    const matches = (type: (typeof CHORD_TYPES)[number]) =>
      (!moods.length || moods.some((mood) => type.moods.includes(mood))) &&
      (!wanted || type.formula.some((token) => (wanted.token ? token === wanted.token : interval(token).degree === wanted.degree)))
    for (const type of CHORD_TYPES) if (matches(type)) roots.forEach((note, degree) => {
      const chord = { root: note, type: type.id }
      if (key && !fitsScale(chord, key)) return
      // Les degrés I, VI, IV et III d'abord ; les accords simples avant les accords rares.
      results.push(chordResult(chord, base - type.difficulty * 3 - (key ? [0, 5, 2, 1.5, 3, 1, 4][degree] ?? 5 : 0) - (moods.length ? type.moods.indexOf(moods[0]) : 0)))
    })
  } else if (key && hint === 'chord') {
    for (let degree = 0; degree < 7; degree++) for (const size of [3, 4] as const) {
      const chord = degreeChord(key, degree, size)
      if (chord) results.push(chordResult(chord, 80 - degree - (size === 4 ? 7 : 0)))
    }
  }
  if (!chords.length && !moods.length && list.length) for (const type of CHORD_TYPES) {
    const names = [...words(type.name), normalize(type.id), normalize(type.symbol)]
    const score = list.reduce((sum, word) => sum + best(word, names), 0) / list.length
    if (score > 0.6) results.push(chordResult({ root, type: type.id }, 58 * score - type.difficulty))
  }
  return results
}

function scaleResults({ key, moods, hint, words: list }: Query): Result[] {
  const results: Result[] = key ? [scaleResult(key, hint === 'chord' ? 40 : 96)] : []
  const root = key?.root ?? 'C'
  for (const scale of SCALES) {
    if (moods.some((mood) => scale.moods.includes(mood))) results.push(scaleResult({ root, scale: scale.id }, (hint === 'scale' ? 84 : 44) - scale.moods.indexOf(moods[0])))
    else if (list.length) {
      const score = list.reduce((sum, word) => sum + best(word, words(scale.name)), 0) / list.length
      if (score > 0.6) results.push(scaleResult({ root, scale: scale.id }, 66 * score))
    }
  }
  return results
}

const sameQuality = (a: string, b: string) => a === b || (isMinorish(a) === isMinorish(b) && chordType(a).formula[2] === chordType(b).formula[2] && chordType(a).formula.includes('b7') === chordType(b).formula.includes('b7'))

function progressionResults({ chords, moods, hint, words: list }: Query): Result[] {
  const results: Result[] = []
  const add = (id: string, name: string, key: Key, content: Chord[], score: number, detail: string) =>
    results.push({ id: `progression-${id}-${key.root}`, kind: 'progression', title: content.map(chordName).join('  '), detail: `${name}. ${detail}`, score, target: { page: 'studio', draft: { name, key, chords: content } } })
  if (chords.length >= 2 || (chords.length && hint === 'progression')) {
    const scored: [number, () => void][] = []
    for (const known of PROGRESSIONS) for (const root of ROOTS) {
      const content = progressionChords(known, root)
      const hits = chords.map((chord) => Math.max(0, ...content.map((c) => (c.root !== chord.root ? 0 : c.type === chord.type ? 1 : sameQuality(c.type, chord.type) ? 0.6 : 0))))
      if (hits.every(Boolean)) scored.push([hits.reduce((a, b) => a + b, 0) / hits.length, () => add(known.id, known.name, { root, scale: known.key.scale }, content, 78 + 14 * (hits.reduce((a, b) => a + b, 0) / hits.length), known.note)])
    }
    scored.sort((a, b) => b[0] - a[0]).slice(0, 8).forEach(([, push]) => push())
    // On complète aussi la suite demandée avec deux accords qui s'enchaînent bien.
    const key: Key = { root: chords[0].root, scale: isMinorish(chords[0].type) ? 'minor' : 'major' }
    const content = [...chords]
    while (content.length < Math.max(4, chords.length + 1)) content.push(suggest(content.at(-1), key, true).find((s) => !content.some((c) => c.root === s.root && c.type === s.type))!)
    add('new', `Nouvelle progression en ${keyName(key)}`, key, content.map(({ root, type }) => ({ root, type })), 88, 'Construite à partir de tes accords.')
  }
  for (const known of PROGRESSIONS) {
    const byMood = moods.length ? Math.max(0, ...moods.filter((mood) => known.moods.includes(mood)).map((mood) => 1 - known.moods.indexOf(mood) * 0.05)) : 0
    const byName = list.length ? list.reduce((sum, word) => sum + best(word, words(known.name)), 0) / list.length : 0
    const score = Math.max(byMood * (hint === 'progression' ? 84 : 40), byName > 0.6 ? 64 * byName : 0)
    if (score && !results.some((r) => r.id === `progression-${known.id}-${known.key.root}`)) add(known.id, known.name, known.key, progressionChords(known), score, known.note)
  }
  return results
}

type Doc = { id: string; kind: Kind; title: string; detail: string; target: Target; strong: string[]; weak: string[]; body: Set<string>; sound?: number[] }
let docs: Doc[] | undefined
/** Construit une seule fois, à la première recherche. */
function textDocs(): Doc[] {
  return docs ??= [
    ...ARTICLES.map((a): Doc => ({ id: `article-${a.id}`, kind: 'article', title: a.title, detail: a.summary, target: { page: 'library', article: a.id }, strong: words(a.title), weak: words(`${a.keywords} ${a.summary}`), body: new Set(words(a.body.join(' ')).map(stem)) })),
    ...LESSONS.map((l): Doc => ({ id: `lesson-${l.id}`, kind: 'lesson', title: l.title, detail: `${LEVELS[l.level]}. ${l.goal}`, target: { page: 'lessons', lesson: l.id }, strong: words(l.title), weak: words(l.goal), body: new Set(words(l.steps.map((s) => s.text).join(' ')).map(stem)) })),
    ...MOODS.map((m): Doc => ({ id: `mood-${m.id}`, kind: 'mood', title: `Ambiance ${m.name.toLowerCase()}`, detail: m.principle, target: { page: 'moods', mood: m.id }, strong: words(`${m.name} ${MOOD_WORDS[m.id]}`), weak: [], body: new Set(words(m.principle).map(stem)) })),
    ...INTERVALS.map((token): Doc => {
      const { semitones } = interval(token)
      const name = tokenName(token)
      return { id: `interval-${token}`, kind: 'interval', title: name, detail: `${semitones} demi-ton${semitones > 1 ? 's' : ''}. De C à ${token === '8' ? 'C' : transpose('C', token)}.`, target: { page: 'library', article: 'intervals' }, strong: [...words(name), ...(token === 'b5' || token === '#11' ? ['triton'] : [])], weak: ['intervalle', token], body: new Set(), sound: [60, 60 + semitones] }
    }),
    ...ROOTS.map((root): Doc => {
      const french = FRENCH[root[0]] + (root[1] === '#' ? ' dièse' : root[1] === 'b' ? ' bémol' : '')
      const midi = 60 + pitchClass(root)
      return { id: `note-${root}`, kind: 'note', title: `Note ${root}`, detail: `En français : ${french}.`, target: { page: 'keyboard', show: [midi] }, strong: [normalize(root), normalize(FRENCH[root[0]]) + root.slice(1), ...words(french)], weak: [], body: new Set(), sound: [midi] }
    }),
  ]
}
function textResults({ words: list, hint, moods, text }: Query): Result[] {
  // « la », « si » ou « do » seuls sont des notes, pas des petits mots à ignorer.
  const alone = words(text)
  const wanted = list.length ? list : alone.length <= 2 ? alone : []
  if (!wanted.length) return []
  return textDocs().flatMap((doc) => {
    if (doc.kind === 'note' && alone.length > 2 && hint !== 'note') return []
    let sum = 0, matched = 0
    for (const word of wanted) {
      const score = Math.max(best(word, doc.strong), 0.6 * best(word, doc.weak), doc.body.has(stem(word)) ? 0.3 : 0)
      sum += score
      if (score) matched++
    }
    const score = sum / wanted.length
    if (score < 0.28 || matched * 2 < wanted.length) return []
    const boost = doc.kind === 'mood' && moods.length ? 1.15 : 1
    return [{ id: doc.id, kind: doc.kind, title: doc.title, detail: doc.detail, target: doc.target, sound: doc.sound, score: 74 * score * boost * (doc.strong.length <= wanted.length ? 1.1 : 1) }]
  })
}

const QUESTION = /^(comment|pourquoi|quand|qu|c'est quoi|a quoi|definition)/

export function search(text: string, projects: Project[] = [], kind: Kind | null = null, limit = 40): Result[] {
  if (!text.trim()) return []
  const query = understand(text)
  const results = [...chordResults(query), ...scaleResults(query), ...progressionResults(query), ...textResults(query)]
  for (const project of projects) for (const progression of project.progressions) {
    const names = words(`${project.name} ${progression.name} ${project.description}`)
    const list = words(text).filter((word) => !STOP.has(word))
    const score = list.length ? list.reduce((sum, word) => sum + best(word, names), 0) / list.length : 0
    const hasChords = query.chords.length > 0 && query.chords.every((chord) => progression.chords.some((c) => c.root === chord.root && c.type === chord.type))
    if (score > 0.6 || hasChords) results.push({ id: `project-${progression.id}`, kind: 'project', title: progression.name, detail: `Projet « ${project.name} »`, score: hasChords ? 90 : 82 * score, target: { page: 'studio', project: project.id, progression: progression.id } })
  }
  const question = QUESTION.test(normalize(text).trim())
  const unique = new Map<string, Result>()
  for (const result of results) {
    if (kind && result.kind !== kind) continue
    const factor = (query.hint === result.kind && !question ? 1.25 : 1) * (question && (result.kind === 'article' || result.kind === 'lesson') ? 1.7 : 1)
    const scored = { ...result, score: result.score * factor }
    if ((unique.get(result.id)?.score ?? 0) < scored.score) unique.set(result.id, scored)
  }
  return [...unique.values()].sort((a, b) => b.score - a.score).slice(0, limit)
}

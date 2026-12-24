import { chordPitchClasses, chordType, isDominant, isMinorish, type Chord } from './chords'
import { interval, letterIndex, mod12, pitchClass, SPELLINGS, transpose } from './notes'
import { degreeChord, getScale, harmonicScale, isMinorKey, scaleNotes, type Key } from './scales'

// Fonctions : T = repos (tonique), S = mouvement (sous-dominante), D = tension (dominante).
export type Fn = 'T' | 'S' | 'D'
export const FUNCTIONS: Record<Fn, string> = { T: 'Repos', S: 'Mouvement', D: 'Tension' }

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const parent = (key: Key): Key => ({ root: key.root, scale: harmonicScale(key.scale) ?? (isMinorKey(key) ? 'minor' : 'major') })
export const offset = (root: string, key: Key) => mod12(pitchClass(root) - pitchClass(key.root))

/** Chiffrage romain, par rapport aux degrés de la gamme : bII, iv, V7, viidim7. */
export function roman(chord: Chord, key: Key): string {
  const degree = (letterIndex(chord.root) - letterIndex(key.root) + 7) % 7
  const reference = interval(getScale(parent(key).scale).formula[degree]).semitones
  const shift = mod12(offset(chord.root, key) - reference + 6) - 6
  const { symbol, id } = chordType(chord.type)
  const minor = isMinorish(id)
  const suffix = minor && symbol.startsWith('m') ? symbol.slice(1) : symbol
  return (shift < 0 ? 'b' : '#').repeat(Math.abs(shift)) + (minor ? NUMERALS[degree].toLowerCase() : NUMERALS[degree]) + suffix
}

// Par distance à la tonique. II et IV préparent, V et VII tendent, I et III reposent (Open Music Theory, « Harmonic Functions »).
// VI repose en majeur (vi) ; en mineur (bVI) il partage deux notes avec iv et prépare le plus souvent la dominante.
const BY_OFFSET: Fn[] = ['T', 'S', 'S', 'T', 'T', 'S', 'D', 'D', 'S', 'T', 'D', 'D']

export function harmonicFunction(chord: Chord, key: Key): Fn {
  const distance = offset(chord.root, key)
  if (isDominant(chord.type)) return distance === 5 ? 'S' : 'D'
  if (chord.type.startsWith('dim')) return distance === 2 ? 'S' : 'D'
  return BY_OFFSET[distance]
}

/** Indice de dissonance d'un accord seul, de 0 à 1, calculé sur ses intervalles. */
export function dissonance(chord: Chord): number {
  const pcs = chordPitchClasses(chord)
  let sum = 0
  pcs.forEach((a, i) => pcs.slice(i + 1).forEach((b) => { sum += [0, 1, 0.35, 0, 0, 0, 0.8][Math.min(mod12(a - b), mod12(b - a))] }))
  // Trois tierces majeures empilées (accord augmenté) : aucun intervalle dur, mais aucun point d'appui non plus.
  if (pcs.some((pc) => pcs.includes(mod12(pc + 4)) && pcs.includes(mod12(pc + 8)))) sum += 0.9
  return Math.min(1, sum / 3.5)
}

export type Kind = 'diatonic' | 'borrowed' | 'secondary' | 'tritone' | 'passing' | 'mediant'
export type Candidate = Chord & { kind: Kind; reason: string; source: Key; target?: number }

/** Tous les accords jouables dans une tonalité : ceux de la gamme, puis les emprunts et les accords qui mènent quelque part. */
export function candidates(tonality: Key): Candidate[] {
  const key = parent(tonality)
  const minor = isMinorKey(key)
  const list: Candidate[] = []
  const add = (chord: Chord | null, kind: Kind, reason: string, source: Key, target?: number) => {
    if (chord && !list.some((c) => pitchClass(c.root) === pitchClass(chord.root) && c.type === chord.type)) list.push({ ...chord, kind, reason, source, target })
  }
  const borrow = (scale: string, degrees: number[], reason: string) => {
    const source = { root: key.root, scale }
    for (const degree of degrees) for (const size of [3, 4] as const) add(degreeChord(source, degree, size), 'borrowed', reason, source)
  }

  for (let degree = 0; degree < 7; degree++) for (const size of [3, 4] as const) add(degreeChord(key, degree, size), 'diatonic', 'Accord de la gamme.', key)
  if (minor) {
    const harmonic = { root: key.root, scale: 'harmonicMinor' }
    for (const size of [3, 4] as const) add(degreeChord(harmonic, 4, size), 'diatonic', 'Dominante du mineur harmonique : elle contient la sensible.', harmonic)
    add(degreeChord(harmonic, 6, 4), 'diatonic', 'Sensible du mineur harmonique : très tendu avant le I.', harmonic)
    borrow('dorian', [3], 'Emprunt au mode dorien : la sixte majeure éclaire le mineur.')
    borrow('phrygian', [1], 'Emprunt au mode phrygien : un demi-ton au-dessus du I.')
    add({ root: key.root, type: 'maj' }, 'borrowed', 'Tierce picarde : fin lumineuse en majeur.', { root: key.root, scale: 'major' })
  } else {
    borrow('minor', [3, 5, 6, 2, 1], `Emprunt à ${key.root} mineur, la tonalité de même tonique.`)
    borrow('phrygian', [1], 'Emprunt au mode phrygien : un demi-ton au-dessus du I.')
  }
  const targets = [1, 2, 3, 4, 5, 6].map((degree) => degreeChord(key, degree, 3)).filter((c): c is Chord => c?.type === 'maj' || c?.type === 'm')
  for (const target of targets) {
    const root = transpose(target.root, '5')
    add({ root, type: '7' }, 'secondary', `Dominante secondaire : elle mène vers ${target.root}${target.type === 'm' ? 'm' : ''}.`, { root, scale: target.type === 'm' ? 'phrygianDominant' : 'mixolydian' }, pitchClass(target.root))
  }
  const sub = transpose(key.root, 'b2')
  add({ root: sub, type: '7' }, 'tritone', `Substitut tritonique de ${transpose(key.root, '5')}7 : la basse descend d’un demi-ton vers ${key.root}.`, { root: sub, scale: 'lydianDominant' }, pitchClass(key.root))
  for (const target of targets) {
    const root = transpose(target.root, '7')
    add({ root, type: 'dim7' }, 'passing', `Diminué de passage : il monte d’un demi-ton vers ${target.root}${target.type === 'm' ? 'm' : ''}.`, { root, scale: 'diminishedWholeHalf' }, pitchClass(target.root))
  }
  for (const token of ['3', 'b6']) {
    const root = transpose(key.root, token)
    add({ root, type: minor ? 'm' : 'maj' }, 'mediant', 'Médiante chromatique : même couleur que le I, à distance de tierce.', { root, scale: minor ? 'dorian' : 'lydian' })
  }
  return list
}

const FLOW: Record<Fn, Record<Fn, number>> = { T: { T: 0.5, S: 1, D: 0.8 }, S: { T: 0.6, S: 0.5, D: 1 }, D: { T: 1.2, S: 0.25, D: 0.4 } }
const KIND_COST: Record<Kind, number> = { diatonic: 0, borrowed: 0.3, secondary: 0.4, tritone: 0.55, passing: 0.6, mediant: 0.7 }
const common = (a: Chord, b: Chord) => { const pcs = chordPitchClasses(a); return chordPitchClasses(b).filter((pc) => pcs.includes(pc)).length }

/** Qualité d'un enchaînement : fonctions, mouvement de basse, résolution des tensions et notes communes. */
export function transition(previous: Chord, next: Chord, key: Key): number {
  const motion = mod12(pitchClass(next.root) - pitchClass(previous.root))
  let score = FLOW[harmonicFunction(previous, key)][harmonicFunction(next, key)] + Math.min(3, common(previous, next)) * 0.1
  score += { 0: -0.6, 1: 0.15, 2: 0.25, 5: 0.5, 7: 0.15, 8: 0.3, 9: 0.3, 11: 0.1 }[motion] ?? 0
  if (isDominant(previous.type)) score += { 5: 0.8, 11: 0.7, 1: 0.3, 2: 0.2 }[motion] ?? -0.5
  if (previous.type === 'dim7') score += motion === 1 ? 0.8 : -0.4
  return score
}

function motionReason(previous: Chord, next: Chord): string {
  const motion = mod12(pitchClass(next.root) - pitchClass(previous.root))
  if (motion === 5 && isDominant(previous.type)) return 'Il résout la tension de l’accord précédent.'
  if (motion === 5) return 'La basse descend d’une quinte, le mouvement le plus naturel.'
  const shared = common(previous, next)
  if (shared >= 2) return `${['Deux', 'Trois', 'Quatre', 'Cinq'][shared - 2] ?? shared} notes communes : passage en douceur.`
  if (motion === 1 || motion === 11) return 'La basse glisse d’un demi-ton.'
  return ''
}

export type Suggestion = Candidate & { score: number; fn: Fn }

/** Accords conseillés après `previous`, ou pour commencer si la progression est vide. */
export function suggest(previous: Chord | undefined, tonality: Key, sevenths: boolean, limit = 8): Suggestion[] {
  const key = parent(tonality)
  return candidates(key)
    .filter((c) => c.kind !== 'diatonic' || sevenths === chordType(c.type).formula.length > 3)
    .filter((c) => c.kind !== 'borrowed' || c.type === 'maj' || sevenths === chordType(c.type).formula.length > 3)
    .filter((c) => !previous || pitchClass(c.root) !== pitchClass(previous.root) || c.type !== previous.type)
    .map((c) => ({
      ...c,
      fn: harmonicFunction(c, key),
      reason: [previous && motionReason(previous, c), c.kind === 'diatonic' && previous && c.reason === 'Accord de la gamme.' ? '' : c.reason].filter(Boolean).join(' ') || c.reason,
      score: (previous ? transition(previous, c, key) : harmonicFunction(c, key) === 'T' ? 1 : 0.4) - KIND_COST[c.kind] - (chordType(c.type).formula.includes('b5') && c.kind === 'diatonic' ? 0.3 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

/** Accords qui peuvent prendre la place de `chord` sans changer son rôle. */
export function substitutes(chord: Chord, tonality: Key): { root: string; type: string; reason: string }[] {
  const key = parent(tonality)
  const list: { root: string; type: string; reason: string }[] = []
  if (isDominant(chord.type)) {
    const root = transpose(chord.root, 'b5')
    list.push({ root: root.length > 2 ? SPELLINGS[pitchClass(root)][0] : root, type: '7', reason: 'Substitut tritonique : même triton, basse à un demi-ton de l’arrivée.' })
    list.push({ root: transpose(chord.root, '3'), type: 'dim7', reason: 'Dominante b9 sans fondamentale.' })
    list.push({ root: chord.root, type: '7sus4', reason: 'Version adoucie, sans triton.' })
  }
  const fn = harmonicFunction(chord, key)
  const size = chordType(chord.type).formula.length > 3
  for (const c of candidates(key)) {
    if (c.root === chord.root || chordType(c.type).formula.length > 3 !== size || !['diatonic', 'borrowed'].includes(c.kind)) continue
    const shared = common(chord, c)
    if (shared >= 2 && harmonicFunction(c, key) === fn) list.push({ root: c.root, type: c.type, reason: `Même rôle, ${shared} notes communes.` })
  }
  return list.filter((c, i) => list.findIndex((d) => d.root === c.root && d.type === c.type) === i).slice(0, 6)
}

// Profils de Krumhansl et Kessler (1982) : importance perçue de chaque degré dans une tonalité.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

function correlation(a: number[], b: number[]): number {
  const mean = (list: number[]) => list.reduce((x, y) => x + y, 0) / list.length
  const [ma, mb] = [mean(a), mean(b)]
  const dot = (x: number[], mx: number, y: number[], my: number) => x.reduce((sum, v, i) => sum + (v - mx) * (y[i] - my), 0)
  return dot(a, ma, b, mb) / Math.sqrt(dot(a, ma, a, ma) * dot(b, mb, b, mb))
}

/** Tonalité la plus probable. `weights` donne la durée jouée pour chacune des douze hauteurs. */
export function detectKey(weights: number[]): Key {
  let best: Key = { root: 'C', scale: 'major' }
  let bestScore = -Infinity
  for (let tonic = 0; tonic < 12; tonic++) {
    const rotated = weights.map((_, i) => weights[(i + tonic) % 12])
    for (const [scale, profile] of [['major', MAJOR_PROFILE], ['minor', MINOR_PROFILE]] as const) {
      const score = correlation(rotated, profile)
      if (score > bestScore) [best, bestScore] = [{ root: keyRoot(tonic, scale), scale }, score]
    }
  }
  return best
}

/** Tonique écrite avec le moins d'altérations : C# mineur, mais Db majeur. */
export function keyRoot(pc: number, scale: string): string {
  const cost = (root: string) => scaleNotes({ root, scale }).join('').replace(/[A-G]/g, '').length
  return SPELLINGS[pc].reduce((best, root) => (cost(root) < cost(best) ? root : best))
}

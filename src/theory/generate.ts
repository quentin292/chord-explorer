import { CHORD_TYPES, chordType, smoothPlacement, voiceChord, voicingsFor, type Chord, type ChordType, type MoodId, type VoicingId } from './chords'
import { candidates, harmonicFunction, roman, transition, type Candidate, type Fn, type Kind } from './harmony'
import { barBeats, newBlock, type Block, type Meter } from './music'
import { createRandom, mod12, pitchClass, weightedPick } from './notes'
import { fitsScale, keyName, type Key } from './scales'

export type Mood = {
  id: MoodId
  name: string
  /** Règles musicales suivies, montrées à l'utilisateur. */
  principle: string
  scales: string[]
  bpm: [number, number]
  /** Fonctions possibles pour le dernier accord : c'est lui qui ramène (ou non) au début. */
  ending: Fn[]
  /** Degrés favorisés ou évités, par distance à la tonique en demi-tons. */
  degrees: Record<number, number>
  kinds: Partial<Record<Kind, number>>
  sus: number
  /** Force des règles tonales : bas = harmonie flottante. */
  pull: number
}

export const MOODS: Mood[] = [
  { id: 'melancholic', name: 'Mélancolique', principle: 'Mineur naturel ou dorien. Beaucoup d’accords à notes communes, dominante rare, fin ouverte.', scales: ['minor', 'dorian'], bpm: [70, 95], ending: ['S', 'D'], degrees: { 0: 1.4, 8: 1.8, 5: 1.4, 3: 1.4, 7: 0.7 }, kinds: { borrowed: 0.5, secondary: 0.4 }, sus: 0.1, pull: 1 },
  { id: 'sad', name: 'Triste', principle: 'Mineur avec le iv et le bVI. La dominante du mineur harmonique ramène au point de départ.', scales: ['minor', 'harmonicMinor'], bpm: [60, 80], ending: ['D', 'S'], degrees: { 0: 1.5, 5: 1.8, 8: 1.5, 7: 1.1 }, kinds: { borrowed: 0.3, secondary: 0.4, passing: 0.5 }, sus: 0.05, pull: 1.3 },
  { id: 'dreamy', name: 'Rêveur', principle: 'Lydien ou majeur. Le degré II majeur du lydien et le IV font flotter l’harmonie, sans vraie dominante.', scales: ['lydian', 'major'], bpm: [75, 100], ending: ['S', 'T'], degrees: { 0: 1.5, 2: 1.6, 5: 1.7, 4: 1.3, 7: 0.4, 11: 0.2 }, kinds: { borrowed: 0.7, mediant: 0.7 }, sus: 0.25, pull: 0.5 },
  { id: 'dark', name: 'Sombre', principle: 'Phrygien ou mineur harmonique. Le bII frotte à un demi-ton du I, les diminués tendent.', scales: ['phrygian', 'harmonicMinor', 'minor'], bpm: [65, 140], ending: ['D', 'S'], degrees: { 0: 1.6, 1: 2, 8: 1.4, 5: 1.1 }, kinds: { borrowed: 0.9, passing: 0.8, mediant: 0.7 }, sus: 0, pull: 0.9 },
  { id: 'nostalgic', name: 'Nostalgique', principle: 'Majeur teinté d’emprunts au mineur : le passage de IV à iv est la couleur principale.', scales: ['major', 'mixolydian'], bpm: [75, 105], ending: ['S', 'D'], degrees: { 0: 1.3, 9: 1.5, 5: 1.9, 4: 1.4 }, kinds: { borrowed: 1.4, secondary: 0.7 }, sus: 0.1, pull: 0.9 },
  { id: 'chill', name: 'Chill', principle: 'Dorien ou mineur, accords m7 et m9 en alternance, dominante souvent suspendue.', scales: ['dorian', 'minor', 'major'], bpm: [70, 92], ending: ['S', 'D'], degrees: { 0: 1.6, 5: 1.6, 2: 1.2, 9: 1.2 }, kinds: { borrowed: 0.6, secondary: 0.6, tritone: 0.5 }, sus: 0.2, pull: 0.8 },
  { id: 'ambient', name: 'Ambient', principle: 'Harmonie statique : repos et mouvement seulement, sans dominante. Beaucoup d’accords suspendus.', scales: ['lydian', 'major', 'dorian'], bpm: [60, 80], ending: ['T', 'S'], degrees: { 0: 1.8, 5: 1.6, 2: 1.2, 7: 0.15, 11: 0, 10: 0.6 }, kinds: { borrowed: 0.4, mediant: 0.4 }, sus: 0.45, pull: 0.2 },
  { id: 'romantic', name: 'Romantique', principle: 'Majeur, dominantes secondaires et iv emprunté. Les tensions se résolvent clairement.', scales: ['major'], bpm: [60, 90], ending: ['D'], degrees: { 0: 1.3, 9: 1.3, 2: 1.3, 5: 1.3, 4: 1.1 }, kinds: { borrowed: 0.9, secondary: 1.3, passing: 0.8 }, sus: 0.1, pull: 1.4 },
  { id: 'euphoric', name: 'Euphorique', principle: 'Majeur ou mixolydien, degrés I, IV, V et vi. Accords clairs et mouvements de basse francs.', scales: ['major', 'mixolydian'], bpm: [118, 132], ending: ['D', 'S'], degrees: { 0: 1.5, 5: 1.8, 7: 1.8, 9: 1.7, 11: 0, 4: 0.6 }, kinds: { borrowed: 0.4, secondary: 0.3 }, sus: 0.15, pull: 1 },
  { id: 'cinematic', name: 'Cinématique', principle: 'Mineur et médiantes chromatiques : des accords de même couleur, à distance de tierce.', scales: ['minor', 'harmonicMinor'], bpm: [70, 110], ending: ['D', 'S'], degrees: { 0: 1.5, 8: 1.8, 3: 1.4, 10: 1.3, 5: 1.1 }, kinds: { borrowed: 1, mediant: 1.6, passing: 0.4 }, sus: 0.15, pull: 0.7 },
  { id: 'jazz', name: 'Jazz', principle: 'Enchaînements ii, V, I. Dominantes secondaires, substituts tritoniques et accords enrichis.', scales: ['major', 'minor'], bpm: [90, 150], ending: ['D'], degrees: { 0: 1.2, 2: 2, 7: 1.8, 9: 1.3 }, kinds: { borrowed: 0.8, secondary: 1.8, tritone: 1.6, passing: 1.1 }, sus: 0.05, pull: 1.7 },
  { id: 'experimental', name: 'Expérimental', principle: 'Règles relâchées : modes rares, médiantes et accords altérés. Le hasard a plus de place.', scales: ['lydian', 'phrygian', 'harmonicMajor', 'melodicMinor'], bpm: [60, 140], ending: ['T', 'S', 'D'], degrees: {}, kinds: { borrowed: 1.3, secondary: 0.9, tritone: 1.3, passing: 1, mediant: 1.8 }, sus: 0.2, pull: 0.2 },
]
export const getMood = (id: MoodId) => MOODS.find((mood) => mood.id === id)!

export type GenerateOptions = {
  mood: MoodId
  root: string
  /** null : la gamme est choisie selon l'ambiance. */
  scale: string | null
  count: number
  /** 0 : accords de la gamme. 1 : emprunts. 2 : dominantes secondaires. 3 : substituts, médiantes, accords altérés. */
  complexity: number
  /** 0 : un accord pour deux mesures. 1 : un par mesure. 2 : rythme varié. */
  density: number
  /** Nombre de notes de chaque accord, de 3 à 6. */
  notes: number
  /** 0 : serré. 1 : aéré. 2 : large, avec la fondamentale doublée à la basse. */
  richness: number
  meter: Meter
}
export type Proposal = { key: Key; blocks: Block[]; romans: string[]; rules: string[] }

const KIND_LEVEL: Record<Kind, number> = { diatonic: 0, borrowed: 1, secondary: 2, passing: 2, tritone: 3, mediant: 3 }
const KIND_RULE: Record<Kind, string> = {
  diatonic: '', borrowed: 'emprunt au mode parallèle', secondary: 'dominante secondaire résolue', passing: 'diminué de passage résolu', tritone: 'substitution tritonique résolue', mediant: 'médiante chromatique',
}

/** Versions de cet accord qui ont le nombre de notes voulu, en restant dans sa gamme d'origine. */
function typesFor(chord: Candidate, { notes, complexity }: GenerateOptions): ChordType[] {
  const triad = chordType(chord.type).formula.slice(0, 3)
  const fit = CHORD_TYPES.filter(({ id, formula, family }) =>
    formula.length === notes && triad.every((token, i) => formula[i] === token) &&
    !(formula.includes('3') && formula.includes('11')) && !['mb6', 'dimmaj7'].includes(id) &&
    (family !== 'Dominantes altérées' || complexity >= 3 || chord.kind === 'secondary') &&
    fitsScale({ root: chord.root, type: id }, chord.source))
  const simple = fit.filter((t) => t.difficulty <= complexity + 2)
  return simple.length ? simple : fit
}

export function generateProgression(options: GenerateOptions, seed: number): Proposal {
  const random = createRandom(seed)
  const mood = getMood(options.mood)
  const isTonic = (c: Candidate) => pitchClass(c.root) === pitchClass(options.root) && c.kind === 'diatonic'
  // Certaines gammes n'ont pas d'accord de six notes sur leur première note : l'ambiance en prend une autre.
  const homes = (options.scale ? [options.scale] : mood.scales).map((scale): Key => ({ root: options.root, scale }))
    .filter((key) => candidates(key).some((c) => isTonic(c) && typesFor(c, options).length))
  if (!homes.length) throw new Error(`pas d'accord de ${options.notes} notes sur la tonique`)
  const key = homes[Math.floor(random() * homes.length)]
  const pool = candidates(key).filter((c) => KIND_LEVEL[c.kind] <= options.complexity && (c.kind === 'diatonic' || mood.kinds[c.kind]) &&
    // Une seule version de chaque accord : l'enrichissement vient après.
    (c.target !== undefined || chordType(c.type).formula.length === 3) &&
    // Un substitut tritonique sans septième n'a plus de triton : il ne remplace plus rien.
    (c.kind !== 'tritone' || options.notes > 3) && typesFor(c, options).length)
  const weight = (c: Candidate) => (mood.degrees[mod12(pitchClass(c.root) - pitchClass(key.root))] ?? 1) *
    (c.kind === 'diatonic' ? 1 : 0.35 * mood.kinds[c.kind]!) * (c.kind === 'diatonic' && ['dim', 'aug'].includes(c.type) ? 0.25 : 1)

  const chosen: Candidate[] = [pool.find(isTonic)!]
  while (chosen.length < options.count) {
    const previous = chosen[chosen.length - 1]
    const left = options.count - chosen.length
    let choices = pool.filter((c) => pitchClass(c.root) !== pitchClass(previous.root))
    if (previous.target !== undefined) choices = choices.filter((c) => c.target === undefined && pitchClass(c.root) === previous.target)
    else if (left === 1) {
      // Le dernier accord boucle vers le premier : une tension ne peut finir que si elle mène à la tonique.
      const loops = choices.filter((c) => (c.target === undefined || c.target === pitchClass(key.root)) && mood.ending.includes(harmonicFunction(c, key)))
      if (loops.length) choices = loops
      else choices = choices.filter((c) => c.target === undefined)
    }
    // La tierce picarde n'a de sens qu'à la fin : ailleurs, elle brouille le mineur.
    if (left > 1) choices = choices.filter((c) => c.kind !== 'borrowed' || pitchClass(c.root) !== pitchClass(key.root))
    const recent = chosen.slice(-3)
    chosen.push(weightedPick(choices, (c) => weight(c) * Math.exp(1.6 * mood.pull * transition(previous, c, key)) * (recent.includes(c) ? 0.25 : 1), random))
  }

  const bar = barBeats(options.meter)
  const voicing = (type: string): VoicingId => {
    if (options.richness === 0) return 'close'
    if (options.richness === 2) return 'bass'
    return voicingsFor(type).includes('drop2') ? 'drop2' : 'open'
  }
  const blocks: Block[] = []
  let keys: number[] = []
  for (const candidate of chosen) {
    let chord: Chord = { root: candidate.root, type: weightedPick(typesFor(candidate, options), (t) => (t.moods.includes(mood.id) ? 3 : 1) / t.difficulty, random).id }
    // Le premier accord pose la tonalité : on lui laisse sa tierce.
    if (blocks.length && candidate.kind === 'diatonic' && random() < mood.sus) {
      const suspended = ['sus2', 'sus4', '7sus4', '9sus4', '13sus4'].filter((type) => chordType(type).formula.length === options.notes && fitsScale({ root: candidate.root, type }, key))
      if (suspended.length) chord = { root: candidate.root, type: suspended[Math.floor(random() * suspended.length)] }
    }
    const placement = smoothPlacement(keys, chord, voicing(chord.type), 4)
    const beats = options.density === 0 ? bar * 2 : options.density === 1 ? bar : random() < 0.5 && Number.isInteger(bar / 2) ? bar / 2 : bar
    const block = newBlock(chord, { ...placement, beats })
    keys = voiceChord(chord, placement)
    blocks.push(block)
  }
  // Le rythme varié peut laisser une mesure incomplète : le dernier accord la remplit.
  const excess = blocks.reduce((sum, b) => sum + b.beats, 0) % bar
  if (excess) blocks[blocks.length - 1].beats += bar - excess

  const kinds = [...new Set(chosen.map((c) => KIND_RULE[c.kind]).filter(Boolean))]
  const last = harmonicFunction(chosen[chosen.length - 1], key)
  return {
    key, blocks, romans: chosen.map((c, i) => roman({ root: c.root, type: blocks[i].type }, key)),
    rules: [`Gamme : ${keyName(key)}`, ...kinds, { T: 'fin posée', S: 'fin ouverte', D: 'fin tendue, qui ramène au début' }[last]],
  }
}

/** Plusieurs propositions différentes. */
export function generateMany(options: GenerateOptions, seed: number, amount = 12): Proposal[] {
  const results: Proposal[] = []
  for (let i = 0; results.length < amount && i < amount * 12; i++) {
    const proposal = generateProgression(options, seed + i * 7919)
    if (!results.some((r) => r.romans.join() === proposal.romans.join())) results.push(proposal)
  }
  return results
}

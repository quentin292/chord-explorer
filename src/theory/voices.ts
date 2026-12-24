import { moveChord } from '../content/progressions'
import { smoothPlacement, voiceChord } from './chords'
import type { Block, Progression } from './music'
import { mod12, pitchClass } from './notes'

/** Relie les notes de deux accords voisins, sans croisement et avec le moins de mouvement possible. */
export function matchVoices(from: number[], to: number[]): [number, number][] {
  if (from.length > to.length) return matchVoices(to, from).map(([a, b]) => [b, a])
  // cost[i][j] : meilleur total pour les i premières voix placées parmi les j premières notes.
  const cost = [Array<number>(to.length + 1).fill(0)]
  for (let i = 1; i <= from.length; i++) {
    cost[i] = Array<number>(to.length + 1).fill(Infinity)
    for (let j = i; j <= to.length; j++) cost[i][j] = Math.min(cost[i][j - 1], cost[i - 1][j - 1] + Math.abs(from[i - 1] - to[j - 1]))
  }
  const pairs: [number, number][] = []
  for (let i = from.length, j = to.length; i > 0; j--) if (cost[i][j] !== cost[i][j - 1]) pairs.unshift([--i, j - 1])
  return pairs
}

/** Replace tous les accords pour que les doigts bougent le moins possible. Le premier sert de point de départ. */
export function smoothBlocks(blocks: Block[]): Block[] {
  let previous: number[] = []
  return blocks.map((block, i) => {
    const next = i ? { ...block, ...smoothPlacement(previous, block, block.voicing, blocks[0].octave) } : block
    previous = voiceChord(next, next)
    return next
  })
}

/** Change de tonalité en gardant les mêmes degrés. Les notes prennent le chemin le plus court. */
export function transposeProgression(p: Progression, root: string, from = p.key.root): Pick<Progression, 'key' | 'chords' | 'melody' | 'bass'> {
  const shift = mod12(pitchClass(root) - pitchClass(from) + 5) - 5
  const move = (notes: Progression['melody']) => notes.map((note) => ({ ...note, midi: Math.min(127, Math.max(0, note.midi + shift)) }))
  const chords = p.chords.map((block) => {
    const next = { ...block, ...moveChord(block, from, root) }
    // La fondamentale peut passer d'une octave à l'autre : on garde l'octave qui suit le reste du morceau.
    const wanted = Math.min(...voiceChord(block, block)) + shift
    const drift = Math.round((wanted - Math.min(...voiceChord(next, next))) / 12)
    return { ...next, octave: Math.min(8, Math.max(0, next.octave + drift)) }
  })
  return { key: { ...p.key, root }, chords, melody: move(p.melody), bass: move(p.bass) }
}

import { moveChord } from '../content/progressions'
import { smoothPlacement, voiceChord } from './chords'
import { blockKeys, type Block, type Progression } from './music'
import { mod12, pitchClass } from './notes'

/** Replace tous les accords pour que les doigts bougent le moins possible. Le premier sert de point de départ.
 *  Un accord modifié note par note ne bouge pas. */
export function smoothBlocks(blocks: Block[]): Block[] {
  let previous: number[] = []
  return blocks.map((block, i) => {
    const next = i && !block.keys ? { ...block, ...smoothPlacement(previous, block, block.voicing, blocks[0].octave) } : block
    previous = blockKeys(next)
    return next
  })
}

/** Change de tonalité en gardant les mêmes degrés. Les notes prennent le chemin le plus court. */
export function transposeProgression(p: Progression, root: string, from = p.key.root): Pick<Progression, 'key' | 'chords' | 'melody' | 'bass'> {
  const shift = mod12(pitchClass(root) - pitchClass(from) + 5) - 5
  const slide = (midi: number) => Math.min(127, Math.max(0, midi + shift))
  const move = (notes: Progression['melody']) => notes.map((note) => ({ ...note, midi: slide(note.midi) }))
  const chords = p.chords.map((block) => {
    const next = { ...block, ...moveChord(block, from, root) }
    // La fondamentale peut passer d'une octave à l'autre : on garde l'octave qui suit le reste du morceau.
    const wanted = Math.min(...voiceChord(block, block)) + shift
    const drift = Math.round((wanted - Math.min(...voiceChord(next, next))) / 12)
    return { ...next, octave: Math.min(8, Math.max(0, next.octave + drift)), keys: block.keys?.map(slide) }
  })
  return { key: { ...p.key, root }, chords, melody: move(p.melody), bass: move(p.bass) }
}

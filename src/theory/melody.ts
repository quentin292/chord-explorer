import { chordPitchClasses, chordType, type Chord } from './chords'
import { createRandom, interval, mod12, pitchClass } from './notes'
import { blockStarts, totalBeats, type Block, type Note } from './music'
import { scalePitchClasses, type Key } from './scales'

export type MelodyOptions = {
  key: Key
  blocks: Block[]
  bar: number
  /** Longueur en mesures. La progression se répète si besoin. */
  bars: number
  /** 0 à 1 : nombre de notes. */
  density: number
  /** 0 à 1 : sauts, syncopes et notes étrangères à l'accord. */
  complexity: number
  low: number
  high: number
}

export function chordAt(blocks: Block[], beat: number): Block {
  const total = totalBeats(blocks)
  const starts = blockStarts(blocks)
  const local = ((beat % total) + total) % total
  return blocks[starts.findLastIndex((start) => start <= local + 1e-6)]
}

/** Rythme d'une mesure : la densité coupe les temps, la complexité ajoute des syncopes. */
function rhythm(bar: number, density: number, complexity: number, random: () => number): number[] {
  const pieces: number[] = []
  let left = bar
  while (left > 1e-6) {
    const choices = [2, 1.5, 1, 0.5, 0.25].filter((d) => d <= left + 1e-6)
    const target = 2 - 1.6 * density
    const weights = choices.map((d) => Math.exp(-3 * Math.abs(Math.log2(d / target))) * (d === 1.5 || d === 0.25 ? complexity * 0.8 + 0.05 : 1))
    let roll = random() * weights.reduce((a, b) => a + b, 0)
    const beats = choices[Math.max(0, weights.findIndex((w) => (roll -= w) < 0))] ?? left
    pieces.push(Math.min(beats, left))
    left -= beats
  }
  return pieces
}

/**
 * Mélodie : un motif rythmique en forme A A B A, des notes de l'accord sur les temps forts,
 * des mouvements conjoints entre elles, et un saut suivi d'un pas en sens inverse.
 * `keep` garde les notes hors de `range` (en mesures) pour ne régénérer qu'un passage.
 */
export function generateMelody(options: MelodyOptions, seed: number, keep: Note[] = [], range: [number, number] = [0, options.bars]): Note[] {
  const { key, blocks, bar, bars, density, complexity, low, high } = options
  if (!blocks.length) return []
  const random = createRandom(seed)
  const scale = scalePitchClasses(key)
  const patterns = { A: rhythm(bar, density, complexity, random), B: rhythm(bar, density, complexity, random) }
  const from = range[0] * bar
  const to = range[1] * bar
  const kept = keep.filter((note) => note.start < from || note.start >= to)
  let current = kept.filter((note) => note.start < from).at(-1)?.midi ?? Math.round(low + (high - low) * 0.4)
  let leap = 0
  const notes: Note[] = []

  for (let index = range[0]; index < range[1]; index++) {
    let start = index * bar
    const pattern = index % 4 === 2 ? patterns.B : patterns.A
    pattern.forEach((length, position) => {
      const chord = chordAt(blocks, start)
      const tones = chordPitchClasses(chord)
      const strong = Math.abs(start % 1) < 1e-6 && (position === 0 || length >= 1)
      const final = index === bars - 1 && position === pattern.length - 1
      // Respiration : un silence de temps en temps, jamais sur le premier temps.
      if (!final && position > 0 && random() < 0.16 * (1 - density)) { start += length; return }
      const phase = ((index % 4) + position / pattern.length) / 4
      const target = low + (high - low) * (0.35 + 0.4 * Math.sin(Math.PI * phase))
      let best = current
      let bestScore = -Infinity
      for (let midi = low; midi <= high; midi++) {
        const pc = mod12(midi)
        const inChord = tones.includes(pc)
        if (!inChord && !scale.includes(pc)) continue
        const step = midi - current
        const size = Math.abs(step)
        let score = -Math.abs(midi - target) * 0.09 - size * (0.34 - 0.16 * complexity)
        if (inChord) score += strong || final ? 3 : 0.5
        else if (strong || final) score -= 2 - complexity
        // Un demi-ton au-dessus d'une note de l'accord sonne faux quand on s'y arrête.
        if (!inChord && strong && tones.includes(mod12(pc - 1))) score -= 1.5
        if (step === 0) score -= 0.9
        if (Math.abs(leap) > 4) score += Math.sign(step) === -Math.sign(leap) && size <= 2 ? 1.6 : -0.8
        if (final && pc === pitchClass(key.root) && inChord) score += 1.5
        score += random() * (0.7 + complexity)
        if (score > bestScore) [best, bestScore] = [midi, score]
      }
      leap = best - current
      current = best
      const accent = Math.abs(start % bar) < 1e-6 ? 12 : Math.abs(start % 1) < 1e-6 ? 4 : -6
      notes.push({ midi: best, start, beats: length, velocity: Math.round(84 + accent + random() * 8) })
      start += length
    })
  }
  return [...kept, ...notes].sort((a, b) => a.start - b.start)
}

export type BassStyle = 'held' | 'pulse' | 'eighths' | 'octaves' | 'syncopated' | 'arpeggio' | 'walking'
export const BASS_STYLES: Record<BassStyle, { name: string; description: string }> = {
  held: { name: 'Fondamentale tenue', description: 'Une longue note par accord.' },
  pulse: { name: 'Noires', description: 'La fondamentale sur chaque temps.' },
  eighths: { name: 'Croches', description: 'La fondamentale deux fois par temps.' },
  octaves: { name: 'Octaves', description: 'Grave sur le temps, aigu entre les temps.' },
  syncopated: { name: 'Syncopée', description: 'Des attaques décalées, entre les temps.' },
  arpeggio: { name: 'Arpège', description: 'Fondamentale, quinte, octave, quinte.' },
  walking: { name: 'Walking bass', description: 'Une note par temps, qui marche vers l’accord suivant.' },
}
export type Passing = 'none' | 'diatonic' | 'chromatic'

const fifth = (chord: Chord) => interval(chordType(chord.type).formula.find((token) => interval(token).degree === 5) ?? '1').semitones

export function generateBass(blocks: Block[], key: Key, style: BassStyle, octave: number, passing: Passing, bar = 4): Note[] {
  const scale = scalePitchClasses(key)
  const rootOf = (chord: Chord) => 12 * (octave + 1) + pitchClass(chord.root)
  return blocks.flatMap((block, i) => {
    const start = blockStarts(blocks)[i]
    const next = blocks[(i + 1) % blocks.length]
    const root = rootOf(block)
    const top = root + (fifth(block) || 12)
    const grid = { held: block.beats, pulse: 1, eighths: 0.5, octaves: 0.5, syncopated: 0, arpeggio: 0.5, walking: 1 }[style]
    const notes: Note[] = []
    const add = (at: number, midi: number, beats: number) => {
      if (at < block.beats - 1e-6) notes.push({ midi, start: start + at, beats: Math.min(beats, block.beats - at), velocity: at === 0 ? 100 : 86 })
    }
    if (style === 'syncopated') {
      // Le motif dure quatre temps, mais il repart à chaque mesure : à trois temps, il est coupé.
      for (let from = 0; from < block.beats; from += bar) for (let turn = 0; turn < bar; turn += 4) for (const [step, beats, midi] of [[0, 1.5, root], [1.5, 1, root], [2.5, 0.5, top], [3, 1, root]]) {
        const at = turn + step
        if (at < bar) add(from + at, midi, Math.min(beats, bar - at))
      }
    } else {
      const tones = chordType(block.type).formula.map((token) => interval(token).semitones).filter((s) => s < 12)
      const line = { octaves: [root, root + 12], arpeggio: [root, top, root + 12, top], walking: [root, ...tones.slice(1, 3).map((s) => root + s), root + 12] }[style as 'octaves'] ?? [root]
      for (let step = 0; step * grid < block.beats - 1e-6; step++) add(step * grid, line[step % line.length], grid)
    }
    if (passing !== 'none' && pitchClass(next.root) !== pitchClass(block.root) && block.beats >= 2) {
      const target = rootOf(next)
      const side = target > root ? -1 : 1
      let approach = target + side
      if (passing === 'diatonic' && !scale.includes(mod12(approach))) approach = target + 2 * side
      const length = Math.min(1, grid || 0.5)
      const at = block.beats - length
      const before = notes.filter((note) => note.start < start + at - 1e-6)
      const last = before.at(-1)!
      last.beats = Math.min(last.beats, start + at - last.start)
      return [...before, { midi: approach, start: start + at, beats: length, velocity: 88 }]
    }
    return notes
  }).filter((note) => note.midi >= 0 && note.midi <= 127)
}


// Notes et intervalles. Un intervalle s'écrit par son degré : '1', 'b3', '#11', 'bb7'.

const LETTERS = 'CDEFGAB'
const MAJOR = [0, 2, 4, 5, 7, 9, 11]

export const mod12 = (n: number) => ((n % 12) + 12) % 12
const accidentals = (s: string) => s.split('#').length - s.split('b').length

export const letterIndex = (note: string) => LETTERS.indexOf(note[0])
export const pitchClass = (note: string) => mod12(MAJOR[letterIndex(note)] + accidentals(note.slice(1)))

export function interval(token: string) {
  const degree = Number(token.replace(/[#b]/g, ''))
  const step = degree - 1
  return { degree, semitones: MAJOR[step % 7] + 12 * Math.floor(step / 7) + accidentals(token) }
}

/** Note exacte à l'intervalle donné, avec la bonne orthographe : ('Ab', 'b7') donne 'Gb', pas 'F#'. */
export function transpose(root: string, token: string): string {
  const { degree, semitones } = interval(token)
  const letter = LETTERS[(letterIndex(root) + degree - 1) % 7]
  const diff = mod12(pitchClass(root) + semitones - pitchClass(letter) + 6) - 6
  return letter + (diff < 0 ? 'b' : '#').repeat(Math.abs(diff))
}

const DEGREE_NAMES = ['Fondamentale', 'Seconde', 'Tierce', 'Quarte', 'Quinte', 'Sixte', 'Septième', 'Octave', 'Neuvième', 'Dixième', 'Onzième', 'Douzième', 'Treizième']

export function intervalName(token: string): string {
  const { degree } = interval(token)
  if (degree === 1) return DEGREE_NAMES[0]
  const alteration = accidentals(token)
  const perfect = [1, 4, 5].includes(((degree - 1) % 7) + 1)
  const quality = perfect
    ? { '-1': 'diminuée', 0: 'juste', 1: 'augmentée' }[alteration]
    : { '-2': 'diminuée', '-1': 'mineure', 0: 'majeure', 1: 'augmentée' }[alteration]
  return `${DEGREE_NAMES[degree - 1]} ${quality}`
}

/** Fondamentales proposées à l'utilisateur. Les graphies à doubles altérations inutiles sont exclues. */
export const ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'Bb', 'B']

/** Graphies possibles d'une hauteur, la plus courante en premier. */
export const SPELLINGS = [['C'], ['Db', 'C#'], ['D'], ['Eb', 'D#'], ['E'], ['F'], ['F#', 'Gb'], ['G'], ['Ab', 'G#'], ['A'], ['Bb', 'A#'], ['B']]

/** Nom d'une touche. FL Studio appelle le do central C5 (middleC = 5), la notation scientifique C4. */
export const midiName = (midi: number, middleC = 4) => SPELLINGS[mod12(midi)].at(-1)! + (Math.floor(midi / 12) - 5 + middleC)

export const prettyNote = (note: string) => note[0] + note.slice(1).replace('##', '𝄪').replace('bb', '𝄫').replace('#', '♯').replace('b', '♭')

/** Hasard reproductible : la même graine redonne la même musique. */
export function createRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function weightedPick<T>(items: T[], weight: (item: T) => number, random: () => number): T {
  const weights = items.map((item) => Math.max(0, weight(item)))
  let left = random() * weights.reduce((a, b) => a + b, 0)
  return items.find((_, i) => (left -= weights[i]) < 0) ?? items[items.length - 1]
}

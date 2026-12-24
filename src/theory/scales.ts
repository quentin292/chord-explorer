import { CHORD_TYPES, chordPitchClasses, type Chord, type MoodId } from './chords'
import { interval, mod12, pitchClass, transpose } from './notes'

export type Key = { root: string; scale: string }
export type Scale = { id: string; name: string; formula: string[]; moods: MoodId[]; character: string; usage: string }

const scale = (id: string, name: string, formula: string, moods: string, character: string, usage: string): Scale =>
  ({ id, name, formula: formula.split(' '), moods: moods.split(' ') as MoodId[], character, usage })

export const SCALES: Scale[] = [
  scale('major', 'Majeure', '1 2 3 4 5 6 7', 'euphoric romantic', 'Claire et stable. Sa sensible (7) attire vers la tonique.', 'La référence : tous les autres degrés se nomment par rapport à elle.'),
  scale('minor', 'Mineure naturelle', '1 2 b3 4 5 b6 b7', 'sad melancholic nostalgic', 'Sombre et douce. Sans sensible, sa conclusion est moins affirmée.', 'Mêmes notes que la gamme majeure située une tierce mineure plus haut : A mineur et C majeur.'),
  scale('harmonicMinor', 'Mineure harmonique', '1 2 b3 4 5 b6 7', 'dark cinematic', 'Dramatique : un ton et demi sépare b6 et 7.', 'Donne un vrai accord V7 en mineur, donc une cadence forte.'),
  scale('melodicMinor', 'Mineure mélodique', '1 2 b3 4 5 6 7', 'jazz cinematic', 'Mineure et lisse à la fois.', 'Mélodies ascendantes en mineur. En jazz, on la garde aussi en descendant.'),
  scale('pentatonicMajor', 'Pentatonique majeure', '1 2 3 5 6', 'euphoric nostalgic chill', 'Ouverte, sans aucun demi-ton.', 'Mélodies faciles : aucune note ne frotte sur un accord majeur.'),
  scale('pentatonicMinor', 'Pentatonique mineure', '1 b3 4 5 b7', 'chill melancholic nostalgic', 'Directe et chantante.', 'Riffs, solos et mélodies de hip-hop, rock et R&B.'),
  scale('blues', 'Blues', '1 b3 4 b5 5 b7', 'dark jazz nostalgic', 'La pentatonique mineure plus la note bleue (b5).', 'La note bleue s’emploie en passage, rarement comme note tenue.'),
  scale('bluesMajor', 'Blues majeure', '1 2 b3 3 5 6', 'jazz nostalgic euphoric', 'Lumineuse, avec un glissement de b3 vers 3.', 'Gospel, soul et country, sur un accord majeur ou 7.'),
  scale('dorian', 'Dorien', '1 2 b3 4 5 6 b7', 'chill jazz nostalgic', 'Mineur éclairé par la sixte majeure.', 'Vamp entre Im7 et IV7, comme Dm7 et G7 en D dorien.'),
  scale('phrygian', 'Phrygien', '1 b2 b3 4 5 b6 b7', 'dark cinematic experimental', 'Mineur menaçant à cause de la seconde mineure.', 'Trap, metal et musique de film. Mouvement typique : I mineur vers bII.'),
  scale('lydian', 'Lydien', '1 2 3 #4 5 6 7', 'dreamy ambient cinematic', 'Majeur flottant grâce à la quarte augmentée.', 'Mouvement typique : I vers II majeur. Très courant en musique de film.'),
  scale('mixolydian', 'Mixolydien', '1 2 3 4 5 6 b7', 'euphoric nostalgic chill', 'Majeur détendu, sans sensible.', 'Rock, funk et house. Mouvement typique : I, bVII, IV.'),
  scale('locrian', 'Locrien', '1 b2 b3 4 b5 b6 b7', 'dark experimental', 'Instable : son accord de tonique est diminué.', 'Rare comme tonalité. On l’emploie surtout sur un accord m7b5.'),
  scale('phrygianDominant', 'Phrygien dominant', '1 b2 3 4 5 b6 b7', 'dark cinematic', 'Couleur associée au flamenco et au Moyen-Orient.', 'Cinquième mode du mineur harmonique : se joue sur le V7 d’une tonalité mineure.'),
  scale('lydianDominant', 'Lydien dominant', '1 2 3 #4 5 6 b7', 'jazz dreamy experimental', 'Brillante et ambiguë.', 'Quatrième mode du mineur mélodique : se joue sur un accord 7#11.'),
  scale('altered', 'Altérée', '1 b2 b3 b4 b5 b6 b7', 'jazz dark experimental', 'Toutes les tensions possibles d’une dominante.', 'Septième mode du mineur mélodique : se joue sur V7alt avant la résolution.'),
  scale('harmonicMajor', 'Majeure harmonique', '1 2 3 4 5 b6 7', 'cinematic romantic', 'Majeure assombrie par la sixte mineure.', 'Permet un IV mineur dans une tonalité majeure.'),
  scale('doubleHarmonic', 'Double harmonique', '1 b2 3 4 5 b6 7', 'dark cinematic experimental', 'Deux intervalles d’un ton et demi lui donnent un fort relief.', 'Mélodies ornées sur une basse tenue.'),
  scale('hungarianMinor', 'Mineure hongroise', '1 2 b3 #4 5 b6 7', 'dark cinematic experimental', 'Tendue et théâtrale.', 'Mineur harmonique avec une quarte augmentée.'),
  scale('hirajoshi', 'Hirajoshi', '1 2 b3 5 b6', 'melancholic ambient cinematic', 'Dépouillée et mélancolique.', 'Cinq notes d’origine japonaise. Laisser beaucoup de silence entre elles.'),
  scale('wholeTone', 'Par tons', '1 2 3 #4 #5 b7', 'dreamy experimental', 'Sans centre : que des tons entiers.', 'Effet de rêve ou de transition, sur un accord aug ou 7#5.'),
  scale('diminishedHalfWhole', 'Diminuée demi-ton, ton', '1 b2 b3 3 #4 5 6 b7', 'dark jazz experimental', 'Symétrique : demi-ton et ton alternent.', 'Se joue sur un accord 7b9.'),
  scale('diminishedWholeHalf', 'Diminuée ton, demi-ton', '1 2 b3 4 b5 b6 6 7', 'dark experimental', 'Symétrique : ton et demi-ton alternent.', 'Se joue sur un accord dim7.'),
]

const BY_ID = new Map(SCALES.map((s) => [s.id, s]))
export function getScale(id: string): Scale {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Gamme inconnue : ${id}`)
  return found
}

export const scaleNotes = ({ root, scale }: Key) => getScale(scale).formula.map((token) => transpose(root, token))
export const scalePitchClasses = ({ root, scale }: Key) => getScale(scale).formula.map((token) => mod12(pitchClass(root) + interval(token).semitones))
const KEY_NAMES: Record<string, string> = { major: 'majeur', minor: 'mineur' }
export const keyName = ({ root, scale }: Key) => `${root} ${KEY_NAMES[scale] ?? getScale(scale).name.toLowerCase()}`

/** Gamme de sept degrés sur laquelle on construit les accords : les pentatoniques et le blues renvoient à leur gamme mère.
 *  Les gammes symétriques (par tons, diminuées) n'en ont pas. */
export function harmonicScale(id: string): string | null {
  const { formula } = getScale(id)
  const degrees = new Set(formula.map((token) => interval(token).degree))
  if (formula.length === 7 && degrees.size === 7) return id
  if (formula.length > 7 || !formula.includes('5')) return null
  return formula.includes('b3') && !formula.includes('3') ? 'minor' : 'major'
}

export const isMinorKey = (key: Key) => getScale(harmonicScale(key.scale) ?? key.scale).formula.includes('b3')

/** Accord obtenu en empilant des tierces sur un degré (0 à 6), ou null s'il n'a pas de nom courant. */
export function degreeChord(key: Key, degree: number, size: 3 | 4): Chord | null {
  const scale = harmonicScale(key.scale)
  if (!scale) return null
  const seven = { root: key.root, scale }
  const notes = scaleNotes(seven)
  const target = Array.from({ length: size }, (_, i) => pitchClass(notes[(degree + 2 * i) % 7]))
  const found = CHORD_TYPES.find((t) => {
    const degrees = t.formula.map((token) => interval(token).degree)
    return degrees.length === size && degrees.every((d, i) => d === 1 + 2 * i) &&
      chordPitchClasses({ root: notes[degree], type: t.id }).every((pc, i) => pc === target[i])
  })
  return found ? { root: notes[degree], type: found.id } : null
}

export const fitsScale = (chord: Chord, key: Key) => {
  const pcs = scalePitchClasses(key)
  return chordPitchClasses(chord).every((pc) => pcs.includes(pc))
}

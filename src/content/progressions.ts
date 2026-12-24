import { parseChord, type Chord, type MoodId } from '../theory/chords'
import { letterIndex, mod12, pitchClass, SPELLINGS } from '../theory/notes'
import type { Key } from '../theory/scales'

export type KnownProgression = { id: string; name: string; key: Key; chords: string[]; moods: MoodId[]; note: string }

const known = (id: string, name: string, root: string, scale: string, chords: string, moods: string, note: string): KnownProgression =>
  ({ id, name, key: { root, scale }, chords: chords.split(' '), moods: moods.split(' ') as MoodId[], note })

/** Enchaînements d'usage courant, écrits dans une tonalité simple puis transposés à la demande. */
export const PROGRESSIONS: KnownProgression[] = [
  known('pop', 'Pop : I V vi IV', 'C', 'major', 'C G Am F', 'euphoric nostalgic', 'Quatre accords qui tournent sans jamais conclure tout à fait.'),
  known('pop-minor', 'Pop : vi IV I V', 'C', 'major', 'Am F C G', 'nostalgic euphoric melancholic', 'Les mêmes accords, en partant du mineur : plus dramatique.'),
  known('fifties', 'Années 50 : I vi IV V', 'C', 'major', 'C Am F G', 'nostalgic romantic', 'La grille des ballades doo-wop.'),
  known('canon', 'Canon : I V vi iii IV I IV V', 'C', 'major', 'C G Am Em F C F G', 'romantic nostalgic cinematic', 'La basse du Canon de Pachelbel.'),
  known('minor-epic', 'Mineur : i VI III VII', 'C', 'minor', 'Cm Ab Eb Bb', 'melancholic cinematic euphoric', 'Très courante en électro et en musique de film.'),
  known('melancholic', 'Mélancolie : i7 VImaj7 IIImaj7 VII7', 'C', 'minor', 'Cm7 Abmaj7 Ebmaj7 Bb7', 'melancholic chill nostalgic', 'Une seule note bouge entre les deux premiers accords.'),
  known('minor-classic', 'Mineur classique : i iv V7 i', 'C', 'minor', 'Cm Fm G7 Cm', 'sad dark cinematic', 'La sensible de G7 ramène fermement à Cm.'),
  known('andalusian', 'Cadence andalouse : i VII VI V', 'A', 'minor', 'Am G F E', 'dark cinematic', 'Basse qui descend pas à pas. Couleur flamenco.'),
  known('two-five-one', 'Jazz : ii V I', 'C', 'major', 'Dm7 G7 Cmaj7 Cmaj7', 'jazz romantic', 'L’enchaînement de base du jazz : mouvement, tension, repos.'),
  known('minor-two-five-one', 'Jazz mineur : ii V i', 'C', 'minor', 'Dm7b5 G7b9 Cm7 Cm7', 'jazz dark melancholic', 'La version mineure, plus tendue.'),
  known('turnaround', 'Turnaround : I vi ii V', 'C', 'major', 'Cmaj7 Am7 Dm7 G7', 'jazz nostalgic chill', 'Une boucle qui se relance d’elle-même.'),
  known('tritone-turnaround', 'Turnaround tritonique', 'C', 'major', 'Cmaj7 A7 Dm7 Db7', 'jazz experimental', 'Db7 remplace G7 : la basse descend D, Db, C.'),
  known('neo-soul', 'Neo-soul : ii9 V13 Imaj9 VI7', 'C', 'major', 'Dm9 G13 Cmaj9 A7b13', 'chill jazz romantic', 'Un ii V I enrichi, puis une dominante secondaire qui relance.'),
  known('minor-plagal', 'Nostalgie : I IV iv I', 'C', 'major', 'C F Fm C', 'nostalgic romantic', 'A descend à Ab, puis à G : tout tient dans cette ligne.'),
  known('creep', 'Majeur assombri : I III7 IV iv', 'C', 'major', 'Cmaj7 E7 Fmaj7 Fm6', 'nostalgic romantic melancholic', 'Une dominante secondaire détournée, puis un emprunt.'),
  known('royal-road', 'Royal road : IV V iii vi', 'C', 'major', 'Fmaj7 G7 Em7 Am7', 'romantic euphoric nostalgic', 'Omniprésente dans la pop japonaise.'),
  known('mixolydian', 'Mixolydien : I bVII IV I', 'C', 'mixolydian', 'C Bb F C', 'euphoric nostalgic', 'Couleur rock, sans sensible.'),
  known('heroic', 'Héroïque : bVI bVII I', 'C', 'major', 'Ab Bb C C', 'cinematic euphoric', 'Deux accords empruntés qui montent vers la tonique.'),
  known('dorian', 'Vamp dorien : i7 IV7', 'D', 'dorian', 'Dm7 G7 Dm7 G7', 'chill jazz', 'Deux accords suffisent pour poser le mode.'),
  known('lydian', 'Vamp lydien : I II', 'C', 'lydian', 'Cmaj7 D Cmaj7 D', 'dreamy ambient cinematic', 'Le D majeur contient F#, la note lydienne.'),
  known('phrygian', 'Vamp phrygien : i bII', 'C', 'phrygian', 'Cm Db Cm Db', 'dark cinematic', 'Un demi-ton d’écart : tension permanente.'),
  known('film-mediant', 'Cinéma : tierces mineures', 'C', 'minor', 'Cm Abm Cm Em', 'cinematic dark experimental', 'Trois accords mineurs sans lien tonal : on change de décor.'),
  known('ambient', 'Ambient : accords ouverts', 'C', 'major', 'Cadd9 Fmaj9 Csus2 Fmaj7#11', 'ambient dreamy', 'Aucune dominante : rien ne presse.'),
  known('blues', 'Blues en 12 mesures', 'C', 'mixolydian', 'C7 C7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7', 'jazz nostalgic', 'Trois accords 7. Le dernier G7 ramène au début.'),
]

/** Même note, dans une autre tonalité, avec la lettre correcte. */
export function moveNote(note: string, from: string, to: string): string {
  const letters = 'CDEFGAB'
  const letter = letters[(letterIndex(note) - letterIndex(from) + letterIndex(to) + 7) % 7]
  const pc = mod12(pitchClass(note) - pitchClass(from) + pitchClass(to))
  const shift = mod12(pc - pitchClass(letter) + 6) - 6
  return Math.abs(shift) > 1 ? SPELLINGS[pc][0] : letter + (shift < 0 ? 'b' : shift > 0 ? '#' : '')
}
export const moveChord = (chord: Chord, from: string, to: string): Chord => ({ root: moveNote(chord.root, from, to), type: chord.type })
export const progressionChords = (progression: KnownProgression, root = progression.key.root) =>
  progression.chords.map((symbol) => moveChord(parseChord(symbol)!, progression.key.root, root))

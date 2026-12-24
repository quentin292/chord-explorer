import { chordName, chordType, isDominant, isMinorish, type Chord } from '../theory/chords'
import { harmonicFunction } from '../theory/harmony'
import { pitchClass, transpose } from '../theory/notes'
import { fitsScale, keyName, scalePitchClasses, type Key } from '../theory/scales'

export type Tip = { text: string; article: string }

/** Conseils liés à l'accord choisi et, s'il y en a une, à la tonalité du morceau. */
export function tipsFor(chord: Chord, key?: Key): Tip[] {
  const { root, type } = chord
  const { formula, family } = chordType(type)
  const has = (...tokens: string[]) => tokens.every((token) => formula.includes(token))
  const to = (token: string, id: string) => chordName({ root: transpose(root, token), type: id })
  const tips: Tip[] = []
  if (type === 'm7') tips.push({ text: `Ajoute la neuvième (${transpose(root, '9')}) pour obtenir ${root}m9, plus enveloppant.`, article: 'extensions' }, { text: `Suivi de ${to('4', '7')}, il forme le début d’un ii V qui mène à ${to('b7', 'maj7')}.`, article: 'progressions' })
  else if (isDominant(type)) tips.push({ text: `Il veut descendre d’une quinte : essaie ${to('4', 'maj')} ou ${to('4', 'm')} juste après.`, article: 'sevenths' }, { text: `Tu peux le remplacer par ${to('b5', '7')} : même triton, basse à un demi-ton de l’arrivée.`, article: 'substitutions' })
  else if (type === 'dim' || type === 'dim7') tips.push({ text: `Il monte d’un demi-ton : essaie ${to('b2', 'maj')} ou ${to('b2', 'm')} juste après.`, article: 'diminished' })
  else if (type === 'm7b5') tips.push({ text: `En mineur, c’est le degré II : enchaîne avec ${to('4', '7')}, puis ${to('b7', 'm')}.`, article: 'minor' })
  else if (family === 'Suspendus') tips.push({ text: has('4') ? `La quarte (${transpose(root, '4')}) tend à descendre vers ${transpose(root, '3')} ou ${transpose(root, 'b3')} : fais suivre ${root} ou ${root}m.` : 'Sans tierce, il s’accorde avec une mélodie majeure ou mineure.', article: 'suspended' })
  else if (type === 'aug') tips.push({ text: `Sa quinte (${transpose(root, '#5')}) monte d’un demi-ton : ${to('4', 'maj')} arrive naturellement.`, article: 'augmented' })
  else if (type === 'maj') tips.push({ text: `Pour l’adoucir, ajoute la septième majeure (${transpose(root, '7')}) : ${root}maj7.`, article: 'sevenths' }, { text: `Son accord relatif, ${to('6', 'm')}, partage deux notes avec lui.`, article: 'substitutions' })
  else if (type === 'm') tips.push({ text: `La neuvième (${transpose(root, '9')}) le rend plus poignant : ${root}m(add9).`, article: 'suspended' }, { text: `Fais-le suivre de ${to('b6', 'maj7')} : trois notes restent en place.`, article: 'voice-leading' })
  else if (has('3', '7')) tips.push({ text: `Évite de tenir ${transpose(root, '4')} dans la mélodie : elle frotte avec la tierce. ${transpose(root, '#4')} donne une couleur lydienne.`, article: 'tensions' })
  else if (isMinorish(type)) tips.push({ text: 'Laisse de l’espace dans le grave : sa couleur vient des notes du haut.', article: 'voicings' })
  if (formula.length >= 5) tips.push({ text: `Accord de ${formula.length} notes : tu peux retirer la quinte ou confier la fondamentale à la basse.`, article: 'voicings' })

  if (key && !fitsScale(chord, key)) {
    const outside = formula.map((token) => transpose(root, token)).filter((note) => !scalePitchClasses(key).includes(pitchClass(note)))
    tips.push({ text: `${outside.join(' et ')} ${outside.length > 1 ? 'sortent' : 'sort'} de ${keyName(key)} : c’est ce qui attire l’oreille.`, article: 'borrowed' })
  }
  if (key && harmonicFunction(chord, key) === 'D' && !isDominant(type) && family !== 'Suspendus' && has('3')) tips.push({ text: `À cette place, il crée de la tension. Avec la septième mineure (${root}7), elle serait plus forte.`, article: 'functions' })
  return tips
}

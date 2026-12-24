import { interval, letterIndex, mod12, pitchClass, SPELLINGS, transpose } from './notes'

export type MoodId = 'melancholic' | 'sad' | 'dreamy' | 'dark' | 'nostalgic' | 'chill' | 'ambient' | 'romantic' | 'euphoric' | 'cinematic' | 'jazz' | 'experimental'
export type Chord = { root: string; type: string }
export type Family = 'Triades' | 'Suspendus' | 'Ajoutés et sixtes' | 'Septièmes' | 'Neuvièmes' | 'Onzièmes et treizièmes' | 'Dominantes altérées'
export type ChordType = {
  id: string
  symbol: string
  name: string
  formula: string[]
  family: Family
  difficulty: 1 | 2 | 3
  moods: MoodId[]
  character: string
  usage: string
}

const type = (id: string, symbol: string, name: string, formula: string, family: Family, difficulty: 1 | 2 | 3, moods: string, character: string, usage: string): ChordType =>
  ({ id, symbol, name, formula: formula.split(' '), family, difficulty, moods: moods.split(' ') as MoodId[], character, usage })

// Les ambiances sont des tendances d'usage, pas des règles : le contexte et le tempo comptent autant.
export const CHORD_TYPES: ChordType[] = [
  type('maj', '', 'Majeur', '1 3 5', 'Triades', 1, 'euphoric romantic cinematic', 'Stable, clair et affirmé.', 'Accord de repos en majeur (degré I). On le trouve aussi sur IV et V en majeur, et sur III, VI et VII en mineur.'),
  type('m', 'm', 'Mineur', '1 b3 5', 'Triades', 1, 'sad melancholic dark nostalgic', 'Stable mais plus sombre que le majeur : seule la tierce change.', 'Accord de repos en mineur (degré I). En majeur, il occupe les degrés II, III et VI.'),
  type('dim', 'dim', 'Diminué', '1 b3 b5', 'Triades', 2, 'dark cinematic experimental', 'Instable : il contient un triton, qui cherche à se résoudre.', "Degré VII en majeur, II en mineur. Il mène bien vers l’accord situé un demi-ton au-dessus de sa fondamentale."),
  type('aug', 'aug', 'Augmenté', '1 3 #5', 'Triades', 2, 'dreamy cinematic experimental', "Flottant : ses notes partagent l’octave en trois parties égales.", 'Accord de passage : sa quinte augmentée monte souvent d’un demi-ton. Il apparaît sur le degré III du mineur harmonique.'),
  type('5', '5', 'Quinte (power chord)', '1 5', 'Triades', 1, 'dark euphoric cinematic', 'Neutre et puissant : sans tierce, il n’est ni majeur ni mineur.', 'Pour épaissir une basse ou un synthé saturé sans brouiller le son.'),
  type('sus2', 'sus2', 'Suspendu 2', '1 2 5', 'Suspendus', 1, 'dreamy ambient chill', 'Ouvert et aérien : la seconde remplace la tierce.', 'Remplace un accord majeur ou mineur pour laisser l’ambiance indécise.'),
  type('sus4', 'sus4', 'Suspendu 4', '1 4 5', 'Suspendus', 1, 'dreamy ambient cinematic', 'En attente : la quarte tend à descendre vers la tierce.', 'Juste avant l’accord majeur ou mineur de même fondamentale, pour retarder l’arrivée.'),
  type('sus24', 'sus2sus4', 'Suspendu 2 et 4', '1 2 4 5', 'Suspendus', 2, 'ambient dreamy experimental', 'Très ouvert, sans couleur majeure ni mineure.', 'Nappes et introductions où l’on ne veut pas fixer la tonalité.'),
  type('7sus4', '7sus4', 'Septième suspendue', '1 4 5 b7', 'Suspendus', 2, 'chill ambient jazz', 'Une dominante adoucie, sans triton.', 'À la place de V7, ou juste avant lui, pour une arrivée plus souple.'),
  type('9sus4', '9sus4', 'Neuvième suspendue', '1 4 5 b7 9', 'Suspendus', 3, 'chill ambient jazz dreamy', 'Large et moderne, sans dureté.', 'Dominante douce. Équivaut à un accord mineur 7 joué sur la basse du degré V : Dm7 sur G donne G9sus4.'),
  type('13sus4', '13sus4', 'Treizième suspendue', '1 4 5 b7 9 13', 'Suspendus', 3, 'chill jazz ambient', 'Dominante très riche, mais sans tension agressive.', 'Dominante de soul, de gospel et de jazz moderne.'),
  type('add9', 'add9', 'Neuvième ajoutée', '1 3 5 9', 'Ajoutés et sixtes', 1, 'romantic dreamy euphoric nostalgic', 'Un majeur plus large et plus brillant.', 'Colore un I ou un IV en pop. Sans septième, contrairement au maj9.'),
  type('madd9', 'm(add9)', 'Mineur neuvième ajoutée', '1 b3 5 9', 'Ajoutés et sixtes', 1, 'melancholic sad cinematic nostalgic', 'Mineur poignant : la neuvième frotte à un demi-ton de la tierce.', 'Degré I ou IV en mineur, surtout au piano et en arpège.'),
  type('add11', 'add11', 'Onzième ajoutée', '1 3 5 11', 'Ajoutés et sixtes', 2, 'nostalgic romantic experimental', 'Dense : la onzième frotte avec la tierce majeure.', 'À espacer, en gardant tierce et onzième éloignées. Courant à la guitare.'),
  type('6', '6', 'Sixte', '1 3 5 6', 'Ajoutés et sixtes', 2, 'nostalgic jazz chill', 'Majeur doux, à la couleur rétro.', 'Remplace maj7 sur I ou IV, surtout si la mélodie joue la fondamentale. Mêmes notes qu’un mineur 7 une tierce mineure plus bas : C6 et Am7.'),
  type('m6', 'm6', 'Mineur sixte', '1 b3 5 6', 'Ajoutés et sixtes', 2, 'melancholic dark jazz cinematic', 'Mineur trouble : il contient un triton.', 'Degré I ou IV en mineur. Mêmes notes qu’un m7b5 une tierce mineure plus bas : Cm6 et Am7b5.'),
  type('69', '6/9', 'Sixte neuvième', '1 3 5 6 9', 'Ajoutés et sixtes', 2, 'chill jazz nostalgic', 'Majeur ouvert et détendu, sans demi-ton.', 'Accord final ou I coloré. Ses notes forment la gamme pentatonique majeure.'),
  type('m69', 'm6/9', 'Mineur sixte neuvième', '1 b3 5 6 9', 'Ajoutés et sixtes', 3, 'jazz melancholic chill', 'Mineur raffiné, à la couleur dorienne.', 'Accord de repos mineur en jazz et en neo-soul.'),
  type('mb6', 'm(b6)', 'Mineur sixte mineure', '1 b3 5 b6', 'Ajoutés et sixtes', 2, 'dark cinematic sad', 'Tendu et mystérieux : la sixte mineure frotte avec la quinte.', 'Musique de film. Mêmes notes qu’un maj7 une tierce majeure plus bas : Cm(b6) et Abmaj7.'),
  type('maj7', 'maj7', 'Majeur 7', '1 3 5 7', 'Septièmes', 1, 'dreamy romantic chill nostalgic jazz', 'Doux et rêveur : la septième majeure frotte légèrement avec la fondamentale.', 'Degrés I et IV en majeur, III et VI en mineur.'),
  type('m7', 'm7', 'Mineur 7', '1 b3 5 b7', 'Septièmes', 1, 'chill melancholic nostalgic jazz', 'Mineur adouci, plus rond que la triade.', 'Degrés II, III et VI en majeur, I, IV et V en mineur. Au degré II, il prépare V7.'),
  type('7', '7', 'Dominante 7', '1 3 5 b7', 'Septièmes', 1, 'jazz nostalgic euphoric', 'Tendu : le triton entre tierce et septième appelle une résolution.', 'Degré V : il se résout une quinte plus bas, G7 vers C. En blues, on le joue aussi sur I et IV, sans résolution.'),
  type('m7b5', 'm7b5', 'Demi-diminué', '1 b3 b5 b7', 'Septièmes', 2, 'dark melancholic jazz cinematic', 'Sombre et instable, moins tranchant que le diminué 7.', 'Degré II en mineur, avant V7. Aussi degré VII en majeur.'),
  type('dim7', 'dim7', 'Diminué 7', '1 b3 b5 bb7', 'Septièmes', 2, 'dark cinematic experimental', 'Très tendu et symétrique : une tierce mineure entre chaque note.', 'Mène un demi-ton plus haut. Chacune de ses quatre notes peut jouer le rôle de sensible.'),
  type('mmaj7', 'm(maj7)', 'Mineur majeur 7', '1 b3 5 7', 'Septièmes', 3, 'dark cinematic experimental', 'Inquiétant : une base mineure avec une septième majeure.', 'Degré I du mineur harmonique ou mélodique. Souvent un passage entre Cm et Cm7.'),
  type('maj7#5', 'maj7#5', 'Majeur 7 quinte augmentée', '1 3 #5 7', 'Septièmes', 3, 'dreamy experimental cinematic', 'Lumineux mais irréel.', 'Degré III du mineur harmonique et mélodique.'),
  type('maj7b5', 'maj7b5', 'Majeur 7 quinte diminuée', '1 3 b5 7', 'Septièmes', 3, 'experimental dreamy cinematic', 'Étrange et suspendu.', 'Couleur lydienne sans quinte juste, sur I ou IV.'),
  type('dimmaj7', 'dim(maj7)', 'Diminué majeur 7', '1 b3 b5 7', 'Septièmes', 3, 'dark experimental', 'Très dissonant.', 'Retarde un dim7 : la septième majeure descend ensuite.'),
  type('maj9', 'maj9', 'Majeur 9', '1 3 5 7 9', 'Neuvièmes', 2, 'dreamy romantic chill ambient', 'Ample et lumineux.', 'Degrés I et IV en majeur, VI en mineur.'),
  type('m9', 'm9', 'Mineur 9', '1 b3 5 b7 9', 'Neuvièmes', 2, 'chill melancholic romantic jazz', 'Mineur riche et enveloppant.', 'Degrés II et VI en majeur, I et IV en mineur. Très présent en R&B et en house.'),
  type('9', '9', 'Dominante 9', '1 3 5 b7 9', 'Neuvièmes', 2, 'jazz chill euphoric', 'Dominante plus ronde que 7.', 'Degré V en majeur. Incontournable du funk.'),
  type('mmaj9', 'm(maj9)', 'Mineur majeur 9', '1 b3 5 7 9', 'Neuvièmes', 3, 'dark cinematic jazz', 'Élégant et inquiétant.', 'Accord de repos en mineur mélodique, typique du film noir.'),
  type('m9b5', 'm9b5', 'Demi-diminué 9', '1 b3 b5 b7 9', 'Neuvièmes', 3, 'dark jazz melancholic', 'Demi-diminué plus chantant.', 'Degré VI du mineur mélodique, ou II en mineur dans un style moderne.'),
  type('m7add11', 'm7(11)', 'Mineur 7 onzième', '1 b3 5 b7 11', 'Onzièmes et treizièmes', 2, 'chill ambient nostalgic', 'Ouvert et profond.', 'Ses notes forment la gamme pentatonique mineure : la mélodie y tombe toujours juste.'),
  type('m11', 'm11', 'Mineur 11', '1 b3 5 b7 9 11', 'Onzièmes et treizièmes', 3, 'chill ambient jazz dreamy', 'Large, moderne et très stable.', 'Degré II en majeur, I et IV en mineur. À étaler sur deux mains.'),
  type('11', '11', 'Onzième', '1 3 5 b7 9 11', 'Onzièmes et treizièmes', 3, 'jazz chill experimental', 'Dominante épaisse : tierce et onzième frottent.', 'En pratique, on retire souvent la tierce, ce qui donne un 9sus4.'),
  type('maj9#11', 'maj9#11', 'Majeur 9 onzième augmentée', '1 3 5 7 9 #11', 'Onzièmes et treizièmes', 3, 'dreamy cinematic ambient', 'Couleur lydienne, flottante et brillante.', 'Degré IV en majeur, ou I en mode lydien.'),
  type('maj7#11', 'maj7#11', 'Majeur 7 onzième augmentée', '1 3 5 7 #11', 'Onzièmes et treizièmes', 3, 'dreamy cinematic ambient', 'Lydien : lumineux, avec une légère étrangeté.', 'Degré IV en majeur. La onzième augmentée évite le frottement de la onzième juste avec la tierce.'),
  type('13', '13', 'Dominante 13', '1 3 5 b7 9 13', 'Onzièmes et treizièmes', 3, 'jazz chill euphoric', 'Dominante pleine et chaleureuse.', 'Degré V en majeur. La onzième fait partie de l’accord théorique, mais on l’omet car elle frotte avec la tierce.'),
  type('m13', 'm13', 'Mineur 13', '1 b3 5 b7 9 13', 'Onzièmes et treizièmes', 3, 'jazz chill dreamy', 'Mineur dorien, riche et lumineux.', 'Degré II en majeur, ou I en mode dorien. Onzième omise ici, mais possible.'),
  type('maj13', 'maj13', 'Majeur 13', '1 3 5 7 9 13', 'Onzièmes et treizièmes', 3, 'romantic jazz dreamy', 'Majeur très riche et apaisé.', 'Degrés I et IV en majeur. La onzième juste est omise car elle frotte avec la tierce.'),
  type('7#5', '7#5', 'Septième quinte augmentée', '1 3 #5 b7', 'Dominantes altérées', 2, 'jazz dark experimental', 'Dominante tendue vers le haut.', 'V7 avant un accord mineur : la quinte augmentée est aussi la tierce mineure du I.'),
  type('7b5', '7b5', 'Septième quinte diminuée', '1 3 b5 b7', 'Dominantes altérées', 3, 'jazz dark experimental', 'Ambigu : il contient deux tritons.', 'Son substitut tritonique a exactement les mêmes notes : C7b5 et Gb7b5.'),
  type('7b9', '7b9', 'Septième neuvième mineure', '1 3 5 b7 b9', 'Dominantes altérées', 2, 'dark jazz cinematic melancholic', 'Dominante dramatique.', 'V7 en mineur. Sans sa fondamentale, il devient un accord diminué 7.'),
  type('7#9', '7#9', 'Septième neuvième augmentée', '1 3 5 b7 #9', 'Dominantes altérées', 3, 'dark euphoric jazz experimental', 'Rugueux : tierces majeure et mineure s’y affrontent.', 'Dominante de funk, de rock et de blues, parfois jouée comme accord de repos.'),
  type('7#11', '7#11', 'Septième onzième augmentée', '1 3 5 b7 #11', 'Dominantes altérées', 3, 'jazz dreamy experimental', 'Dominante brillante, moins pressée de se résoudre.', 'Substitut tritonique de V7, ou bVII7. Couleur lydienne dominante.'),
  type('9#11', '9#11', 'Neuvième onzième augmentée', '1 3 5 b7 9 #11', 'Dominantes altérées', 3, 'jazz dreamy experimental', 'Large et moderne.', 'Même emploi que 7#11, avec une neuvième en plus.'),
  type('7b13', '7b13', 'Septième treizième mineure', '1 3 5 b7 b13', 'Dominantes altérées', 3, 'dark jazz melancholic', 'Dominante sombre et lourde.', 'V7 en mineur. À espacer : quinte et treizième mineure frottent.'),
  type('7alt', '7alt', 'Dominante altérée', '1 3 b7 #9 b13', 'Dominantes altérées', 3, 'jazz dark experimental', 'Tension maximale avant la résolution.', '« Altéré » laisse le choix entre b9, #9, b5 et #5. La version proposée ici est #9 et b13, sans quinte.'),
]

const BY_ID = new Map(CHORD_TYPES.map((t) => [t.id, t]))
export function chordType(id: string): ChordType {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Type d’accord inconnu : ${id}`)
  return found
}

export const chordName = ({ root, type }: Chord) => root + chordType(type).symbol
export const chordNotes = ({ root, type }: Chord) => chordType(type).formula.map((token) => transpose(root, token))
export const chordPitchClasses = ({ root, type }: Chord) => chordType(type).formula.map((token) => mod12(pitchClass(root) + interval(token).semitones))
export const isMinorish = (typeId: string) => chordType(typeId).formula.includes('b3')
/** Accord à triton entre tierce majeure et septième mineure : il pousse à la résolution. */
export const isDominant = (typeId: string) => ['3', 'b7'].every((token) => chordType(typeId).formula.includes(token))

const ALIASES: Record<string, string> = {
  M: 'maj', maj: 'maj', min: 'm', mi: 'm', '-': 'm', o: 'dim', '°': 'dim', '+': 'aug', sus: 'sus4',
  M7: 'maj7', Maj7: 'maj7', ma7: 'maj7', Δ: 'maj7', Δ7: 'maj7', '7M': 'maj7', min7: 'm7', mi7: 'm7', '-7': 'm7',
  ø: 'm7b5', ø7: 'm7b5', 'min7b5': 'm7b5', '-7b5': 'm7b5', o7: 'dim7', '°7': 'dim7', mM7: 'mmaj7', mMaj7: 'mmaj7',
  M9: 'maj9', Maj9: 'maj9', min9: 'm9', '-9': 'm9', M13: 'maj13', min11: 'm11', '-11': 'm11', '+7': '7#5', '7+': '7#5', aug7: '7#5', add2: 'add9', '7sus': '7sus4', '9sus': '9sus4', '13sus': '13sus4', ma9: 'maj9', minmaj7: 'mmaj7', dim7M: 'dimmaj7', m7add11: 'm7add11', min6: 'm6', '-6': 'm6', alt: '7alt',
}

export function parseChord(text: string): Chord | null {
  // « C/E » : la note de basse ne change pas le nom de l'accord.
  const match = /^([A-G])(##?|bb?)?(.*)$/.exec(text.trim().replaceAll('♯', '#').replaceAll('♭', 'b').replace(/\/[A-G][#b]?$/, ''))
  if (!match) return null
  const suffix = match[3].replace(/[()\s]/g, '')
  const found = CHORD_TYPES.find((t) => t.symbol.replace(/[()]/g, '') === suffix)?.id ?? (Object.hasOwn(ALIASES, suffix) ? ALIASES[suffix] : undefined)
  return found ? { root: match[1] + (match[2] ?? ''), type: found } : null
}

/** Graphie la plus lisible d'une fondamentale : C#m plutôt que Dbm, mais Db plutôt que C#. */
export function spellRoot(pc: number, typeId: string): string {
  const cost = (root: string) => chordNotes({ root, type: typeId }).join('').replace(/[A-G]/g, '').length
  return SPELLINGS[pc].reduce((best, root) => (cost(root) < cost(best) ? root : best))
}

export type Detected = Chord & { bass: number; exact: boolean; score: number }

/** Accords possibles pour un ensemble de touches, du plus au moins probable. */
export function detectChords(midis: number[]): Detected[] {
  const played = new Set(midis.map(mod12))
  if (played.size < 2) return []
  const bass = mod12(Math.min(...midis))
  const results: Detected[] = []
  for (const pc of played) {
    for (const { id, formula, difficulty } of CHORD_TYPES) {
      // Cm(b6) et Abmaj7 ont les mêmes notes : on garde le nom que tout le monde emploie.
      if (id === 'mb6') continue
      const expected = formula.map((token) => mod12(pc + interval(token).semitones))
      const extra = [...played].filter((p) => !expected.includes(p)).length
      const missing = formula.filter((_, i) => !played.has(expected[i]))
      // La quinte juste s'omet couramment dans les accords de quatre notes et plus.
      const omittedFifth = formula.length > 3 && missing.length === 1 && missing[0] === '5'
      const score = -3 * extra - 2 * missing.length + (pc === bass ? 1.5 : 0) - difficulty / 10
      if (score > -4) results.push({ root: spellRoot(pc, id), type: id, bass, exact: !extra && (!missing.length || omittedFifth), score })
    }
  }
  return results.sort((a, b) => b.score - a.score)
}

export type VoicingId = 'close' | 'open' | 'drop2' | 'drop3' | 'shell' | 'rootless' | 'bass'
export const VOICINGS: Record<VoicingId, { name: string; description: string }> = {
  close: { name: 'Serré', description: 'Notes les plus proches possible.' },
  open: { name: 'Ouvert', description: 'Une note sur deux monte d’une octave.' },
  drop2: { name: 'Drop 2', description: 'La deuxième note en partant du haut descend d’une octave.' },
  drop3: { name: 'Drop 3', description: 'La troisième note en partant du haut descend d’une octave.' },
  shell: { name: 'Essentiel', description: 'Fondamentale, tierce et septième (ou sixte) seulement.' },
  rootless: { name: 'Sans fondamentale', description: 'La basse joue la fondamentale à ta place.' },
  bass: { name: 'Basse et accord', description: 'Fondamentale ajoutée une octave plus bas.' },
}

export function voicingsFor(typeId: string): VoicingId[] {
  const { formula } = chordType(typeId)
  const degrees = formula.map((token) => interval(token).degree)
  const shell = degrees.includes(3) && (degrees.includes(7) || degrees.includes(6))
  return (Object.keys(VOICINGS) as VoicingId[]).filter((id) =>
    id === 'shell' ? shell : ['drop2', 'drop3', 'rootless'].includes(id) ? formula.length >= 4 : true)
}

export type Placement = { octave: number; inversion: number; voicing: VoicingId }

/** Touches MIDI d'un accord, de la plus grave à la plus aiguë. */
export function voiceChord(chord: Chord, { octave, inversion, voicing }: Placement): number[] {
  const { formula } = chordType(chord.type)
  const usable = voicingsFor(chord.type).includes(voicing) ? voicing : 'close'
  let tokens = formula
  if (usable === 'shell') {
    const seventh = formula.some((token) => interval(token).degree === 7) ? 7 : 6
    tokens = formula.filter((token) => [1, 3, seventh].includes(interval(token).degree))
  }
  if (usable === 'rootless') tokens = formula.slice(1)

  const tones = tokens.map((token) => interval(token).semitones)
  const turn = inversion % tones.length
  // La note choisie passe à la basse, les notes plus graves montent d'une octave.
  const low = turn === 0 ? tones[0] : tones[turn] % 12
  let keys = tones.map((tone, i) => (i === turn ? low : tone > low ? tone : tone + 12)).sort((a, b) => a - b)

  if (usable === 'open') keys = keys.map((key, i) => (i % 2 ? key + 12 : key))
  if (usable === 'drop2') keys[keys.length - 2] -= 12
  if (usable === 'drop3') keys[keys.length - 3] -= 12
  if (usable === 'bass') keys.push(-12)

  let base = 12 * (octave + 1) + letterBase(chord.root)
  while (base + Math.max(...keys) > 127) base -= 12
  while (base + Math.min(...keys) < 0) base += 12
  return [...new Set(keys.map((key) => base + key))].sort((a, b) => a - b)
}

// Cb4 est sous C4 et B#4 au-dessus de B4 : on part de la lettre, pas de la hauteur ramenée à l'octave.
const letterBase = (root: string) => {
  const natural = pitchClass('CDEFGAB'[letterIndex(root)])
  return natural + mod12(pitchClass(root) - natural + 6) - 6
}

export const inversionCount = (chord: Chord, voicing: VoicingId) =>
  !voicingsFor(chord.type).includes(voicing) ? chordType(chord.type).formula.length : voicing === 'shell' ? 3 : chordType(chord.type).formula.length - (voicing === 'rootless' ? 1 : 0)

/** Placement qui redonne le mieux les touches jouées. */
export function placementOf(chord: Chord, keys: number[], octave: number): Placement {
  let best: Placement = { octave, inversion: 0, voicing: 'close' }
  let bestCost = Infinity
  for (const voicing of voicingsFor(chord.type)) for (let inversion = 0; inversion < inversionCount(chord, voicing); inversion++) for (let o = 1; o <= 7; o++) {
    const candidate = voiceChord(chord, { octave: o, inversion, voicing })
    const cost = candidate.filter((k) => !keys.includes(k)).length + keys.filter((k) => !candidate.includes(k)).length + Math.abs(candidate[0] - keys[0]) / 100
    if (cost < bestCost) [best, bestCost] = [{ octave: o, inversion, voicing }, cost]
  }
  return best
}

/** Déplacement total des voix entre deux accords, en demi-tons. */
export const movement = (from: number[], to: number[]) =>
  to.reduce((sum, key) => sum + Math.min(...from.map((other) => Math.abs(other - key))), 0) +
  from.reduce((sum, key) => sum + Math.min(...to.map((other) => Math.abs(other - key))), 0)

/** Placement qui bouge le moins les doigts depuis l'accord précédent (conduite des voix). */
export function smoothPlacement(previous: number[], chord: Chord, voicing: VoicingId, octave: number): Placement {
  let best: Placement = { octave, inversion: 0, voicing }
  let bestCost = Infinity
  for (const candidateOctave of [octave - 1, octave, octave + 1]) {
    for (let inversion = 0; inversion < inversionCount(chord, voicing); inversion++) {
      const placement = { octave: candidateOctave, inversion, voicing }
      const keys = voiceChord(chord, placement)
      // Au-delà d'une quinte autour du milieu de l'octave demandée, on ramène l'accord : sans cela il dérive.
      const drift = Math.abs(keys.reduce((a, b) => a + b, 0) / keys.length - (12 * (octave + 1) + 7))
      const cost = movement(previous, keys) + 2 * Math.max(0, drift - 7)
      if (cost < bestCost) [best, bestCost] = [placement, cost]
    }
  }
  return best
}

/** Accords qui partagent le plus de notes avec celui-ci. */
export function similarChords(chord: Chord, limit = 8): (Chord & { common: number })[] {
  const own = chordPitchClasses(chord)
  const results: (Chord & { common: number; distance: number })[] = []
  for (let pc = 0; pc < 12; pc++) {
    for (const { id, difficulty } of CHORD_TYPES) {
      const root = pc === pitchClass(chord.root) ? chord.root : spellRoot(pc, id)
      if (root === chord.root && id === chord.type) continue
      const other = chordPitchClasses({ root, type: id })
      const common = other.filter((p) => own.includes(p)).length
      const distance = own.length + other.length - 2 * common
      if (common >= 2 && distance <= 2) results.push({ root, type: id, common, distance: distance + difficulty / 10 })
    }
  }
  return results.sort((a, b) => a.distance - b.distance).slice(0, limit).map(({ root, type, common }) => ({ root, type, common }))
}

import type { Example } from './library'

export type Exercise =
  | { kind: 'choice'; question: string; options: string[]; answer: number; explain: string }
  /** À jouer au clavier, dans n'importe quelle octave. `ordered` : dans l'ordre donné. */
  | { kind: 'play'; question: string; notes: string[]; ordered?: boolean; explain: string }
export type Level = 1 | 2 | 3
export const LEVELS: Record<Level, string> = { 1: 'Débutant', 2: 'Intermédiaire', 3: 'Avancé' }
export type Lesson = { id: string; level: Level; title: string; goal: string; steps: { text: string; example?: Example }[]; exercises: Exercise[]; article: string }

const chords = (symbols: string, caption: string): Example => ({ kind: 'chords', chords: symbols.split(' '), caption })
const notes = (list: number[], caption: string, together = false): Example => ({ kind: 'notes', notes: list, caption, together })
const scale = (root: string, id: string, caption: string): Example => ({ kind: 'scale', key: { root, scale: id }, caption })
const choice = (question: string, options: string[], answer: number, explain: string): Exercise => ({ kind: 'choice', question, options, answer, explain })
const play = (question: string, list: string, explain: string, ordered = false): Exercise => ({ kind: 'play', question, notes: list.split(' '), explain, ordered })

export const LESSONS: Lesson[] = [
  // ---- Débutant
  {
    id: 'l-notes', level: 1, title: 'Les notes', goal: 'Trouver n’importe quelle note sur le clavier.', article: 'notes',
    steps: [
      { text: 'Le clavier répète un groupe de sept touches blanches : C, D, E, F, G, A, B. En français : do, ré, mi, fa, sol, la, si.', example: notes([60, 62, 64, 65, 67, 69, 71], 'C D E F G A B') },
      { text: 'Pour te repérer, regarde les touches noires. Elles vont par groupes de deux et de trois. C est la blanche juste à gauche du groupe de deux.', example: notes([60], 'C, à gauche des deux noires') },
      { text: 'Une touche noire porte deux noms. Entre C et D, elle s’appelle C# (C dièse, un cran plus haut que C) ou Db (D bémol, un cran plus bas que D).', example: notes([61], 'C# ou Db : la même touche') },
    ],
    exercises: [
      play('Joue un C.', 'C', 'C se trouve juste à gauche d’un groupe de deux touches noires.'),
      play('Joue F, puis A.', 'F A', 'F est à gauche du groupe de trois noires. A est entre la deuxième et la troisième noire de ce groupe.', true),
      choice('Quel autre nom porte la touche F# ?', ['Gb', 'Fb', 'E#', 'Ab'], 0, 'F# est un cran au-dessus de F et un cran sous G : c’est donc aussi Gb.'),
    ],
  },
  {
    id: 'l-octaves', level: 1, title: 'Les octaves', goal: 'Comprendre pourquoi une note revient plus haut.', article: 'notes',
    steps: [
      { text: 'Joue un C, puis le C suivant vers la droite. C’est la même note, en plus aigu. Cet écart s’appelle une octave.', example: notes([48, 60, 72], 'Trois C') },
      { text: 'On numérote les octaves. Le C du milieu du piano s’appelle C4. FL Studio l’appelle C5, mais le son est le même.', example: notes([60], 'Le C du milieu') },
      { text: 'Changer un accord d’octave garde ses notes et change son poids : plus grave, il est plus sombre ; plus aigu, plus léger.', example: notes([48, 52, 55, 72, 76, 79], 'C majeur grave, puis aigu') },
    ],
    exercises: [
      choice('Combien de touches, noires comprises, faut-il monter pour atteindre l’octave ?', ['7', '8', '12', '10'], 2, 'Il y a douze touches différentes. La douzième au-dessus de C est le C suivant.'),
      choice('Que change-t-on en jouant un accord une octave plus bas ?', ['Son nom', 'Ses notes', 'Son registre', 'Sa tonalité'], 2, 'Le nom et les notes restent identiques. Seule la hauteur générale change.'),
    ],
  },
  {
    id: 'l-steps', level: 1, title: 'Demi-tons et tons', goal: 'Mesurer la distance entre deux notes.', article: 'notes',
    steps: [
      { text: 'Le demi-ton est le plus petit pas du clavier : d’une touche à sa voisine immédiate, noire ou blanche.', example: notes([60, 61], 'Un demi-ton : C, C#') },
      { text: 'Deux demi-tons font un ton.', example: notes([60, 62], 'Un ton : C, D') },
      { text: 'Attention : entre E et F, et entre B et C, il n’y a pas de touche noire. L’écart n’est que d’un demi-ton.', example: notes([64, 65, 71, 72], 'E F, puis B C') },
    ],
    exercises: [
      play('Joue G, puis la note un demi-ton au-dessus.', 'G G#', 'La touche voisine de G vers la droite est noire : G#, aussi appelée Ab.', true),
      play('Joue E, puis la note un ton au-dessus.', 'E F#', 'De E à F, il y a un demi-ton. Il en faut un de plus : F#.', true),
      choice('Quel écart sépare B et C ?', ['Un ton', 'Un demi-ton', 'Une octave', 'Un ton et demi'], 1, 'Aucune touche noire ne les sépare : c’est un demi-ton.'),
    ],
  },
  {
    id: 'l-intervals', level: 1, title: 'Les intervalles', goal: 'Reconnaître la tierce et la quinte.', article: 'intervals',
    steps: [
      { text: 'Un intervalle est la distance entre deux notes. On compte les lettres, départ et arrivée compris : C D E donne une tierce.', example: notes([60, 64], 'Tierce : de C à E') },
      { text: 'La tierce existe en deux tailles. Majeure : 4 demi-tons, claire. Mineure : 3 demi-tons, plus sombre.', example: notes([60, 64, 60, 63], 'C E, puis C Eb') },
      { text: 'La quinte juste mesure 7 demi-tons. Elle est très stable : c’est la charpente des accords.', example: notes([60, 67], 'Quinte juste : C et G', true) },
    ],
    exercises: [
      play('Joue une quinte juste : D et sa quinte.', 'D A', 'De D, compte 7 demi-tons : tu arrives sur A.'),
      play('Joue une tierce mineure à partir de A.', 'A C', 'Trois demi-tons au-dessus de A se trouve C.'),
      choice('Combien de demi-tons dans une tierce majeure ?', ['3', '4', '5', '7'], 1, 'La tierce majeure a 4 demi-tons, la mineure 3.'),
    ],
  },
  {
    id: 'l-major', level: 1, title: 'L’accord majeur', goal: 'Construire un accord majeur partout.', article: 'triads',
    steps: [
      { text: 'Un accord, ce sont plusieurs notes jouées ensemble. L’accord majeur en a trois : la fondamentale, la tierce majeure et la quinte juste.', example: chords('C', 'C majeur : C E G') },
      { text: 'La recette en demi-tons : pars de la fondamentale, monte de 4, puis encore de 3. Elle fonctionne depuis n’importe quelle touche.', example: chords('G', 'G majeur : G B D') },
      { text: 'Certains accords ont des touches noires. D majeur contient F#, car il faut 4 demi-tons au-dessus de D.', example: chords('D', 'D majeur : D F# A') },
    ],
    exercises: [
      play('Joue C majeur.', 'C E G', 'C, puis 4 demi-tons jusqu’à E, puis 3 jusqu’à G.'),
      play('Joue F majeur.', 'F A C', 'F, 4 demi-tons jusqu’à A, 3 jusqu’à C.'),
      play('Joue A majeur.', 'A C# E', 'La tierce majeure de A est C#, une touche noire.'),
    ],
  },
  {
    id: 'l-minor', level: 1, title: 'L’accord mineur', goal: 'Passer de majeur à mineur avec une seule note.', article: 'triads',
    steps: [
      { text: 'Prends un accord majeur et descends la note du milieu d’un demi-ton : il devient mineur.', example: chords('C Cm', 'C majeur, puis C mineur') },
      { text: 'La recette devient 3 demi-tons, puis 4. La quinte ne bouge pas.', example: chords('Am', 'A mineur : A C E') },
      { text: 'On ajoute un petit « m » au nom : Am, Dm, Cm. Sans « m », l’accord est majeur.', example: chords('Am Dm Em', 'Trois accords mineurs sur touches blanches') },
    ],
    exercises: [
      play('Joue D mineur.', 'D F A', 'D, 3 demi-tons jusqu’à F, 4 jusqu’à A.'),
      play('Joue C mineur.', 'C Eb G', 'Le E de C majeur descend sur Eb.'),
      choice('Quelle note change entre E majeur et E mineur ?', ['E', 'G# devient G', 'B devient Bb', 'Toutes'], 1, 'Seule la tierce change : G# descend sur G.'),
    ],
  },
  {
    id: 'l-scales', level: 1, title: 'Les gammes', goal: 'Jouer une gamme majeure et une gamme mineure.', article: 'scales',
    steps: [
      { text: 'Une gamme est une sélection de notes qui vont bien ensemble. Celle de C majeur n’a que des touches blanches.', example: scale('C', 'major', 'C majeur') },
      { text: 'Son dessin : ton, ton, demi-ton, ton, ton, ton, demi-ton. En partant de G, il faut donc un F#.', example: scale('G', 'major', 'G majeur') },
      { text: 'La gamme mineure naturelle de A utilise aussi seulement les touches blanches, mais elle part de A et s’y repose.', example: scale('A', 'minor', 'A mineur') },
      { text: 'Les accords d’un morceau viennent en général d’une seule gamme. C’est pour cela qu’ils s’accordent.', example: chords('C Am F G', 'Quatre accords de C majeur') },
    ],
    exercises: [
      play('Joue la gamme de C majeur en montant, de C à B.', 'C D E F G A B', 'Toutes les touches blanches, dans l’ordre.', true),
      play('Joue les cinq premières notes de A mineur.', 'A B C D E', 'A mineur naturel n’utilise que des touches blanches.', true),
      choice('Quelle note de G majeur est une touche noire ?', ['C#', 'F#', 'Bb', 'Aucune'], 1, 'Pour garder un demi-ton entre la septième note et G, F devient F#.'),
    ],
  },
  // ---- Intermédiaire
  {
    id: 'l-sevenths', level: 2, title: 'Les accords de septième', goal: 'Distinguer maj7, 7 et m7.', article: 'sevenths',
    steps: [
      { text: 'Ajoute une quatrième note au-dessus de la quinte. À un demi-ton sous l’octave, c’est la septième majeure : l’accord devient maj7, doux et rêveur.', example: chords('C Cmaj7', 'C, puis Cmaj7') },
      { text: 'Un ton sous l’octave, c’est la septième mineure. Sur un accord majeur, on obtient C7, qui demande une suite.', example: chords('C7 F', 'C7 se pose sur F') },
      { text: 'Sur un accord mineur, la septième mineure donne Cm7 : rond et détendu.', example: chords('Cm Cm7', 'Cm, puis Cm7') },
    ],
    exercises: [
      play('Joue Cmaj7.', 'C E G B', 'C majeur plus B, à un demi-ton sous l’octave.'),
      play('Joue Am7.', 'A C E G', 'A mineur plus G, à un ton sous l’octave.'),
      choice('Lequel de ces accords crée le plus d’attente ?', ['Cmaj7', 'Cm7', 'G7', 'C'], 2, 'G7 contient le triton B et F, qui appelle une résolution vers C.'),
    ],
  },
  {
    id: 'l-ninths', level: 2, title: 'Les accords de neuvième', goal: 'Ajouter la neuvième et connaître la différence avec add9.', article: 'extensions',
    steps: [
      { text: 'La neuvième est la note deux demi-tons au-dessus de la fondamentale, une octave plus haut. Pour C, c’est D.', example: notes([60, 74], 'C et sa neuvième, D') },
      { text: 'Un accord 9 contient aussi la septième. Cm9 : C Eb G Bb D.', example: chords('Cm7 Cm9', 'Cm7, puis Cm9') },
      { text: 'Sans septième, on écrit add9. Cadd9 : C E G D. Plus simple, très utilisé en pop.', example: chords('C Cadd9 Cmaj9', 'C, Cadd9, Cmaj9') },
    ],
    exercises: [
      play('Joue Cadd9.', 'C E G D', 'C majeur avec D, sans septième.'),
      play('Joue Dm9.', 'D F A C E', 'Dm7 plus sa neuvième, E.'),
      choice('Quelle note sépare Cadd9 de Cmaj9 ?', ['B', 'Bb', 'D', 'A'], 0, 'Cmaj9 contient la septième majeure B. Cadd9 n’a pas de septième.'),
    ],
  },
  {
    id: 'l-inversions', level: 2, title: 'Les renversements', goal: 'Changer la note de basse sans changer d’accord. On dit aussi « inversion ».', article: 'inversions',
    steps: [
      { text: 'C majeur peut s’écrire C E G, E G C ou G C E. Ce sont trois positions du même accord, appelées renversements.', example: notes([60, 64, 67, 64, 67, 72, 67, 72, 76], 'Les trois positions de C') },
      { text: 'Les renversements rapprochent les accords. De C (C E G) à F, joue C F A : une note reste, les deux autres montent à peine.', example: notes([60, 64, 67, 60, 65, 69], 'C, puis F/C') },
      { text: 'Ils servent aussi à la basse. C, C/E, F donne une basse qui monte : C, E, F.', example: notes([48, 60, 64, 67, 52, 60, 67, 72, 53, 60, 65, 69], 'Basse C, E, F') },
    ],
    exercises: [
      choice('Dans C/E, quelle note est à la basse ?', ['C', 'E', 'G', 'B'], 1, 'La lettre après la barre donne la basse.'),
      play('Joue Am en premier renversement, de bas en haut.', 'C E A', 'La tierce C passe à la basse, puis E et A.', true),
      choice('Combien de positions a un accord de quatre notes ?', ['2', '3', '4', '5'], 2, 'Chaque note peut passer à la basse : la position fondamentale et trois renversements.'),
    ],
  },
  {
    id: 'l-voicings', level: 2, title: 'Les voicings', goal: 'Espacer un accord pour qu’il respire.', article: 'voicings',
    steps: [
      { text: 'Un voicing est la répartition des notes d’un accord. Serrées, elles sonnent compactes. Écartées, elles sonnent larges.', example: notes([60, 64, 67, 71], 'Cmaj7 serré', true) },
      { text: 'Le même accord en drop 2 : la deuxième note en partant du haut descend d’une octave.', example: notes([55, 60, 64, 71], 'Cmaj7 en drop 2', true) },
      { text: 'Dans le grave, laisse de la place. Fondamentale seule en bas, le reste au milieu du clavier.', example: notes([36, 60, 64, 71, 74], 'Cmaj9 sur deux mains', true) },
      { text: 'Pour aller à l’essentiel, garde la fondamentale, la tierce et la septième. L’accord reste reconnaissable.', example: notes([48, 64, 71], 'Cmaj7 sans quinte', true) },
    ],
    exercises: [
      choice('Quelle note peut-on retirer sans perdre la couleur de Cm7 ?', ['C', 'Eb', 'G', 'Bb'], 2, 'G, la quinte juste, apporte peu de couleur. Eb et Bb définissent l’accord.'),
      play('Joue l’essentiel de Dm7 : fondamentale, tierce, septième.', 'D F C', 'D, F et C. La quinte A est retirée.'),
      choice('Pourquoi éviter les tierces serrées dans le grave ?', ['Elles sont fausses', 'Elles deviennent boueuses', 'Elles changent la tonalité', 'Elles sont trop fortes'], 1, 'Dans le grave, les notes proches se brouillent entre elles.'),
    ],
  },
  {
    id: 'l-progressions', level: 2, title: 'Les progressions', goal: 'Assembler quatre accords qui tournent bien.', article: 'progressions',
    steps: [
      { text: 'Une progression est une suite d’accords. On numérote les accords de la gamme en chiffres romains : en C majeur, I = C, IV = F, V = G, vi = Am.', example: chords('C F G Am', 'I, IV, V, vi') },
      { text: 'Avec ces quatre accords, on écrit déjà des centaines de chansons. L’ordre I V vi IV est l’un des plus courants.', example: chords('C G Am F', 'I V vi IV') },
      { text: 'Change le départ et l’ambiance change : vi IV I V commence dans le mineur.', example: chords('Am F C G', 'vi IV I V') },
      { text: 'Les chiffres permettent de transposer. En G majeur, I V vi IV devient G D Em C.', example: chords('G D Em C', 'La même, en G majeur') },
    ],
    exercises: [
      choice('En C majeur, quel accord est le degré IV ?', ['D', 'F', 'G', 'Em'], 1, 'C, D, E, F : la quatrième note est F.'),
      choice('Pourquoi écrit-on « vi » en minuscules ?', ['L’accord est faible', 'L’accord est mineur', 'L’accord est rare', 'L’accord est renversé'], 1, 'Minuscules pour mineur, majuscules pour majeur.'),
      play('Joue le degré V de C majeur.', 'G B D', 'Le degré V de C est G majeur.'),
    ],
  },
  {
    id: 'l-functions', level: 2, title: 'Les fonctions harmoniques', goal: 'Sentir le repos, le mouvement et la tension.', article: 'functions',
    steps: [
      { text: 'Repos : I, vi, iii. La musique est posée.', example: chords('C Am', 'Deux accords de repos') },
      { text: 'Mouvement : IV et ii. On s’éloigne sans forcer.', example: chords('C F', 'Du repos au mouvement') },
      { text: 'Tension : V et vii. On veut revenir.', example: chords('G7 C', 'De la tension au repos') },
      { text: 'Dans le Studio, une couleur montre le rôle de chaque accord. Tu vois ainsi le trajet de la phrase.', example: chords('C Dm G7 C', 'Repos, mouvement, tension, repos') },
    ],
    exercises: [
      choice('En C majeur, quel est le rôle de G7 ?', ['Repos', 'Mouvement', 'Tension'], 2, 'G7 est la dominante : il appelle C.'),
      choice('Quel accord peut remplacer F en gardant le même rôle ?', ['Dm', 'G', 'Bdim', 'C'], 0, 'Dm partage F et A avec F, et a aussi un rôle de mouvement.'),
      choice('Quel trajet est le plus naturel ?', ['Tension, mouvement, repos', 'Repos, mouvement, tension, repos', 'Tension, mouvement, tension'], 1, 'On part, on s’éloigne, la tension monte, on revient.'),
    ],
  },
  {
    id: 'l-cadences', level: 2, title: 'Les cadences', goal: 'Conclure une phrase, ou la laisser ouverte.', article: 'cadences',
    steps: [
      { text: 'V vers I conclut clairement : c’est la cadence parfaite.', example: chords('F G7 C', 'Cadence parfaite') },
      { text: 'S’arrêter sur V laisse la phrase en suspens : c’est la demi-cadence.', example: chords('C F G', 'Demi-cadence') },
      { text: 'IV vers I est plus doux : c’est le mouvement plagal.', example: chords('C F C', 'Mouvement plagal') },
      { text: 'V vers vi surprend : c’est la cadence rompue.', example: chords('F G7 Am', 'Cadence rompue') },
    ],
    exercises: [
      choice('Dm, G7, C : quelle cadence ?', ['Parfaite', 'Plagale', 'Rompue', 'Demi-cadence'], 0, 'G7 vers C, soit V vers I.'),
      choice('Tu veux une boucle qui ne conclut jamais. Tu la termines sur…', ['I', 'IV', 'V7 puis I'], 1, 'Finir sur IV garde la boucle ouverte.'),
      play('Joue l’accord qui conclut après G7, en C majeur.', 'C E G', 'G7 se résout sur C.'),
    ],
  },
  {
    id: 'l-modes', level: 2, title: 'Les modes', goal: 'Entendre la note qui fait la couleur d’un mode.', article: 'modes',
    steps: [
      { text: 'Un mode est une gamme dont une note caractéristique change la couleur. Le dorien est un mineur avec une sixte majeure.', example: scale('C', 'dorian', 'C dorien : A au lieu de Ab') },
      { text: 'Le lydien est un majeur avec une quarte augmentée. Il flotte.', example: scale('C', 'lydian', 'C lydien : F# au lieu de F') },
      { text: 'Le mixolydien est un majeur avec une septième mineure. Il est détendu.', example: scale('C', 'mixolydian', 'C mixolydien : Bb au lieu de B') },
      { text: 'Le phrygien est un mineur avec une seconde mineure. Il menace.', example: scale('C', 'phrygian', 'C phrygien : Db au lieu de D') },
    ],
    exercises: [
      choice('Quelle note distingue C lydien de C majeur ?', ['F#', 'Bb', 'Ab', 'Db'], 0, 'Le lydien monte la quarte : F devient F#.'),
      choice('Tu veux un mineur menaçant. Quel mode ?', ['Dorien', 'Lydien', 'Phrygien', 'Mixolydien'], 2, 'Sa seconde mineure, à un demi-ton de la tonique, crée la menace.'),
      play('Joue la note caractéristique de C dorien.', 'A', 'La sixte majeure de C est A.'),
    ],
  },
  // ---- Avancé
  {
    id: 'l-substitutions', level: 3, title: 'Les substitutions', goal: 'Remplacer un accord sans perdre le fil.', article: 'substitutions',
    steps: [
      { text: 'Deux accords qui partagent au moins deux notes et le même rôle sont interchangeables. Am peut remplacer C.', example: chords('C F G Am', 'Am à la place du C final') },
      { text: 'La substitution tritonique remplace une dominante par celle située à trois tons. G7 et Db7 partagent B et F.', example: chords('Dm7 G7 Cmaj7', 'Avant') },
      { text: 'La basse descend alors par demi-tons : D, Db, C.', example: chords('Dm7 Db7 Cmaj7', 'Après') },
    ],
    exercises: [
      choice('Par quoi remplacer A7 avec une substitution tritonique ?', ['D7', 'Eb7', 'E7', 'Bb7'], 1, 'Trois tons au-dessus de A se trouve Eb.'),
      play('Joue les deux notes communes à G7 et Db7.', 'B F', 'Ce triton est la tierce et la septième de G7 ; il s’inverse dans Db7.'),
      choice('Quel accord peut remplacer F en C majeur ?', ['Em', 'Dm7', 'G7', 'Bdim'], 1, 'Dm7 contient D F A C : les trois notes de F, plus D.'),
    ],
  },
  {
    id: 'l-voice-leading', level: 3, title: 'Le voice leading', goal: 'Enchaîner deux accords en bougeant le moins possible.', article: 'voice-leading',
    steps: [
      { text: 'Compare. D’abord, tous les accords en position fondamentale : la main saute.', example: notes([60, 63, 67, 70, 68, 72, 75, 79], 'Cm7, puis Abmaj7 plus haut') },
      { text: 'Maintenant, garde C, Eb et G en place. Seul Bb descend sur Ab.', example: notes([60, 63, 67, 70, 60, 63, 67, 68], 'Une seule voix bouge') },
      { text: 'Les notes sensibles ont une direction. Dans G7, B monte à C et F descend à E.', example: notes([59, 62, 65, 67, 60, 64, 67], 'G7 vers C') },
      { text: 'Dans le Studio, ouvre « Réglages de la suite » : le bouton « Lisser » applique ce principe à toute la progression.' },
    ],
    exercises: [
      choice('De C (C E G) à Am, combien de notes doivent bouger ?', ['Une', 'Deux', 'Trois'], 0, 'C et E restent. G monte à A.'),
      choice('Dans G7 vers C, où va le F ?', ['Il monte à G', 'Il descend à E', 'Il reste'], 1, 'La septième d’un accord descend d’un pas.'),
      play('Tu tiens C Eb G. Joue l’accord Ab majeur le plus proche.', 'C Eb Ab', 'C et Eb restent, G monte d’un demi-ton à Ab.'),
    ],
  },
  {
    id: 'l-borrowed', level: 3, title: 'Les accords empruntés', goal: 'Colorer un morceau majeur avec son mineur parallèle.', article: 'borrowed',
    steps: [
      { text: 'C majeur et C mineur ont la même tonique. On peut donc emprunter un accord à l’un pendant qu’on est dans l’autre.', example: chords('C F C', 'Sans emprunt') },
      { text: 'Fm, emprunté à C mineur, assombrit la phrase. A descend à Ab.', example: chords('C F Fm C', 'Avec Fm') },
      { text: 'Ab et Bb viennent aussi de C mineur. Ils montent vers C avec un effet héroïque.', example: chords('Ab Bb C', 'bVI, bVII, I') },
    ],
    exercises: [
      choice('Lequel de ces accords est emprunté en C majeur ?', ['Em', 'Fm', 'Am', 'Dm'], 1, 'Fm contient Ab, absent de C majeur.'),
      play('Joue le iv emprunté de G majeur.', 'C Eb G', 'Le degré IV de G est C. Emprunté à G mineur, il devient Cm.'),
      choice('Quelle note rend Fm surprenant en C majeur ?', ['F', 'Ab', 'C'], 1, 'Ab n’appartient pas à C majeur.'),
    ],
  },
  {
    id: 'l-secondary', level: 3, title: 'Les dominantes secondaires', goal: 'Préparer n’importe quel accord.', article: 'secondary',
    steps: [
      { text: 'G7 prépare C. Applique la même recette à un autre accord : monte d’une quinte depuis l’arrivée, et construis un accord 7.', example: chords('A7 Dm', 'A7 prépare Dm') },
      { text: 'Dans un morceau en C majeur, cet A7 s’appelle V/ii : la dominante du degré ii.', example: chords('C A7 Dm G7', 'C A7 Dm G7') },
      { text: 'Sa note étrangère, C#, monte d’un demi-ton vers D. C’est elle qui crée l’élan.', example: notes([61, 62], 'C# monte à D') },
    ],
    exercises: [
      choice('Quelle est la dominante secondaire de Am ?', ['D7', 'E7', 'B7', 'G7'], 1, 'Une quinte au-dessus de A se trouve E.'),
      play('Joue la dominante secondaire de G majeur.', 'D F# A C', 'Une quinte au-dessus de G : D7.'),
      choice('Pourquoi ne vise-t-on pas Bdim ?', ['Il est trop aigu', 'Il n’est pas assez stable', 'Il est majeur'], 1, 'Un accord diminué est lui-même instable : il ne peut pas servir d’arrivée.'),
    ],
  },
  {
    id: 'l-extensions', level: 3, title: 'Les extensions', goal: 'Choisir entre 9, 11 et 13.', article: 'extensions',
    steps: [
      { text: 'Après la septième : la neuvième, la onzième et la treizième. Sur Dm7, elles donnent E, G et B.', example: chords('Dm7 Dm9 Dm11', 'Dm7, Dm9, Dm11') },
      { text: 'Sur un accord majeur, la onzième juste frotte avec la tierce. On la monte d’un demi-ton : #11, la couleur lydienne.', example: chords('Fmaj7 Fmaj7#11', 'Fmaj7, puis Fmaj7#11') },
      { text: 'Sur une dominante, la treizième donne chaleur et ampleur.', example: chords('Dm9 G13 Cmaj9', 'ii V I enrichi') },
    ],
    exercises: [
      choice('Quelle extension évite-t-on sur Cmaj7 en note tenue ?', ['9 (D)', '11 (F)', '13 (A)'], 1, 'F est à un demi-ton de la tierce E.'),
      play('Joue la neuvième et la treizième de G7.', 'A E', 'La neuvième de G est A, la treizième est E.'),
      choice('Dans G13, quelle note retire-t-on en premier ?', ['La tierce', 'La septième', 'La quinte'], 2, 'La quinte n’apporte presque pas de couleur.'),
    ],
  },
  {
    id: 'l-complex', level: 3, title: 'Les accords complexes', goal: 'Lire et utiliser les dominantes altérées.', article: 'tensions',
    steps: [
      { text: 'Une dominante supporte des notes très tendues, car elle va se résoudre. G7b9 ajoute Ab, qui descend sur G.', example: chords('G7b9 Cm', 'G7b9 vers Cm') },
      { text: 'G7#9 contient B et Bb : tierce majeure et tierce mineure en même temps. Rugueux et expressif.', example: chords('G7#9 Cm7', 'G7#9 vers Cm7') },
      { text: 'G7alt réunit plusieurs altérations. À employer juste avant le repos.', example: chords('Dm7b5 G7alt Cm9', 'ii V i altéré') },
      { text: 'Pour simplifier, vois l’accord en deux mains : la basse et la septième à gauche, un petit accord connu à droite.' },
    ],
    exercises: [
      choice('Où va le Ab de G7b9 quand on résout sur Cm ?', ['Il monte à A', 'Il descend à G', 'Il reste'], 1, 'Il descend d’un demi-ton sur G, la quinte de Cm.'),
      play('Joue G7b9 sans sa fondamentale.', 'B D F Ab', 'On obtient Bdim7, un accord diminué.'),
      choice('Dans quel cas une dominante altérée sonne-t-elle le mieux ?', ['En accord final', 'Juste avant une résolution', 'Pendant huit mesures'], 1, 'Sa tension a besoin d’une arrivée.'),
    ],
  },
  {
    id: 'l-composition', level: 3, title: 'Composer un morceau', goal: 'Transformer une boucle en morceau.', article: 'composition',
    steps: [
      { text: 'Pars d’une boucle de quatre accords que tu aimes. C’est ta partie A.', example: chords('Cm7 Abmaj7 Ebmaj7 Bb7', 'Partie A') },
      { text: 'Écris une partie B qui contraste : autre accord de départ, autre registre ou rythme harmonique différent.', example: chords('Fm9 Gm7 Abmaj7 G7', 'Partie B') },
      { text: 'Pose une mélodie courte sur A. Répète-la, puis change la fin.', example: notes([67, 70, 67, 63, 65, 67, 70, 72], 'Question, puis réponse') },
      { text: 'Enchaîne A A B A. Une note tenue dans l’aigu ou une basse en pédale relie les parties entre elles.' },
    ],
    exercises: [
      choice('Dans la forme A A B A, à quoi sert B ?', ['À répéter', 'À contraster', 'À terminer'], 1, 'B rafraîchit l’écoute, et rend le retour de A plus agréable.'),
      choice('Ta mélodie paraît confuse. Que faire d’abord ?', ['Ajouter des notes', 'Répéter un motif court', 'Changer de tonalité'], 1, 'La répétition donne un repère à l’oreille.'),
      choice('Pourquoi le G7 à la fin de la partie B ?', ['Il est plus fort', 'Il ramène à Cm7', 'Il est emprunté à C majeur pour conclure'], 1, 'G7 est la dominante de C mineur : il prépare le retour de A.'),
    ],
  },
]
export const getLesson = (id: string) => LESSONS.find((lesson) => lesson.id === id)

# Chord Explorer

Logiciel Windows 10 et 11 pour explorer des accords, jouer au clavier, composer des progressions et les envoyer vers FL Studio en MIDI. Il est pensé pour les débutants comme pour les producteurs.

## Installer

1. Ouvre la page [Releases](https://github.com/quentin292/chord-explorer/releases) et télécharge `Chord-Explorer-Installation-….exe`.
2. Ouvre le fichier. L'installation se fait sans autre question, et sans droits d'administrateur.
3. Windows peut afficher « Windows a protégé votre ordinateur », car le programme n'est pas signé. Clique sur « Informations complémentaires », puis sur « Exécuter quand même ».

Les mises à jour s'installent depuis **Réglages > Mises à jour**. Tes projets sont dans `%APPDATA%\Chord Explorer`. Ni une mise à jour ni une désinstallation ne les efface.

## Vers FL Studio

Exporte avec `Ctrl + E`, puis glisse le fichier `.mid` dans FL Studio. Pour séparer les accords, la mélodie et la basse, coche « Create one channel per track ». FL Studio appelle le do central « C5 » : tu peux choisir la même notation dans **Réglages > Affichage**.

## Développer

Il faut Node.js 24 ou plus récent.

| Commande | Effet |
| --- | --- |
| `npm ci` | installe les outils |
| `npm start` | compile et ouvre le logiciel |
| `npm run typecheck` et `npm test` | vérifient les types et la logique |
| `npm run test:app` | essaie le vrai logiciel : clavier, MIDI, Studio, projets, pannes, affichage, fluidité (avec une sortie audio) |
| `npm run test:sound` | mesure la justesse et le niveau des instruments |
| `npm run installer` | crée l'installateur dans `release/` (depuis un dossier au chemin court) |

- `src/theory`, `src/midi`, `src/audio`, `src/input` : le moteur, sans interface.
- `src/content`, `src/search` : cours, bibliothèque et recherche.
- `src/app`, `src/ui`, `src/pages` : l'état, les éléments communs et les pages.
- `electron` : fenêtre, stockage SQLite, fichiers et mises à jour.

## Publier une version

1. Change `version` dans `package.json` et le texte de `NOUVEAUTES.md`, puis envoie sur `main`.
2. GitHub teste, crée l'installateur et prépare une version brouillon.
3. Dans **Releases**, ouvre le brouillon et appuie sur **Publish release**.

L'installation et les mises à jour par d'autres personnes demandent un dépôt public.

## Crédits

Piano : [Salamander Grand Piano](https://sfzinstruments.github.io/pianos/salamander) d'Alexander Holm, licence CC BY 3.0. Police : Archivo, licence OFL. Icônes : Lucide, licence ISC.

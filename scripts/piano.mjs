// Copie les échantillons de piano (npm) dans public/ sous des noms sans « # », que les adresses web n'acceptent pas.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
const NOTES = { C: 0, 'D#': 3, 'F#': 6, A: 9 }
for (const layer of [5, 8, 12]) {
  const from = `node_modules/@audio-samples/piano-mp3-velocity${layer}/audio`
  mkdirSync(`public/piano/${layer}`, { recursive: true })
  for (const file of readdirSync(from)) {
    const [, note, octave] = /^([A-G]#?)(\d)v/.exec(file)
    copyFileSync(`${from}/${file}`, `public/piano/${layer}/${12 * (Number(octave) + 1) + NOTES[note]}.mp3`)
  }
}

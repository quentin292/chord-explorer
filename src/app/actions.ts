import { importMidi, writeMidi } from '../midi/file'
import type { Target } from '../search/search'
import { chordName, voicingsFor, type Chord } from '../theory/chords'
import { blocksToNotes, newBlock, type Block, type Meter, type Project } from '../theory/music'
import type { Key } from '../theory/scales'
import { smoothPlacements } from '../ui/music'
import { addProgression, addProject, copyProject, currentProgression, editProgression, editProject, currentProject, fail, get, go, openProgression, set, setProfile, toast } from './store'
import { parseProject } from './validate'

export const sameChord = (a: Chord, b: Chord) => a.root === b.root && a.type === b.type
export const isFavorite = (chords: Chord[], chord: Chord) => chords.some((c) => sameChord(c, chord))
export function toggleFavorite({ root, type }: Chord) {
  const { chords } = get().profile
  setProfile({ chords: isFavorite(chords, { root, type }) ? chords.filter((c) => !sameChord(c, { root, type })) : [{ root, type }, ...chords] })
}
export function toggleFavoriteProgression(id: string) {
  const { progressions } = get().profile
  setProfile({ progressions: progressions.includes(id) ? progressions.filter((p) => p !== id) : [id, ...progressions] })
}

export function openChord({ root, type }: Chord) {
  const { voicing, octave } = get().settings.tools.chord
  go('chords', { chord: { root, type, octave, inversion: 0, voicing: voicingsFor(type).includes(voicing) ? voicing : 'close' } })
}
export const blocksFor = (chords: Chord[], beats = 4): Block[] => { const placements = smoothPlacements(chords); return chords.map((chord, i) => newBlock(chord, { ...placements[i], beats })) }

/** Ouvre une suite toute faite au Studio. Celle d'avant n'est jamais écrasée : elle reste dans la liste. */
export function openDraft({ name, key, chords, meter }: { name: string; key: Key; chords: Block[]; meter?: Meter }) {
  const [project, before] = [currentProject(), currentProgression()]
  addProgression({ name, key, chords, ...(meter && { meter }) })
  go('studio')
  if (currentProject().progressions.some((p) => p.id === before.id)) toast(`« ${name} » est ouverte. « ${before.name} » est gardée dans la liste.`, { action: { label: 'Y revenir', run: () => openProgression(project.id, before.id) } })
}
export function addChord(chord: Chord, placement?: Partial<Block>) {
  const block = newBlock(chord, placement ?? smoothPlacements([...currentProgression().chords.slice(-1), chord]).at(-1))
  editProgression((p) => ({ chords: [...p.chords, block] }))
  return block
}
export function sendToStudio(chord: Chord, placement?: Partial<Block>) {
  addChord(chord, placement)
  toast(`${chordName(chord)} ajouté à « ${currentProgression().name} ».`, { action: { label: 'Ouvrir le Studio', run: () => go('studio') } })
}

export function openTarget(target: Target) {
  if (target.page === 'chords') openChord(target.chord)
  else if (target.page === 'library') go('library', { article: target.article })
  else if (target.page === 'lessons') go('lessons', { lesson: target.lesson })
  else if ('mood' in target) go('studio', { mood: { ...get().settings.tools.mood, mood: target.mood, scale: null } })
  else if ('draft' in target) openDraft({ ...target.draft, chords: blocksFor(target.draft.chords) })
  else { openProgression(target.project, target.progression); go('studio') }
}

// ---- Fichiers
async function save(file: { name: string; data: Uint8Array }) {
  try {
    const place = await window.api.exportFile(file)
    if (place) toast('Fichier enregistré.', { action: { label: 'Voir dans le dossier', run: () => void window.api.openFolder('export').catch((error) => fail('Impossible d’ouvrir ce dossier.', error)) } })
    return place !== null
  } catch (error) {
    fail('Le fichier n’a pas pu être enregistré. Choisis un autre dossier ou vérifie la place disponible.', error)
    return false
  }
}
export const exportBlocks = (name: string, blocks: Block[], bpm: number, meter: Meter) =>
  save({ name: `${name}.mid`, data: writeMidi([{ name: 'Accords', notes: blocksToNotes(blocks) }], bpm, meter, name) })
export const exportProject = (project: Project) => save({ name: `${project.name}.chordproj`, data: new TextEncoder().encode(JSON.stringify({ format: 'chord-explorer', version: 1, project }, null, 2)) })

/** Fichiers MIDI ou projets. Rien n'est jamais remplacé : un projet déjà présent arrive en copie. */
export async function importFiles(files: Iterable<File>) {
  for (const file of files) {
    try {
      if (file.size > 20_000_000) throw new Error('Ce fichier est trop gros pour un fichier MIDI ou un projet.')
      if (/\.midi?$/i.test(file.name)) {
        const { progression, ignored } = importMidi(new Uint8Array(await file.arrayBuffer()), file.name)
        if (!progression.chords.length) throw new Error('Aucun accord n’a été reconnu dans ce fichier MIDI.')
        addProgression(progression)
        go('studio')
        toast(`${file.name} : ${progression.chords.length} accord${progression.chords.length > 1 ? 's' : ''}.${ignored.length ? ` Pistes laissées de côté : ${ignored.join(', ')}.` : ''}`, { tone: ignored.length ? 'error' : 'info' })
      } else {
        let content: unknown
        try { content = JSON.parse(await file.text()) } catch { content = null }
        const project = parseProject((content as { project?: unknown } | null)?.project)
        if (!project) throw new Error('Ce fichier n’est pas un projet Chord Explorer, ou il est abîmé.')
        const exists = get().projects.some((p) => p.id === project.id)
        addProject(exists ? copyProject(project, `${project.name} (copie)`) : project)
        toast(`Projet « ${project.name} » importé.`)
      }
    } catch (error) {
      fail(`${file.name} : ${error instanceof Error ? error.message : 'lecture impossible.'}`, error)
    }
  }
}
export const pickFiles = (accept: string) => {
  const input = document.createElement('input')
  Object.assign(input, { type: 'file', accept, multiple: true })
  input.onchange = () => void importFiles(input.files ?? [])
  input.click()
}

/** Blocs du Studio : l'accord choisi, ou rien. */
export const changeBlock = (id: string, patch: Partial<Block>, merge = '') => editProgression((p) => ({ chords: p.chords.map((b) => (b.id === id ? { ...b, ...patch } : b)) }), merge)
export function duplicateSelected() {
  const { selected } = get()
  const p = currentProgression()
  const i = p.chords.findIndex((b) => b.id === selected)
  if (i < 0) return
  const copy = newBlock(p.chords[i], p.chords[i])
  editProgression({ chords: p.chords.toSpliced(i + 1, 0, copy) })
  set({ selected: copy.id })
}
export function removeSelected() {
  const { selected } = get()
  const p = currentProgression()
  const i = p.chords.findIndex((b) => b.id === selected)
  if (i < 0) return
  editProgression({ chords: p.chords.toSpliced(i, 1) })
  set({ selected: (p.chords[i + 1] ?? p.chords[i - 1])?.id ?? null })
}
export function moveBlock(id: string, to: number, merge = '') {
  const { chords } = currentProgression()
  const i = chords.findIndex((b) => b.id === id)
  if (i < 0 || i === to || !chords[to]) return
  editProgression({ chords: chords.toSpliced(i, 1).toSpliced(to, 0, chords[i]) }, merge)
}
export const renameProgression = (name: string) => editProject(currentProject().id, (project) => ({ ...project, progressions: project.progressions.map((p) => (p.id === currentProgression().id ? { ...p, name } : p)) }))

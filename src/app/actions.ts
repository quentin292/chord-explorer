import { importMidi, partNotes, PART_NAMES, writeMidi, type ExportPart } from '../midi/file'
import type { Target } from '../search/search'
import { chordName, voicingsFor, type Chord } from '../theory/chords'
import { blocksToNotes, newBlock, type Block, type Meter, type Progression, type Project } from '../theory/music'
import type { Key } from '../theory/scales'
import { smoothPlacements } from '../ui/music'
import { addProgression, addProject, copyProject, currentProgression, editProgression, editProject, currentProject, fail, get, go, openProgression, set, setProfile, toast, undo } from './store'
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
  go('chords', { chord: { root, type, octave, inversion: 0, voicing: voicingsFor(type).includes(voicing) ? voicing : 'close' } }, `Accord ${chordName({ root, type })}`)
}
export const blocksFor = (chords: Chord[], beats = 4): Block[] => { const placements = smoothPlacements(chords); return chords.map((chord, i) => newBlock(chord, { ...placements[i], beats })) }

export type Draft = { name: string; key: Key; chords: Chord[]; blocks?: Block[]; bpm?: number; meter?: Meter }
/** Range une idée dans le projet ouvert, puis l'ouvre au Studio si demandé. */
export function keepDraft({ name, key, chords, blocks, bpm, meter }: Draft, open: boolean) {
  addProgression({ name, key, chords: blocks ?? blocksFor(chords), ...(bpm && { bpm }), ...(meter && { meter }) })
  if (open) go('studio')
  else toast(`« ${name} » est dans le projet « ${currentProject().name} ».`, { action: { label: 'Ouvrir', run: () => go('studio') } })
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

export function openTarget(target: Target, title: string) {
  if (target.page === 'chords') openChord(target.chord)
  else if (target.page === 'scales') go('scales', { scale: { ...get().settings.tools.scale, ...target.key } }, title)
  else if (target.page === 'moods') go('moods', { mood: { ...get().settings.tools.mood, mood: target.mood, scale: null } }, title)
  else if (target.page === 'library') go('library', { article: target.article }, title)
  else if (target.page === 'lessons') go('lessons', { lesson: target.lesson }, title)
  else if (target.page === 'keyboard') go('keyboard', { keyboard: { show: target.show } }, title)
  else if ('draft' in target) keepDraft(target.draft, true)
  else { openProgression(target.project, target.progression); go('studio') }
}

/** Remplace une partie et propose de revenir en arrière si elle contenait déjà quelque chose. */
export function replacePart(part: 'melody' | 'bass', notes: Progression['melody'], message: string) {
  const had = currentProgression()[part].length > 0
  editProgression({ [part]: notes })
  if (had) toast(message, { action: { label: 'Annuler', run: undo } })
}

// ---- Fichiers
async function save(files: { name: string; data: Uint8Array }[]) {
  try {
    const place = await window.api.exportFiles(files)
    if (place) toast(files.length > 1 ? `${files.length} fichiers enregistrés.` : 'Fichier enregistré.', { action: { label: 'Voir dans le dossier', run: () => void window.api.openFolder('export').catch((error) => fail('Impossible d’ouvrir ce dossier.', error)) } })
    return place !== null
  } catch (error) {
    fail('Le fichier n’a pas pu être enregistré. Choisis un autre dossier ou vérifie la place disponible.', error)
    return false
  }
}
export function exportProgression(p: Progression, parts: ExportPart[], mode: 'one' | 'many') {
  const tracks = parts.map((part) => ({ name: PART_NAMES[part], notes: partNotes(p, part) })).filter((track) => track.notes.length)
  if (!tracks.length) { toast('Il n’y a rien à exporter pour l’instant.'); return Promise.resolve(false) }
  return save(mode === 'one' ? [{ name: `${p.name}.mid`, data: writeMidi(tracks, p.bpm, p.meter, p.name) }] : tracks.map((track) => ({ name: `${p.name} - ${track.name}.mid`, data: writeMidi([track], p.bpm, p.meter, p.name) })))
}
export function exportBlocks(name: string, blocks: Block[], bpm = 90, meter: Meter = [4, 4]) {
  return save([{ name: `${name}.mid`, data: writeMidi([{ name: PART_NAMES.chords, notes: blocksToNotes(blocks) }], bpm, meter, name) }])
}
export const exportProject = (project: Project) => save([{ name: `${project.name}.chordproj`, data: new TextEncoder().encode(JSON.stringify({ format: 'chord-explorer', version: 1, project }, null, 2)) }])

/** Fichiers MIDI ou projets. Rien n'est jamais remplacé : un projet déjà présent arrive en copie. */
export async function importFiles(files: Iterable<File>) {
  for (const file of files) {
    try {
      if (file.size > 20_000_000) throw new Error('Ce fichier est trop gros pour un fichier MIDI ou un projet.')
      if (/\.midi?$/i.test(file.name)) {
        const { progression, ignored } = importMidi(new Uint8Array(await file.arrayBuffer()), file.name)
        if (!progression.chords.length && !progression.melody.length && !progression.bass.length) throw new Error('Ce fichier MIDI ne contient aucune note.')
        addProgression(progression)
        go('studio')
        const found = [`${progression.chords.length} accord${progression.chords.length > 1 ? 's' : ''}`, progression.melody.length && 'une mélodie', progression.bass.length && 'une basse'].filter(Boolean).join(', ')
        toast(`${file.name} : ${found}.${ignored.length ? ` Pistes laissées de côté : ${ignored.join(', ')}.` : ''}`, { tone: ignored.length ? 'error' : 'info' })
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
export function moveSelected(by: number) {
  const { selected } = get()
  const { chords } = currentProgression()
  const i = chords.findIndex((b) => b.id === selected)
  if (i < 0 || !chords[i + by]) return
  editProgression({ chords: chords.toSpliced(i, 1).toSpliced(i + by, 0, chords[i]) })
}
export const renameProgression = (name: string) => editProject(currentProject().id, (project) => ({ ...project, progressions: project.progressions.map((p) => (p.id === currentProgression().id ? { ...p, name } : p)) }))

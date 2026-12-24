import { useSyncExternalStore } from 'react'
import type { Api, Doc, UpdateState } from '../../electron/api'
import { newId, newProgression, newProject, type Progression, type Project } from '../theory/music'
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from './defaults'
import type { Page, Profile, Settings, Tools } from './types'
import { parseProfile, parseProject, parseSettings } from './validate'

declare global { interface Window { api: Api } }

export type Toast = { id: number; text: string; tone: 'info' | 'error'; action?: { label: string; run: () => void } }
type Place = { page: Page; tools: Tools }
export type State = {
  settings: Settings
  profile: Profile
  projects: Project[]
  /** Accord ou note choisis dans le Studio. */
  selected: string | null
  saving: 'saved' | 'pending' | 'error'
  loop: boolean
  toasts: Toast[]
  dialog: 'search' | 'export' | null
  update: UpdateState
  back: Place[]
  past: Project[]
  future: Project[]
  app: { version: string; dataDir: string; exportDir: string }
}

let state: State = {
  settings: DEFAULT_SETTINGS, profile: DEFAULT_PROFILE, projects: [], selected: null, saving: 'saved', loop: true, toasts: [], dialog: null,
  update: { status: 'idle' }, back: [], past: [], future: [], app: { version: '', dataDir: '', exportDir: '' },
}
const listeners = new Set<() => void>()
export const get = () => state
export function set(patch: Partial<State>) { state = { ...state, ...patch }; listeners.forEach((listener) => listener()) }
export const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
/** `select` doit renvoyer une valeur déjà présente dans l'état, jamais un nouvel objet. */
export const useStore = <T,>(select: (state: State) => T): T => useSyncExternalStore(subscribe, () => select(state))

// ---- Messages
let toastId = 0
export function toast(text: string, options: { tone?: Toast['tone']; action?: Toast['action'] } = {}) {
  const entry: Toast = { id: ++toastId, text, tone: options.tone ?? 'info', action: options.action }
  set({ toasts: [...state.toasts.filter((t) => t.text !== text), entry].slice(-3) })
  setTimeout(() => dismiss(entry.id), entry.tone === 'error' ? 9000 : options.action ? 7000 : 3500)
}
export const dismiss = (id: number) => { if (state.toasts.some((t) => t.id === id)) set({ toasts: state.toasts.filter((t) => t.id !== id) }) }
/** Message clair à l'écran, détail technique dans le journal. */
export function fail(text: string, error: unknown) {
  window.api.log(`${text} | ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  toast(text, { tone: 'error' })
}

// ---- Enregistrement automatique
const DELAY = 500
const dirty = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
function mark(key: string, delay = DELAY) {
  dirty.add(key)
  if (state.saving === 'saved' && !key.startsWith('app')) set({ saving: 'pending' })
  clearTimeout(timer)
  timer = setTimeout(() => void flush(), delay)
}
function documents(keys: Iterable<string>): Doc[] {
  return [...keys].flatMap((key): Doc[] => {
    if (key === 'app/settings') return [{ kind: 'app', id: 'settings', json: JSON.stringify(state.settings) }]
    if (key === 'app/profile') return [{ kind: 'app', id: 'profile', json: JSON.stringify(state.profile) }]
    const project = state.projects.find((p) => p.id === key)
    return project ? [{ kind: 'project', id: project.id, json: JSON.stringify(project) }] : []
  })
}
export async function flush(): Promise<boolean> {
  clearTimeout(timer)
  if (!dirty.size) return true
  const keys = [...dirty]
  dirty.clear()
  try {
    await window.api.save(documents(keys))
    if (!dirty.size) set({ saving: 'saved' })
    return true
  } catch (error) {
    keys.forEach((key) => dirty.add(key))
    if (state.saving !== 'error') fail('Impossible d’enregistrer. Vérifie qu’il reste de la place sur le disque. Nouvel essai automatique dans quelques secondes.', error)
    set({ saving: 'error' })
    timer = setTimeout(() => void flush(), 8000)
    return false
  }
}
/** À la fermeture : écriture immédiate. Renvoie false si des modifications seraient perdues. */
export function flushNow(): boolean {
  if (!dirty.size) return true
  if (!window.api.saveNow(documents(dirty))) return ![...dirty].some((key) => !key.startsWith('app/'))
  dirty.clear()
  return true
}

// ---- Préférences et profil
export function setSettings(patch: Partial<Settings>) { set({ settings: { ...state.settings, ...patch } }); mark('app/settings') }
export const setSound = (patch: Partial<Settings['sound']>) => setSettings({ sound: { ...state.settings.sound, ...patch } })
export function setTool<K extends keyof Tools>(name: K, patch: Tools[K] extends unknown[] ? Tools[K] : Partial<Tools[K]>) {
  const current = state.settings.tools[name]
  const next = typeof current === 'object' && !Array.isArray(current) ? { ...(current as object), ...(patch as object) } as Tools[K] : (patch as Tools[K])
  setSettings({ tools: { ...state.settings.tools, [name]: next } })
}
export const resetTool = (name: keyof Tools) => setSettings({ tools: { ...state.settings.tools, [name]: DEFAULT_SETTINGS.tools[name] } })
export function setProfile(patch: Partial<Profile>) { set({ profile: { ...state.profile, ...patch } }); mark('app/profile') }

/** Remet les réglages d'origine. Les projets, les favoris et la progression des cours ne changent pas. */
export function resetSettings() {
  const { page, current, recent } = state.settings
  setSettings({ ...DEFAULT_SETTINGS, page, current, recent, layout: state.settings.layout })
}

// ---- Navigation
/** Va à une page, en réglant au passage les outils concernés. Le retour retrouve l'état d'avant. */
export function go(page: Page, tools: Partial<Tools> = {}, title?: string) {
  const { settings } = state
  const next = { ...settings.tools, ...tools }
  if (page === settings.page && Object.keys(tools).every((name) => JSON.stringify(next[name as keyof Tools]) === JSON.stringify(settings.tools[name as keyof Tools]))) return set({ dialog: null })
  set({ back: [...state.back, { page: settings.page, tools: settings.tools }].slice(-50), dialog: null, selected: page === settings.page ? state.selected : null })
  setSettings({ page, tools: next })
  if (title) {
    const history = [{ title, page, tools, at: Date.now() }, ...state.profile.history.filter((entry) => entry.title !== title)].slice(0, 40)
    setProfile({ history })
  }
}
export function goBack() {
  const previous = state.back.at(-1)
  if (!previous) return
  set({ back: state.back.slice(0, -1), selected: null })
  setSettings({ page: previous.page, tools: { ...state.settings.tools, article: previous.tools.article, lesson: previous.tools.lesson, chord: previous.tools.chord, scale: previous.tools.scale } })
}

// ---- Projets
export const currentProject = (s: State = state): Project => s.projects.find((p) => p.id === s.settings.current.project) ?? s.projects[0]
export const currentProgression = (s: State = state): Progression => { const project = currentProject(s); return project.progressions.find((p) => p.id === s.settings.current.progression) ?? project.progressions[0] }
export const useProgression = () => useStore(currentProgression)

const LIMIT = 100
let lastEdit = { key: '', at: 0 }
/**
 * Seule porte d'entrée pour modifier un projet : annulation et enregistrement en découlent.
 * `merge` regroupe les retouches rapprochées d'un même geste (un curseur que l'on fait glisser) en une seule annulation.
 */
export function editProject(id: string, change: (project: Project) => Project, merge = '') {
  const project = state.projects.find((p) => p.id === id)
  if (!project) return
  const next = change(project)
  if (next === project) return
  const now = Date.now()
  const joined = merge !== '' && merge === lastEdit.key && now - lastEdit.at < 900
  lastEdit = { key: merge, at: now }
  set({
    projects: state.projects.map((p) => (p === project ? { ...next, updated: now } : p)),
    past: joined ? state.past : [...state.past, project].slice(-LIMIT),
    future: [],
  })
  mark(id)
}
export function editProgression(change: Partial<Progression> | ((progression: Progression) => Partial<Progression>), merge = '') {
  const target = currentProgression().id
  editProject(currentProject().id, (project) => ({
    ...project,
    progressions: project.progressions.map((p) => (p.id === target ? { ...p, ...(typeof change === 'function' ? change(p) : change) } : p)),
  }), merge && `${target}/${merge}`)
}
function travel(from: 'past' | 'future', to: 'past' | 'future') {
  const snapshot = state[from].at(-1)
  if (!snapshot) return
  const current = state.projects.find((p) => p.id === snapshot.id)
  lastEdit = { key: '', at: 0 }
  // Un projet supprimé entre-temps ne revient pas par ici : il se restaure depuis la page Projets.
  if (!current) return set({ [from]: state[from].slice(0, -1) })
  set({ projects: state.projects.map((p) => (p === current ? { ...snapshot, updated: Date.now() } : p)), [from]: state[from].slice(0, -1), [to]: [...state[to], current] })
  mark(snapshot.id)
  // On montre toujours ce qui change : sans cela, un autre projet serait modifié sans qu'on le voie.
  const changed = snapshot.progressions.find((p) => !current.progressions.includes(p))
  if (currentProject().id !== snapshot.id || (changed && currentProgression().id !== changed.id)) openProgression(snapshot.id, changed?.id)
}
export const undo = () => travel('past', 'future')
export const redo = () => travel('future', 'past')

export function openProgression(project: string, progression?: string) {
  const target = state.projects.find((p) => p.id === project)
  if (!target) return
  const id = progression ?? target.progressions[0].id
  set({ selected: null })
  setSettings({ current: { project, progression: id }, recent: [id, ...state.settings.recent.filter((entry) => entry !== id)].slice(0, 12) })
}
/** Ajoute une progression au projet ouvert et l'affiche. */
export function addProgression(options: Partial<Progression>) {
  const project = currentProject()
  // La toute première progression, encore vide, est remplie au lieu de rester à côté.
  const [only] = project.progressions
  const blank = project.progressions.length === 1 && !only.chords.length && !only.melody.length && !only.bass.length && !only.notes
  const progression = newProgression({ name: `Progression ${project.progressions.length + 1}`, bpm: currentProgression().bpm, ...options })
  editProject(project.id, (p) => ({ ...p, progressions: blank ? [progression] : [...p.progressions, progression] }))
  openProgression(project.id, progression.id)
}
export function addProject(project: Project, open = true) {
  set({ projects: [project, ...state.projects] })
  mark(project.id)
  if (open) openProgression(project.id)
}
export const copyProject = (project: Project, name: string): Project => ({ ...project, id: newId(), name, created: Date.now(), updated: Date.now(), progressions: project.progressions.map((p) => ({ ...p, id: newId() })) })
export async function removeProject(id: string) {
  await flush()
  await window.api.remove(id)
  const rest = state.projects.filter((p) => p.id !== id)
  dirty.delete(id)
  set({ projects: rest.length ? rest : [newProject('Mon premier projet')], past: state.past.filter((p) => p.id !== id), future: state.future.filter((p) => p.id !== id) })
  if (!rest.length) mark(state.projects[0].id)
  if (state.settings.current.project === id) openProgression(state.projects[0].id)
}

// ---- Démarrage
export async function load() {
  const { docs, notice, ...app } = await window.api.start()
  const read = (json: string): unknown => { try { return JSON.parse(json) } catch { return null } }
  const app_ = (id: string) => read(docs.find((doc) => doc.kind === 'app' && doc.id === id)?.json ?? 'null')
  const projects: Project[] = []
  const rescued: string[] = []
  let damaged = 0
  for (const doc of docs) if (doc.kind === 'project') {
    let project = parseProject(read(doc.json))
    if (!project) {
      // Un projet illisible n'est pas effacé : sa dernière version lisible s'ouvre à sa place, sinon on le signale.
      window.api.log(`projet illisible : ${doc.id}`)
      project = (await window.api.versions(doc.id)).map(({ json }) => parseProject(read(json))).find((version) => version !== null) ?? null
      if (project) rescued.push(`« ${project.name} »`)
      else damaged++
    }
    if (project) projects.push({ ...project, id: doc.id })
  }
  projects.sort((a, b) => b.updated - a.updated)
  if (!projects.length) projects.push(newProject('Mon premier projet'))
  set({ settings: parseSettings(app_('settings')), profile: parseProfile(app_('profile')), projects, app, past: [], future: [], back: [], selected: null })
  if (notice) toast(notice, { tone: 'error' })
  if (rescued.length) toast(`Abîmé, donc rouvert dans sa dernière version lisible : ${rescued.join(', ')}.`, { tone: 'error' })
  if (damaged) toast(`${damaged} projet${damaged > 1 ? 's sont illisibles' : ' est illisible'}. Rien n’a été effacé : le contenu reste dans le dossier des projets.`, { tone: 'error' })
}

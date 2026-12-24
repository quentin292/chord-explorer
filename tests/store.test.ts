import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { open, type Store } from '../electron/store'
import { importFiles } from '../src/app/actions'
import { currentProgression, currentProject, editProgression, editProject, flush, get, load, openProgression, redo, undo } from '../src/app/store'
import { newProgression, newProject, type Project } from '../src/theory/music'

// L'état de l'interface, branché sur le vrai stockage.
let dir: string
let store: Store
const put = (project: Project, now?: number) => store.save([{ kind: 'project', id: project.id, json: JSON.stringify(project) }], now)
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'chord-'))
  store = open(dir)
  vi.stubGlobal('window', { api: {
    start: async () => ({ docs: store.all(), version: '1', dataDir: dir, exportDir: '', notice: null }),
    save: async (docs: Parameters<Store['save']>[0]) => store.save(docs), versions: async (id: string) => store.versions(id), log: () => {},
  } })
})
afterEach(async () => { await flush(); store.close(); rmSync(dir, { recursive: true, force: true }); vi.unstubAllGlobals() })

describe('annuler', () => {
  test('ouvre le projet et la progression qui changent', async () => {
    const [a, b] = [newProject('A'), newProject('B')]
    a.progressions.push(newProgression({ name: 'Pont' }))
    put(a); put(b)
    await load()
    openProgression(a.id, a.progressions[1].id)
    editProgression({ bpm: 140 })
    openProgression(b.id)
    undo()
    expect([currentProject().name, currentProgression().name, currentProgression().bpm]).toEqual(['A', 'Pont', a.progressions[1].bpm])
    openProgression(a.id, a.progressions[0].id)
    redo()
    expect([currentProgression().name, currentProgression().bpm]).toEqual(['Pont', 140])
  })
  test('un renommage annulé ouvre aussi son projet, sans changer de progression', async () => {
    const [a, b] = [newProject('A'), newProject('B')]
    put(a); put(b)
    await load()
    openProgression(b.id)
    editProject(a.id, (project) => ({ ...project, name: 'Autre' }))
    undo()
    expect(currentProject().name).toBe('A')
    expect(currentProgression().id).toBe(a.progressions[0].id)
  })
})

test('un projet importé en copie a ses propres progressions', async () => {
  const a = newProject('A')
  put(a)
  await load()
  await importFiles([new File([JSON.stringify({ project: a })], 'a.chordproj')])
  expect(get().projects.map((p) => p.name)).toEqual(['A (copie)', 'A'])
  expect(new Set(get().projects.flatMap((p) => p.progressions.map((q) => q.id))).size).toBe(2)
})

test('projet abîmé : la dernière version lisible s’ouvre, et on le dit', async () => {
  const [a, lost] = [newProject('Album'), newProject('Perdu')]
  put(a, 1)
  store.save([{ kind: 'project', id: a.id, json: '{"name":' }, { kind: 'project', id: lost.id, json: 'rien' }], 2)
  await load()
  expect(get().projects.map((p) => [p.id, p.name])).toEqual([[a.id, 'Album']])
  const texts = get().toasts.map((t) => t.text).join(' ')
  expect(texts).toMatch(/dernière version lisible.*Album/)
  expect(texts).toContain('1 projet')
  // Rien n'est réécrit tant que le projet n'est pas modifié.
  await flush()
  expect(store.all().find((doc) => doc.id === a.id)?.json).toBe('{"name":')
})

import { useEffect, useState, type DragEvent } from 'react'
import { Copy, FileDown, FileUp, FolderOpen, History, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Version } from '../../electron/api'
import { exportProject, importFiles, pickFiles } from '../app/actions'
import { addProject, copyProject, currentProject, editProject, fail, flush, go, openProgression, removeProject, toast, useStore } from '../app/store'
import { parseProject } from '../app/validate'
import { chordName } from '../theory/chords'
import { newId, newProject, type Project } from '../theory/music'
import { keyName } from '../theory/scales'
import { Button, confirm, Dialog, Empty, prompt, Scroll } from '../ui/kit'

const date = (at: number) => new Date(at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const read = (json: string) => { try { return parseProject(JSON.parse(json)) } catch { return null } }
const count = (project: Project) => `${project.progressions.length} progression${project.progressions.length > 1 ? 's' : ''}, ${project.progressions.reduce((sum, p) => sum + p.chords.length, 0)} accords`

function Restore({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const [list, setList] = useState<(Version & { id: string })[] | null>(null)
  useEffect(() => {
    // Les modifications en attente partent d'abord : la liste est à jour.
    void flush().then(async () => (project ? (await window.api.versions(project.id)).map((version) => ({ ...version, id: project.id })) : window.api.deleted())).then(setList)
      .catch((error) => { fail('Impossible de lire les anciennes versions.', error); setList([]) })
  }, [project])
  const restore = (version: Version & { id: string }) => {
    const found = read(version.json)
    if (!found) return toast('Cette version est abîmée. Essaie la précédente.', { tone: 'error' })
    // Une ancienne version revient à côté du projet actuel : rien n'est écrasé.
    addProject(project ? { ...found, id: newId(), name: `${found.name} (${date(version.saved)})` } : { ...found, id: version.id })
    toast(`« ${found.name} » est revenu.`)
    onClose()
  }
  return (
    <Dialog title={project ? `Versions de « ${project.name} »` : 'Projets supprimés'} onClose={onClose}>
      <p>{project ? 'Une copie est gardée toutes les dix minutes de travail, vingt au plus. Une version restaurée s’ajoute à côté du projet actuel.' : 'Le dernier état de chaque projet supprimé reste ici.'}</p>
      {!list && <p className="muted">Lecture…</p>}
      {list?.length === 0 && <Empty title={project ? 'Pas encore d’ancienne version' : 'Aucun projet supprimé'} />}
      <div className="versions">{list?.map((version) => { const found = read(version.json); return <div key={`${version.id}${version.saved}`} className="next"><div><b>{project ? date(version.saved) : found?.name ?? 'Projet illisible'}</b><span>{found ? `${count(found)}${project ? '' : `, supprimé le ${date(version.saved)}`}` : 'Contenu abîmé'}</span></div><Button disabled={!found} onClick={() => restore(version)}>Restaurer</Button></div> })}</div>
    </Dialog>
  )
}

export default function Projects() {
  const projects = useStore((s) => s.projects)
  const current = useStore(currentProject)
  const [restoring, setRestoring] = useState<Project | 'deleted' | null>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const create = async () => { const name = await prompt('Nouveau projet', 'Nom', `Projet ${projects.length + 1}`, { action: 'Créer' }); if (name) { addProject(newProject(name)); go('studio') } }
  const rename = async (project: Project) => { const name = await prompt('Renommer le projet', 'Nom', project.name); if (name) editProject(project.id, (p) => ({ ...p, name })) }
  const describe = async (project: Project) => { const description = await prompt('Description du projet', 'Description', project.description, { long: true, action: 'Enregistrer' }); if (description !== null) editProject(project.id, (p) => ({ ...p, description })) }
  const remove = async (project: Project) => {
    if (busy || !(await confirm({ title: `Supprimer « ${project.name} » ?`, text: 'Le projet quitte la liste. Tu pourras le retrouver avec « Projets supprimés ».', action: 'Supprimer', danger: true }))) return
    setBusy(true)
    try { await removeProject(project.id); toast(`« ${project.name} » supprimé.`, { action: { label: 'Retrouver', run: () => setRestoring('deleted') } }) } catch (error) { fail('Le projet n’a pas pu être supprimé.', error) } finally { setBusy(false) }
  }
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); void importFiles(event.dataTransfer.files) }
  return (
    <Scroll name="projects" className="pad">
      <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }} onDrop={drop}>
        <header className="head"><h1>Projets</h1><div className="row"><Button tone="primary" onClick={() => void create()}><Plus />Nouveau projet</Button><Button tip="Fichier MIDI ou projet Chord Explorer. Tu peux aussi le déposer sur cette page." onClick={() => pickFiles('.mid,.midi,.chordproj')}><FileUp />Importer</Button><Button tone="quiet" onClick={() => setRestoring('deleted')}><History />Projets supprimés</Button></div></header>
        {projects.map((project) => (
          <article key={project.id} className={`card project ${project.id === current.id ? 'on' : ''}`}>
            <div className="row between">
              <div><b>{project.name}</b><span className="muted small">{count(project)}. Modifié le {date(project.updated)}</span></div>
              <div className="row tools">
                {project.id === current.id ? <span className="muted small">Ouvert</span> : <Button onClick={() => { openProgression(project.id); go('studio') }}><FolderOpen />Ouvrir</Button>}
                <Button icon tone="quiet" tip="Renommer" onClick={() => void rename(project)}><Pencil /></Button>
                <Button icon tone="quiet" tip="Dupliquer" onClick={() => { addProject(copyProject(project, `${project.name} (copie)`), false); toast('Projet dupliqué.') }}><Copy /></Button>
                <Button icon tone="quiet" tip="Exporter le projet dans un fichier" onClick={() => void exportProject(project)}><FileDown /></Button>
                <Button icon tone="quiet" tip="Anciennes versions" onClick={() => setRestoring(project)}><History /></Button>
                <Button icon tone="quiet" tip="Supprimer" disabled={busy} onClick={() => void remove(project)}><Trash2 /></Button>
              </div>
            </div>
            <button type="button" className="link" onClick={() => void describe(project)}>{project.description || 'Ajouter une description'}</button>
            <div className="lines">{project.progressions.map((p) => <button key={p.id} type="button" className="line" onClick={() => { openProgression(project.id, p.id); go('studio') }}><b>{p.name}</b><span>{p.chords.slice(0, 8).map(chordName).join('  ') || 'Vide'}{p.chords.length > 8 ? '  …' : ''}</span><span className="muted">{keyName(p.key)}, {p.bpm} BPM{p.melody.length ? ', mélodie' : ''}{p.bass.length ? ', basse' : ''}</span></button>)}</div>
          </article>
        ))}
        {over && <p className="hint">Dépose ton fichier MIDI ou ton projet ici.</p>}
      </div>
      {restoring && <Restore project={restoring === 'deleted' ? null : restoring} onClose={() => setRestoring(null)} />}
    </Scroll>
  )
}

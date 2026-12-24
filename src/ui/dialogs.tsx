import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Play } from 'lucide-react'
import { exportBlocks, exportProgression, openTarget } from '../app/actions'
import { currentProgression, set, setSettings, setTool, useProgression, useStore } from '../app/store'
import { PART_NAMES, partNotes, type ExportPart } from '../midi/file'
import { KINDS, search, type Kind, type Result } from '../search/search'
import { chordName } from '../theory/chords'
import { Button, Dialog, Empty, Segments } from './kit'
import { strike, playNotes } from './music'

const EXAMPLES = ['accords mélancoliques en do mineur', 'progression jazz en fa', 'qu’est-ce qu’une dominante', 'gamme dorienne', 'Cm7 Fm9 G7']
const close = () => set({ dialog: null })

export function SearchDialog() {
  const saved = useStore((s) => s.settings.tools.search)
  const projects = useStore((s) => s.projects)
  const [text, setText] = useState(saved.text)
  const [kind, setKind] = useState<Kind | null>(saved.kind)
  const [index, setIndex] = useState(0)
  const query = useDeferredValue(text)
  const results = useMemo(() => search(query, projects, kind), [query, projects, kind])
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => setIndex(0), [query, kind])
  useEffect(() => { list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }) }, [index])
  // La dernière recherche est retrouvée à la prochaine ouverture.
  useEffect(() => { const timer = setTimeout(() => setTool('search', { text, kind }), 400); return () => clearTimeout(timer) }, [text, kind])
  const open = (result: Result | undefined) => { if (!result) return; setTool('search', { text, kind }); close(); openTarget(result.target, result.title) }
  const listen = (result: Result) => result.kind === 'scale' ? playNotes(result.id, result.sound!.map((midi, i) => ({ midi, start: i * 0.5, beats: 0.5, velocity: 90 }))) : strike(result.sound!)
  return (
    <Dialog title="Rechercher" wide onClose={close}>
      <div className="search">
        <input autoFocus aria-label="Rechercher un accord, une gamme, une ambiance ou un cours" placeholder="Accord, gamme, ambiance, cours, projet" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(0, Math.min(results.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))) } if (e.key === 'Enter') open(results[index]) }} />
        <div className="chips" role="group" aria-label="Type de résultat">
          {[null, ...(Object.keys(KINDS) as Kind[])].map((id) => <button key={id ?? 'all'} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{id ? KINDS[id] : 'Tout'}</button>)}
        </div>
        <div className="results" ref={list}>
          {results.map((result, i) => (
            <div key={result.id} className={`result ${i === index ? 'on' : ''}`} onPointerMove={() => { if (i !== index) setIndex(i) }}>
              <button type="button" className="plain" onClick={() => open(result)}><b>{result.title}</b><span>{result.detail}</span></button>
              <span className="muted small">{KINDS[result.kind]}</span>
              {result.sound && <Button icon tone="quiet" tip="Écouter" onClick={() => listen(result)}><Play fill="currentColor" /></Button>}
              <Button icon tone="quiet" tip="Ouvrir" onClick={() => open(result)}><ArrowRight /></Button>
            </div>
          ))}
          {!text.trim() && <div className="empty"><h3>Écris ta question avec tes mots</h3><div className="chips">{EXAMPLES.map((example) => <button key={example} type="button" onClick={() => setText(example)}>{example}</button>)}</div></div>}
          {text.trim() && query === text && !results.length && <Empty title="Aucun résultat" action={kind && <Button onClick={() => setKind(null)}>Chercher partout</Button>}>Essaie un mot plus court, un nom d’accord comme Cm7, ou une ambiance.</Empty>}
        </div>
      </div>
    </Dialog>
  )
}

export function ExportDialog() {
  const progression = useProgression()
  const mode = useStore((s) => s.settings.exportMode)
  const selected = useStore((s) => s.selected)
  const block = progression.chords.find((b) => b.id === selected)
  const available = (Object.keys(PART_NAMES) as ExportPart[]).filter((part) => partNotes(progression, part).length)
  const [what, setWhat] = useState<'all' | 'chord'>('all')
  const [off, setOff] = useState<ExportPart[]>([])
  const [busy, setBusy] = useState(false)
  const parts = available.filter((part) => !off.includes(part))
  const label = { chords: 'Accords', melody: 'Mélodie', bass: 'Basse' }
  const run = async () => {
    setBusy(true)
    const done = what === 'chord' && block ? await exportBlocks(chordName(block), [block], progression.bpm, progression.meter) : await exportProgression(currentProgression(), parts, mode)
    setBusy(false)
    if (done) close()
  }
  if (!available.length) return <Dialog title="Exporter en MIDI" onClose={close}><Empty title="Cette progression est vide">Ajoute des accords, une mélodie ou une basse, puis reviens ici.</Empty></Dialog>
  return (
    <Dialog title="Exporter en MIDI" onClose={close}>
      <p>Un fichier MIDI contient les notes, pas le son. Ton logiciel de musique les joue avec ses instruments.</p>
      {block && <Segments label="Contenu" value={what} options={[['all', progression.name], ['chord', `Accord ${chordName(block)}`]]} onChange={setWhat} />}
      {what === 'all' && <>
        <fieldset className="checks"><legend>Parties</legend>{available.map((part) => <label key={part}><input type="checkbox" checked={!off.includes(part)} onChange={(e) => setOff(e.target.checked ? off.filter((p) => p !== part) : [...off, part])} />{label[part]}</label>)}</fieldset>
        {parts.length > 1 && <Segments label="Fichiers" value={mode} options={[['one', 'Un seul, une piste par partie'], ['many', 'Un par partie']]} onChange={(exportMode) => setSettings({ exportMode })} />}
      </>}
      <p className="note">Dans FL Studio : fais glisser le fichier sur le Channel Rack, ou utilise File, Import, MIDI file. Coche « Create one channel per track » pour garder les parties séparées.</p>
      <footer><Button tone="quiet" onClick={close}>Annuler</Button><Button tone="primary" disabled={busy || (what === 'all' && !parts.length)} onClick={() => void run()}>{busy ? 'Enregistrement…' : 'Choisir l’emplacement'}</Button></footer>
    </Dialog>
  )
}

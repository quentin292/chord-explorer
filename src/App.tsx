import { Component, lazy, Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeft, AudioWaveform, BookOpen, Download, FolderOpen, GraduationCap, Layers, Play, Redo2, Repeat, Search, SlidersHorizontal, Square, Undo2, type LucideIcon } from 'lucide-react'
import { onMidiState, midiState, selectMidiInput, startMidi } from './input/midi'
import { attachComputerKeyboard, detectLayout } from './input/computer'
import { onMidiMessage } from './input/live'
import { configureOutput, configureSound, noteOff, noteOn } from './audio/engine'
import { INSTRUMENTS, type InstrumentId } from './audio/instruments'
import { applyColors, PALETTES } from './app/palettes'
import { attachShortcuts } from './app/keys'
import { editProgression, flushNow, get, go, goBack, redo, set, setSettings, setSound, undo, useProgression, useStore } from './app/store'
import type { Page } from './app/types'
import { Button, NumberField, Questions, Select, Toasts, Tooltip } from './ui/kit'
import { ExportDialog, SearchDialog } from './ui/dialogs'
import { KeyboardDock } from './ui/Dock'
import { silence, toggleProgression, usePlayedKeys, usePlaying } from './ui/music'

const loaders = {
  studio: () => import('./pages/Studio'),
  chords: () => import('./pages/Chords'),
  library: () => import('./pages/Library'),
  lessons: () => import('./pages/Lessons'),
  projects: () => import('./pages/Projects'),
  settings: () => import('./pages/Settings'),
} satisfies Record<Page, () => Promise<{ default: () => ReactNode }>>
const PAGES = Object.fromEntries(Object.entries(loaders).map(([page, load]) => [page, lazy(load)])) as unknown as Record<Page, ReturnType<typeof lazy>>

const NAV: [Page, string, LucideIcon][] = [
  ['studio', 'Studio', AudioWaveform], ['chords', 'Accords', Layers], ['library', 'Bibliothèque', BookOpen], ['lessons', 'Cours', GraduationCap], ['projects', 'Projets', FolderOpen],
]
const INSTRUMENT_OPTIONS = (Object.keys(INSTRUMENTS) as InstrumentId[]).map((id) => [id, INSTRUMENTS[id].name] as const)

/** Une page en panne n'emporte pas le reste du logiciel. */
class Guard extends Component<{ page: Page; children: ReactNode }, { failed: Page | null }> {
  state = { failed: null as Page | null }
  static getDerivedStateFromError() { return { failed: get().settings.page } }
  componentDidCatch(error: Error) { window.api.log(`page ${get().settings.page} : ${error.stack}`) }
  componentDidUpdate() { if (this.state.failed && this.state.failed !== this.props.page) this.setState({ failed: null }) }
  render() {
    if (this.state.failed !== this.props.page) return this.props.children
    return <div className="empty tall"><h3>Cette page a rencontré un problème</h3><p>Tes projets sont enregistrés. Réessaie, ou annule ta dernière modification si le problème revient.</p><div className="row"><Button tone="primary" onClick={() => this.setState({ failed: null })}>Réessayer</Button><Button onClick={() => { undo(); this.setState({ failed: null }) }}>Annuler la dernière modification</Button></div></div>
  }
}

function TopBar() {
  const p = useProgression()
  const loop = useStore((s) => s.loop)
  const canBack = useStore((s) => s.back.length > 0)
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { instrument } = useStore((s) => s.settings.sound)
  const saving = useStore((s) => s.saving)
  const playing = usePlaying() === 'progression'
  return (
    <header className="top">
      <div className="brand">Chord Explorer</div>
      <Button icon tone="quiet" tip="Page précédente" shortcut="back" disabled={!canBack} onClick={goBack}><ArrowLeft /></Button>
      <button type="button" className="find" onClick={() => set({ dialog: 'search' })} data-tip="Rechercher partout" data-shortcut="search"><Search /><span>Rechercher</span></button>
      <div className="trans">
        <Button icon tone="quiet" tip="Annuler" shortcut="undo" disabled={!canUndo} onClick={undo}><Undo2 /></Button>
        <Button icon tone="quiet" tip="Rétablir" shortcut="redo" disabled={!canRedo} onClick={redo}><Redo2 /></Button>
        <Button tone="primary" className="play" on={playing} tip={`Lire « ${p.name} »`} shortcut="play" onClick={() => toggleProgression()}><Play fill="currentColor" /><span>Lire</span></Button>
        <Button tone="danger" className="stop" tip="Couper tous les sons" shortcut="silence" onClick={silence}><Square fill="currentColor" /><span>Stop</span></Button>
        <Button icon on={loop} tip="Lecture en boucle" shortcut="loop" onClick={() => set({ loop: !loop })}><Repeat /></Button>
        <Select label="Instrument" hideLabel tip="Instrument" value={instrument} options={INSTRUMENT_OPTIONS} onChange={(next) => setSound({ instrument: next })} />
        <NumberField label="Tempo" hideLabel unit="BPM" min={20} max={300} value={p.bpm} tip="Tempo, en battements par minute. Flèches haut et bas pour ajuster." onChange={(bpm) => editProgression({ bpm }, 'bpm')} />
        <Button className="export" tip="Exporter la suite ouverte" shortcut="export" onClick={() => set({ dialog: 'export' })}><Download /><span>Exporter en MIDI</span></Button>
      </div>
      <div className={`saving ${saving}`} role="status" data-tip={saving === 'error' ? 'L’enregistrement a échoué. Le logiciel réessaie tout seul.' : 'Tes projets s’enregistrent tout seuls.'}><i /><span>{{ saved: 'Enregistré', pending: 'Enregistrement…', error: 'Non enregistré' }[saving]}</span></div>
    </header>
  )
}

function Nav() {
  const page = useStore((s) => s.settings.page)
  const update = useStore((s) => s.update)
  const midi = useSyncExternalStore(onMidiState, midiState)
  return (
    <nav className="nav" aria-label="Pages">
      {NAV.map(([id, name, Icon]) => <button key={id} type="button" aria-label={name} aria-current={page === id ? 'page' : undefined} data-tip={name} onClick={() => go(id)}><Icon /><span>{name}</span></button>)}
      <div className="foot">
        {(update.status === 'available' || update.status === 'ready') && <button type="button" className="update" data-tip="Voir la mise à jour" onClick={() => go('settings')}><Download /><span>{update.status === 'ready' ? 'Prête à installer' : `Version ${update.version}`}</span></button>}
        <button type="button" aria-label="Réglages" aria-current={page === 'settings' ? 'page' : undefined} data-tip="Réglages" data-shortcut="settings" onClick={() => go('settings')}><SlidersHorizontal /><span>Réglages</span></button>
        {midi.active && <p data-tip="Clavier MIDI connecté"><i className="dot T" /><span>{midi.inputs.find((input) => input.id === midi.active)?.name}</span></p>}
      </div>
    </nav>
  )
}

export function App() {
  const { page, palette, custom, zoom, sound, latency, device, midi, autoUpdate } = useStore((s) => s.settings)
  const dialog = useStore((s) => s.dialog)
  usePlayedKeys()
  useEffect(() => applyColors(palette === 'custom' ? custom : (PALETTES[palette] ?? PALETTES.analog).colors), [palette, custom])
  useEffect(() => window.api.setZoom(zoom), [zoom])
  useEffect(() => configureSound(sound), [sound])
  // Le contexte audio n'est touché que si l'utilisateur a choisi autre chose que les valeurs de départ.
  const touched = useRef(false)
  useEffect(() => {
    if (!touched.current && latency === 'interactive' && !device) { touched.current = true; return }
    touched.current = true
    void configureOutput(latency, device)
  }, [latency, device])
  useEffect(() => selectMidiInput(midi), [midi])
  useEffect(() => {
    void startMidi(onMidiMessage, get().settings.midi)
    if (!get().settings.layout) void detectLayout().then((layout) => setSettings({ layout }))
    const stopKeyboard = attachComputerKeyboard({
      // Une fenêtre ouverte ou un champ de texte passe avant le piano.
      enabled: () => !document.querySelector('dialog[open], [data-capture]') && ['chords', 'lessons'].includes(get().settings.page),
      keymap: () => get().settings.keymap,
      base: () => 12 * (get().settings.octave + 1),
      on: noteOn, off: noteOff,
    })
    const stopShortcuts = attachShortcuts()
    const closing = (event: BeforeUnloadEvent) => { if (!flushNow()) event.preventDefault() }
    const mouse = (event: MouseEvent) => { if (event.button === 3) goBack() }
    // Après un clic, le bouton rend la main : la barre d'espace lance la lecture au lieu de recliquer dessus.
    const settle = (event: MouseEvent) => { if (event.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur() }
    const picked = (event: Event) => { if (event.target instanceof HTMLSelectElement) event.target.blur() }
    window.addEventListener('beforeunload', closing)
    window.addEventListener('mouseup', mouse)
    window.addEventListener('click', settle)
    window.addEventListener('change', picked)
    const warm = requestIdleCallback(() => Object.values(loaders).forEach((load) => void load()), { timeout: 3000 })
    return () => { stopKeyboard(); stopShortcuts(); window.removeEventListener('beforeunload', closing); window.removeEventListener('mouseup', mouse); window.removeEventListener('click', settle); window.removeEventListener('change', picked); cancelIdleCallback(warm) }
  }, [])
  useEffect(() => {
    if (!autoUpdate) return
    const first = setTimeout(() => void window.api.checkUpdate(), 8000)
    const often = setInterval(() => void window.api.checkUpdate(), 6 * 3600_000)
    return () => { clearTimeout(first); clearInterval(often) }
  }, [autoUpdate])

  const Current = PAGES[page]
  return (
    <div className="app">
      <TopBar />
      <Nav />
      <main key={page} className={`page-${page}`}><Guard page={page}><Suspense fallback={<div className="empty tall"><p>Ouverture…</p></div>}><Current /></Suspense></Guard></main>
      {page === 'chords' && <KeyboardDock />}
      {dialog === 'search' && <SearchDialog />}
      {dialog === 'export' && <ExportDialog />}
      <Questions />
      <Toasts />
      <Tooltip />
    </div>
  )
}

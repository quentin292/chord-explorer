import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { latencyMs, noteOff, noteOn } from '../audio/engine'
import { COLOR_NAMES, contrast, PALETTES, type Colors } from '../app/palettes'
import { comboFor, comboOf, isUsableCombo, SHORTCUTS, showCombo, type ShortcutId } from '../app/shortcuts'
import { fail, flush, load, resetSettings, set, setSettings, setSound, toast, useStore } from '../app/store'
import { DEFAULT_KEYMAP, keyLabel } from '../input/computer'
import { midiState, onMidiState } from '../input/midi'
import { midiName } from '../theory/notes'
import { INSTRUMENT_OPTIONS } from '../ui/controls'
import { Button, confirm, Scroll, Segments, Select, Slider, Toggle } from '../ui/kit'
import { Piano } from '../ui/Piano'
import { openLink } from './Library'

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="part"><h2>{title}</h2><div>{children}</div></section>

function Palettes() {
  const { palette, custom } = useStore((s) => s.settings)
  const colors = palette === 'custom' ? custom : (PALETTES[palette] ?? PALETTES.analog).colors
  const change = (name: keyof Colors, value: string) => setSettings({ palette: 'custom', custom: { ...colors, [name]: value } })
  const weak = contrast(colors.background, colors.text) < 7
  return (
    <>
      <div className="palettes" role="group" aria-label="Palette de couleurs">
        {[...Object.entries(PALETTES), ['custom', { name: 'La mienne', colors: custom }] as const].map(([id, p]) => (
          <button key={id} type="button" aria-pressed={palette === id} onClick={() => setSettings({ palette: id })} style={{ background: p.colors.background, color: p.colors.text }}>
            <span>{(['rest', 'motion', 'tension', 'keys'] as const).map((name) => <i key={name} style={{ background: p.colors[name] }} />)}</span>{p.name}{palette === id && <Check />}
          </button>
        ))}
      </div>
      <p className="muted small">Change une couleur ci-dessous : ta version est gardée dans « La mienne ».</p>
      <div className="swatches">{(Object.keys(COLOR_NAMES) as (keyof Colors)[]).map((name) => <label key={name}><input type="color" value={colors[name]} onChange={(e) => change(name, e.target.value)} />{COLOR_NAMES[name]}</label>)}</div>
      {weak && <p className="error">Le texte se détache peu du fond. Choisis un texte plus clair ou un fond plus sombre pour lire sans effort.</p>}
    </>
  )
}

function Output() {
  const { latency, device, sound } = useStore((s) => s.settings)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [delay, setDelay] = useState(0)
  useEffect(() => {
    const list = () => void navigator.mediaDevices.enumerateDevices().then((all) => setDevices(all.filter((d) => d.kind === 'audiooutput' && d.deviceId && !['default', 'communications'].includes(d.deviceId)))).catch((error) => window.api.log(`sorties audio : ${error}`))
    list()
    navigator.mediaDevices.addEventListener('devicechange', list)
    return () => navigator.mediaDevices.removeEventListener('devicechange', list)
  }, [])
  useEffect(() => { const timer = setInterval(() => setDelay(latencyMs()), 1000); setDelay(latencyMs()); return () => clearInterval(timer) }, [latency, device])
  const known = !device || devices.some((d) => d.deviceId === device)
  return (
    <>
      <Select label="Sortie audio" value={device} options={[['', 'Celle de Windows'], ...(known ? [] : [[device, 'Sortie débranchée'] as const]), ...devices.map((d) => [d.deviceId, d.label || 'Sortie audio'] as const)]} onChange={(next) => setSettings({ device: next })} />
      <Segments label="Latence" tip="Délai entre la touche et le son. Si tu entends des craquements, choisis « Stable »." value={latency} options={[['interactive', 'Rapide'], ['balanced', 'Équilibrée'], ['playback', 'Stable']]} onChange={(next) => setSettings({ latency: next })} />
      <div className="row"><p className="muted small">{delay ? `Délai mesuré : environ ${delay} ms.` : 'Le délai s’affiche après le premier son.'}</p><Button onClick={() => { noteOn(60); setTimeout(() => noteOff(60), 700) }}>Tester le son</Button></div>
      <Slider label="Volume" min={0} max={1} step={0.01} value={sound.volume} show={`${Math.round(sound.volume * 100)} %`} onChange={(volume) => setSound({ volume })} />
      <Select label="Instrument" value={sound.instrument} options={INSTRUMENT_OPTIONS} onChange={(instrument) => setSound({ instrument, attack: null, release: null })} />
    </>
  )
}

function Keys() {
  const { keymap, layout, octave } = useStore((s) => s.settings)
  const [target, setTarget] = useState<number | null>(null)
  const base = 48
  useEffect(() => {
    if (target === null) return
    const capture = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') return setTarget(null)
      if (!/^(Key|Digit|Numpad|Bracket|Semicolon|Comma|Period|Slash|Quote|Backquote|Backslash|IntlBackslash|Equal|Minus)/.test(event.code)) return toast('Choisis une lettre, un chiffre ou un signe.')
      const next = Object.fromEntries(Object.entries(keymap).filter(([code, step]) => code !== event.code && step !== target))
      setSettings({ keymap: { ...next, [event.code]: target } })
      setTarget(null)
    }
    window.addEventListener('keydown', capture, true)
    return () => window.removeEventListener('keydown', capture, true)
  }, [target, keymap])
  const letters = new Map(Object.entries(keymap).map(([code, step]) => [base + step, keyLabel(code, layout ?? 'azerty')]))
  return (
    <div data-capture={target === null ? undefined : ''}>
      <Segments label="Disposition" value={layout ?? 'azerty'} options={[['azerty', 'AZERTY'], ['qwerty', 'QWERTY']]} onChange={(next) => setSettings({ layout: next })} />
      <Select label="Octave de départ" value={octave} options={[0, 1, 2, 3, 4, 5, 6, 7].map((o) => [o, String(o)] as const)} onChange={(next) => setSettings({ octave: next })} />
      <p className="muted small" role="status">{target === null ? 'Pour changer une touche : clique sur une note du piano, puis appuie sur la touche de l’ordinateur.' : `Appuie sur la touche qui jouera ${midiName(base + target).replace(/\d+$/, '')}. Échap pour abandonner.`}</p>
      <Piano low={base} high={base + 35} letters={letters} marks={target === null ? undefined : new Map([[base + target, '?']])} onPress={(midi) => setTarget(midi - base)} className="mid" />
      <div className="row">{target !== null && <Button onClick={() => { setSettings({ keymap: Object.fromEntries(Object.entries(keymap).filter(([, step]) => step !== target)) }); setTarget(null) }}>Libérer cette note</Button>}<Button tone="quiet" onClick={() => { setSettings({ keymap: DEFAULT_KEYMAP }); setTarget(null) }}><RotateCcw />Disposition de départ</Button></div>
    </div>
  )
}

function Shortcuts() {
  const custom = useStore((s) => s.settings.shortcuts)
  const [target, setTarget] = useState<ShortcutId | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!target) return
    const capture = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') { setTarget(null); return setError('') }
      const combo = comboOf(event)
      if (!combo || event.repeat) return
      const used = (Object.keys(SHORTCUTS) as ShortcutId[]).find((id) => id !== target && comboFor(custom, id) === combo)
      if (!isUsableCombo(combo)) return setError('Ajoute Ctrl ou Alt : une lettre seule joue une note.')
      if (used) return setError(`${showCombo(combo)} sert déjà à « ${SHORTCUTS[used].name} ».`)
      setSettings({ shortcuts: { ...custom, [target]: combo } })
      setTarget(null)
      setError('')
    }
    window.addEventListener('keydown', capture, true)
    return () => window.removeEventListener('keydown', capture, true)
  }, [target, custom])
  return (
    <div data-capture={target ? '' : undefined}>
      <div className="shortcuts">{(Object.keys(SHORTCUTS) as ShortcutId[]).map((id) => <div key={id}><span>{SHORTCUTS[id].name}</span><Button on={target === id} aria-label={`Modifier le raccourci : ${SHORTCUTS[id].name}`} onClick={() => { setTarget(target === id ? null : id); setError('') }}>{target === id ? 'Appuie sur les touches…' : showCombo(comboFor(custom, id))}</Button></div>)}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <Button tone="quiet" disabled={!Object.keys(custom).length} onClick={() => setSettings({ shortcuts: {} })}><RotateCcw />Raccourcis de départ</Button>
    </div>
  )
}

function Updates() {
  const { version } = useStore((s) => s.app)
  const update = useStore((s) => s.update)
  const auto = useStore((s) => s.settings.autoUpdate)
  const run = (work: () => Promise<void>) => void work().catch((error) => fail('La mise à jour n’a pas pu aboutir. Ta version actuelle continue de fonctionner.', error))
  const text = { idle: '', checking: 'Recherche en cours…', none: 'Tu as la dernière version.', available: `La version ${update.version} est disponible.`, downloading: `Téléchargement : ${Math.round(update.percent ?? 0)} %`, ready: `La version ${update.version} est prête. Tes projets et réglages sont conservés.`, error: update.message ?? '' }[update.status]
  // Les notes de version viennent de GitHub : on n'affiche que leur texte.
  const notes = update.notes ? new DOMParser().parseFromString(update.notes, 'text/html').body.textContent?.trim() : ''
  return (
    <>
      <p>Version installée : <strong>{version}</strong></p>
      <Toggle label="Chercher les mises à jour au démarrage" value={auto} onChange={(autoUpdate) => setSettings({ autoUpdate })} />
      {text && <p role="status" className={update.status === 'error' ? 'error' : ''}>{text}</p>}
      {update.status === 'downloading' && <progress max={100} value={update.percent ?? 0} aria-label="Téléchargement" />}
      {notes && ['available', 'ready'].includes(update.status) && <details open><summary>Nouveautés</summary><p className="notes-text">{notes}</p></details>}
      <div className="row">
        {update.status === 'available' ? <><Button tone="primary" onClick={() => run(window.api.downloadUpdate)}>Télécharger</Button><Button tone="quiet" onClick={() => set({ update: { status: 'idle' } })}>Plus tard</Button></>
          : update.status === 'ready' ? <><Button tone="primary" onClick={() => run(window.api.installUpdate)}>Installer et relancer</Button><Button tone="quiet" onClick={() => toast('Elle s’installera quand tu fermeras le logiciel.')}>À la fermeture</Button></>
          : <Button disabled={['checking', 'downloading'].includes(update.status)} onClick={() => run(window.api.checkUpdate)}>Chercher une mise à jour</Button>}
      </div>
    </>
  )
}

const LICENCES: [string, string, string][] = [
  ['Sons de piano : Salamander Grand Piano, par Alexander Holm', 'CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'],
  ['Police Archivo, par Omnibus-Type', 'SIL OFL 1.1', 'https://openfontlicense.org/'],
  ['Electron, React, Lucide, Tone.js Midi, electron-updater', 'MIT et ISC', 'https://github.com/electron/electron/blob/main/LICENSE'],
]

export default function Settings() {
  const { zoom, middleC, midi, exportMode } = useStore((s) => s.settings)
  const { dataDir, exportDir } = useStore((s) => s.app)
  const app = useStore((s) => s.app)
  const devices = useSyncExternalStore(onMidiState, midiState)
  const names = devices.inputs.map((input) => input.name)
  const chooseExport = async () => { const folder = await window.api.chooseExportDir().catch((error) => { fail('Ce dossier ne peut pas être utilisé.', error); return null }); if (folder) set({ app: { ...app, exportDir: folder } }) }
  const chooseData = async () => {
    try { await flush(); if (await window.api.chooseDataDir()) { await load(); toast('Le nouveau dossier est utilisé.') } } catch (error) { fail('Tes projets n’ont pas pu être copiés dans ce dossier. Ils restent à leur place.', error) }
  }
  const reset = async () => { if (await confirm({ title: 'Rétablir les réglages de départ ?', text: 'Couleurs, son, clavier, raccourcis et outils reviennent à leur état d’origine. Tes projets, tes favoris et tes cours ne changent pas.', action: 'Rétablir' })) { resetSettings(); toast('Réglages rétablis.') } }
  return (
    <Scroll name="settings" className="pad settings">
      <header className="head"><h1>Réglages</h1></header>
      <Part title="Couleurs"><Palettes /></Part>
      <Part title="Affichage">
        <Segments label="Taille de l’interface" value={zoom} options={[[0.9, '90 %'], [1, '100 %'], [1.1, '110 %'], [1.25, '125 %'], [1.5, '150 %']]} onChange={(next) => setSettings({ zoom: next })} />
        <Segments label="Nom du do central" tip="Le même do porte deux noms selon les logiciels." value={middleC} options={[[4, 'C4, usage courant'], [5, 'C5, comme FL Studio']]} onChange={(next) => setSettings({ middleC: next })} />
        <p>Langue : français. L’anglais n’est pas encore disponible.</p>
      </Part>
      <Part title="Son"><Output /></Part>
      <Part title="Clavier MIDI">
        {devices.status === 'unavailable' ? <p className="error">Le MIDI n’est pas disponible. Le reste du logiciel fonctionne normalement.</p>
          : <Select label="Appareil" value={midi} options={[['', names.length ? 'Premier branché' : 'Aucun appareil branché'], ...(midi && !names.includes(midi) ? [[midi, `${midi} (débranché)`] as const] : []), ...names.map((name) => [name, name] as const)]} onChange={(name) => setSettings({ midi: name })} />}
      </Part>
      <Part title="Clavier de l’ordinateur"><Keys /></Part>
      <Part title="Raccourcis"><Shortcuts /></Part>
      <Part title="Export">
        <Segments label="Par défaut" value={exportMode} options={[['one', 'Un fichier, une piste par partie'], ['many', 'Un fichier par partie']]} onChange={(next) => setSettings({ exportMode: next })} />
        <div className="row between"><p className="muted small path">{exportDir || 'Dossier Documents'}</p><Button onClick={() => void chooseExport()}>Changer de dossier</Button></div>
      </Part>
      <Part title="Projets">
        <p className="muted small path">{dataDir}</p>
        <div className="row"><Button onClick={() => void window.api.openFolder('data').catch((error) => fail('Impossible d’ouvrir ce dossier.', error))}>Ouvrir le dossier</Button><Button onClick={() => void chooseData()}>Changer de dossier</Button></div>
        <p className="muted small">Une copie de sauvegarde est faite chaque jour. Les sept dernières sont gardées dans « sauvegardes ». Si tu changes de dossier, l’ancien reste en place.</p>
      </Part>
      <Part title="Mises à jour"><Updates /></Part>
      <Part title="À propos">
        <ul className="sources">{LICENCES.map(([what, licence, url]) => <li key={what}>{what}. <button type="button" className="link" onClick={() => openLink(url)}>{licence}</button></li>)}</ul>
        <div className="row"><Button tone="quiet" onClick={() => void window.api.openFolder('logs').catch((error) => fail('Le journal est encore vide.', error))}>Ouvrir le journal technique</Button><Button onClick={() => void reset()}><RotateCcw />Rétablir les réglages de départ</Button></div>
      </Part>
    </Scroll>
  )
}

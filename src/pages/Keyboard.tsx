import { useEffect, useState, useSyncExternalStore } from 'react'
import { VolumeX } from 'lucide-react'
import { litKeys, onLit } from '../audio/watch'
import { heldKeys, onKeys } from '../audio/engine'
import { addChord, openChord } from '../app/actions'
import { go, setSettings, setTool, toast, useStore } from '../app/store'
import { useLive } from '../input/live'
import { midiState, onMidiState } from '../input/midi'
import { chordName, chordNotes, detectChords, voiceChord, VOICINGS, inversionCount, type Chord, type Placement, type VoicingId } from '../theory/chords'
import { midiName, mod12 } from '../theory/notes'
import { SoundDeck } from '../ui/controls'
import { OctaveButtons, useLetters } from '../ui/Dock'
import { Button, Segments, Select, Toggle } from '../ui/kit'
import { silence } from '../ui/music'
import { Piano } from '../ui/Piano'

const RANGES = [[2, '2 octaves'], [4, '4 octaves'], [7, 'Tout le piano']] as const

/** Position la plus proche de ce qui est joué, pour l'ajouter tel quel au Studio. */
function placementFor(chord: Chord, keys: number[]): Placement {
  const wanted = keys.join()
  for (const voicing of Object.keys(VOICINGS) as VoicingId[]) for (let inversion = 0; inversion < inversionCount(chord, voicing); inversion++) for (let octave = 1; octave < 7; octave++) {
    const placement = { octave, inversion, voicing }
    if (voiceChord(chord, placement).join() === wanted) return placement
  }
  return { octave: Math.min(6, Math.max(1, Math.floor(keys[0] / 12) - 1)), inversion: 0, voicing: 'close' }
}

export default function Keyboard() {
  const { octave, middleC, midi: wanted, layout, tools } = useStore((s) => s.settings)
  const lit = useSyncExternalStore(onLit, litKeys)
  const held = useSyncExternalStore(onKeys, heldKeys)
  const midi = useSyncExternalStore(onMidiState, midiState)
  const live = useLive()
  const letters = useLetters()
  const [span, setSpan] = useState<number>(4)
  const [recent, setRecent] = useState<number[]>([])
  // Le dernier accord reste affiché après avoir relâché les touches : on a le temps de le lire.
  const [last, setLast] = useState<number[]>([])
  useEffect(() => {
    let before: ReadonlySet<number> = new Set()
    return onKeys(() => {
      const now = heldKeys()
      const added = [...now].filter((key) => !before.has(key))
      if (added.length) { setRecent((list) => [...list, ...added].slice(-16)); setLast([...now].sort((a, b) => a - b)) }
      before = now
    })
  }, [])
  const shown = held.size ? [...held].sort((a, b) => a - b) : last
  const detected = detectChords(shown)
  const [best] = detected
  const start = 12 * (octave + 1)
  const [low, high] = span === 7 ? [21, 108] : span === 2 ? [Math.min(start, 96), Math.min(start + 31, 127)] : [Math.max(0, Math.min(36, start)), Math.min(127, Math.max(84, start + 31))]
  const show = tools.keyboard.show
  const marks = show.length ? new Map(show.map((key) => [key, midiName(key).replace(/-?\d+$/, '')])) : undefined
  return (
    <div className="keyboard">
      <section className="glass">
        <div className="glass-text">
          <h1>{best ? chordName(best) : shown.length ? shown.map((key) => midiName(key, middleC)).join(' ') : 'Joue'}</h1>
          <p className={best ? 'n' : ''}>{best ? chordNotes(best).join(' ') : shown.length ? 'Une note' : 'Souris, clavier de l’ordinateur ou clavier MIDI'}</p>
          <p>{best ? `${best.exact ? 'Accord reconnu' : 'Accord le plus proche'}${mod12(shown[0]) === mod12(voiceChord(best, { octave: 4, inversion: 0, voicing: 'close' })[0]) ? '' : `, basse ${midiName(shown[0]).replace(/-?\d+$/, '')}`}.` : `Notes jouées : ${recent.map((key) => midiName(key, middleC)).join(' ') || 'aucune pour l’instant'}`}</p>
          {best && <div className="row"><Button onClick={() => { addChord(best, placementFor(best, shown)); toast(`${chordName(best)} ajouté au Studio.`, { action: { label: 'Ouvrir le Studio', run: () => go('studio') } }) }}>Ajouter au Studio</Button><Button tone="quiet" onClick={() => openChord(best)}>Voir la fiche</Button>{detected.slice(1, 4).filter((d) => d.exact).map((d) => <Button key={chordName(d)} tone="quiet" tip="Autre lecture des mêmes notes" onClick={() => openChord(d)}>{chordName(d)}</Button>)}</div>}
        </div>
        <div className="status">
          <p><i className={`dot ${midi.active ? 'T' : ''}`} />{midi.active ? `${midi.inputs.find((input) => input.id === midi.active)?.name} est connecté` : midi.status === 'unavailable' ? 'Le MIDI n’est pas disponible sur cet ordinateur' : wanted ? `${wanted} n’est pas branché` : 'Aucun clavier MIDI branché'}</p>
          {midi.active ? <><p>Vélocité reçue : {live.velocity ?? 'aucune'}</p><p>Pédales : {[live.pedals.sustain && 'maintien', live.pedals.sostenuto && 'tonale', live.pedals.soft && 'douce'].filter(Boolean).join(', ') || 'relâchées'}</p></> : <p className="muted">Branche-le quand tu veux : il est détecté tout seul. En attendant, joue avec les lettres affichées sur les touches.</p>}
          {midi.inputs.length > 0 && <Select label="Clavier" value={wanted} options={[['', 'Premier branché'], ...midi.inputs.map((input) => [input.name, input.name] as const)]} onChange={(name) => setSettings({ midi: name })} />}
        </div>
      </section>
      <div className="bar">
        <OctaveButtons />
        <Segments label="" value={span} options={RANGES} onChange={setSpan} />
        <Segments label="Lettres" value={layout ?? 'azerty'} options={[['azerty', 'AZERTY'], ['qwerty', 'QWERTY']]} onChange={(next) => setSettings({ layout: next })} />
        <QuickKeys />
        <Button tone="quiet" onClick={() => go('settings')}>Changer les touches</Button>
        {show.length > 0 && <Button tone="quiet" onClick={() => setTool('keyboard', { show: [] })}>Effacer les notes montrées</Button>}
        <Button icon tip="Couper tous les sons" shortcut="silence" onClick={silence} disabled={!lit.size}><VolumeX /></Button>
      </div>
      <Piano low={low} high={high} letters={letters} marks={marks} className="big" />
      <SoundDeck />
    </div>
  )
}
function QuickKeys() {
  const on = useStore((s) => s.settings.quickKeys)
  return <Toggle label="Clavier rapide" tip="Garde le clavier de l’ordinateur actif sur toutes les pages." value={on} onChange={(quickKeys) => setSettings({ quickKeys })} />
}

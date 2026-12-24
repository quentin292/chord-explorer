import { useEffect, useRef, useState } from 'react'
import { Heart, Play, Square } from 'lucide-react'
import { onPlayer, playingId } from '../audio/player'
import { onFrame } from '../audio/watch'
import { isFavorite, openChord, sendToStudio, toggleFavorite } from '../app/actions'
import { useStore } from '../app/store'
import type { Example } from '../content/library'
import { chordName, chordNotes, chordPitchClasses, chordType, parseChord, type Chord } from '../theory/chords'
import type { Fn } from '../theory/harmony'
import type { Meter as TimeSignature } from '../theory/music'
import { midiName, mod12, pitchClass, ROOTS, SPELLINGS } from '../theory/notes'
import { SCALES, scaleNotes, type Key } from '../theory/scales'
import { METERS } from '../app/validate'
import { Button, FnMark, Select } from './kit'
import { closeKeys, exampleNotes, playNotes, strike, usePlaying } from './music'
import { Piano, rangeFor } from './Piano'

/** Nom de chaque touche, écrit comme dans l'accord : Eb et non D#. */
export function chordMarks(chord: Chord, keys: number[]): Map<number, string> {
  const names = chordNotes(chord)
  const pcs = chordPitchClasses(chord)
  return new Map(keys.map((key) => [key, names[pcs.indexOf(mod12(key))] ?? '']))
}
export function scaleMarks(key: Key, keys: number[]): Map<number, string> {
  const names = scaleNotes(key)
  return new Map(keys.map((midi) => [midi, names.find((name) => pitchClass(name) === mod12(midi)) ?? '']))
}

export function PlayButton({ id, onToggle, label = 'Écouter', icon }: { id: string; onToggle: () => void; label?: string; icon?: boolean }) {
  const on = usePlaying() === id
  return <Button icon={icon} tip={icon ? (on ? 'Arrêter' : label) : undefined} on={on || undefined} onClick={onToggle}>{on ? <Square fill="currentColor" /> : <Play fill="currentColor" />}{!icon && (on ? 'Arrêter' : label)}</Button>
}

export function FavoriteButton({ chord }: { chord: Chord }) {
  const on = useStore((s) => isFavorite(s.profile.chords, chord))
  return <Button icon tone="quiet" on={on} tip={on ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={() => toggleFavorite(chord)}><Heart fill={on ? 'currentColor' : 'none'} /></Button>
}

/** Carte d'accord : un clic l'écoute, un double clic l'ouvre. */
export function ChordCard({ chord, detail, fn, onPick, selected }: { chord: Chord; detail?: string; fn?: Fn; onPick?: () => void; selected?: boolean }) {
  return (
    <button type="button" className={`card chord ${selected ? 'on' : ''}`} aria-pressed={onPick ? selected : undefined} data-tip={onPick ? undefined : 'Clic : écouter. Double clic : ouvrir la fiche.'}
      onClick={() => { strike(closeKeys(chord)); onPick?.() }} onDoubleClick={() => { if (!onPick) openChord(chord) }}>
      <span className="row">{detail !== undefined && <span>{detail}</span>}{fn && <FnMark fn={fn} />}</span>
      <b>{chordName(chord)}</b>
      <span className="notes">{chordNotes(chord).join(' ')}</span>
    </button>
  )
}

/** Ligne de suggestion : écouter, ouvrir la fiche, ajouter. */
export function ChordRow({ chord, detail, fn, onAdd, addLabel = 'Ajouter au Studio' }: { chord: Chord; detail: string; fn?: Fn; onAdd?: () => void; addLabel?: string }) {
  return (
    <div className="next">
      <button type="button" className="plain" data-tip="Clic : écouter. Double clic : ouvrir la fiche." onClick={() => strike(closeKeys(chord))} onDoubleClick={() => openChord(chord)}><b>{chordName(chord)}</b>{fn && <FnMark fn={fn} />}<span>{detail}</span></button>
      <Button icon tone="quiet" tip={addLabel} onClick={onAdd ?? (() => sendToStudio(chord))}>+</Button>
    </div>
  )
}

export function Construction({ chord, keys }: { chord: Chord; keys: number[] }) {
  const middleC = useStore((s) => s.settings.middleC)
  return <p className="muted small">Au clavier : {[...chordMarks(chord, keys)].map(([key, name]) => name + midiName(key, middleC).replace(/^\D+(?=-?\d)/, '')).join(', ')}. Formule : {chordType(chord.type).formula.join(' ')}.</p>
}

export function KeyPicker({ value, onChange, label = 'Tonalité' }: { value: Key; onChange: (key: Key) => void; label?: string }) {
  return (
    <div className="keypick">
      <Select label={label} value={value.root} options={(ROOTS.includes(value.root) ? ROOTS : [value.root, ...ROOTS]).map((root) => [root, root] as const)} onChange={(root) => onChange({ ...value, root })} />
      <Select label="Gamme" hideLabel value={value.scale} options={SCALES.map((scale) => [scale.id, scale.id === 'major' ? 'Majeur' : scale.id === 'minor' ? 'Mineur' : scale.name] as const)} onChange={(scale) => onChange({ ...value, scale })} />
    </div>
  )
}
export function MeterPicker({ value, onChange, hideLabel }: { value: TimeSignature; onChange: (meter: TimeSignature) => void; hideLabel?: boolean }) {
  const all = METERS.some((meter) => meter.join('/') === value.join('/')) ? METERS : [value, ...METERS]
  return <Select label="Mesure" hideLabel={hideLabel} tip="Nombre de temps par mesure. 4/4 est le plus courant." value={value.join('/')} options={all.map((meter) => [meter.join('/'), meter.join('/')] as const)} onChange={(text) => onChange(all.find((meter) => meter.join('/') === text)!)} />
}

/** Noms à écrire sur les touches d'un exemple : ceux de l'accord ou de la gamme, sinon ceux de la légende. */
export function exampleMarks(example: Example, keys: number[], step = 0): Map<number, string> {
  if (example.kind === 'scale') return scaleMarks(example.key, keys)
  if (example.kind === 'chords') return chordMarks(parseChord(example.chords[step])!, keys)
  return new Map(keys.map((midi) => { const names = SPELLINGS[mod12(midi)]; return [midi, names.find((name) => example.caption.includes(name)) ?? names[0]] }))
}

/** Exemple d'un article ou d'un cours, avec son clavier. */
export function ExampleView({ id, example }: { id: string; example: Example }) {
  const notes = exampleNotes(example)
  const [step, setStep] = useState(0)
  // Le clavier suit la lecture : pour une suite d'accords, on montre l'accord en cours.
  const starts = [...new Set(notes.map((note) => note.start))]
  const many = example.kind === 'chords' && starts.length > 1
  useEffect(() => onFrame((beat, playing) => { if (many && playing === id) setStep(Math.max(0, starts.findLastIndex((start) => start <= beat))) }))
  const shown = [...new Set((many ? notes.filter((note) => note.start === starts[step]) : notes).map((note) => note.midi))].sort((a, b) => a - b)
  const chords = example.kind === 'chords' ? example.chords : []
  const marks = exampleMarks(example, shown, step)
  const [low, high] = rangeFor(notes.map((note) => note.midi), 2)
  return (
    <figure className="example">
      <figcaption><PlayButton id={id} onToggle={() => playNotes(id, notes)} /><span>{example.caption}</span>{many && <span className="steps">{chords.map((symbol, i) => <button key={i} type="button" className={i === step ? 'on' : ''} onClick={() => { setStep(i); strike(notes.filter((note) => note.start === starts[i]).map((note) => note.midi)) }}>{symbol}</button>)}</span>}</figcaption>
      <Piano low={low} high={high} marks={marks} className="mini" />
    </figure>
  )
}

/** Trait de lecture, déplacé sans repasser par React. */
export function Playhead({ id, scale }: { id: string; scale: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const hide = () => { if (ref.current && playingId() !== id) ref.current.style.opacity = '0' }
    const stopFrame = onFrame((beat, playing) => { if (ref.current && playing === id) { ref.current.style.opacity = '1'; ref.current.style.transform = `translateX(${beat * scale}px)` } })
    const stopPlayer = onPlayer(hide)
    return () => { stopFrame(); stopPlayer() }
  }, [id, scale])
  return <div ref={ref} className="playhead" style={{ opacity: 0 }} />
}

/** Index du bloc en cours de lecture, ou -1. */
export function useCurrent(id: string, starts: number[]): number {
  const [index, setIndex] = useState(-1)
  const latest = useRef(starts)
  latest.current = starts
  useEffect(() => {
    const stopFrame = onFrame((beat, playing) => setIndex(playing === id ? latest.current.findLastIndex((start) => start <= beat + 1e-6) : -1))
    const stopPlayer = onPlayer(() => { if (playingId() !== id) setIndex(-1) })
    return () => { stopFrame(); stopPlayer() }
  }, [id])
  return index
}

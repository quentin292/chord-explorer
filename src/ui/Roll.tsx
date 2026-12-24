import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { playingId } from '../audio/player'
import { useStore } from '../app/store'
import { chordName } from '../theory/chords'
import { blockStarts, type Block, type Note } from '../theory/music'
import { midiName, mod12, pitchClass } from '../theory/notes'
import { scaleNotes, scalePitchClasses, type Key } from '../theory/scales'
import { Playhead } from './chord'
import { Button, Select } from './kit'
import { strike, toggleProgression } from './music'
import { isBlack } from './Piano'
import { useSize } from './useSize'

type Props = {
  notes: Note[]
  onChange: (notes: Note[], merge?: string) => void
  low: number
  high: number
  beats: number
  bar: number
  blocks: Block[]
  tonality: Key
  /** Mesures choisies, pour ne refaire qu'un passage. */
  range?: [number, number] | null
  onRange?: (range: [number, number] | null) => void
}
const RULER = 34
const KEYS = 64
const GRIDS = [[1, 'Noire'], [0.5, 'Croche'], [0.25, 'Double croche'], [1 / 3, 'Triolet']] as const

/** Éditeur de notes : cliquer pour ajouter, glisser pour déplacer, tirer le bord droit pour allonger. */
export function Roll({ notes, onChange, low, high, beats, bar, blocks, tonality, range, onRange }: Props) {
  const middleC = useStore((s) => s.settings.middleC)
  const [box, size] = useSize<HTMLDivElement>()
  const [zoom, setZoom] = useState(1)
  const [grid, setGrid] = useState<number>(0.5)
  const [selected, setSelected] = useState<number | null>(null)
  const [left, setLeft] = useState(0)
  const length = useRef(1)
  const drag = useRef<{ index: number; mode: 'move' | 'size'; x: number; y: number; note: Note } | { mode: 'range'; from: number; moved: boolean } | null>(null)

  const pcs = scalePitchClasses(tonality)
  const names = useMemo(() => new Map(scaleNotes(tonality).map((name) => [pitchClass(name), name])), [tonality])
  // Une note hors du registre affiché agrandit l'éditeur : aucune ne reste cachée.
  const [from, to] = useMemo(() => [Math.min(low, ...notes.map((n) => n.midi)) - 1, Math.max(high, ...notes.map((n) => n.midi)) + 1], [low, high, notes])
  const rows = to - from + 1
  const rowH = Math.max(13, Math.min(26, (size.height - RULER - 2) / rows))
  const ppb = Math.max(18, (size.width - KEYS - 2) / Math.max(1, beats)) * zoom
  const width = beats * ppb
  const y = (midi: number) => (to - midi) * rowH
  const starts = blockStarts(blocks)
  const snap = (value: number, round = Math.round) => round(value / grid + (round === Math.floor ? 1e-6 : 0)) * grid
  const audition = (midi: number) => { if (!playingId()) strike([midi], 0.35) }
  const note = selected === null ? undefined : notes[selected]
  const change = (index: number, patch: Partial<Note>, merge = '') => onChange(notes.map((n, i) => (i === index ? { ...n, ...patch } : n)), merge)
  const remove = (index: number) => { onChange(notes.toSpliced(index, 1)); setSelected(null) }
  const place = (event: PointerEvent) => { const rect = event.currentTarget.getBoundingClientRect(); return { beat: (event.clientX - rect.left) / ppb, midi: to - Math.floor((event.clientY - rect.top) / rowH) } }

  const down = (event: PointerEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-note]')
    if (event.button === 2) { if (target) remove(Number(target.dataset.note)); return }
    if (event.button) return
    event.currentTarget.setPointerCapture(event.pointerId)
    if (target) {
      const index = Number(target.dataset.note)
      const rect = target.getBoundingClientRect()
      drag.current = { index, mode: rect.right - event.clientX < Math.min(9, rect.width / 3) ? 'size' : 'move', x: event.clientX, y: event.clientY, note: notes[index] }
      setSelected(index)
      audition(notes[index].midi)
      return
    }
    const { beat, midi } = place(event)
    const start = snap(beat, Math.floor)
    const added = { midi: Math.max(from, Math.min(to, midi)), start, beats: Math.min(length.current, beats - start), velocity: 92 }
    if (start >= beats || added.beats <= 0) return
    onChange([...notes, added], `add-${start}`)
    setSelected(notes.length)
    drag.current = { index: notes.length, mode: 'move', x: event.clientX, y: event.clientY, note: added }
    audition(added.midi)
  }
  const move = (event: PointerEvent) => {
    const now = drag.current
    if (!now || now.mode === 'range' || !notes[now.index]) return
    const dx = (event.clientX - now.x) / ppb
    const current = notes[now.index]
    if (now.mode === 'size') {
      const size = Math.min(beats - now.note.start, Math.max(grid, snap(now.note.start + now.note.beats + dx) - now.note.start))
      if (Math.abs(size - current.beats) > 1e-6) { length.current = size; change(now.index, { beats: size }, `size-${now.index}`) }
      return
    }
    const start = Math.min(beats - now.note.beats, Math.max(0, now.note.start + snap(dx)))
    const midi = Math.min(127, Math.max(0, now.note.midi - Math.round((event.clientY - now.y) / rowH)))
    if (Math.abs(start - current.start) < 1e-6 && midi === current.midi) return
    if (midi !== current.midi) audition(midi)
    change(now.index, { start, midi }, `move-${now.index}`)
  }
  const key = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || selected === null || !note) return
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key]
    const slide = { ArrowLeft: -grid, ArrowRight: grid }[event.key]
    if (step) { const midi = Math.min(127, Math.max(0, note.midi + step * (event.shiftKey ? 12 : 1))); change(selected, { midi }, `nudge-${selected}`); audition(midi) }
    else if (slide && event.shiftKey) { const size = Math.min(beats - note.start, Math.max(grid, note.beats + slide)); length.current = size; change(selected, { beats: size }, `nudge-${selected}`) }
    else if (slide) change(selected, { start: Math.min(beats - note.beats, Math.max(0, note.start + slide)) }, `nudge-${selected}`)
    else if (event.key === 'Delete' || event.key === 'Backspace') remove(selected)
    else if (event.key === 'Escape') setSelected(null)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  const bars = Math.max(1, Math.ceil(beats / bar - 1e-6))
  const barAt = (event: PointerEvent) => Math.min(bars - 1, Math.max(0, Math.floor((event.clientX - event.currentTarget.getBoundingClientRect().left) / ppb / bar)))
  return (
    <div className="roll-wrap">
      <div className="bar">
        <Select label="Grille" tip="Les notes se calent sur cette durée." value={grid} options={GRIDS} onChange={setGrid} />
        <Button icon tip="Réduire" disabled={zoom <= 1} onClick={() => setZoom(zoom / 1.5)}><ZoomOut /></Button>
        <Button icon tip="Agrandir" disabled={zoom > 6} onClick={() => setZoom(zoom * 1.5)}><ZoomIn /></Button>
        <span className="muted small grow">{note ? `${midiName(note.midi, middleC)}, ${String(Math.round(note.beats * 100) / 100).replace('.', ',')} temps` : 'Clique pour ajouter une note. Glisse-la pour la déplacer, tire son bord droit pour l’allonger. Clic droit : supprimer.'}</span>
        {note && <Button icon tip="Supprimer la note (Suppr)" onClick={() => remove(selected!)}><Trash2 /></Button>}
      </div>
      <div className="roll" ref={box} tabIndex={0} aria-label="Éditeur de notes. Flèches : déplacer la note choisie. Maj et flèches : octave ou durée. Suppr : effacer." onKeyDown={key} onScroll={(e) => { const next = Math.floor(e.currentTarget.scrollLeft / 200) * 200; if (next !== left) setLeft(next) }}>
        <div className="roll-area" style={{ width: KEYS + width, height: RULER + rows * rowH }}>
          <div className="ruler" style={{ left: KEYS, width, height: RULER }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { mode: 'range', from: barAt(e), moved: false } }}
            onPointerMove={(e) => { const now = drag.current; if (now?.mode !== 'range') return; const here = barAt(e); if (here !== now.from) now.moved = true; if (now.moved) onRange?.([Math.min(now.from, here), Math.max(now.from, here) + 1]) }}
            onPointerUp={(e) => { const now = drag.current; drag.current = null; if (now?.mode !== 'range' || now.moved) return; if (!onRange) return toggleProgression(now.from * bar); const here = barAt(e); onRange(range?.[0] === here && range[1] === here + 1 ? null : [here, here + 1]) }}>
            {Array.from({ length: bars }, (_, i) => <span key={i} style={{ left: i * bar * ppb }}>{i + 1}</span>)}
            {starts.map((start, i) => <b key={blocks[i].id} style={{ left: start * ppb, maxWidth: blocks[i].beats * ppb - 22 }}>{chordName(blocks[i])}</b>)}
            {range && <i style={{ left: range[0] * bar * ppb, width: (range[1] - range[0]) * bar * ppb }} />}
          </div>
          <div className="roll-keys" style={{ width: KEYS, top: RULER }}>
            {Array.from({ length: rows }, (_, i) => to - i).map((midi) => <button key={midi} type="button" tabIndex={-1} className={isBlack(midi) ? 'black' : ''} style={{ height: rowH }} onPointerDown={() => audition(midi)}>{(pcs.includes(mod12(midi)) || mod12(midi) === 0) && <span>{names.get(mod12(midi)) ?? 'C'}{mod12(midi) === 0 && midiName(midi, middleC).slice(1)}</span>}</button>)}
          </div>
          <div className="roll-notes" style={{ left: KEYS, top: RULER, width, height: rows * rowH, '--beat': `${ppb}px`, '--bar': `${bar * ppb}px` } as React.CSSProperties}
            onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onContextMenu={(e) => e.preventDefault()}>
            {Array.from({ length: rows }, (_, i) => to - i).filter((midi) => !pcs.includes(mod12(midi))).map((midi) => <s key={midi} style={{ top: y(midi), height: rowH }} />)}
            {range && <em style={{ left: range[0] * bar * ppb, width: (range[1] - range[0]) * bar * ppb }} />}
            {notes.map((n, i) => ((n.start + n.beats) * ppb < left - 200 || n.start * ppb > left + size.width + 400 ? null : <i key={i} data-note={i} className={i === selected ? 'on' : ''} style={{ left: n.start * ppb, width: Math.max(5, n.beats * ppb - 1), top: y(n.midi) + 1, height: rowH - 2 }}>{n.beats * ppb > 26 && rowH > 14 && (names.get(mod12(n.midi)) ?? midiName(n.midi).replace(/-?\d+$/, ''))}</i>))}
            <Playhead id="progression" scale={ppb} />
          </div>
        </div>
      </div>
    </div>
  )
}

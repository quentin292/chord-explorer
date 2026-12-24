import { memo, useEffect, useMemo, useRef, useSyncExternalStore, type PointerEvent } from 'react'
import { noteOff, noteOn } from '../audio/engine'
import { litKeys, onLit } from '../audio/watch'
import { useStore } from '../app/store'
import { midiName, mod12 } from '../theory/notes'

export const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(mod12(midi))

type Props = {
  low: number
  high: number
  /** Notes à montrer, avec le texte à écrire sur la touche. */
  marks?: ReadonlyMap<number, string>
  /** Lettres du clavier d'ordinateur, par touche. */
  letters?: ReadonlyMap<number, string>
  /** Un clic sur une touche. Glisser sur les autres les fait seulement sonner. */
  onPress?: (midi: number) => void
  className?: string
}

export const Piano = memo(function Piano({ low, high, marks, letters, onPress, className = '' }: Props) {
  const lit = useSyncExternalStore(onLit, litKeys)
  const middleC = useStore((s) => s.settings.middleC)
  const box = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, number>())
  // Le clavier commence et finit toujours par une touche blanche.
  const [from, to] = [isBlack(low) ? low - 1 : low, isBlack(high) ? high + 1 : high]
  const whites = useMemo(() => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((midi) => !isBlack(midi)), [from, to])
  useEffect(() => { const held = pointers.current; return () => held.forEach((midi) => noteOff(midi)) }, [])

  const at = (event: PointerEvent) => {
    const key = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-midi]')
    return key && box.current?.contains(key) ? Number(key.dataset.midi) : null
  }
  const press = (event: PointerEvent) => {
    const midi = at(event)
    const before = pointers.current.get(event.pointerId)
    if (midi === before) return
    if (before !== undefined) noteOff(before)
    if (midi === null) { pointers.current.delete(event.pointerId); return }
    pointers.current.set(event.pointerId, midi)
    noteOn(midi)
  }
  const release = (event: PointerEvent) => {
    const midi = pointers.current.get(event.pointerId)
    if (midi === undefined) return
    pointers.current.delete(event.pointerId)
    noteOff(midi)
  }
  const unit = 100 / whites.length
  // Un petit clavier d'exemple ne montre que ses notes, pas celles d'un autre exemple qui sonne encore.
  const own = (midi: number) => !className.includes('mini') || marks?.has(midi) || [...pointers.current.values()].includes(midi)
  const face = (midi: number) => ({ 'data-midi': midi, className: `${lit.has(midi) && own(midi) ? 'lit' : ''} ${marks?.has(midi) ? 'mark' : ''}` })
  return (
    <div ref={box} className={`piano ${className}`} role="group" aria-label="Clavier"
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); press(e); const midi = at(e); if (midi !== null) onPress?.(midi) }}
      onPointerMove={(e) => { if (e.buttons & 1) press(e) }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      {whites.map((midi) => <i key={midi} {...face(midi)}>{marks?.get(midi) ? <span>{marks.get(midi)}</span> : mod12(midi) === 0 && <small>{midiName(midi, middleC)}</small>}{letters?.get(midi) && <kbd>{letters.get(midi)}</kbd>}</i>)}
      {whites.map((midi, i) => midi < to && isBlack(midi + 1) && (
        <u key={midi} {...face(midi + 1)} style={{ left: `${(i + 1) * unit - unit * 0.29}%`, width: `${unit * 0.58}%` }}>{marks?.get(midi + 1) && <span>{marks.get(midi + 1)}</span>}{letters?.get(midi + 1) && <kbd>{letters.get(midi + 1)}</kbd>}</u>
      ))}
    </div>
  )
})

/** Étendue d'octaves entières qui contient toutes les touches données. */
export function rangeFor(keys: number[], octaves = 2): [number, number] {
  if (!keys.length) return [60, 60 + 12 * octaves - 1]
  const low = 12 * Math.floor(Math.min(...keys) / 12)
  return [low, Math.max(low + 12 * octaves, 12 * Math.ceil((Math.max(...keys) + 1) / 12)) - 1]
}

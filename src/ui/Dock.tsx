import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { shiftOctave } from '../app/keys'
import { useStore } from '../app/store'
import { keyLabel } from '../input/computer'
import { voiceChord } from '../theory/chords'
import { chordMarks } from './chord'
import { Button } from './kit'
import { Piano } from './Piano'

/** Lettres du clavier de l'ordinateur, posées sur les touches qu'elles jouent. */
export function useLetters() {
  const { keymap, layout, octave } = useStore((s) => s.settings)
  return useMemo(() => {
    const letters = new Map<number, string>()
    for (const [code, step] of Object.entries(keymap)) { const midi = 12 * (octave + 1) + step; const label = keyLabel(code, layout ?? 'azerty'); letters.set(midi, letters.has(midi) ? `${label}\n${letters.get(midi)}` : label) }
    return letters
  }, [keymap, layout, octave])
}
export function OctaveButtons() {
  const octave = useStore((s) => s.settings.octave)
  return <div className="octave"><Button icon tip="Octave en dessous" shortcut="octaveDown" disabled={octave <= 0} onClick={() => shiftOctave(-1)}><ChevronLeft /></Button><span>Octave {octave}</span><Button icon tip="Octave au-dessus" shortcut="octaveUp" disabled={octave >= 7} onClick={() => shiftOctave(1)}><ChevronRight /></Button></div>
}

/** Clavier du bas : l'accord choisi sur la page Accords, et les lettres à jouer partout. */
export function KeyboardDock() {
  const { page, octave, tools: { chord } } = useStore((s) => s.settings)
  const letters = useLetters()
  const keys = page === 'chords' ? voiceChord(chord, chord) : []
  const start = 12 * (octave + 1)
  const low = Math.max(0, Math.min(36, start, ...keys.map((key) => key - (key % 12))))
  const high = Math.min(127, Math.max(83, start + 31, ...keys.map((key) => key + 11 - (key % 12))))
  const marks = useMemo(() => (keys.length ? chordMarks(chord, keys) : undefined), [chord, keys.length])
  return <footer className="dock"><OctaveButtons /><Piano low={low} high={high} marks={marks} letters={letters} /></footer>
}

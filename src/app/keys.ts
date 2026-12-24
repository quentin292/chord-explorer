import { silence, toggleProgression } from '../ui/music'
import { isTyping } from '../input/computer'
import { duplicateSelected, removeSelected } from './actions'
import { comboFor, comboOf, SHORTCUTS, type ShortcutId } from './shortcuts'
import { flush, get, go, goBack, redo, set, setSettings, toast, undo } from './store'

export const shiftOctave = (by: number) => setSettings({ octave: Math.min(7, Math.max(0, get().settings.octave + by)) })

const RUN: Record<ShortcutId, () => void> = {
  search: () => set({ dialog: 'search' }),
  play: () => toggleProgression(),
  loop: () => set({ loop: !get().loop }),
  undo, redo,
  save: () => void flush().then((ok) => { if (ok) toast('Tout est enregistré.') }),
  export: () => set({ dialog: 'export' }),
  back: goBack,
  quickKeys: () => setSettings({ quickKeys: !get().settings.quickKeys }),
  octaveUp: () => shiftOctave(1),
  octaveDown: () => shiftOctave(-1),
  silence,
  duplicate: duplicateSelected,
  remove: removeSelected,
  settings: () => go('settings'),
}
const IN_FIELDS: ShortcutId[] = ['search', 'save', 'export', 'settings', 'quickKeys', 'silence', 'loop']

export function attachShortcuts() {
  const keydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || document.querySelector('dialog[open], [data-capture]')) return
    if (event.key === 'Escape') {
      const { selected, settings } = get()
      if (isTyping(event.target)) (event.target as HTMLElement).blur()
      else if (selected) set({ selected: null })
      else if ((settings.page === 'library' && settings.tools.article) || (settings.page === 'lessons' && settings.tools.lesson)) goBack()
      return
    }
    const combo = comboOf(event)
    const { shortcuts } = get().settings
    const id = (Object.keys(SHORTCUTS) as ShortcutId[]).find((name) => comboFor(shortcuts, name) === combo)
    // Dans un champ de texte, Ctrl+Z et Suppr gardent leur sens habituel. Sur un bouton atteint au clavier, Espace le presse.
    if (!id || (isTyping(event.target) && !IN_FIELDS.includes(id))) return
    if (event.key === ' ' && event.target instanceof HTMLElement && event.target.matches('button, input, summary, a')) return
    event.preventDefault()
    if (event.repeat && !['undo', 'redo', 'octaveUp', 'octaveDown'].includes(id)) return
    RUN[id]()
  }
  window.addEventListener('keydown', keydown)
  return () => window.removeEventListener('keydown', keydown)
}

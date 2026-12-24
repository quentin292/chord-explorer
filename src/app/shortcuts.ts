export const SHORTCUTS = {
  search: { name: 'Rechercher', keys: 'Ctrl+K' },
  play: { name: 'Lire ou arrêter', keys: 'Espace' },
  loop: { name: 'Lecture en boucle', keys: 'Ctrl+L' },
  undo: { name: 'Annuler', keys: 'Ctrl+Z' },
  redo: { name: 'Rétablir', keys: 'Ctrl+Y' },
  save: { name: 'Enregistrer maintenant', keys: 'Ctrl+S' },
  export: { name: 'Exporter en MIDI', keys: 'Ctrl+E' },
  back: { name: 'Page précédente', keys: 'Alt+ArrowLeft' },
  quickKeys: { name: 'Clavier rapide', keys: 'Ctrl+P' },
  octaveUp: { name: 'Octave au-dessus', keys: 'PageUp' },
  octaveDown: { name: 'Octave en dessous', keys: 'PageDown' },
  silence: { name: 'Couper tous les sons', keys: 'Ctrl+M' },
  duplicate: { name: 'Dupliquer l’accord', keys: 'Ctrl+D' },
  remove: { name: 'Supprimer la sélection', keys: 'Delete' },
  settings: { name: 'Réglages', keys: 'Ctrl+,' },
} as const
export type ShortcutId = keyof typeof SHORTCUTS

const NAMES: Record<string, string> = { ' ': 'Espace' }
/** Écriture d'une combinaison. La touche seule (Ctrl, Maj…) ne compte pas. */
export function comboOf(event: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'Dead', 'Unidentified'].includes(event.key)) return null
  const key = NAMES[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)
  // Maj sert déjà à écrire certains signes : on ne la note que pour les lettres et les touches nommées.
  return [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && (event.key.length > 1 || /[A-Z]/i.test(event.key)) && 'Maj', key].filter(Boolean).join('+')
}
export const showCombo = (combo: string) => combo.replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('Delete', 'Suppr').replace('PageUp', 'Page ↑').replace('PageDown', 'Page ↓').replace('Escape', 'Échap').replace('Enter', 'Entrée').replaceAll('+', ' + ')
export const comboFor = (custom: Partial<Record<ShortcutId, string>>, id: ShortcutId) => custom[id] ?? SHORTCUTS[id].keys
/** Une lettre seule jouerait une note : un raccourci doit avoir Ctrl ou Alt, ou être une touche spéciale. */
export const isUsableCombo = (combo: string) => /^(Ctrl|Alt)\+/.test(combo) || /^(Maj\+)?(Espace|Delete|Insert|Home|End|PageUp|PageDown|F\d+)$/.test(combo)

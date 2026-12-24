/** Six couleurs suffisent : toutes les autres en sont tirées dans styles.css. */
export type Colors = { background: string; text: string; rest: string; motion: string; tension: string; keys: string }
export const COLOR_NAMES: Record<keyof Colors, string> = { background: 'Fond', text: 'Texte', rest: 'Accent et repos', motion: 'Mouvement', tension: 'Tension', keys: 'Touches du clavier' }

export const PALETTES: Record<string, { name: string; colors: Colors }> = {
  analog: { name: 'Studio analogique', colors: { background: '#1b1b1a', text: '#ebe4d6', rest: '#8ea253', motion: '#c4b7a9', tension: '#d38629', keys: '#e9e3d6' } },
  copper: { name: 'Cuivre', colors: { background: '#1d1917', text: '#f0e4d8', rest: '#c98a5e', motion: '#a9a08f', tension: '#d2553d', keys: '#efe4d6' } },
  night: { name: 'Nuit bleue', colors: { background: '#151a21', text: '#e3e8ee', rest: '#6fa3c7', motion: '#b3b9c4', tension: '#dc9a4a', keys: '#e6e9ec' } },
  plum: { name: 'Prune', colors: { background: '#1d181f', text: '#ece3ea', rest: '#b286bd', motion: '#c0b3a8', tension: '#e08a5b', keys: '#ebe4e6' } },
  sea: { name: 'Lagune', colors: { background: '#151c1b', text: '#e2ebe6', rest: '#5fae9c', motion: '#b9bfae', tension: '#dda04c', keys: '#e6eae4' } },
  graphite: { name: 'Graphite', colors: { background: '#161616', text: '#f2f2f0', rest: '#c9c9c4', motion: '#8b8b88', tension: '#e0a13c', keys: '#ededea' } },
  paper: { name: 'Papier', colors: { background: '#ebe6dc', text: '#26231e', rest: '#56671f', motion: '#8a7a66', tension: '#a5520f', keys: '#faf7f0' } },
}
export const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)

export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Contraste WCAG entre deux couleurs. Il faut 4,5 pour lire un texte confortablement. */
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const inkOn = (color: string) => (contrast(color, '#14130f') >= contrast(color, '#fffdf8') ? '#14130f' : '#fffdf8')

export function applyColors(colors: Colors) {
  const root = document.documentElement
  const dark = luminance(colors.background) < 0.25
  for (const [name, value] of Object.entries(colors)) root.style.setProperty(`--${name}`, value)
  for (const name of ['rest', 'motion', 'tension', 'keys'] as const) root.style.setProperty(`--on-${name}`, inkOn(colors[name]))
  root.dataset.theme = dark ? 'dark' : 'light'
  root.style.colorScheme = dark ? 'dark' : 'light'
  window.api.setWindowColors({ background: colors.background, text: colors.text, dark })
}

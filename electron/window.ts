export type Rect = { x: number; y: number; width: number; height: number }
export type WindowState = Partial<Rect> & { maximized?: boolean }

export const MIN = { width: 1040, height: 620 }
const COMFORT = { width: 1380, height: 860 }

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

/** Taille et position d'ouverture : celles de la dernière fois, ramenées sur un écran présent. `areas[0]` est l'écran principal. */
export function openingBounds(saved: WindowState, areas: Rect[]): Rect {
  const complete = [saved.x, saved.y, saved.width, saved.height].every(Number.isFinite)
  const wanted = complete ? (saved as Rect) : null
  // L'écran qui contient la plus grande partie de la fenêtre, sinon l'écran principal.
  const area = wanted ? areas.reduce((best, a) => (overlap(wanted, a) > overlap(wanted, best) ? a : best)) : areas[0]
  const fit = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(Math.min(min, max), value)))
  const width = fit(wanted?.width ?? Math.min(COMFORT.width, area.width * 0.92), MIN.width, area.width)
  const height = fit(wanted?.height ?? Math.min(COMFORT.height, area.height * 0.92), MIN.height, area.height)
  if (!wanted || !overlap(wanted, area)) return { width, height, x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2) }
  return { width, height, x: fit(wanted.x, area.x, area.x + area.width - width), y: fit(wanted.y, area.y, area.y + area.height - height) }
}

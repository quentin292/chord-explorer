import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { FUNCTIONS, type Fn } from '../theory/harmony'
import { dismiss, useStore } from '../app/store'
import { comboFor, showCombo, type ShortcutId } from '../app/shortcuts'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tip?: string; shortcut?: ShortcutId; tone?: 'primary' | 'quiet' | 'danger'; on?: boolean; icon?: boolean }
/** Bouton du logiciel. `tip` sert d'infobulle et, pour un bouton sans texte, de nom lu par un lecteur d'écran. */
export function Button({ tip, shortcut, tone, on, icon, className = '', ...props }: ButtonProps) {
  return <button type="button" aria-label={icon ? tip : undefined} aria-pressed={on} data-tip={tip} data-shortcut={shortcut} className={`btn ${tone ?? ''} ${icon ? 'icon' : ''} ${on ? 'on' : ''} ${className}`} {...props} />
}

/** Une seule infobulle pour tout le logiciel, placée sans jamais sortir de la fenêtre. */
export function Tooltip() {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const custom = useStore((s) => s.settings.shortcuts)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const show = (event: Event) => {
      const element = (event.target as HTMLElement).closest?.<HTMLElement>('[data-tip]') ?? null
      clearTimeout(timer)
      if (!element) return setTarget(null)
      timer = setTimeout(() => setTarget(element), event.type === 'focusin' ? 0 : 420)
    }
    const focus = (event: FocusEvent) => { if ((event.target as HTMLElement).matches?.(':focus-visible')) show(event) }
    const hide = () => { clearTimeout(timer); setTarget(null) }
    document.addEventListener('pointerover', show)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', hide)
    return () => { hide(); document.removeEventListener('pointerover', show); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', hide); document.removeEventListener('pointerdown', hide); document.removeEventListener('keydown', hide) }
  }, [])
  useLayoutEffect(() => {
    if (!target || !box.current) return
    const [a, b] = [target.getBoundingClientRect(), box.current.getBoundingClientRect()]
    const x = Math.max(8, Math.min(innerWidth - b.width - 8, a.left + a.width / 2 - b.width / 2))
    const below = a.bottom + 8 + b.height < innerHeight
    box.current.style.transform = `translate(${Math.round(x)}px, ${Math.round(below ? a.bottom + 8 : a.top - b.height - 8)}px)`
  }, [target])
  if (!target?.isConnected || !target.dataset.tip) return null
  const shortcut = target.dataset.shortcut as ShortcutId | undefined
  return <div ref={box} className="tooltip" role="tooltip">{target.dataset.tip}{shortcut && <kbd>{showCombo(comboFor(custom, shortcut))}</kbd>}</div>
}

export function Select<T extends string | number>({ label, value, options, onChange, hideLabel, tip }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; hideLabel?: boolean; tip?: string }) {
  const id = useId()
  return (
    <div className="field" data-tip={tip}>
      <label htmlFor={id} className={hideLabel ? 'hidden' : ''}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(options[e.target.selectedIndex][0])}>
        {options.map(([option, name]) => <option key={option} value={option}>{name}</option>)}
      </select>
    </div>
  )
}

export function Slider({ label, value, min, max, step = 1, show, onChange, tip }: { label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (value: number) => void; tip?: string }) {
  const id = useId()
  return (
    <div className="field slider" data-tip={tip}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <output htmlFor={id}>{show}</output>
    </div>
  )
}

export function Segments<T extends string | number>({ label, value, options, onChange, tip }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; tip?: string }) {
  return (
    <div className="field" data-tip={tip}>
      <span>{label}</span>
      <div className="segments" role="group" aria-label={label}>{options.map(([option, name]) => <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>{name}</button>)}</div>
    </div>
  )
}

export function Toggle({ label, value, onChange, tip }: { label: string; value: boolean; onChange: (value: boolean) => void; tip?: string }) {
  return <label className="toggle" data-tip={tip}><span>{label}</span><input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} /></label>
}

/** Nombre modifiable au clavier. La saisie n'est prise en compte qu'une fois terminée. */
export function NumberField({ label, value, min, max, step = 1, unit = '', onChange, hideLabel, tip }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void; hideLabel?: boolean; tip?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const id = useId()
  const commit = () => {
    const typed = Number((draft ?? '').replace(',', '.'))
    if (draft?.trim() && Number.isFinite(typed)) onChange(Math.min(max, Math.max(min, typed)))
    setDraft(null)
  }
  const nudge = (by: number) => { setDraft(null); onChange(Math.min(max, Math.max(min, Math.round((value + by) * 100) / 100))) }
  return (
    <div className="field number" data-tip={tip}>
      <label htmlFor={id} className={hideLabel ? 'hidden' : ''}>{label}</label>
      <span className="box"><input id={id} inputMode="decimal" value={draft ?? String(value).replace('.', ',')} onChange={(e) => setDraft(e.target.value)} onFocus={(e) => e.target.select()} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(null); e.stopPropagation() } if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? step : -step) } }} />{unit && <i>{unit}</i>}</span>
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>
}

export const FnMark = ({ fn }: { fn: Fn }) => <span className="fn"><i className={`dot ${fn}`} />{FUNCTIONS[fn]}</span>

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-labelledby={id} onClose={onClose} onPointerDown={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="sheet">
        <header><h2 id={id}>{title}</h2><Button icon tone="quiet" tip="Fermer (Échap)" onClick={() => ref.current?.close()}><X /></Button></header>
        {children}
      </div>
    </dialog>
  )
}

// ---- Questions : confirmation ou nom à saisir. La réponse arrive par une promesse.
type Question = { title: string; text?: string; action: string; danger?: boolean; input?: { label: string; value: string; long?: boolean } }
let present: ((question: Question, answer: (value: string | null) => void) => void) | undefined
const askRaw = (question: Question) => new Promise<string | null>((done) => (present ? present(question, done) : done(null)))
export const confirm = async (question: Omit<Question, 'input'>) => (await askRaw(question)) !== null
export const prompt = (title: string, label: string, value: string, options: { action?: string; long?: boolean } = {}) => askRaw({ title, action: options.action ?? 'Valider', input: { label, value, long: options.long } })

export function Questions() {
  const [current, setCurrent] = useState<{ question: Question; answer: (value: string | null) => void } | null>(null)
  const [text, setText] = useState('')
  const id = useId()
  useEffect(() => {
    present = (question, answer) => { setText(question.input?.value ?? ''); setCurrent({ question, answer }) }
    return () => { present = undefined }
  }, [])
  if (!current) return null
  const { question, answer } = current
  // Fermer avant de répondre : un double clic ne peut pas lancer l'action deux fois.
  const close = (value: string | null) => { setCurrent(null); answer(value) }
  const ready = !question.input || question.input.long || text.trim() !== ''
  return (
    <Dialog title={question.title} onClose={() => close(null)}>
      <form onSubmit={(e) => { e.preventDefault(); if (ready) close(text.trim()) }}>
        {question.text && <p>{question.text}</p>}
        {question.input && <div className="field stack"><label htmlFor={id}>{question.input.label}</label>
          {question.input.long ? <textarea id={id} autoFocus rows={5} value={text} onChange={(e) => setText(e.target.value)} /> : <input id={id} autoFocus maxLength={120} value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />}</div>}
        <footer><Button tone="quiet" onClick={() => close(null)}>Annuler</Button><Button type="submit" tone={question.danger ? 'danger' : 'primary'} disabled={!ready}>{question.action}</Button></footer>
      </form>
    </Dialog>
  )
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.tone}`}>
          <span>{toast.text}</span>
          {toast.action && <Button tone="quiet" onClick={() => { toast.action!.run(); dismiss(toast.id) }}>{toast.action.label}</Button>}
          <Button icon tone="quiet" tip="Masquer" onClick={() => dismiss(toast.id)}><X /></Button>
        </div>
      ))}
    </div>
  )
}

/** Zone défilante qui retrouve sa position quand on y revient. */
const positions = new Map<string, number>()
export function Scroll({ name, className = '', children }: { name: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (ref.current) ref.current.scrollTop = positions.get(name) ?? 0 }, [name])
  return <div ref={ref} className={`scroll ${className}`} tabIndex={-1} onScroll={(e) => positions.set(name, e.currentTarget.scrollTop)}>{children}</div>
}

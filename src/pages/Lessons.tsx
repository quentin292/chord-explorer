import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { heldKeys, onKeys } from '../audio/engine'
import { go, goBack, setProfile, get, useStore } from '../app/store'
import { getArticle } from '../content/library'
import { getLesson, LESSONS, LEVELS, type Exercise, type Lesson, type Level } from '../content/lessons'
import { mod12, pitchClass } from '../theory/notes'
import { ExampleView } from '../ui/chord'
import { useLetters } from '../ui/Dock'
import { Button, Scroll } from '../ui/kit'
import { Piano } from '../ui/Piano'

/** État d'un exercice joué au clavier, après une nouvelle touche. */
export function answer(expected: number[], ordered: boolean, found: number[], played: number): { found: number[]; ok: boolean } {
  if (ordered) return played === expected[found.length] ? { found: [...found, played], ok: true } : { found: played === expected[0] ? [played] : [], ok: false }
  if (!expected.includes(played)) return { found, ok: false }
  return { found: found.includes(played) ? found : [...found, played], ok: true }
}

function Choice({ exercise, onPass }: { exercise: Extract<Exercise, { kind: 'choice' }>; onPass: () => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  const right = picked === exercise.answer
  return (
    <>
      <div className="options">{exercise.options.map((option, i) => <button key={option} type="button" aria-pressed={picked === i} className={picked === i ? (right ? 'right' : 'wrong') : ''} onClick={() => { setPicked(i); if (i === exercise.answer) onPass() }}>{option}</button>)}</div>
      {picked !== null && <p className={right ? 'good' : 'bad'} role="status">{right ? `Juste. ${exercise.explain}` : 'Ce n’est pas ça. Relis l’explication au-dessus, puis réessaie.'}</p>}
    </>
  )
}

function PlayIt({ exercise, onPass, active, onActivate }: { exercise: Extract<Exercise, { kind: 'play' }>; onPass: () => void; active: boolean; onActivate: () => void }) {
  const expected = useMemo(() => exercise.notes.map(pitchClass), [exercise])
  const [state, setState] = useState<{ found: number[]; message: string; done: boolean }>({ found: [], message: '', done: false })
  const [shown, setShown] = useState(false)
  const letters = useLetters()
  const live = useRef(state)
  live.current = state
  useEffect(() => {
    if (!active) return
    let before: ReadonlySet<number> = heldKeys()
    return onKeys(() => {
      const now = heldKeys()
      for (const key of now) {
        if (before.has(key) || live.current.done) continue
        const { found, ok } = answer(expected, !!exercise.ordered, live.current.found, mod12(key))
        const done = found.length === expected.length
        const name = exercise.notes[expected.indexOf(mod12(key))]
        live.current = { found, done, message: done ? `Juste. ${exercise.explain}` : ok ? `${name} : oui. Continue.` : exercise.ordered ? 'Ce n’est pas la note attendue. Reprends depuis la première.' : 'Cette note ne fait pas partie de la réponse. Continue.' }
        setState(live.current)
        if (done) onPass()
      }
      before = now
    })
  }, [active, expected, exercise])
  const base = 60
  const marks = shown || state.done ? new Map(exercise.notes.map((name) => [base + pitchClass(name), name])) : new Map(exercise.notes.filter((_, i) => (exercise.ordered ? i < state.found.length : state.found.includes(expected[i]))).map((name) => [base + pitchClass(name), name]))
  if (!active) return <Button onClick={onActivate}>Répondre au clavier</Button>
  return (
    <>
      <Piano low={48} high={83} letters={letters} marks={marks} className="mini" />
      <div className="row"><p className={state.done ? 'good' : 'muted'} role="status">{state.message || 'Joue sur ce clavier, avec les lettres de l’ordinateur ou en MIDI. N’importe quelle octave convient.'}</p>{!state.done && <Button tone="quiet" onClick={() => setShown(!shown)}>{shown ? 'Cacher la réponse' : 'Voir la réponse'}</Button>}</div>
    </>
  )
}

function LessonView({ lesson }: { lesson: Lesson }) {
  const { lessons, exercises } = useStore((s) => s.profile)
  const [active, setActive] = useState<number>(-1)
  const id = (i: number) => `${lesson.id}/${i}`
  const pass = (i: number) => {
    const { profile } = get()
    if (profile.exercises[id(i)]) return
    const next = { ...profile.exercises, [id(i)]: Date.now() }
    const finished = lesson.exercises.every((_, j) => next[id(j)])
    setProfile({ exercises: next, ...(finished && !profile.lessons[lesson.id] && { lessons: { ...profile.lessons, [lesson.id]: Date.now() } }) })
  }
  const index = LESSONS.indexOf(lesson)
  const next = LESSONS[index + 1]
  return (
    <Scroll name={`lesson-${lesson.id}`} className="pad reader">
      <Button tone="quiet" onClick={() => goBack()}><ArrowLeft />Retour</Button>
      <p className="muted">{LEVELS[lesson.level]}, cours {LESSONS.filter((l) => l.level === lesson.level).indexOf(lesson) + 1}</p>
      <h1>{lesson.title}</h1>
      <p className="lead">{lesson.goal}</p>
      {lesson.steps.map((step, i) => <section key={i}><p>{step.text}</p>{step.example && <ExampleView id={`lesson-${lesson.id}-${i}`} example={step.example} />}</section>)}
      <h2>Exercices</h2>
      {lesson.exercises.map((exercise, i) => (
        <section key={i} className="exercise"><h3>{exercise.question}{exercises[id(i)] && <Check aria-label="Réussi" />}</h3>
          {exercise.kind === 'choice' ? <Choice exercise={exercise} onPass={() => pass(i)} /> : <PlayIt exercise={exercise} active={active === i} onActivate={() => setActive(i)} onPass={() => pass(i)} />}</section>
      ))}
      <footer className="row">
        {lessons[lesson.id] ? <p className="good">Cours terminé.</p> : <p className="muted">Le cours est terminé quand tous les exercices sont réussis.</p>}
        <Button tone="quiet" onClick={() => go('library', { article: lesson.article }, getArticle(lesson.article)?.title)}>Approfondir : {getArticle(lesson.article)?.title}</Button>
        {next && <Button tone={lessons[lesson.id] ? 'primary' : undefined} onClick={() => go('lessons', { lesson: next.id }, next.title)}>Cours suivant : {next.title}</Button>}
      </footer>
    </Scroll>
  )
}

export default function Lessons() {
  const id = useStore((s) => s.settings.tools.lesson)
  const { lessons, exercises } = useStore((s) => s.profile)
  const lesson = id ? getLesson(id) : undefined
  if (lesson) return <LessonView key={id} lesson={lesson} />
  const done = LESSONS.filter((l) => lessons[l.id]).length
  return (
    <Scroll name="lessons" className="pad">
      <header className="head"><h1>Cours</h1><p>{done ? `${done} cours terminé${done > 1 ? 's' : ''} sur ${LESSONS.length}` : 'Chaque cours dure quelques minutes : une explication, des sons, puis des exercices.'}</p></header>
      {([1, 2, 3] as Level[]).map((level) => (
        <section key={level}><h2>{LEVELS[level]}</h2><div className="cards">{LESSONS.filter((l) => l.level === level).map((l) => {
          const passed = l.exercises.filter((_, i) => exercises[`${l.id}/${i}`]).length
          return <button key={l.id} type="button" className="card" onClick={() => go('lessons', { lesson: l.id }, l.title)}><span className="row between"><b>{l.title}</b>{lessons[l.id] && <Check aria-label="Terminé" />}</span><p>{l.goal}</p><span className="muted small">{passed ? `${passed} sur ${l.exercises.length} exercices` : `${l.exercises.length} exercices`}</span></button>
        })}</div></section>
      ))}
    </Scroll>
  )
}

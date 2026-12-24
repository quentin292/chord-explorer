import { AudioWaveform, CloudMoon, KeyboardMusic, Layers } from 'lucide-react'
import { keepDraft } from '../app/actions'
import { go, openProgression, useStore } from '../app/store'
import { getArticle } from '../content/library'
import { LESSONS } from '../content/lessons'
import { PROGRESSIONS, progressionChords } from '../content/progressions'
import { tipOfTheDay } from '../content/tips'
import { chordName } from '../theory/chords'
import { totalBeats } from '../theory/music'
import { keyName } from '../theory/scales'
import { ChordCard, PlayButton } from '../ui/chord'
import { Button, Scroll } from '../ui/kit'
import { chordsToNotes, playNotes } from '../ui/music'

const START = [
  ['chords', 'Explorer un accord', 'Trouve, écoute et compare', Layers],
  ['keyboard', 'Jouer au clavier', 'Souris, ordinateur ou MIDI', KeyboardMusic],
  ['studio', 'Composer', 'Assemble tes accords', AudioWaveform],
  ['moods', 'Partir d’une ambiance', 'Reçois quatre propositions', CloudMoon],
] as const
const POPULAR = ['pop', 'melancholic', 'two-five-one', 'minor-epic']

export default function Home() {
  const projects = useStore((s) => s.projects)
  const recent = useStore((s) => s.settings.recent)
  const { name, chords, lessons } = useStore((s) => s.profile)
  const tip = tipOfTheDay(new Date())
  const all = projects.flatMap((project) => project.progressions.map((progression) => ({ project, progression })))
  const latest = [...recent.flatMap((id) => all.find((entry) => entry.progression.id === id) ?? []), ...all.filter((entry) => !recent.includes(entry.progression.id))].filter(({ progression: p }) => p.chords.length || p.melody.length).slice(0, 4)
  const lesson = LESSONS.find((l) => !lessons[l.id])
  return (
    <Scroll name="home" className="pad">
      <header className="head"><h1>{name ? `Bonjour ${name}` : 'Que veux-tu créer ?'}</h1></header>
      <div className="starts">{START.map(([page, title, text, Icon]) => <button key={page} type="button" className="card start" onClick={() => go(page)}><Icon /><b>{title}</b><span>{text}</span></button>)}</div>
      <div className="columns">
        <section>
          <h2>Reprendre</h2>
          {latest.map(({ project, progression: p }) => (
            <button key={p.id} type="button" className="line" onClick={() => { openProgression(project.id, p.id); go('studio') }}>
              <b>{p.name}</b><span>{p.chords.slice(0, 6).map(chordName).join('  ') || 'Mélodie seule'}</span><span className="muted">{project.name}, {keyName(p.key)}, {totalBeats(p.chords)} temps</span>
            </button>
          ))}
          {!latest.length && <p className="muted">Tes progressions apparaîtront ici. Elles s’enregistrent toutes seules.</p>}
          <Button tone="quiet" onClick={() => go('projects')}>Tous les projets</Button>
        </section>
        <section>
          <h2>Conseil du jour</h2>
          <p className="tip">{tip.text}</p>
          <Button tone="quiet" onClick={() => go('library', { article: tip.article }, getArticle(tip.article)?.title)}>Lire « {getArticle(tip.article)?.title} »</Button>
          {lesson && <><h2>Prochain cours</h2><button type="button" className="line" onClick={() => go('lessons', { lesson: lesson.id }, lesson.title)}><b>{lesson.title}</b><span>{lesson.goal}</span></button></>}
        </section>
      </div>
      <h2>Progressions à essayer</h2>
      <div className="cards">
        {POPULAR.map((id) => PROGRESSIONS.find((p) => p.id === id)!).map((p) => (
          <article key={p.id} className="card"><b>{p.name}</b><span className="notes">{p.chords.join('  ')}</span><p>{p.note}</p>
            <div className="row"><PlayButton id={`known-${p.id}`} onToggle={() => playNotes(`known-${p.id}`, chordsToNotes(progressionChords(p)))} /><Button tone="quiet" onClick={() => keepDraft({ name: p.name, key: p.key, chords: progressionChords(p) }, true)}>Ouvrir au Studio</Button></div></article>
        ))}
      </div>
      <h2>Accords favoris</h2>
      {chords.length ? <div className="cards small">{chords.slice(0, 12).map((chord) => <ChordCard key={chordName(chord)} chord={chord} />)}</div> : <p className="muted">Ajoute un accord avec le cœur, sur sa fiche. Tu le retrouveras ici.</p>}
    </Scroll>
  )
}

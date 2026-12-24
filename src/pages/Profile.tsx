import { useState } from 'react'
import { go, setProfile, useStore } from '../app/store'
import { LESSONS, LEVELS, type Level } from '../content/lessons'
import { PROGRESSIONS } from '../content/progressions'
import { chordName } from '../theory/chords'
import { ChordCard } from '../ui/chord'
import { Button, Scroll } from '../ui/kit'

export default function Profile() {
  const { name, chords, progressions, lessons, exercises, history } = useStore((s) => s.profile)
  const [draft, setDraft] = useState(name)
  // Le niveau est celui du premier groupe de cours encore incomplet.
  const level = ([1, 2, 3] as Level[]).find((l) => LESSONS.some((lesson) => lesson.level === l && !lessons[lesson.id])) ?? 3
  const total = LESSONS.reduce((sum, lesson) => sum + lesson.exercises.length, 0)
  const passed = LESSONS.reduce((sum, lesson) => sum + lesson.exercises.filter((_, i) => exercises[`${lesson.id}/${i}`]).length, 0)
  return (
    <Scroll name="profile" className="pad">
      <header className="head"><h1>{name || 'Mon profil'}</h1></header>
      <div className="field"><label htmlFor="who">Prénom ou pseudo</label><input id="who" maxLength={40} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => setProfile({ name: draft.trim() })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></div>
      <p className="muted small">Ce profil reste sur cet ordinateur. Rien n’est envoyé sur Internet.</p>
      <h2>Apprentissage</h2>
      <div className="facts">
        <div><b>{LEVELS[level]}</b><span>Niveau en cours</span></div>
        <div><b>{LESSONS.filter((l) => lessons[l.id]).length} sur {LESSONS.length}</b><span>Cours terminés</span></div>
        <div><b>{passed} sur {total}</b><span>Exercices réussis</span></div>
      </div>
      <Button onClick={() => go('lessons', { lesson: '' })}>Continuer les cours</Button>
      <h2>Accords favoris</h2>
      {chords.length ? <div className="cards small">{chords.map((chord) => <ChordCard key={chordName(chord)} chord={chord} />)}</div> : <p className="muted">Aucun pour l’instant. Le cœur, sur la fiche d’un accord, l’ajoute ici.</p>}
      <h2>Progressions favorites</h2>
      {progressions.length ? <div className="lines">{PROGRESSIONS.filter((p) => progressions.includes(p.id)).map((p) => <button key={p.id} type="button" className="line" onClick={() => go('library', { article: '' })}><b>{p.name}</b><span>{p.chords.join('  ')}</span></button>)}</div> : <p className="muted">Aucune pour l’instant. Tu peux en ajouter depuis la Bibliothèque.</p>}
      <h2>Vu récemment</h2>
      {history.length ? <><div className="lines">{history.slice(0, 15).map((entry) => <button key={entry.title} type="button" className="line" onClick={() => go(entry.page, entry.tools, entry.title)}><b>{entry.title}</b><span className="muted">{new Date(entry.at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</span></button>)}</div><Button tone="quiet" onClick={() => setProfile({ history: [] })}>Effacer l’historique</Button></> : <p className="muted">Les accords, gammes et cours que tu ouvres apparaîtront ici.</p>}
    </Scroll>
  )
}

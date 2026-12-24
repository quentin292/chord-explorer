import { useState } from 'react'
import { ArrowLeft, ExternalLink, Heart } from 'lucide-react'
import { blocksFor, openDraft, toggleFavoriteProgression } from '../app/actions'
import { fail, go, goBack, useStore } from '../app/store'
import { ARTICLES, getArticle, SOURCES, type Article, type Category } from '../content/library'
import { moveNote, PROGRESSIONS, progressionChords } from '../content/progressions'
import { chordName, type MoodId } from '../theory/chords'
import { MOODS } from '../theory/generate'
import { roman } from '../theory/harmony'
import { ROOTS } from '../theory/notes'
import { ExampleView, PlayButton } from '../ui/chord'
import { Button, Empty, Scroll, Segments, Select } from '../ui/kit'
import { chordsToNotes, playNotes } from '../ui/music'

const CATEGORIES = [...new Set(ARTICLES.map((article) => article.category))] as Category[]
export const openLink = (url: string) => void window.api.openLink(url).catch((error) => fail('Impossible d’ouvrir cette page dans ton navigateur.', error))

function Body({ lines }: { lines: string[] }) {
  // Les puces voisines forment une seule liste.
  const groups: (string | string[])[] = []
  for (const line of lines) {
    const last = groups.at(-1)
    if (!line.startsWith('- ')) groups.push(line)
    else if (Array.isArray(last)) last.push(line.slice(2))
    else groups.push([line.slice(2)])
  }
  return <>{groups.map((group, i) => Array.isArray(group) ? <ul key={i}>{group.map((item) => <li key={item}>{item}</li>)}</ul> : group.startsWith('## ') ? <h2 key={i}>{group.slice(3)}</h2> : <p key={i}>{group}</p>)}</>
}

function Reader({ article }: { article: Article }) {
  return (
    <Scroll name={`article-${article.id}`} className="pad reader">
      <Button tone="quiet" onClick={() => (goBack(), undefined)}><ArrowLeft />Retour</Button>
      <h1>{article.title}</h1>
      <p className="lead">{article.summary}</p>
      <Body lines={article.body} />
      {article.examples.length > 0 && <h2>À écouter</h2>}
      {article.examples.map((example, i) => <ExampleView key={i} id={`article-${article.id}-${i}`} example={example} />)}
      {article.related.length > 0 && <><h2>À lire ensuite</h2><div className="chips">{article.related.map((id) => <button key={id} type="button" onClick={() => go('library', { article: id })}>{getArticle(id)?.title}</button>)}</div></>}
      {article.sources.length > 0 && <><h2>Sources</h2><ul className="sources">{article.sources.map((id) => <li key={id}><button type="button" className="link" onClick={() => openLink(SOURCES[id].url)}>{SOURCES[id].title}<ExternalLink /></button></li>)}</ul></>}
    </Scroll>
  )
}

function Known() {
  const favorites = useStore((s) => s.profile.progressions)
  const [root, setRoot] = useState('')
  const [mood, setMood] = useState<MoodId | ''>('')
  const list = PROGRESSIONS.filter((p) => !mood || p.moods.includes(mood)).sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)))
  return (
    <>
      <div className="bar"><Select label="Tonique" value={root} options={[['', 'D’origine'], ...ROOTS.map((r) => [r, r] as [string, string])]} onChange={setRoot} /><Select label="Ambiance" value={mood} options={[['', 'Toutes'], ...MOODS.map((m) => [m.id, m.name] as [MoodId, string])]} onChange={setMood} /></div>
      {!list.length && <Empty title="Aucune progression pour cette ambiance" action={<Button onClick={() => setMood('')}>Tout afficher</Button>}>Le Studio propose des idées pour toutes les ambiances.</Empty>}
      <div className="cards">{list.map((p) => {
        const chords = progressionChords(p, root || p.key.root)
        const key = { root: root ? moveNote(p.key.root, p.key.root, root) : p.key.root, scale: p.key.scale }
        const on = favorites.includes(p.id)
        return (
          <article key={p.id} className="card"><div className="row between"><b>{p.name}</b><Button icon tone="quiet" on={on} tip={on ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={() => toggleFavoriteProgression(p.id)}><Heart fill={on ? 'currentColor' : 'none'} /></Button></div>
            <span className="notes">{chords.map(chordName).join('  ')}</span><span className="muted small">{chords.map((c) => roman(c, key)).join('  ')}</span><p>{p.note}</p>
            <div className="row"><PlayButton id={`lib-${p.id}`} onToggle={() => playNotes(`lib-${p.id}`, chordsToNotes(chords))} /><Button tone="quiet" onClick={() => openDraft({ name: p.name, key, chords: blocksFor(chords) })}>Ouvrir au Studio</Button></div></article>
        )
      })}</div>
    </>
  )
}

export default function Library() {
  const id = useStore((s) => s.settings.tools.article)
  const [tab, setTab] = useState<'articles' | 'progressions'>('articles')
  const article = id ? getArticle(id) : undefined
  if (article) return <Reader key={id} article={article} />
  return (
    <Scroll name={`library-${tab}`} className="pad">
      <header className="head"><h1>Bibliothèque</h1><Segments label="" value={tab} options={[['articles', 'Notions'], ['progressions', 'Progressions']]} onChange={setTab} /></header>
      {tab === 'progressions' ? <Known /> : CATEGORIES.map((category) => (
        <section key={category}><h2>{category}</h2><div className="cards">{ARTICLES.filter((a) => a.category === category).map((a) => <button key={a.id} type="button" className="card" onClick={() => go('library', { article: a.id })}><b>{a.title}</b><p>{a.summary}</p></button>)}</div></section>
      ))}
    </Scroll>
  )
}

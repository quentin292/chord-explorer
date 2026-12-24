import { useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { ArrowDownUp, ChevronLeft, ChevronRight, Copy, Pencil, Play, Plus, Shuffle, Trash2, X } from 'lucide-react'
import { changeBlock, duplicateSelected, moveBlock, openChord, openDraft, removeSelected, renameProgression, sameChord } from '../app/actions'
import { addProgression, currentProgression, currentProject, editProgression, editProject, openProgression, set, setTool, toast, undo, useProgression, useStore } from '../app/store'
import { transposeWithToast } from '../app/transpose'
import { playingId } from '../audio/player'
import { CHORD_TYPES, chordName, chordType, inversionCount, parseChord, smoothPlacement, voiceChord, VOICINGS, voicingsFor, type Chord, type VoicingId } from '../theory/chords'
import { generateMany, getMood, MOODS } from '../theory/generate'
import { FUNCTIONS, harmonicFunction, roman, substitutes, suggest } from '../theory/harmony'
import { barBeats, blockKeys, blockName, blockStarts, blocksToNotes, newBlock, totalBeats, withKeys, type Block, type Progression } from '../theory/music'
import { midiName, pitchClass, ROOTS } from '../theory/notes'
import { harmonicScale, keyName, SCALES, type Key } from '../theory/scales'
import { smoothBlocks } from '../theory/voices'
import { ChordCard, chordMarks, KeyPicker, MeterPicker, PlayButton, useCurrent } from '../ui/chord'
import { Button, confirm, Dialog, Empty, prompt, Scroll, Segments, Select, Slider } from '../ui/kit'
import { strike, toggle, toggleProgression } from '../ui/music'
import { Piano } from '../ui/Piano'
import { INVERSIONS } from './Chords'

const DURATIONS = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16]
const beatsText = (beats: number) => `${String(beats).replace('.', ',')} temps`
const hasSeventh = (chord: Chord) => chordType(chord.type).formula.length > 3
const keptVoicing = (chord: Chord, voicing: VoicingId) => (voicingsFor(chord.type).includes(voicing) ? voicing : 'close')
const hear = (block: Block) => { if (!playingId()) strike(blockKeys(block)) }

/** Ajoute des accords à la fin, placés près du dernier et de même durée. */
function append(chords: Chord[]): Block {
  const p = currentProgression()
  const last = p.chords.at(-1)
  const added = smoothBlocks([...(last ? [last] : []), ...chords.map(({ root, type }) => newBlock({ root, type }, last ? { voicing: keptVoicing({ root, type }, last.voicing), beats: last.beats, octave: last.octave } : { beats: barBeats(p.meter) }))]).slice(last ? 1 : 0)
  editProgression({ chords: [...p.chords, ...added] })
  hear(added.at(-1)!)
  return added.at(-1)!
}
const nextChords = (p: Progression) => suggest(p.chords.at(-1), p.key, !p.chords.length || p.chords.some(hasSeventh), 5)

/** La suite en gros accords. Un clic écoute et choisit ; on glisse un accord pour le déplacer. */
function Suite({ p, selected }: { p: Progression; selected: string | null }) {
  const current = useCurrent('progression', useMemo(() => blockStarts(p.chords), [p.chords]))
  const grab = (event: PointerEvent, id: string) => {
    if (event.button) return
    const { clientX, clientY } = event
    let moving = false
    const move = (now: globalThis.PointerEvent) => {
      moving ||= Math.hypot(now.clientX - clientX, now.clientY - clientY) > 6
      const over = moving && document.elementFromPoint(now.clientX, now.clientY)?.closest<HTMLElement>('[data-block]')?.dataset.block
      if (over) moveBlock(id, currentProgression().chords.findIndex((b) => b.id === over), `move-${id}`)
    }
    const drop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', drop); window.removeEventListener('pointercancel', drop) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', drop)
  }
  return (
    <div className="suite" onClick={(e) => { if (e.target === e.currentTarget) set({ selected: null }) }}>
      {p.chords.map((block, i) => {
        const fn = harmonicFunction(block, p.key)
        const name = blockName(block)
        return (
          <button key={block.id} type="button" data-block={block.id} className={`big ${fn} ${i === current ? 'now' : ''}`} aria-pressed={block.id === selected} data-tip={`Degré ${roman(block, p.key)}. ${name.endsWith('*') ? 'Notes changées : aucun accord connu ne correspond. ' : ''}Glisse l’accord pour le déplacer.`}
            onPointerDown={(e) => grab(e, block.id)} onClick={() => { set({ selected: block.id }); hear(block) }}
            onKeyDown={(e) => { const by = e.shiftKey ? { ArrowLeft: -1, ArrowRight: 1 }[e.key] : undefined; if (by) { e.preventDefault(); moveBlock(block.id, i + by) } }}>
            <b className={name.length > 6 ? 'long' : ''}>{name}</b><span><span>{FUNCTIONS[fn]}</span><span>{beatsText(block.beats)}</span></span>
          </button>
        )
      })}
      <button type="button" className="big add" onClick={() => set({ selected: append([nextChords(p)[0]]).id })}><Plus /><span>Ajouter un accord</span></button>
    </div>
  )
}

/** Tous les accords, à écouter avant de choisir. */
function ChordPicker({ from, action, onPick, onClose }: { from: Chord; action: string; onPick: (chord: Chord) => void; onClose: () => void }) {
  const [chord, setChord] = useState<Chord>({ root: from.root, type: from.type })
  const types = useMemo(() => CHORD_TYPES.toSorted((a, b) => a.difficulty - b.difficulty), [])
  const pick = (next: Chord) => { setChord(next); strike(voiceChord(next, { octave: 4, inversion: 0, voicing: 'close' })) }
  return (
    <Dialog title="Choisir un accord" wide onClose={onClose}>
      <div className="chips" role="group" aria-label="Note">{ROOTS.map((root) => <button key={root} type="button" aria-pressed={pitchClass(root) === pitchClass(chord.root)} onClick={() => pick({ root, type: chord.type })}>{root}</button>)}</div>
      <div className="cards small pick">{types.map((t) => <ChordCard key={t.id} chord={{ root: chord.root, type: t.id }} detail={t.name} selected={t.id === chord.type} onPick={() => setChord({ root: chord.root, type: t.id })} />)}</div>
      <footer><Button tone="quiet" onClick={onClose}>Annuler</Button><Button tone="primary" onClick={() => { onPick(chord); onClose() }}>{action} {chordName(chord)}</Button></footer>
    </Dialog>
  )
}

type Choice = Chord & { reason: string }
/** Accords proposés en un clic, puis « Autre accord… » pour tous les autres. */
function Choices({ title, choices, tonality, action, from, onPick }: { title: string; choices: Choice[]; tonality: Key; action: string; from: Chord; onPick: (chord: Chord) => void }) {
  const [picking, setPicking] = useState(false)
  return (
    <div className="row choices">
      <h2>{title}</h2>
      <div className="chips">{choices.map((c) => <button key={chordName(c)} type="button" data-tip={c.reason} onClick={() => onPick(c)}><i className={`dot ${harmonicFunction(c, tonality)}`} />{chordName(c)}</button>)}</div>
      <Button onClick={() => setPicking(true)}>Autre accord…</Button>
      {picking && <ChordPicker from={from} action={action} onPick={onPick} onClose={() => setPicking(false)} />}
    </div>
  )
}

/** Ajout au clavier : « Cm7 Fm9 G7 » ajoute trois accords. */
function ChordEntry() {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const read = (symbol: string) => parseChord(symbol[0].toUpperCase() + symbol.slice(1))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const symbols = text.trim().split(/[\s,|]+/).filter(Boolean)
    const unknown = symbols.find((symbol) => !read(symbol))
    if (unknown) return setError(`« ${unknown} » n’est pas reconnu. Exemples : Cm7, F#maj9, Bb7.`)
    if (!symbols.length) return
    append(symbols.map((symbol) => read(symbol)!))
    setText('')
  }
  return (
    <form onSubmit={submit} className="entry">
      <label htmlFor="entry">Ou écris-les</label>
      <input id="entry" placeholder="Cm7 Fm9 G7" value={text} aria-invalid={!!error} onChange={(e) => { setText(e.target.value); setError('') }} />
      <Button type="submit" disabled={!text.trim()}>Ajouter</Button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}

/** Chaque note de l'accord : au clavier du dessin, ou avec ses propres boutons. */
function NoteEditor({ block, onChange }: { block: Block; onChange: (keys: number[]) => void }) {
  const middleC = useStore((s) => s.settings.middleC)
  const keys = blockKeys(block)
  // L'étendue ne se resserre pas pendant qu'on modifie : la touche visée ne doit pas bouger.
  const [range, setRange] = useState<[number, number]>([48, 83])
  const low = Math.min(range[0], ...keys.map((key) => key - (key % 12)))
  const high = Math.max(range[1], ...keys.map((key) => key + 11 - (key % 12)))
  if (low < range[0] || high > range[1]) setRange([low, high])
  const swap = (from: number, to: number[]) => onChange([...keys.filter((key) => key !== from), ...to])
  const marks = chordMarks(block, keys)
  return (
    <>
      <p className="muted">Clique sur une touche pour ajouter ou retirer sa note.</p>
      <Piano low={Math.max(0, low)} high={Math.min(127, high)} marks={marks} onPress={(midi) => (keys.includes(midi) ? swap(midi, []) : swap(-1, [midi]))} className="mid" />
      <div className="row notes">
        {keys.map((key) => {
          const name = marks.get(key) + midiName(key, middleC).replace(/^\D+(?=-?\d)/, '')
          return (
            <span key={key} className="note-edit" role="group" aria-label={`Note ${name}`}>
              <Button icon tone="quiet" tip={`Baisser ${name} d’un demi-ton`} disabled={!key || keys.includes(key - 1)} onClick={() => swap(key, [key - 1])}><ChevronLeft /></Button>
              <b>{name}</b>
              <Button icon tone="quiet" tip={`Monter ${name} d’un demi-ton`} disabled={key === 127 || keys.includes(key + 1)} onClick={() => swap(key, [key + 1])}><ChevronRight /></Button>
              <Button icon tone="quiet" tip={`Retirer ${name}`} disabled={keys.length === 1} onClick={() => swap(key, [])}><X /></Button>
            </span>
          )
        })}
        <Button tip="Ajoute une note au-dessus de la plus aiguë" disabled={keys.at(-1)! > 124} onClick={() => swap(-1, [keys.at(-1)! + 3])}><Plus />Note</Button>
        <Button onClick={() => strike(keys)}><Play fill="currentColor" />Écouter l’accord</Button>
      </div>
    </>
  )
}

type Mode = 'chord' | 'notes'
function EditBlock({ p, index, mode, onMode }: { p: Progression; index: number; mode: Mode; onMode: (mode: Mode) => void }) {
  const block = p.chords[index]
  const change = (patch: Partial<Block>, merge = '') => changeBlock(block.id, patch, merge && `${merge}-${block.id}`)
  /** Change la forme de l'accord : les notes choisies une par une laissent la place aux siennes. */
  const shape = (patch: Partial<Block>) => {
    const next = { ...block, ...patch, keys: undefined }
    next.inversion = Math.min(next.inversion, inversionCount(next, next.voicing) - 1)
    change(next)
    hear(next)
  }
  // Le nouvel accord prend la place de l'ancien au clavier : la main bouge le moins possible.
  const replace = ({ root, type }: Chord) => shape({ root, type, ...smoothPlacement(blockKeys(block), { root, type }, keptVoicing({ root, type }, block.voicing), block.octave) })
  const near: Choice[] = [...substitutes(block, p.key), ...suggest(p.chords[index - 1], p.key, hasSeventh(block))]
  const choices = near.filter((c, i) => !sameChord(c, block) && near.findIndex((other) => sameChord(other, c)) === i).slice(0, 5)
  const name = blockName(block)
  return (
    <section className="card edit" aria-label={`Modifier ${name}`}>
      <div className="row">
        <h2>{name}</h2>
        <Segments label="Modifier" value={mode} options={[['chord', 'Accord entier'], ['notes', 'Note par note']]} onChange={onMode} />
        <span className="grow" />
        <Select label="Durée" value={block.beats} options={[...new Set([...DURATIONS, block.beats])].sort((a, b) => a - b).map((beats) => [beats, beatsText(beats)] as const)} onChange={(beats) => change({ beats })} />
        <Button icon tip="Reculer (Maj + ←)" disabled={!index} onClick={() => moveBlock(block.id, index - 1)}><ChevronLeft /></Button>
        <Button icon tip="Avancer (Maj + →)" disabled={index === p.chords.length - 1} onClick={() => moveBlock(block.id, index + 1)}><ChevronRight /></Button>
        <Button tip="Ajoute le même accord juste après" shortcut="duplicate" onClick={duplicateSelected}><Copy />Dupliquer</Button>
        <Button tip="Retire l’accord de la suite" shortcut="remove" onClick={removeSelected}><Trash2 />Supprimer</Button>
      </div>
      {mode === 'notes' ? <NoteEditor block={block} onChange={(keys) => change(withKeys(block, keys))} /> : <>
        <Choices title="Remplacer par" choices={choices} tonality={p.key} action="Remplacer par" from={block} onPick={replace} />
        <details>
          <summary>Plus de réglages</summary>
          <div className="fields">
            <Select label="Octave" value={block.octave} options={[0, 1, 2, 3, 4, 5, 6, 7, 8].map((o) => [o, String(o)] as const)} onChange={(octave) => shape({ octave })} />
            <Select label="Renversement" tip="Note placée à la basse." value={block.inversion} options={Array.from({ length: inversionCount(block, block.voicing) }, (_, i) => [i, INVERSIONS[i]] as const)} onChange={(inversion) => shape({ inversion })} />
            <Select label="Voicing" tip={VOICINGS[block.voicing].description} value={block.voicing} options={voicingsFor(block.type).map((id) => [id, VOICINGS[id].name] as [VoicingId, string])} onChange={(voicing) => shape({ voicing })} />
            <Slider label="Force" tip="À quel point l’accord est joué fort." min={1} max={127} value={block.velocity} show={String(block.velocity)} onChange={(velocity) => change({ velocity }, 'velocity')} />
          </div>
          <div className="row"><Button tone="quiet" onClick={() => toggleProgression(blockStarts(p.chords)[index])}>Lire à partir d’ici</Button><Button tone="quiet" onClick={() => openChord(block)}>Fiche de {chordName(block)}</Button></div>
        </details>
      </>}
    </section>
  )
}

function SuiteSettings({ p }: { p: Progression }) {
  const project = useStore(currentProject)
  const rename = async () => { const name = await prompt('Renommer la suite', 'Nom', p.name); if (name) renameProgression(name) }
  const remove = async () => {
    if (!(await confirm({ title: `Supprimer « ${p.name} » ?`, text: 'Cette suite sera retirée du projet. Tu pourras annuler juste après.', action: 'Supprimer', danger: true }))) return
    editProject(project.id, (now) => ({ ...now, progressions: now.progressions.filter((other) => other.id !== p.id) }))
    openProgression(project.id)
    toast(`« ${p.name} » supprimée.`, { action: { label: 'Annuler', run: undo } })
  }
  return (
    <details className="more">
      <summary>Réglages de la suite</summary>
      <div className="fields">
        <KeyPicker value={p.key} onChange={transposeWithToast} />
        <MeterPicker value={p.meter} onChange={(meter) => editProgression({ meter })} />
      </div>
      <div className="row">
        <Button tip="Replace chaque accord au plus près du précédent. Le premier ne bouge pas." disabled={p.chords.length < 2} onClick={() => { editProgression({ chords: smoothBlocks(p.chords) }); toast('Accords rapprochés.', { action: { label: 'Annuler', run: undo } }) }}><ArrowDownUp />Lisser</Button>
        <Button onClick={() => void rename()}><Pencil />Renommer</Button>
        <Button onClick={() => addProgression({ ...p, name: `${p.name} (copie)` })}><Copy />Dupliquer la suite</Button>
        <Button disabled={project.progressions.length < 2} onClick={() => void remove()}><Trash2 />Supprimer la suite</Button>
      </div>
      <textarea aria-label="Notes personnelles" rows={3} placeholder="Notes personnelles : idées, paroles, réglages de synthé" value={p.notes} onChange={(e) => editProgression({ notes: e.target.value }, 'notes')} />
    </details>
  )
}

const LEVEL = ['Accords de la gamme', 'Avec emprunts', 'Avec dominantes secondaires', 'Tout est permis']
const newSeed = () => Math.floor(Math.random() * 1e9)
/** Gardé hors de la page : en revenant au Studio, on retrouve les mêmes idées. */
let lastSeed = newSeed()

function Idea({ made, bpm, onUse }: { made: ReturnType<typeof generateMany>[number]; bpm: number; onUse: () => void }) {
  const id = `idea-${made.blocks[0].id}`
  const current = useCurrent(id, useMemo(() => blockStarts(made.blocks), [made]))
  return (
    <article className="card idea">
      <div className="strip">{made.blocks.map((block, i) => <span key={block.id} className={`${harmonicFunction(block, made.key)} ${i === current ? 'now' : ''}`} style={{ flexGrow: block.beats }}><strong>{chordName(block)}</strong></span>)}</div>
      <div className="row">
        <PlayButton id={id} onToggle={() => toggle(id, () => ({ notes: blocksToNotes(made.blocks), bpm, beats: totalBeats(made.blocks), loop: false }))} />
        <Button onClick={onUse}>Utiliser</Button>
        <span className="muted small grow">{made.rules.join(', ')}</span>
      </div>
    </article>
  )
}

function Ideas({ p, onUse }: { p: Progression; onUse: () => void }) {
  const options = useStore((s) => s.settings.tools.mood)
  const project = useStore(currentProject)
  const [seed, setSeed] = useState(lastSeed)
  const mood = getMood(options.mood)
  const change = (patch: Partial<typeof options>) => setTool('mood', patch)
  const made = useMemo(() => { try { return generateMany({ ...options, meter: p.meter }, seed) } catch (error) { window.api.log(`générateur : ${error}`); return [] } }, [options, p.meter, seed])
  const name = `${mood.name} ${project.progressions.filter((other) => other.name.startsWith(mood.name)).length + 1}`
  return (
    <section aria-label="Générer des suites">
      <div className="row between ideas-head"><h2 className="grow">Générer des suites</h2><Button tone="primary" onClick={() => setSeed(lastSeed = newSeed())}><Shuffle />Générer d’autres suites</Button></div>
      <div className="moods" role="group" aria-label="Ambiance">{MOODS.map((m) => <button key={m.id} type="button" aria-pressed={m.id === options.mood} data-tip={`${m.principle} Tempo habituel : ${m.bpm.join(' à ')} BPM.`} onClick={() => change({ mood: m.id, scale: null })}>{m.name}</button>)}</div>
      <div className="wishes">
        <Slider label="Nombre d’accords" min={2} max={16} value={options.count} show={String(options.count)} onChange={(count) => change({ count })} />
        <Segments label="Notes par accord" value={options.notes} options={[[3, '3'], [4, '4'], [5, '5'], [6, '6']]} onChange={(notes) => change({ notes })} />
        <Select label="Tonalité" value={options.root} options={ROOTS.map((root) => [root, root] as const)} onChange={(root) => change({ root })} />
      </div>
      <details>
        <summary>Autres réglages</summary>
        <div className="fields">
          <Select label="Gamme" value={options.scale ?? ''} options={[['', 'Selon l’ambiance'], ...SCALES.filter((s) => harmonicScale(s.id)).map((s) => [s.id, s.name] as const)]} onChange={(scale) => change({ scale: scale || null })} />
          <Slider label="Complexité" tip="Ouvre la porte à des accords de plus en plus éloignés de la gamme." min={0} max={3} value={options.complexity} show={LEVEL[options.complexity] ?? ''} onChange={(complexity) => change({ complexity })} />
          <Segments label="Changements d’accord" value={options.density} options={[[0, 'Lents'], [1, 'Réguliers'], [2, 'Variés']]} onChange={(density) => change({ density })} />
          <Segments label="Largeur" tip="Écart entre la note grave et la note aiguë. « Large » double la fondamentale à la basse." value={options.richness} options={[[0, 'Serrée'], [1, 'Aérée'], [2, 'Large']]} onChange={(richness) => change({ richness })} />
        </div>
      </details>
      <div className="ideas">{made.map((one) => <Idea key={one.blocks[0].id} made={one} bpm={p.bpm} onUse={() => { openDraft({ name, key: one.key, chords: one.blocks, meter: p.meter }); onUse() }} />)}</div>
      {!made.length && <Empty title="Aucune suite avec ces réglages" action={<Button onClick={() => change({ scale: null })}>Gamme selon l’ambiance</Button>}>Cette gamme ne permet pas d’accords de {options.notes} notes. Choisis une autre gamme, ou moins de notes.</Empty>}
    </section>
  )
}

export default function Studio() {
  const p = useProgression()
  const project = useStore(currentProject)
  const selected = useStore((s) => s.selected)
  const top = useRef<HTMLElement>(null)
  const [mode, setMode] = useState<Mode>('chord')
  const index = p.chords.findIndex((block) => block.id === selected)
  const bars = Math.round((totalBeats(p.chords) / barBeats(p.meter)) * 100) / 100
  return (
    <Scroll name="studio" className="pad studio">
      <header className="head" ref={top}>
        <div><h1>Ma suite d’accords</h1><p>{p.chords.length ? `${p.chords.length} accord${p.chords.length > 1 ? 's' : ''}, ${String(bars).replace('.', ',')} mesure${bars >= 2 ? 's' : ''}, ${keyName(p.key)}` : 'Elle est vide. Génère une suite plus bas, ou ajoute un accord.'}</p></div>
        <div className="row"><Select label="Suite ouverte" hideLabel value={p.id} options={project.progressions.map((other) => [other.id, other.name] as const)} onChange={(id) => openProgression(project.id, id)} /><Button onClick={() => addProgression({ key: p.key, meter: p.meter })}><Plus />Nouvelle suite</Button></div>
      </header>
      <Suite p={p} selected={selected} />
      {index >= 0 ? <EditBlock key={p.chords[index].id} p={p} index={index} mode={mode} onMode={setMode} /> : (
        <section className="card edit" aria-label="Ajouter des accords">
          <Choices title={p.chords.length ? 'Ajouter à la fin' : 'Commencer par'} choices={nextChords(p)} tonality={p.key} action="Ajouter" from={p.chords.at(-1) ?? nextChords(p)[0]} onPick={(chord) => append([chord])} />
          <ChordEntry />
        </section>
      )}
      <SuiteSettings p={p} />
      <Ideas p={p} onUse={() => top.current?.scrollIntoView()} />
    </Scroll>
  )
}

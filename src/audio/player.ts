import type { Note } from '../theory/music'
import { audio, voice } from './engine'
import type { InstrumentId, Voice } from './instruments'

// Lecteur : toutes les 25 ms, il programme les notes des 120 ms à venir sur l'horloge audio, qui est exacte.

export type Track = { notes: Note[]; instrument?: InstrumentId }
export type Piece = { tracks: Track[]; bpm: number; beats: number; loop: boolean }
type Playing = { id: string; piece: () => Piece | null; anchorTime: number; anchorBeat: number; bpm: number; cursor: number; voices: Set<Voice> }

const AHEAD = 0.12
let playing: Playing | null = null
let timer: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()
const publish = () => listeners.forEach((listener) => listener())
export const onPlayer = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const playingId = () => playing?.id ?? null

/** Position de lecture, en noires. */
export function position(): number {
  if (!playing) return 0
  const beats = playing.piece()?.beats ?? 0
  const beat = playing.anchorBeat + ((audio().currentTime - playing.anchorTime) * playing.bpm) / 60
  return beats ? Math.max(0, beat) % beats : 0
}

/** `piece` est relue en continu : on peut modifier les notes ou le tempo pendant la lecture. */
export function play(id: string, piece: () => Piece | null, from = 0) {
  stop()
  const first = piece()
  if (!first?.beats) return
  playing = { id, piece, anchorTime: audio().currentTime + 0.06, anchorBeat: from, bpm: first.bpm, cursor: from, voices: new Set() }
  tick()
  timer = setInterval(tick, 25)
  publish()
}

export function stop() {
  clearInterval(timer)
  if (!playing) return
  const now = audio().currentTime
  for (const note of playing.voices) note.release(now, 0.12)
  playing = null
  publish()
}

function tick() {
  if (!playing) return
  const piece = playing.piece()
  if (!piece?.beats) return stop()
  const now = audio().currentTime
  if (piece.bpm !== playing.bpm) {
    playing.anchorBeat += (Math.max(0, now - playing.anchorTime) * playing.bpm) / 60
    playing.anchorTime = Math.max(now, playing.anchorTime)
    playing.bpm = piece.bpm
  }
  const { anchorBeat, anchorTime, bpm } = playing
  const horizon = anchorBeat + ((now + AHEAD - anchorTime) * bpm) / 60
  for (const note of playing.voices) if (note.ended()) playing.voices.delete(note)

  while (playing.cursor < horizon) {
    const lap = Math.floor(playing.cursor / piece.beats + 1e-9)
    if (lap > 0 && !piece.loop) {
      if (now > anchorTime + ((piece.beats - anchorBeat) * 60) / bpm) stop()
      return
    }
    const offset = lap * piece.beats
    const end = Math.min(horizon, offset + piece.beats)
    for (const track of piece.tracks) for (const note of track.notes) {
      const beat = offset + note.start
      if (beat < playing.cursor - 1e-9 || beat >= end - 1e-9 || note.start >= piece.beats) continue
      const when = Math.max(now, anchorTime + ((beat - anchorBeat) * 60) / bpm)
      const started = voice(note.midi, note.velocity, when, track.instrument)
      // Un léger retrait évite que deux notes identiques à la suite se confondent.
      started.release(when + Math.max(0.03, (note.beats * 60) / bpm - 0.02))
      playing.voices.add(started)
    }
    playing.cursor = end
  }
}

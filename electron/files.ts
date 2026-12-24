import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, parse } from 'node:path'

/** Écriture en deux temps : une coupure de courant laisse l'ancien fichier intact. */
export function writeSafely(file: string, data: string | Uint8Array) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.tmp`, data)
  renameSync(`${file}.tmp`, file)
}

export function readJson<T>(file: string, fallback: T): T {
  try { return { ...fallback, ...JSON.parse(readFileSync(file, 'utf8')) } } catch { return fallback }
}

/** Nom libre : « Basse.mid », puis « Basse (2).mid ». */
export function freeName(folder: string, name: string): string {
  const { name: base, ext } = parse(name)
  let candidate = join(folder, name)
  for (let i = 2; existsSync(candidate); i++) candidate = join(folder, `${base} (${i})${ext}`)
  return candidate
}

/** Retire ce que Windows refuse dans un nom de fichier. Un nom trop long est coupé au milieu : la fin porte la partie et l'extension. */
export function cleanName(name: string) {
  const clean = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+(?=\.[a-z]+$)|[. ]+$/gi, '').trim() || 'Sans titre'
  return clean.length > 120 ? clean.slice(0, 100) + clean.slice(-20) : clean
}

export function createLog(file: string) {
  return (message: string) => {
    try {
      mkdirSync(dirname(file), { recursive: true })
      if (existsSync(file) && statSync(file).size > 1_000_000) renameSync(file, `${file}.old`)
      appendFileSync(file, `${new Date().toISOString()} ${message.slice(0, 4000)}\n`)
    } catch { /* le journal ne doit jamais bloquer le logiciel */ }
  }
}

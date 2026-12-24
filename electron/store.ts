import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Doc, Version } from './api.js'

// Base SQLite de l'utilisateur. Règle de base : on ne supprime et on n'écrase rien sans copie.

export const DB_NAME = 'chord-explorer.db'
const BACKUPS = 'sauvegardes'
const KEEP_DAILY = 7
const KEEP_VERSIONS = 20
const VERSION_EVERY = 10 * 60_000

export type Store = ReturnType<typeof open>

function connect(file: string): DatabaseSync {
  // Une sauvegarde ou un antivirus peut lire la base un court instant : on attend au lieu d'échouer.
  const db = new DatabaseSync(file, { timeout: 1000 })
  try {
    const { quick_check } = db.prepare('PRAGMA quick_check').get() as { quick_check: string }
    if (quick_check !== 'ok') throw new Error(quick_check)
    db.exec(`
      CREATE TABLE IF NOT EXISTS docs (kind TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (kind, id));
      CREATE TABLE IF NOT EXISTS versions (project TEXT NOT NULL, json TEXT NOT NULL, saved INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS versions_project ON versions (project, saved);
    `)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

/** Copies complètes, la plus récente d'abord. C'est la date qui compte : les noms « avant-… » ne suivent pas l'ordre du temps. */
const backupFiles = (dir: string) => {
  const folder = join(dir, BACKUPS)
  if (!existsSync(folder)) return []
  return readdirSync(folder).filter((name) => name.endsWith('.db')).map((name) => join(folder, name)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
}

/** Ouvre la base. Si elle est abîmée, elle est mise de côté et la copie saine la plus récente prend sa place. */
function openOrRecover(dir: string): { db: DatabaseSync; notice: string | null } {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, DB_NAME)
  try {
    return { db: connect(file), notice: null }
  } catch {
    const aside = join(dir, `${DB_NAME}.abime-${Date.now()}`)
    // Un verrou ou un disque plein ne doit pas passer pour un fichier abîmé : si on ne peut pas le déplacer, on s'arrête.
    renameSync(file, aside)
    for (const backup of backupFiles(dir)) {
      try {
        connect(backup).close()
        copyFileSync(backup, file)
        return { db: connect(file), notice: 'Le fichier de projets était abîmé. La dernière copie de sauvegarde a été restaurée, et l’ancien fichier est conservé dans le dossier des projets.' }
      } catch { /* cette copie est abîmée aussi, on essaie la précédente */ }
    }
    return { db: connect(file), notice: 'Le fichier de projets était abîmé et aucune copie n’a été trouvée. L’ancien fichier est conservé dans le dossier des projets.' }
  }
}

export function open(dir: string) {
  const { db, notice } = openOrRecover(dir)
  const all = db.prepare('SELECT kind, id, json FROM docs')
  const read = db.prepare('SELECT json FROM docs WHERE kind = ? AND id = ?')
  const write = db.prepare('INSERT INTO docs VALUES (?, ?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET json = excluded.json, updated = excluded.updated')
  const erase = db.prepare("DELETE FROM docs WHERE kind = 'project' AND id = ?")
  const lastVersion = db.prepare('SELECT max(saved) AS saved FROM versions WHERE project = ?')
  const addVersion = db.prepare('INSERT INTO versions VALUES (?, ?, ?)')
  const trim = db.prepare(`DELETE FROM versions WHERE project = ?1 AND rowid NOT IN (SELECT rowid FROM versions WHERE project = ?1 ORDER BY saved DESC, rowid DESC LIMIT ${KEEP_VERSIONS})`)

  const transaction = (work: () => void) => {
    db.exec('BEGIN IMMEDIATE')
    try { work(); db.exec('COMMIT') } catch (error) { db.exec('ROLLBACK'); throw error }
  }
  const keepVersion = (id: string, now: number, always: boolean) => {
    const current = read.get('project', id) as { json: string } | undefined
    const { saved } = lastVersion.get(id) as { saved: number | null }
    if (!current || (!always && saved && now - saved < VERSION_EVERY)) return
    addVersion.run(id, current.json, now)
    trim.run(id)
  }

  const store = {
    notice,
    all: () => all.all() as Doc[],
    save(docs: Doc[], now = Date.now()) {
      transaction(() => {
        for (const { kind, id, json } of docs) {
          if (kind === 'project') keepVersion(id, now, false)
          write.run(kind, id, json, now)
        }
      })
    },
    /** Le projet quitte la liste, mais son dernier état reste récupérable. */
    remove(id: string, now = Date.now()) {
      transaction(() => { keepVersion(id, now, true); erase.run(id) })
    },
    versions: (id: string) => db.prepare('SELECT json, saved FROM versions WHERE project = ? ORDER BY saved DESC, rowid DESC').all(id) as Version[],
    deleted: () => db.prepare(`SELECT project AS id, json, max(saved) AS saved FROM versions WHERE project NOT IN (SELECT id FROM docs WHERE kind = 'project') GROUP BY project ORDER BY saved DESC LIMIT 50`).all() as (Version & { id: string })[],
    /** Copie complète. Une seule par nom : une copie existante n'est jamais remplacée. */
    backup(name: string) {
      const folder = join(dir, BACKUPS)
      mkdirSync(folder, { recursive: true })
      const file = join(folder, `${name}.db`)
      if (existsSync(file)) return
      const partial = `${file}.tmp`
      rmSync(partial, { force: true })
      db.prepare('VACUUM INTO ?').run(partial)
      renameSync(partial, file)
      const daily = readdirSync(folder).filter((name) => /^\d{4}-\d\d-\d\d\.db$/.test(name)).sort()
      for (const old of daily.slice(0, -KEEP_DAILY)) rmSync(join(folder, old))
    },
    copyTo(target: string) {
      mkdirSync(target, { recursive: true })
      db.prepare('VACUUM INTO ?').run(join(target, DB_NAME))
    },
    close: () => db.close(),
  }
  return store
}

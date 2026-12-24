// Ouvre le vrai logiciel avec des données à part : celles de l'utilisateur ne sont jamais touchées.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron } from 'playwright-core'

export const newData = () => mkdtempSync(join(tmpdir(), 'chord-app-'))
export async function launch(data, options = {}) {
  const started = performance.now()
  const app = await _electron.launch({ executablePath: options.exe, args: [...(options.exe ? [] : [resolve(import.meta.dirname, '../..')]), `--user-data-dir=${data}`], env: { ...process.env, ...options.env } })
  const page = await app.firstWindow()
  const errors = []
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()) })
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.waitForSelector('.app main')
  return { app, page, errors, ms: Math.round(performance.now() - started) }
}
/** Taille intérieure exacte, pour des captures comparables. */
export const resize = (app, width, height) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height])

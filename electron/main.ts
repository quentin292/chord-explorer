import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, protocol, screen, session, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Doc, FileToSave, Start } from './api.js'
import { cleanName, createLog, freeName, readJson, writeSafely } from './files.js'
import { DB_NAME, open, type Store } from './store.js'
import { createUpdates } from './updates.js'
import { MIN, openingBounds, type WindowState } from './window.js'

const DIST = join(import.meta.dirname, '../dist')
const ORIGIN = 'app://bundle'
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'"
const TITLE_BAR = 56

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const userData = app.getPath('userData')
const log = createLog(join(userData, 'journaux', 'chord-explorer.log'))
process.on('uncaughtException', (error) => { log(`erreur : ${error.stack}`); dialog.showErrorBox('Chord Explorer', 'Une erreur inattendue s’est produite. Tes projets sont enregistrés. Relance le logiciel.\n\nLes détails sont dans le journal.'); app.exit(1) })
process.on('unhandledRejection', (error) => log(`erreur : ${error instanceof Error ? error.stack : String(error)}`))

type Config = { window: WindowState; dataDir: string; exportDir: string; colors: { background: string; text: string; dark: boolean } }
const configFile = join(userData, 'config.json')
const config: Config = readJson(configFile, { window: {}, dataDir: userData, exportDir: '', colors: { background: '#1b1b1a', text: '#ebe4d6', dark: true } })
const saveConfig = () => { try { writeSafely(configFile, JSON.stringify(config, null, 2)) } catch (error) { log(`config : ${error}`) } }

let window: BrowserWindow | undefined
let store: Store
let crashNotice: string | null = null
let lastExport = ''

function openStore() {
  let notice: string | null = null
  if (config.dataDir !== userData && !existsSync(config.dataDir)) {
    // Le changement est gardé : sinon, le travail fait maintenant disparaîtrait de la liste au retour du dossier.
    notice = `Le dossier des projets est introuvable : ${config.dataDir}. Tes projets se rangent maintenant dans le dossier d’origine. Quand l’autre sera de retour, rouvre-le dans les Réglages.`
    config.dataDir = userData
    saveConfig()
  }
  store = open(config.dataDir)
  backupToday()
  return notice ?? store.notice
}
/** Une copie par jour. Appelée aussi à chaque enregistrement : le logiciel peut rester ouvert plusieurs jours. */
function backupToday() {
  try { store.backup(new Date().toISOString().slice(0, 10)) } catch (error) { log(`copie du jour : ${error}`) }
}

function createWindow() {
  const { colors } = config
  nativeTheme.themeSource = colors.dark ? 'dark' : 'light'
  const areas = [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((display) => display.workArea)
  const bounds = openingBounds(config.window, areas)
  window = new BrowserWindow({
    ...bounds,
    minWidth: Math.min(MIN.width, bounds.width), minHeight: Math.min(MIN.height, bounds.height),
    show: false, title: 'Chord Explorer', backgroundColor: colors.background,
    titleBarStyle: 'hidden', titleBarOverlay: { color: colors.background, symbolColor: colors.text, height: TITLE_BAR },
    webPreferences: { preload: join(import.meta.dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  })
  // Avec un affichage à 125 ou 150 %, Windows ouvre la fenêtre un peu plus grande que demandé. Sans cette correction, elle grandirait à chaque ouverture.
  const opened = window.getNormalBounds()
  const extra = { width: opened.width - bounds.width, height: opened.height - bounds.height }
  if (config.window.maximized) window.maximize()
  window.once('ready-to-show', () => window?.show())

  const remember = () => {
    if (!window || window.isMinimized()) return
    const now = window.getNormalBounds()
    config.window = { x: now.x, y: now.y, width: now.width - extra.width, height: now.height - extra.height, maximized: window.isMaximized() }
  }
  let timer: NodeJS.Timeout
  const later = () => { remember(); clearTimeout(timer); timer = setTimeout(saveConfig, 500) }
  window.on('resize', later)
  window.on('move', later)
  window.on('maximize', later)
  window.on('unmaximize', later)
  window.on('close', () => { remember(); clearTimeout(timer); saveConfig() })
  window.on('closed', () => { window = undefined })

  const page = window.webContents
  // L'interface refuse la fermeture seulement si un enregistrement a échoué.
  page.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(window!, {
      type: 'warning', title: 'Modifications non enregistrées', message: 'Tes dernières modifications n’ont pas pu être enregistrées.',
      detail: 'Reste dans le logiciel pour exporter ton projet, ou libère de la place sur le disque puis réessaie.', buttons: ['Rester', 'Quitter sans enregistrer'], defaultId: 0, cancelId: 0, noLink: true,
    })
    if (choice === 1) event.preventDefault()
  })
  page.on('render-process-gone', (_event, { reason }) => {
    log(`interface arrêtée : ${reason}`)
    if (reason === 'clean-exit') return
    crashNotice = 'Le logiciel s’est interrompu, puis a redémarré. Ton travail a été repris au dernier enregistrement automatique.'
    page.reload()
  })
  page.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.on('will-navigate', (event) => event.preventDefault())
  void window.loadURL(`${ORIGIN}/index.html`)
}

// ---- Échanges avec l'interface. Chaque message est vérifié : bonne page, bons types.
const fromApp = (event: IpcMainInvokeEvent | IpcMainEvent) => event.senderFrame?.url.startsWith(`${ORIGIN}/`) && event.sender === window?.webContents
function handle<A extends unknown[], R>(channel: string, work: (...args: A) => R) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!fromApp(event)) throw new Error('Demande refusée')
    try { return await work(...(args as A)) } catch (error) { log(`${channel} : ${error instanceof Error ? error.stack : error}`); throw error }
  })
}
const isId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,64}$/.test(id)
function checkDocs(docs: unknown): Doc[] {
  if (!Array.isArray(docs)) throw new Error('Documents invalides')
  for (const doc of docs) {
    if (!doc || !['project', 'app'].includes(doc.kind) || !isId(doc.id) || typeof doc.json !== 'string') throw new Error('Document invalide')
    JSON.parse(doc.json)
  }
  return docs
}
const pickFolder = (title: string, defaultPath: string) => {
  const [folder] = dialog.showOpenDialogSync(window!, { title, defaultPath, properties: ['openDirectory', 'createDirectory'] }) ?? []
  return folder ?? null
}

app.setAppUserModelId('com.quentin292.chordexplorer')
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.focus() })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => { try { store?.close() } catch { /* déjà fermée */ } })

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    protocol.handle('app', async (request) => {
      const { host, pathname } = new URL(request.url)
      const file = resolve(DIST, `.${decodeURIComponent(pathname)}`)
      const inside = relative(DIST, file)
      if (host !== 'bundle' || !inside || inside.startsWith('..') || isAbsolute(inside)) return new Response(null, { status: 403 })
      try {
        const response = await net.fetch(pathToFileURL(file).toString())
        return new Response(response.body, { headers: { 'content-type': response.headers.get('content-type') ?? 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } })
      } catch {
        log(`fichier absent : ${pathname}`)
        return new Response(null, { status: 404 })
      }
    })
    // MIDI et choix de la sortie audio, rien d'autre : ni micro, ni caméra, ni position.
    const allowed = ['midi', 'midiSysex', 'speaker-selection', 'media']
    session.defaultSession.setPermissionCheckHandler((_contents, permission, origin) => allowed.includes(permission) && origin.startsWith(ORIGIN))
    // Chromium demande « midiSysex » même pour un accès MIDI simple.
    session.defaultSession.setPermissionRequestHandler((_contents, permission, done) => {
      const ok = ['midi', 'midiSysex', 'speaker-selection'].includes(permission)
      if (!ok) log(`permission refusée : ${permission}`)
      done(ok)
    })

    let notice: string | null
    try { notice = openStore() } catch (error) {
      log(`base : ${error instanceof Error ? error.stack : error}`)
      dialog.showErrorBox('Chord Explorer', `Impossible d’ouvrir tes projets dans ce dossier :\n${config.dataDir}\n\nVérifie que le disque est branché et qu’il reste de la place. Rien n’a été supprimé.`)
      return app.exit(1)
    }

    const updates = createUpdates((state) => window?.webContents.send('update', state), log)
    handle('start', (): Start => {
      const start = { docs: store.all(), version: app.getVersion(), dataDir: config.dataDir, exportDir: config.exportDir, notice: crashNotice ?? notice }
      crashNotice = notice = null
      return start
    })
    handle('save', (docs: Doc[]) => { store.save(checkDocs(docs)); backupToday() })
    ipcMain.on('save-now', (event, docs: Doc[]) => {
      try {
        if (!fromApp(event)) throw new Error('Demande refusée')
        store.save(checkDocs(docs))
        event.returnValue = true
      } catch (error) { log(`fermeture : ${error}`); event.returnValue = false }
    })
    handle('remove', (id: string) => { if (isId(id)) store.remove(id) })
    handle('versions', (id: string) => (isId(id) ? store.versions(id) : []))
    handle('deleted', () => store.deleted())
    handle('export', (files: FileToSave[]) => {
      if (!Array.isArray(files) || !files.length || !files.every((file) => typeof file.name === 'string' && file.data instanceof Uint8Array)) throw new Error('Export invalide')
      const folder = existsSync(config.exportDir) ? config.exportDir : app.getPath('documents')
      if (files.length === 1) {
        const [{ name, data }] = files
        const ext = name.split('.').pop()!
        const target = dialog.showSaveDialogSync(window!, { title: 'Enregistrer', defaultPath: join(folder, cleanName(name)), filters: [{ name: ext === 'mid' ? 'Fichier MIDI' : 'Projet Chord Explorer', extensions: [ext] }] })
        if (!target) return null
        writeSafely(target, data)
        lastExport = target
        config.exportDir ||= dirname(target)
        saveConfig()
        return target
      }
      const target = pickFolder('Choisis le dossier des fichiers', folder)
      if (!target) return null
      for (const { name, data } of files) { lastExport = freeName(target, cleanName(name)); writeSafely(lastExport, data) }
      return target
    })
    handle('choose-export-dir', () => {
      const folder = pickFolder('Dossier proposé pour les exports', config.exportDir || app.getPath('documents'))
      if (folder) { config.exportDir = folder; saveConfig() }
      return folder
    })
    handle('choose-data-dir', () => {
      const folder = pickFolder('Dossier où ranger les projets', config.dataDir)
      if (!folder || folder === config.dataDir) return null
      const existing = existsSync(join(folder, DB_NAME))
      if (existing) {
        const choice = dialog.showMessageBoxSync(window!, { type: 'question', message: 'Ce dossier contient déjà des projets Chord Explorer.', detail: 'Tu peux les ouvrir. Tes projets actuels restent dans leur dossier, sans changement.', buttons: ['Annuler', 'Ouvrir ces projets'], defaultId: 1, cancelId: 0, noLink: true })
        if (choice === 0) return null
      } else { mkdirSync(folder, { recursive: true }); store.copyTo(folder) }
      const next = open(folder)
      store.close()
      store = next
      config.dataDir = folder
      saveConfig()
      return folder
    })
    handle('open-folder', async (which: string) => {
      if (which === 'export') return lastExport && shell.showItemInFolder(lastExport)
      const error = await shell.openPath(which === 'logs' ? join(userData, 'journaux') : config.dataDir); if (error) throw new Error(error)
    })
    handle('open-link', (url: string) => { if (new URL(url).protocol === 'https:') return shell.openExternal(url) })
    handle('update-check', () => updates.check())
    handle('update-download', () => updates.download())
    handle('update-install', () => { store.backup(`avant-mise-a-jour-${app.getVersion()}`); updates.install() })
    ipcMain.on('log', (event, message) => { if (fromApp(event)) log(`interface : ${String(message)}`) })
    ipcMain.on('window-colors', (event, colors: Config['colors']) => {
      if (!fromApp(event) || ![colors?.background, colors?.text].every((color) => /^#[\da-f]{6}$/i.test(color))) return
      config.colors = { background: colors.background, text: colors.text, dark: !!colors.dark }
      nativeTheme.themeSource = colors.dark ? 'dark' : 'light'
      window?.setBackgroundColor(colors.background)
      window?.setTitleBarOverlay({ color: colors.background, symbolColor: colors.text, height: TITLE_BAR })
      saveConfig()
    })

    log(`démarrage ${app.getVersion()}, Electron ${process.versions.electron}, Windows ${process.getSystemVersion()}, ${basename(config.dataDir)}`)
    createWindow()
  })
}

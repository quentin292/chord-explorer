// Contrat entre l'interface et le processus principal.
export type Doc = { kind: 'project' | 'app'; id: string; json: string }
export type Version = { saved: number; json: string }
export type FileToSave = { name: string; data: Uint8Array }
export type UpdateState = {
  status: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
  version?: string
  notes?: string
  percent?: number
  message?: string
}
export type Start = { docs: Doc[]; version: string; dataDir: string; exportDir: string; notice: string | null }

export type Api = {
  start(): Promise<Start>
  save(docs: Doc[]): Promise<void>
  /** Écriture immédiate, juste avant la fermeture. Renvoie false si elle échoue. */
  saveNow(docs: Doc[]): boolean
  remove(id: string): Promise<void>
  versions(id: string): Promise<Version[]>
  /** Dernier état de chaque projet supprimé. */
  deleted(): Promise<(Version & { id: string })[]>
  backup(reason: string): Promise<void>
  /** Demande où enregistrer. Renvoie l'emplacement, ou null si l'utilisateur annule. */
  exportFiles(files: FileToSave[]): Promise<string | null>
  chooseExportDir(): Promise<string | null>
  chooseDataDir(): Promise<string | null>
  openFolder(which: 'data' | 'logs' | 'export'): Promise<void>
  openLink(url: string): Promise<void>
  log(message: string): void
  setWindowColors(colors: { background: string; text: string; dark: boolean }): void
  setZoom(factor: number): void
  checkUpdate(): Promise<void>
  downloadUpdate(): Promise<void>
  installUpdate(): Promise<void>
  onUpdate(listener: (state: UpdateState) => void): void
}

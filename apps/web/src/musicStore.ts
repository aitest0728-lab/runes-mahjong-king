/** The player's own songs, kept in this browser's database. They are never sent anywhere. */
export interface SongInfo { id: string; name: string }
interface Row extends SongInfo { added: number; file: Blob }

const STORE = 'songs'
let opening: Promise<IDBDatabase> | null = null
const open = () => (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('music', 1)
  request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => { opening = null; reject(request.error) }
}))
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const change = db.transaction(STORE, mode)
    const request = work(change.objectStore(STORE))
    change.oncomplete = () => resolve(request.result)
    change.onerror = change.onabort = () => reject(change.error ?? request.error)
  })
}

export async function listSongs(): Promise<SongInfo[]> {
  const rows = await run<Row[]>('readonly', (s) => s.getAll())
  return rows.sort((a, b) => a.added - b.added).map(({ id, name }) => ({ id, name }))
}
export async function readSong(id: string): Promise<Blob> {
  const row = await run<Row | undefined>('readonly', (s) => s.get(id))
  if (!row) throw new Error('That song is not here any more')
  return row.file
}
let last = 0
export async function saveSong(name: string, file: Blob): Promise<void> {
  // A plain copy: some phones stop reading the picked file once the picker has closed.
  const copy = new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' })
  last = Math.max(last + 1, Date.now())
  await run('readwrite', (s) => s.put({ id: crypto.randomUUID(), name, added: last, file: copy } satisfies Row))
}
export const deleteSong = (id: string) => run('readwrite', (s) => s.delete(id))

// Bewaren in de browser (IndexedDB): drie plekken plus automatisch.
import type { Rijk } from './simulatie/rijk';
import type { Veldtocht } from './simulatie/veldtocht';
import type { Wereld } from './simulatie/wereld';
export type Plek = 'auto' | 'a' | 'b' | 'c';
export interface Bewaard { plek: Plek; naam: string; jaar: number; maand: number; bewoners: number; op: number; showcase: boolean; wereld: ReturnType<Wereld['naarJson']>; rijk: ReturnType<Rijk['naarJson']>; /** Fijne grond en gekapt bos buiten het speelveld. */ grond?: ReturnType<Veldtocht['naarGrond']>; camera: { x: number; z: number; afstand: number; yaw: number; pitch: number } }
const DB = 'arvandor', LAAG = 'spellen';
const open = () => new Promise<IDBDatabase>((ja, nee) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(LAAG, { keyPath: 'plek' }); r.onsuccess = () => ja(r.result); r.onerror = () => nee(r.error); });
async function doe<T>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const d = await open(); try { return await new Promise<T>((ja, nee) => { const t = d.transaction(LAAG, m), r = f(t.objectStore(LAAG)); t.oncomplete = () => ja(r.result); t.onerror = () => nee(t.error); t.onabort = () => nee(t.error); }); } finally { d.close(); } }
export const bewaar = (b: Bewaard) => doe('readwrite', s => s.put(b));
export const haal = (p: Plek) => doe<Bewaard | undefined>('readonly', s => s.get(p));
export const wis = (p: Plek) => doe('readwrite', s => s.delete(p));
export const lijst = async () => { try { return (await doe<Bewaard[]>('readonly', s => s.getAll())).sort((a, b) => b.op - a.op); } catch { return []; } };

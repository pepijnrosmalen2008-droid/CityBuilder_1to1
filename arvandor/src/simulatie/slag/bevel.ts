import type { V2 } from '../../core/math';
import type { Slag, Vendel } from './slag';

// ════════════════════════════════════════════════════════════════════════════════════
// GROEPSBEVEL: verdeelt gekozen vendels over een slaglinie, zoals een sergeant dat zou doen
// Voetvolk vooraan, schutters erachter, ruiters op de vleugels, tuig en monniken achteraan.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Plek { v: Vendel; x: number; z: number; rot: number }
const rol = (v: Vendel) => v.i.zee ? 0 : v.soort === 'monnik' ? 4 : v.i.klasse === 'tuig' ? 3 : v.i.klasse === 'ruiter' ? 2 : v.i.schot ? 1 : 0;

/** Plekken rond (x, z), kijkend naar rot; de voorste rij staat op het punt zelf. `breed`: gewenste breedte van de linie. */
export function groepsplekken(s: Slag, V: Vendel[], x: number, z: number, rot: number, breed?: number): Plek[] {
  const c = Math.cos(rot), n = Math.sin(rot), uit: Plek[] = [], zet = (v: Vendel, lx: number, lz: number) => uit.push({ v, x: x + lx * c + lz * n, z: z - lx * n + lz * c, rot }); if (V.length === 1) { zet(V[0], 0, 0); return uit; }
  const op = (v: Vendel) => (v.cx - x) * c - (v.cz - z) * n, rij = (l: Vendel[], diep: number, max: number, tussen: number, stap: number) => { const R: Vendel[][] = []; let r: Vendel[] = [], b = 0; for (const v of l) { const w = s.breedte(v); if (r.length && b + w > max) { R.push(r); r = []; b = 0; } r.push(v); b += w + tussen; } if (r.length) R.push(r); let half = 0; for (const q of R) { q.sort((a, d) => op(a) - op(d)); const tot = q.reduce((m, v) => m + s.breedte(v), 0) + tussen * (q.length - 1); half = Math.max(half, tot / 2); let lx = -tot / 2; for (const v of q) { const w = s.breedte(v); zet(v, lx + w / 2, -diep); lx += w + tussen; } diep += stap; } return { diep, half }; };
  const zee = V.filter(v => v.i.zee), land = V.filter(v => !v.i.zee); if (zee.length) rij(zee, 0, breed ? Math.max(60, breed) : 190, 11, 44); if (!land.length) return uit;
  const met = (k: number) => land.filter(v => rol(v) === k), voet = met(0), schut = met(1), paard = met(2), front = voet.length ? voet : schut, tot = front.reduce((m, v) => m + s.breedte(v) + 2, 0), max = breed ?? Math.min(130, Math.max(46, tot)); let diep = 0, half = 0;
  if (front.length) ({ diep, half } = rij(front, 0, max, 2.5, 11)); if (voet.length && schut.length) { const r = rij(schut, diep + 1, max, 2.5, 11); diep = r.diep; half = Math.max(half, r.half); }
  if (paard.length) { if (!front.length) ({ diep, half } = rij(paard, 0, max, 4, 14)); else { paard.sort((a, b) => op(a) - op(b)); const h = Math.ceil(paard.length / 2), vl = (l: Vendel[], kant: number) => { let lx = half + 7, r = 0; l.forEach((v, i) => { if (i && i % 2 === 0) { lx = half + 7; r++; } const w = s.breedte(v); zet(v, kant * (lx + w / 2), -5 - r * 13); lx += w + 4; }); }; vl(paard.slice(0, h).reverse(), -1); vl(paard.slice(h), 1); } }
  const tuig = met(3), monnik = met(4); if (tuig.length) diep = rij(tuig, diep + 6, Math.max(max, 60), 7, 14).diep; if (monnik.length) rij(monnik, diep, max, 6, 8); return uit;
}
/** Midden van een groep, gewogen naar aantal. */
export function midden(V: Vendel[]): V2 { let x = 0, z = 0, n = 0; for (const v of V) { x += v.cx * v.leeft; z += v.cz * v.leeft; n += v.leeft; } return n ? { x: x / n, z: z / n } : { x: 0, z: 0 }; }

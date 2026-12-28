import { Continent, opLijn } from '../core/continent';
import { HALF } from '../core/kaart';
import { dist2 } from '../core/math';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// OPHAALBRUGGEN: elke brug over de rivier heeft in het midden een klapdeel van zestien meter
// Eigen en bevriende schepen varen door, vijandelijke liggen stil tot ze de brug geforceerd hebben.
// ════════════════════════════════════════════════════════════════════════════════════

/** Midden van het klapdeel; rot is de richting van de weg (x-as van de brugmodellen), half de halve lengte. */
export interface Brug { x: number; z: number; rot: number; y: number; half: number; smal: boolean; stad: boolean; /** Er lopen mensen, of er trekt een leger over. */ vol: boolean; bezet: boolean; /** Moet hij open, en hoe ver is hij: 0 dicht, 1 open. */ wil: number; open: number; /** Tot deze tel ligt hij in vijandelijke handen of stuk. */ stuk: number }
/** Halve lengte van het klapdeel in de stad en in een rijksweg (daar zijn de brugvakken langer). */
export const KLAP = 6.9, KLAPVER = 9;

const cache = new WeakMap<Wereld, { v: number; B: Brug[] }>();
/** Waar de bruggen van deze stad over het midden van de rivier gaan. */
export function stadsbruggen(w: Wereld): Brug[] {
  const c = cache.get(w); if (c && c.v === w.net.versie) return c.B; const K = w.kaart, B: Brug[] = []; if (!K.veld) for (const g of w.net.wegen.values()) { if (!g.brug) continue; const a = w.net.knopen.get(g.a)!, b = w.net.knopen.get(g.b)!, da = a.z - K.rivierZ(a.x), db = b.z - K.rivierZ(b.x); if (da * db > 0 || (da === 0 && db === 0)) continue; const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; if (Math.abs(da) + Math.abs(db) > 60 || B.some(q => dist2(q, { x, z }) < 20)) continue; const o = c?.B.find(q => dist2(q, { x, z }) < 6); B.push({ x, z, rot: Math.atan2(-(b.z - a.z), b.x - a.x), y: (a.y + b.y) / 2, half: KLAP, smal: g.type === 'pad', stad: true, vol: false, bezet: false, wil: o?.wil ?? 0, open: o?.open ?? 0, stuk: o?.stuk ?? 0 }); }
  cache.set(w, { v: w.net.versie, B }); return B;
}
/** Ligt deze plek boven het klapdeel van een brug? Daar komt geen vast brugdek. */
export const inKlap = (B: Brug[], x: number, z: number) => { for (const q of B) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.half - .4) ** 2) return true; return false; };
/** De bruggen in de rijkswegen. De brugvakken liggen om de negen meter; het klapdeel neemt de plaats in van de twee die het midden van de rivier overspannen. */
export function rijksbruggen(C: Continent, oud: Brug[]): Brug[] {
  const K = C.kaart, B: Brug[] = []; for (const w of C.wegen) { const n = Math.ceil(w.L / 9); let at = 0; /* waar een oudere weg al ligt, ligt ook die brug al */ const dubbel = (l: number) => { while (at + 1 < w.cum.length && w.cum[at + 1] <= l + .01) at++; return w.over[at] === 1 && w.over[Math.min(at + 1, w.over.length - 1)] === 1; }; let v: { x: number; z: number; d: number; nat: boolean; l: number } | null = null; for (let i = 0; i <= n; i++) { const l = i / n * w.L, p = opLijn(w, l), d = p.z - K.rivierZ(p.x), nat = !dubbel(l) && K.hoogte(p.x, p.z) < 1.3, nu = { x: p.x, z: p.z, d, nat, l }; if (v && v.nat && nat && v.d * d <= 0 && Math.abs(d) < 40 && !(Math.abs(p.x) < HALF - 2 && Math.abs(p.z) < HALF - 2)) { const m = opLijn(w, (v.l + l) / 2), x = m.x, z = m.z, rot = Math.atan2(-(nu.z - v.z), nu.x - v.x); if (!B.some(q => dist2(q, { x, z }) < 14 && Math.abs(Math.sin(q.rot - rot)) < .4)) { const o = oud.find(q => dist2(q, { x, z }) < 6); B.push({ x, z, rot, y: 2.5, half: KLAPVER, smal: false, stad: false, vol: false, bezet: false, wil: o?.wil ?? 0, open: o?.open ?? 0, stuk: o?.stuk ?? 0 }); } } v = nu; } }
  return B;
}
/** Hoogte van het klapdeel op deze plek, of null als hier geen klapdeel ligt. */
export function opKlap(B: Brug[], x: number, z: number): Brug | null { for (const q of B) if ((q.x - x) ** 2 + (q.z - z) ** 2 < q.half * q.half) return q; return null; }


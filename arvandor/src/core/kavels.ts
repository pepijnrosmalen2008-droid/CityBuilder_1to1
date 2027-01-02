import { V2, dist2, lerp, puntTotLijnstuk } from './math';
import { Kaart } from './kaart';
import { WEGEN, Weg, Wegennet } from './wegen';
import type { Bestemming } from './gebouwen';

// ════════════════════════════════════════════════════════════════════════════════════
// KAVELS
// Langs elke weg liggen aan twee kanten kavels van ongeveer 7 x 15 m. De speler geeft ze een
// bestemming; de bewoners bouwen zelf. Verandert de weg, dan verhuizen kavels en bestemming mee.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Kavel { id: number; x: number; z: number; rot: number; b: number; d: number; weg: number; kant: 1 | -1; s: number; zone: Bestemming; gebouw: number; waarde: number; helling: number }
export const DIEP = 15;
const CEL = 40;
export interface Blok { x: number; z: number; rot: number; b: number; d: number }

/** Overlappen twee gedraaide rechthoeken (halve maten hb x hd) met minstens `marge` meter? */
export function overlap(a: Blok, b: Blok, marge = .4): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, s = Math.sqrt(a.b * a.b + a.d * a.d) + Math.sqrt(b.b * b.b + b.d * b.d); if (dx * dx + dz * dz > s * s / 4) return false; /* dit draait duizenden keren per stadje, dus zonder lijstjes en met elke sinus één keer */
  const ca = Math.cos(a.rot), sa = Math.sin(a.rot), cb = Math.cos(b.rot), sb = Math.sin(b.rot), ab = a.b / 2, ad = a.d / 2, bb = b.b / 2, bd = b.d / 2, c = Math.abs(ca * cb + sa * sb), d = Math.abs(sa * cb - ca * sb);
  return Math.abs(dx * ca - dz * sa) <= ab + c * bb + d * bd - marge && Math.abs(dx * sa + dz * ca) <= ad + d * bb + c * bd - marge && Math.abs(dx * cb - dz * sb) <= bb + c * ab + d * ad - marge && Math.abs(dx * sb + dz * cb) <= bd + d * ab + c * ad - marge;
}
/** Punt in lokale maten van een blok (x langs de gevel, z naar de straat). */
export const lokaal = (q: Blok, x: number, z: number): [number, number] => { const dx = x - q.x, dz = z - q.z, c = Math.cos(q.rot), s = Math.sin(q.rot); return [dx * c - dz * s, dx * s + dz * c]; };
export const naarWereld = (q: { x: number; z: number; rot: number }, lx: number, lz: number): V2 => { const c = Math.cos(q.rot), s = Math.sin(q.rot); return { x: q.x + lx * c + lz * s, z: q.z - lx * s + lz * c }; };

export class Kavels {
  alle = new Map<number, Kavel>();
  private volg = 1;
  versie = 0;
  private raster = new Map<number, Set<number>>();
  private oud: { x: number; z: number; zone: Bestemming }[] = [];
  /** Extra controle (gebouwen, muren): mag hier een kavel liggen? */
  mag: (b: Blok) => boolean = () => true;
  constructor(readonly kaart: Kaart, readonly net: Wegennet) {}
  private sl(x: number, z: number) { return (Math.floor(x / CEL) + 512) * 1024 + Math.floor(z / CEL) + 512; }
  bij(x: number, z: number, r: number): Kavel[] { const uit: Kavel[] = []; for (let i = Math.floor((x - r) / CEL); i <= Math.floor((x + r) / CEL); i++) for (let j = Math.floor((z - r) / CEL); j <= Math.floor((z + r) / CEL); j++) for (const id of this.raster.get((i + 512) * 1024 + j + 512) ?? []) { const k = this.alle.get(id)!; if (Math.hypot(k.x - x, k.z - z) <= r) uit.push(k); } return uit; }
  op(p: V2): Kavel | null { for (const k of this.bij(p.x, p.z, 14)) { const [x, z] = lokaal(k, p.x, p.z); if (Math.abs(x) <= k.b / 2 && Math.abs(z) <= k.d / 2) return k; } return null; }
  private voeg(k: Kavel) { this.alle.set(k.id, k); const s = this.sl(k.x, k.z); let r = this.raster.get(s); if (!r) this.raster.set(s, r = new Set()); r.add(k.id); this.versie++; }
  weg(id: number) { const k = this.alle.get(id); if (!k) return; this.alle.delete(id); this.raster.get(this.sl(k.x, k.z))?.delete(id); this.versie++; }

  /** Wegwijzigingen verwerken. `los(kavel)` wordt geroepen als een bebouwde kavel geen weg meer heeft. */
  werkBij(los: (k: Kavel) => void) {
    const ev = this.net.events; if (!ev.length) return; this.net.events = []; const nieuw: Weg[] = [], zoek: Kavel[] = [];
    for (const e of ev) {
      if (e.soort === '~') continue;
      if (e.soort === '-') { const m = { x: (e.a.x + e.b.x) / 2, z: (e.a.z + e.b.z) / 2 }; for (const k of this.bij(m.x, m.z, dist2(e.a, e.b) / 2 + 30)) if (k.weg === e.weg.id) { if (k.gebouw) zoek.push(k); else { if (k.zone !== 'vrij') this.oud.push({ x: k.x, z: k.z, zone: k.zone }); this.weg(k.id); } } }
      else if (this.net.wegen.has(e.weg.id)) { nieuw.push(e.weg); const m = { x: (e.a.x + e.b.x) / 2, z: (e.a.z + e.b.z) / 2 }, W = WEGEN[e.weg.type].b / 2; for (const k of this.bij(m.x, m.z, dist2(e.a, e.b) / 2 + 20)) if (!k.gebouw && this.raakt(k, e.a, e.b, W + .3)) { if (k.zone !== 'vrij') this.oud.push({ x: k.x, z: k.z, zone: k.zone }); this.weg(k.id); } }
    }
    for (const k of zoek) { const p = naarWereld(k, 0, k.d / 2), w = this.net.wegBij(p, 9); if (w) k.weg = w.weg.id; else los(k); }
    for (const w of nieuw) this.maak(w); this.oud.length = 0;
  }
  private raakt(q: Blok, a: V2, b: V2, r: number) { const L = dist2(a, b); if (L < .1) return false; return overlap(q, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: L, d: r * 2 }, .3); }
  /** Past een blok hier, zonder wegen te raken? */
  wegVrij(q: Blok, behalve = -1, marge = 0) { const r = Math.hypot(q.b, q.d) / 2 + 4; for (const id of this.net.bijGebied({ x: q.x, z: q.z }, { x: q.x, z: q.z }, r)) { if (id === behalve) continue; const w = this.net.wegen.get(id)!; if (this.raakt(q, this.net.knopen.get(w.a)!, this.net.knopen.get(w.b)!, WEGEN[w.type].b / 2 + marge)) return false; } return true; }
  private maak(w: Weg) {
    if (w.brug || w.type === 'pad' && w.L < 5) return; for (const q of this.langs(this.net.knopen.get(w.a)!, this.net.knopen.get(w.b)!, WEGEN[w.type].b, w.id, [], w.L)) { const o = this.oud.find(v => Math.hypot(v.x - q.x, v.z - q.z) < 6); this.voeg({ id: this.volg++, ...q, weg: w.id, zone: o?.zone ?? 'vrij', gebouw: 0, waarde: .2 }); }
  }
  /** De kavels die aan weerszijden van dit stuk weg passen. `al` zijn kavels die er straks ook liggen. */
  langs(a: V2, b: V2, breed: number, weg = -1, al: Blok[] = [], L = dist2(a, b)): (Blok & { kant: 1 | -1; s: number; helling: number })[] {
    const uit: (Blok & { kant: 1 | -1; s: number; helling: number })[] = [], n = Math.max(1, Math.round(L / 7.2)), br = L / n; if (br < 4.6) return uit; const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    for (const kant of [1, -1] as const) for (let i = 0; i < n; i++) {
      const nx = -uz * kant, nz = ux * kant, t = (i + .5) / n, af = breed / 2 + 1 + DIEP / 2, cx = lerp(a.x, b.x, t) + nx * af, cz = lerp(a.z, b.z, t) + nz * af, rot = Math.atan2(-nx, -nz);
      const q: Blok = { x: cx, z: cz, rot, b: br, d: DIEP }; if (!this.kaart.binnen(cx, cz, 24) || this.kaart.nat(cx, cz, .9) || this.kaart.nat(cx + nx * 6, cz + nz * 6, .7)) continue; const hel = this.kaart.helling(cx, cz); if (hel > .5) continue;
      if (this.bij(cx, cz, 26).some(k => overlap(q, k, k.weg === weg ? 1.6 : 1.1)) || uit.some(k => overlap(q, k, 1.6)) || al.some(k => overlap(q, k, 1.1)) || !this.wegVrij(q, weg) || !this.mag(q)) continue;
      uit.push({ ...q, kant, s: t * L, helling: hel });
    }
    return uit;
  }
  /** Kavel langs een rijksweg of een straat van een veroverde stad; die hoort bij geen van onze eigen wegen. */
  open(q: Blok & { kant: 1 | -1; s: number; helling: number }) { this.voeg({ id: this.volg++, ...q, weg: 0, zone: 'vrij', gebouw: 0, waarde: .2 }); }
  /** Haalt de open kavels weg waar de speler niets mee deed. */
  ruimOpen() { for (const k of [...this.alle.values()]) if (!k.weg && k.zone === 'vrij' && !k.gebouw) this.weg(k.id); }
  /** Buurkavel aan dezelfde weg (voor werkplaatsen die twee kavels nodig hebben). */
  buur(k: Kavel): Kavel | null { for (const o of this.bij(k.x, k.z, k.b + 2)) if (o !== k && !o.gebouw && o.zone === k.zone && Math.abs(Math.sin((o.rot - k.rot) / 2)) < .12) { const [x, z] = lokaal(k, o.x, o.z); if (Math.abs(z) < 1.5 && Math.abs(Math.abs(x) - (k.b + o.b) / 2) < 1.2) return o; } return null; }
  /** Kavels binnen een strook of penseel. */
  binnen(p: V2, r: number) { return this.bij(p.x, p.z, r + 4).filter(k => puntTotLijnstuk({ x: k.x, z: k.z }, p, p).d < r + 2); }
  /** Alle kavels langs dezelfde straat aan één kant ("vullen"). */
  straatkant(k: Kavel, max = 60): Kavel[] {
    const uit = new Set<Kavel>(), lijst = [k]; while (lijst.length && uit.size < max) { const q = lijst.pop()!; if (uit.has(q)) continue; uit.add(q); for (const o of this.bij(q.x, q.z, q.b + 5)) if (!uit.has(o) && Math.abs(Math.sin((o.rot - q.rot) / 2)) < .22) { const [, z] = lokaal(q, o.x, o.z); if (Math.abs(z) < 5) lijst.push(o); } } return [...uit];
  }
  /** Kavels bij een blok dat er neergezet wordt opruimen. */
  ruim(q: Blok) { for (const k of this.bij(q.x, q.z, Math.hypot(q.b, q.d) / 2 + 12)) if (!k.gebouw && overlap(q, k, .5)) this.weg(k.id); }
  /** Kavels langs wegen rond een plek opnieuw proberen (na sloop). */
  hersteld(x: number, z: number, r: number) { const zones = this.bij(x, z, r + 20).filter(k => !k.gebouw); void zones; for (const id of this.net.bijGebied({ x, z }, { x, z }, r)) { const w = this.net.wegen.get(id)!; this.maak(w); } }
  naarJson() { return { v: this.volg, k: [...this.alle.values()].filter(k => k.weg || k.gebouw || k.zone !== 'vrij').map(k => [k.id, +k.x.toFixed(2), +k.z.toFixed(2), +k.rot.toFixed(4), +k.b.toFixed(2), k.weg, k.kant, +k.s.toFixed(1), k.zone, k.gebouw]) }; }
  vanJson(j: ReturnType<Kavels['naarJson']>) { this.alle.clear(); this.raster.clear(); this.volg = j.v; for (const [id, x, z, rot, b, weg, kant, s, zone, gebouw] of j.k as [number, number, number, number, number, number, 1 | -1, number, Bestemming, number][]) this.voeg({ id, x, z, rot, b, d: DIEP, weg, kant, s, zone, gebouw, waarde: .2, helling: this.kaart.helling(x, z) }); }
}

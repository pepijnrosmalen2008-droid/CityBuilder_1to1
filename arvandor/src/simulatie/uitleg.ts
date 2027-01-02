import type { GebouwType } from '../core/gebouwen';
import { Blok, DIEP, naarWereld } from '../core/kavels';
import { V2, clamp, dist2 } from '../core/math';
import { hash01 } from '../core/rng';
import { Knoop, WEGEN, Wegennet } from '../core/wegen';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// UITLEG: hoe een stad verder groeit als het plan van de landmeter op is
// Uitleg is het oude woord voor een stadsuitbreiding. Deze landmeter loopt het stadje na zoals het er nu bij ligt
// en zoekt waar nog een straat past waar mensen aan kunnen wonen: eerst binnen de muur, daarna voor de poort.
// Hij zoekt ook waar hout, steen en ijzer te halen valt en legt daar een karrenspoor heen.
// Alles staat in een raster van drie meter: weg, bezet, of een vrije kavel. Zelfde stadje, zelfde uitkomst.
// ════════════════════════════════════════════════════════════════════════════════════

const CEL = 3, WEG = 1, BEZET = 2, KAVEL = 4, STAP = 12;
export interface Straat { p: V2[]; kavels: number; score: number }

export class Landmeter {
  private c: Uint8Array; private g: Uint8Array; private n: number; private x0: number; private z0: number;
  /** mag: hier mag gebouwd worden. dicht: grond die vrij moet blijven. */
  constructor(private w: Wereld, mid: V2, r: number, private mag: (p: V2) => boolean, dicht: Iterable<Blok>, /** Bewaart wat er van de grond bekend is, want die verandert niet. */ grond?: { g?: Uint8Array }) {
    const n = this.n = Math.ceil(r * 2 / CEL); this.x0 = mid.x - r; this.z0 = mid.z - r; this.c = new Uint8Array(n * n); this.g = grond?.g ?? new Uint8Array(n * n); if (grond) grond.g = this.g; for (const d of dicht) this.vul(d, BEZET, .4); for (const k of w.kavels.alle.values()) if (!k.gebouw) this.vul(k, KAVEL, -1); for (const g of w.gebouwen.values()) { this.vul(w.blok(g), BEZET, 1); for (const a of g.akkers ?? []) this.vul(a, BEZET, .5); }
    for (const q of w.net.wegen.values()) { const a = w.net.knopen.get(q.a)!, b = w.net.knopen.get(q.b)!; this.vul({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: q.L + 1, d: WEGEN[q.type].b }, WEG, .8); }
  }
  private vul(q: Blok, v: number, om: number) { const c = Math.cos(q.rot), s = Math.sin(q.rot), hb = q.b / 2 + om, hd = q.d / 2 + om, rx = Math.abs(c) * hb + Math.abs(s) * hd, rz = Math.abs(s) * hb + Math.abs(c) * hd, n = this.n, i0 = Math.max(0, Math.floor((q.x - rx - this.x0) / CEL)), i1 = Math.min(n - 1, Math.floor((q.x + rx - this.x0) / CEL)), j0 = Math.max(0, Math.floor((q.z - rz - this.z0) / CEL)), j1 = Math.min(n - 1, Math.floor((q.z + rz - this.z0) / CEL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = this.x0 + (i + .5) * CEL - q.x, dz = this.z0 + (j + .5) * CEL - q.z; if (Math.abs(dx * c - dz * s) <= hb && Math.abs(dx * s + dz * c) <= hd) this.c[j * n + i] |= v; } }
  /** Wat er op deze plek ligt; -1 als er niet gebouwd mag of kan worden. */
  private op(x: number, z: number): number { const i = Math.floor((x - this.x0) / CEL), j = Math.floor((z - this.z0) / CEL), n = this.n; if (i < 0 || j < 0 || i >= n || j >= n) return -1; const k = j * n + i; if (!this.g[k]) { const p = { x: this.x0 + (i + .5) * CEL, z: this.z0 + (j + .5) * CEL }, K = this.w.kaart; this.g[k] = !this.mag(p) || K.hoogte(p.x, p.z) < 1.4 ? 1 : K.helling(p.x, p.z) > .3 ? 2 : 3; } return this.g[k] === 3 ? this.c[k] : -1; }
  /** Past er langs dit stuk straat een huis met een erf? */
  private erf(x: number, z: number, nx: number, nz: number) { for (const af of [4.5, 10, 2.3 + DIEP]) for (const l of [-2.6, 2.6]) { const v = this.op(x + nx * af - nz * l, z + nz * af + nx * l); if (v) return false; } return true; }

  /** Nieuwe straten, de beste eerst. van: waar hij mag beginnen. wens: hoe graag men op deze plek woont. */
  straten(o: { zaad: number; van: (k: Knoop) => boolean; lang: number; kavels: number; wens?: (p: V2) => number }): Straat[] {
    const net = this.w.net, uit: Straat[] = []; for (const k of net.knopen.values()) {
      if (k.wegen.length > 3 || !o.van(k)) continue; const A = k.wegen.map(i => { const w = net.wegen.get(i)!, q = net.knopen.get(w.a === k.id ? w.b : w.a)!; return Math.atan2(q.x - k.x, q.z - k.z); }), R: number[] = [], j = (hash01(k.id, o.zaad, 61) - .5) * .36; for (const a of A) { R.push(a + Math.PI / 2 + j, a - Math.PI / 2 + j); if (A.length === 1) R.push(a + Math.PI, a + Math.PI + .7, a + Math.PI - .7); }
      const gehad: number[] = []; for (const h0 of R) { if ([...A, ...gehad].some((a, i) => Math.abs(Math.atan2(Math.sin(h0 - a), Math.cos(h0 - a))) < (i < A.length ? 1 : .3))) continue; gehad.push(h0); for (const krom of [0, .05 + .06 * hash01(k.id, o.zaad, 62), -.05 - .06 * hash01(k.id, o.zaad, 63)]) { const s = this.loop(k, h0, krom, o); if (s) uit.push(s); } }
    } return uit.sort((a, b) => b.score - a.score || a.p[0].x - b.p[0].x);
  }
  /** Loopt vanaf een kruispunt het open veld in en telt de huizen die eraan passen. */
  private loop(k: Knoop, h0: number, krom: number, o: { zaad: number; lang: number; kavels: number; wens?: (p: V2) => number }): Straat | null {
    const P: V2[] = [{ x: k.x, z: k.z }]; let x = k.x, z = k.z, h = h0, n = 0, straf = 0, w = 0, best: Straat | null = null; for (let d = 0; d < o.lang; d += STAP) {
      const sx = Math.sin(h), cz = Math.cos(h); let raak = false; for (let t = 3; t <= STAP; t += 3) { const px = x + sx * t, pz = z + cz * t; if (d + t < 8) continue; const m = this.op(px, pz); if (m < 0 || m & BEZET || this.op(px + cz * 2.4, pz - sx * 2.4) & BEZET || this.op(px - cz * 2.4, pz + sx * 2.4) & BEZET) return best; if (m & WEG) { if (d + t < 24) return best; const q = this.w.net.klik({ x: px, z: pz }, 6); if (q.op === 'vrij') return best; P.push(q.p); raak = true; break; } if (m & KAVEL) straf += .28; if (t === 6 || t === 12) for (const kant of [1, -1]) if (d + t > 10 && this.erf(px, pz, cz * kant, -sx * kant)) n++; }
      if (!raak) { x += sx * STAP; z += cz * STAP; P.push({ x, z }); } const e = P[P.length - 1]; w = o.wens?.(e) ?? 0; const score = n - straf - d * .018 + (raak ? 2.4 : 0) + w + hash01(k.id, Math.round(h0 * 9), o.zaad) * 1.2; if (n >= o.kavels && P.length > 2 && (!best || score > best.score)) best = { p: P.map(q => ({ ...q })), kavels: n, score }; if (raak) break; h += krom;
    } return best;
  }

  /** Een plek waar dit bedrijf iets te halen heeft, met het karrenspoor erheen. De rijkste plek dicht bij de stad wint. */
  *vindplaatsen(t: GebouwType, o: { zaad: number; mid: V2; van: number; tot: number; begin: (k: Knoop) => boolean }): Generator<{ x: number; z: number; rot: number; spoor: V2[] | null }> {
    const w = this.w, net = w.net, B = [...net.knopen.values()].filter(o.begin), m = w.maten(t), K: { x: number; z: number; s: number; k: Knoop }[] = []; if (!B.length) return;
    for (let i = 0; i < 150; i++) { const a = hash01(o.zaad, i, 71) * 6.2832, r = o.van + (o.tot - o.van) * hash01(o.zaad, i, 72), x = o.mid.x + Math.sin(a) * r, z = o.mid.z + Math.cos(a) * r; if (this.op(x, z)) continue; const k = B.reduce((p, q) => dist2(q, { x, z }) < dist2(p, { x, z }) ? q : p), d = dist2(k, { x, z }); if (d > 230) continue; const s = w.plekWaarde(t, x, z); if (s < .16) continue; K.push({ x, z, k, s: s * 1.5 - r / 620 - d / 420 - Math.max(0, 40 - d) * .01 }); }
    K.sort((a, b) => b.s - a.s); let n = 0; for (const q of K) { const rot = Math.atan2(q.k.x - q.x, q.k.z - q.z), b: Blok = { x: q.x, z: q.z, rot, b: m.b, d: m.d }; if (!this.vrij(b) || w.keur(t, q.x, q.z, rot)) continue; const deur = naarWereld(b, 0, m.d / 2 + 2.5), voor = naarWereld(b, 0, m.d / 2 + 13); if (dist2(q.k, deur) < 14) { yield { x: q.x, z: q.z, rot, spoor: null }; continue; } const s = this.spoor(q.k, voor, deur); if (s) yield { x: q.x, z: q.z, rot, spoor: s }; if (++n > 26) return; }
  }
  private vrij(q: Blok) { for (const u of [-.5, -.25, 0, .25, .5]) for (const v of [-.5, -.17, .17, .5]) { const p = naarWereld(q, u * (q.b + 3), v * (q.d + 3)), o = this.op(p.x, p.z); if (o < 0 || o & (WEG | BEZET)) return false; } return true; }
  /** Het flauwste karrenspoor van een kruispunt naar een plek, om huizen, akkers en water heen. */
  private spoor(k: Knoop, voor: V2, deur: V2): V2[] | null { const L = dist2(k, voor), nx = -(voor.z - k.z) / (L || 1), nz = (voor.x - k.x) / (L || 1), kant = hash01(k.id, 73) < .5 ? 1 : -1; for (const f of [.09, -.05, .2, -.18, .34, -.32, .5, -.5]) { const b = f * L * kant, p = [...Wegennet.lijn(k, { x: (k.x + voor.x) / 2 + nx * b, z: (k.z + voor.z) / 2 + nz * b }, voor), deur]; if (this.begaan(p)) return p; } return null; }
  private begaan(p: V2[]) { let d = 0; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], L = dist2(a, b), n = Math.max(1, Math.ceil(L / 3)), ux = (b.x - a.x) / (L || 1), uz = (b.z - a.z) / (L || 1); for (let j = 1; j <= n; j++) { const t = j / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, v = this.op(x, z); if (d + L * t < 7) continue; if (v < 0 || v & BEZET || (v & WEG && d + L * t > 12) || this.op(x - uz * 2, z + ux * 2) & BEZET || this.op(x + uz * 2, z - ux * 2) & BEZET) return false; } d += L; } return true; }
}
/** Wat een streek als hoeveelste bedrijf buiten de muur begint. Wat de grond het meest geeft komt eerst, en hout heeft iedereen nodig. */
export function ontginning(goed: GebouwType, n: number): GebouwType { const R: GebouwType[] = goed === 'houthakker' ? ['houthakker', 'houthakker', 'steengroeve', 'houthakker'] : [goed, 'houthakker', goed, goed === 'steengroeve' ? 'ijzermijn' : 'steengroeve']; return R[clamp(n, 0, 99) % R.length]; }

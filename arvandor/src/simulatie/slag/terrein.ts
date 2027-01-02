import { naarWereld } from '../../core/kavels';
import { V2, clamp } from '../../core/math';
import { muurModules } from '../muurwerk';
import type { Wereld } from '../wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// SLAGVELD: een raster over het land met drie lagen (land voor kant 0, land voor kant 1, water).
// Afstandsvelden wijzen de weg naar elk doel; muren, torens en poorten zijn te breken.
// ════════════════════════════════════════════════════════════════════════════════════

export type Kant = 0 | 1;
export const WATERLAAG = 2;
export interface Muurdeel { id: number; sleutel: string; soort: 'muur' | 'toren' | 'poort'; x: number; z: number; y: number; rot: number; b: number; hp: number; max: number; kant: Kant; herlaad: number; stuk: boolean; /** Boomstammen: ook een bijl komt erdoor. */ hout: boolean; /** Hoe hoog je erop staat. */ hoog: number; /** Rasterpunt vlak buiten en binnen dit deel. */ buiten: V2; binnen: V2 }
interface Stroom { d: Int32Array; v: number; t: number }
/** Hoeveel een heel stuk muur, een toren en een poort kunnen hebben. */
export const MUURHP = { muur: 1600, toren: 2400, poort: 2300 }; /** Van een palissade: zoveel minder. */ export const HOUTHP = .3;
export const muurHp = (soort: keyof typeof MUURHP, hout?: boolean) => MUURHP[soort] * (hout ? HOUTHP : 1);
const LOOPT_DOOR = new Set(['plantsoen', 'markt', 'wegkruis', 'fontein', 'put', 'boerderij', 'schaapskooi']);

export class Terrein {
  readonly n: number; readonly x0: number; readonly z0: number; /** 0 = dicht; anders kosten per vak. */ readonly laag: [Uint8Array, Uint8Array, Uint8Array]; readonly hoog: Float32Array; readonly bos: Uint8Array; muren: Muurdeel[] = []; versie = 0; private muurVak: Int32Array; private stromen = new Map<number, Stroom>(); private tel = 0; private emmers: number[][] = [];
  /** @param C vakmaat in meters. */
  constructor(readonly w: Wereld, readonly mid: V2, readonly R: number, readonly C: number, verdediger: Kant, readonly zee: boolean, muurDicht = false) {
    const n = this.n = Math.ceil(2 * R / C), K = w.kaart, N = n * n; this.x0 = mid.x - R; this.z0 = mid.z - R; this.hoog = new Float32Array(N); this.bos = new Uint8Array(N); this.laag = [new Uint8Array(N), new Uint8Array(N), new Uint8Array(N)]; this.muurVak = new Int32Array(N).fill(-1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.hoog[j * n + i] = K.hoogte(this.x0 + (i + .5) * C, this.z0 + (j + .5) * C);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, h = this.hoog[k], x = this.x0 + (i + .5) * C, z = this.z0 + (j + .5) * C; const hl = Math.hypot(K.hoogte(x + 3, z) - K.hoogte(x - 3, z), K.hoogte(x, z + 3) - K.hoogte(x, z - 3)) / 6, b = this.bos[k] = Math.round(K.bosBij(x, z) * 255); if (h > .35 && hl < 1.05) this.laag[0][k] = this.laag[1][k] = Math.round(10 + clamp(hl - .12, 0, 1) * 16 + (b > 110 ? 5 : 0)); }
    if (zee) { const q = Math.max(1, Math.round(9 / C)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let diep = true, rand = 0; for (let b = -q - 1; b <= q + 1 && diep; b++) for (let a = -q - 1; a <= q + 1; a++) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= n || v >= n) continue; const h = this.hoog[v * n + u]; if (Math.abs(a) <= q && Math.abs(b) <= q) { if (h > -1.4) { diep = false; break; } } else if (h > -1.4) rand = 1; } if (diep) this.laag[2][j * n + i] = 10 + rand * 6; } }
    // Bruggen zijn begaanbaar, gebouwen niet.
    for (const g of w.net.wegen.values()) if (g.brug) { const a = w.net.knopen.get(g.a)!, b = w.net.knopen.get(g.b)!, m = Math.ceil(g.L / (C * .4)); for (let i = 0; i <= m; i++) for (const zij of [-1.6, 0, 1.6]) { const t = i / m, k = this.vak(a.x + (b.x - a.x) * t - (b.z - a.z) / g.L * zij, a.z + (b.z - a.z) * t + (b.x - a.x) / g.L * zij); if (k >= 0 && this.hoog[k] < 1.6) { this.hoog[k] = 4.2; this.laag[0][k] = this.laag[1][k] = 10; this.laag[2][k] = 0; } } }
    for (const g of w.gebouwen.values()) { if (Math.abs(g.x - mid.x) > R + 60 || Math.abs(g.z - mid.z) > R + 60 || LOOPT_DOOR.has(g.type)) continue; const m = w.blok(g), s = C * .5, bx = m.b / 2 - .6, bz = m.d / 2 - .6; for (let u = -bx; u <= bx + .01; u += Math.min(s, bx * 2 || s)) for (let v = -bz; v <= bz + .01; v += Math.min(s, bz * 2 || s)) { const p = naarWereld(g, u, v), k = this.vak(p.x, p.z); if (k >= 0) this.laag[0][k] = this.laag[1][k] = 0; } }
    for (const m of w.muren) /* wordt er steen om een palissade gemetseld, dan telt het hout tot de steen klaar is */ if (m.klaar === undefined || !w.muren.some(q => q.hout && q.punten === m.punten && q.klaar === undefined)) for (const q of muurModules(w, m)) { if (Math.abs(q.x - mid.x) > R + 7 || Math.abs(q.z - mid.z) > R + 7) continue; const soort = q.soort, vol = muurHp(soort, q.hout), nx = Math.sin(q.rot), nz = Math.cos(q.rot); let bi = { x: q.x - nx * 9, z: q.z - nz * 9 }, bu = { x: q.x + nx * 9, z: q.z + nz * 9 }; if (m.dicht && w.binnenMuur(bu) && !w.binnenMuur(bi)) [bi, bu] = [bu, bi]; this.muren.push({ id: this.muren.length, sleutel: q.sleutel, soort, x: q.x, z: q.z, y: Math.max(1, K.hoogte(q.x, q.z)), rot: q.rot, b: q.b, hp: vol * (w.breuk.get(q.sleutel) ?? 1), max: vol, kant: verdediger, herlaad: 0, hout: q.hout, hoog: q.hout ? 2.6 : 7, stuk: (w.breuk.get(q.sleutel) ?? 1) <= 0, buiten: bu, binnen: bi }); }
    // Muren: elk vak hoort bij het dichtstbijzijnde deel; een poort laat de verdediger door.
    const dA = new Float32Array(N).fill(1e9); for (const m of this.muren) { const c = Math.cos(m.rot), s = -Math.sin(m.rot), h = m.b / 2; for (let t = -h; t <= h + .01; t += C * .35) for (const dik of m.soort === 'toren' ? [-3, 0, 3] : [-.9, .9]) { const x = m.x + c * t + s * -dik * 0 + Math.sin(m.rot) * dik, z = m.z + s * t + Math.cos(m.rot) * dik, k = this.vak(x, z); if (k < 0) continue; const d = Math.hypot(x - m.x, z - m.z) - (m.soort === 'poort' ? 3 : 0); if (d < dA[k]) { dA[k] = d; this.muurVak[k] = m.id; } } }
    this.muurKost = new Uint8Array(N); for (let k = 0; k < N; k++) if (this.muurVak[k] >= 0) { this.muurKost[k] = Math.max(12, this.laag[0][k]); this.zetMuur(k); }
    if (muurDicht && this.muren.length) { for (let k = 0; k < N; k++) if (this.muurVak[k] >= 0) { this.muurVak[k] = -1; this.laag[0][k] = this.laag[1][k] = 0; } this.muren = []; }
  }
  private muurKost!: Uint8Array;
  private zetMuur(k: number) { const m = this.muren[this.muurVak[k]], vrij = m.stuk; for (const s of [0, 1] as const) this.laag[s][k] = vrij || (m.soort === 'poort' && s === m.kant && this.poortOpen) ? this.muurKost[k] + (vrij ? 10 : 0) : 0; }
  poortOpen = true;
  zetPoorten(open: boolean) { this.poortOpen = open; for (let k = 0; k < this.muurVak.length; k++) if (this.muurVak[k] >= 0 && this.muren[this.muurVak[k]].soort === 'poort') this.zetMuur(k); this.versie++; }
  /** Schade aan een muurdeel; geeft true als het instort. */
  raakMuur(m: Muurdeel, schade: number): boolean { if (m.stuk) return false; m.hp -= schade; if (m.hp > 0) return false; m.hp = 0; m.stuk = true; for (let k = 0; k < this.muurVak.length; k++) if (this.muurVak[k] === m.id) this.zetMuur(k); this.versie++; return true; }

  vak(x: number, z: number) { const i = Math.floor((x - this.x0) / this.C), j = Math.floor((z - this.z0) / this.C); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  mx(k: number) { return this.x0 + (k % this.n + .5) * this.C; }
  mz(k: number) { return this.z0 + (Math.floor(k / this.n) + .5) * this.C; }
  vrij(l: number, x: number, z: number) { const k = this.vak(x, z); return k >= 0 && this.laag[l][k] > 0; }
  muurOp(x: number, z: number): Muurdeel | null { const k = this.vak(x, z); if (k < 0 || this.muurVak[k] < 0) return null; const m = this.muren[this.muurVak[k]]; return m.stuk ? null : m; }
  /** Grondhoogte voor wie loopt: brugdek of terrein. */
  y(x: number, z: number) { const h = this.w.kaart.hoogte(x, z); if (h > 1.6) return h; const k = this.vak(x, z); return k >= 0 && this.hoog[k] === Math.fround(4.2) && this.laag[2][k] === 0 && h < 1.6 && this.laag[0][k] === 10 ? 4.2 : h; }
  bosBij(x: number, z: number) { const k = this.vak(x, z); return k < 0 ? 0 : this.bos[k] / 255; }
  /** Rechte lijn over begaanbare vakken? */
  zicht(l: number, x0: number, z0: number, x1: number, z1: number): boolean { const L = this.laag[l], d = Math.hypot(x1 - x0, z1 - z0), m = Math.ceil(d / (this.C * .45)); for (let i = 0; i <= m; i++) { const t = m ? i / m : 0, k = this.vak(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (k < 0 || !L[k]) return false; } return true; }
  /** Staat er een overeind staande muur tussen deze punten? */
  muurTussen(x0: number, z0: number, x1: number, z1: number): Muurdeel | null { if (!this.muren.length) return null; const d = Math.hypot(x1 - x0, z1 - z0), m = Math.ceil(d / (this.C * .5)); for (let i = 1; i < m; i++) { const t = i / m, q = this.muurOp(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (q) return q; } return null; }
  /** Dichtstbijzijnde begaanbare plek. */
  dichtbij(l: number, x: number, z: number, max = 60): V2 | null { const L = this.laag[l], C = this.C, n = this.n, i0 = clamp(Math.floor((x - this.x0) / C), 0, n - 1), j0 = clamp(Math.floor((z - this.z0) / C), 0, n - 1); if (L[j0 * n + i0]) return this.vak(x, z) === j0 * n + i0 ? { x, z } : { x: this.mx(j0 * n + i0), z: this.mz(j0 * n + i0) }; for (let r = 1; r <= max; r++) { let b = -1, bd = 1e9; for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) { if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= n || j >= n) continue; const k = j * n + i; if (!L[k]) continue; const d = (this.mx(k) - x) ** 2 + (this.mz(k) - z) ** 2; if (d < bd) { bd = d; b = k; } } if (b >= 0) return { x: this.mx(b), z: this.mz(b) }; } return null; }

  // ─── Afstandsvelden ───
  /** Kosten vanaf elk vak naar het doel (Dijkstra met emmers). -1 = onbereikbaar. */
  stroom(l: number, x: number, z: number): Stroom | null {
    const p = this.dichtbij(l, x, z); if (!p) return null; const doel = this.vak(p.x, p.z), s = l * 1e6 + doel; const o = this.stromen.get(s); if (o && o.v === this.versie) { o.t = ++this.tel; return o; }
    const n = this.n, L = this.laag[l], d = new Int32Array(n * n).fill(-1), E = this.emmers; for (const e of E) e.length = 0; const zet = (k: number, c: number) => { d[k] = c; (E[c >> 3] ??= []).push(k); }; zet(doel, 0);
    for (let b = 0; b < E.length; b++) { const e = E[b]; if (!e) { E[b] = []; continue; } for (let q = 0; q < e.length; q++) { const k = e[q], c = d[k]; if (c >> 3 !== b) continue; const i = k % n, j = (k - i) / n, li = i > 0, re = i < n - 1, bo = j > 0, on = j < n - 1; const doe = (m: number, f: number) => { const w = L[m]; if (!w) return; const v = c + w * f; if (d[m] < 0 || v < d[m]) zet(m, v); }; if (li) doe(k - 1, 1); if (re) doe(k + 1, 1); if (bo) doe(k - n, 1); if (on) doe(k + n, 1); if (li && bo && L[k - 1] && L[k - n]) doe(k - n - 1, 1.41); if (re && bo && L[k + 1] && L[k - n]) doe(k - n + 1, 1.41); if (li && on && L[k - 1] && L[k + n]) doe(k + n - 1, 1.41); if (re && on && L[k + 1] && L[k + n]) doe(k + n + 1, 1.41); } }
    const u: Stroom = { d, v: this.versie, t: ++this.tel }; if (this.stromen.size > 56) { let oud = -1, ot = 1e15; for (const [k, q] of this.stromen) if (q.v !== this.versie || q.t < ot) { ot = q.v !== this.versie ? -1 : q.t; oud = k; } this.stromen.delete(oud); } this.stromen.set(s, u); return u;
  }
  /** Volgend richtpunt vanaf (x, z) op weg naar het doel; null als er geen weg is. */
  wijs(l: number, x: number, z: number, dx: number, dz: number): V2 | null {
    if (Math.hypot(dx - x, dz - z) < 90 && this.zicht(l, x, z, dx, dz)) return { x: dx, z: dz }; const S = this.stroom(l, dx, dz); if (!S) return null; const n = this.n, L = this.laag[l]; let k = this.vak(x, z); if (k < 0 || !L[k] || S.d[k] < 0) { const p = this.dichtbij(l, x, z, 12); if (!p) return null; k = this.vak(p.x, p.z); if (S.d[k] < 0) return null; if (Math.hypot(p.x - x, p.z - z) > this.C) return p; }
    let ver = k; for (let s = 0; s < 14; s++) { const i = k % n, j = (k - i) / n; let b = k, bd = S.d[k]; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const u = i + p, v = j + q; if (u < 0 || v < 0 || u >= n || v >= n) continue; const m = v * n + u; if (!L[m] || S.d[m] < 0 || (p && q && (!L[j * n + u] || !L[v * n + i]))) continue; if (S.d[m] < bd) { bd = S.d[m]; b = m; } } if (b === k) break; k = b; if (s < 2 || this.zicht(l, x, z, this.mx(k), this.mz(k))) ver = k; else break; } return { x: this.mx(ver), z: this.mz(ver) };
  }
  /** Reisafstand in meters, of Infinity. */
  afstand(l: number, a: V2, b: V2) { const S = this.stroom(l, b.x, b.z), p = this.dichtbij(l, a.x, a.z, 10); if (!S || !p) return Infinity; const c = S.d[this.vak(p.x, p.z)]; return c < 0 ? Infinity : c / 10 * this.C; }
}

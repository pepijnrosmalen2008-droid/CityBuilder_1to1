import { fbm, perlin } from './noise';
import { clamp, lerp, smoothstep, V2 } from './math';
import { hash01 } from './rng';
import type { Continent } from './continent';
import type { Lappen } from './lappen';

// ════════════════════════════════════════════════════════════════════════════════════
// KAART: hoogteveld, rivier, bos en rots
// Speelveld van 3072 x 3072 m met een raster van 3 m. Water staat op hoogte 0. Dezelfde
// landschapsfunctie loopt buiten het speelveld door (heuvels en bergen aan de horizon).
// ════════════════════════════════════════════════════════════════════════════════════

export const MAAT = 3072, STAP = 3, N = MAAT / STAP + 1, HALF = MAAT / 2;
/** Raster voor bos, rots en grondsoort. */
export const BSTAP = 12, BN = MAAT / BSTAP;
export const WATER = 0;

export interface Heuvel { x: number; z: number; h: number; r: number; plat: number }
export interface Rand { x0: number; z0: number; x1: number; z1: number }

/** Landschap van een slagveld buiten de eigen stad. De aanvaller komt altijd uit het zuiden (+z). */
export type VeldSoort = 'vlakte' | 'woud' | 'gebergte' | 'kust' | 'zee' | 'beleg' | 'kustbeleg';

/** Laat het land naar zee aflopen: strand of rotskust, en daarna de zeebodem. sd: afstand tot de kust, zee negatief. */
export function kustVorm(h: number, sd: number, x: number, z: number, s: number): number { if (sd >= 330) return h; if (sd <= 0) return Math.max(-15, -.2 + sd * .085); const kaap = smoothstep(.1, .34, perlin(x / 520, z / 520, 0, s + 91)); return Math.min(h, .02 + sd * lerp(.042, .3, kaap) + smoothstep(26, 330, sd) * 110); }

export class Kaart {
  /** Het hele rijk rond het speelveld; null op een los slagveld. */ wijd: Continent | null = null;
  /** Fijne grond buiten het speelveld, waar gebouwd is. */ lappen: Lappen | null = null;
  /** Mag hier buiten het speelveld gebouwd worden? Geeft de reden als het niet mag. Zonder deze regel stopt het land bij het speelveld. */ grens: ((x: number, z: number) => string | null) | null = null;
  /** Staat hier al iets? Dan blijft de grond liggen als er vlakbij een talud komt. */ bezet: ((x: number, z: number) => boolean) | null = null;
  readonly h = new Float32Array(N * N);
  /** Dichtheid van het bos (0-255) per vak van 12 m, na kap en aanplant. */
  readonly bos = new Uint8Array(BN * BN);
  /** Steenrijkdom en erts (0-255) per vak. */
  readonly steen = new Uint8Array(BN * BN);
  readonly erts = new Uint8Array(BN * BN);
  readonly vrucht = new Uint8Array(BN * BN);
  readonly burcht: Heuvel;
  /** Gewijzigde gebieden sinds de laatste keer ophalen. */
  private vuil: Rand[] = [];
  bosVersie = 0;
  /** Het onbewerkte land, om bij opslaan alleen de verschillen te bewaren. */
  readonly begin: Float32Array;

  /** @param land 1: rijken van voor de open wereld, met land tot aan de rand van het speelveld. 2: de zee ligt ten westen van de stad. */
  constructor(readonly seed: number, readonly veld: VeldSoort | null = null, readonly land: 1 | 2 = 2) {
    // De burchtheuvel ligt in de bocht van de rivier, op de noordoever.
    const bx = 150 + (hash01(seed, 1) - .5) * 160; const zr = this.rivierZ(bx);
    this.burcht = !veld ? { x: bx, z: zr - 330, h: 45 + hash01(seed, 2) * 8, r: 300, plat: 66 } : veld === 'beleg' ? { x: 0, z: -205, h: 27 + hash01(seed, 2) * 5, r: 250, plat: 74 } : { x: 0, z: -205, h: 0, r: 1, plat: 0 };
    // De brede ruis (duur) op een raster van 16 m, daarna vloeiend uitgelezen; rivier en burcht precies.
    const G = 16, W = MAAT / G + 4, gl = new Float32Array(W * W), rg = new Float32Array(W * W); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = (i - 1) * G - HALF, z = (j - 1) * G - HALF, k = j * W + i; gl[k] = this.breed(x, z); rg[k] = this.ruig(x, z); }
    const cub = (t: number) => { const a = t * t, b = a * t; return [-.5 * t + a - .5 * b, 1 - 2.5 * a + 1.5 * b, .5 * t + 2 * a - 1.5 * b, -.5 * a + .5 * b]; }, rijG = new Float32Array(W), rijR = new Float32Array(W);
    for (let j = 0; j < N; j++) { const fz = j * STAP / G + 1, jz = Math.min(W - 3, Math.floor(fz)), wz = cub(fz - jz); for (let i = 0; i < W; i++) { let a = 0, b = 0; for (let q = 0; q < 4; q++) { a += gl[(jz - 1 + q) * W + i] * wz[q]; b += rg[(jz - 1 + q) * W + i] * wz[q]; } rijG[i] = a; rijR[i] = b; }
      for (let i = 0; i < N; i++) { const fx = i * STAP / G + 1, ix = Math.min(W - 3, Math.floor(fx)), wx = cub(fx - ix); let a = 0, b = 0; for (let q = 0; q < 4; q++) { a += rijG[ix - 1 + q] * wx[q]; b += rijR[ix - 1 + q] * wx[q]; } this.h[j * N + i] = this.vorm(i * STAP - HALF, j * STAP - HALF, a, b); } }
    if (!veld) this.randVlak(); this.begin = this.h.slice();
    for (let j = 0; j < BN; j++) for (let i = 0; i < BN; i++) {
      const x = (i + .5) * BSTAP - HALF, z = (j + .5) * BSTAP - HALF, y = this.hoogte(x, z), k = j * BN + i, hel = this.helling(x, z);
      this.bos[k] = Math.round(255 * this.bosKans(x, z, y));
      this.steen[k] = this.bodem(0, x, z, y, 0); this.erts[k] = this.bodem(1, x, z, y, 0); this.vrucht[k] = this.bodem(2, x, z, y, hel);
    }
  }

  /** De buitenste 24 m loopt recht tussen de punten van 12 m, want zo grof is het land erbuiten: geen kiertje of drempel op de grens. */
  private randVlak() { const h = this.h, o = h.slice(), F = 4, B = 8, lees = (i: number, j: number) => { const I = Math.min(Math.floor(i / F), (N - 1) / F - 1), J = Math.min(Math.floor(j / F), (N - 1) / F - 1), u = i / F - I, v = j / F - J, k = J * F * N + I * F; return (o[k] * (1 - u) + o[k + F] * u) * (1 - v) + (o[k + F * N] * (1 - u) + o[k + F * N + F] * u) * v; }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.min(i, j, N - 1 - i, N - 1 - j); if (r >= B) { if (i < N - B) i = N - B - 1; continue; } h[j * N + i] = lerp(lees(i, j), o[j * N + i], smoothstep(0, B, r)); } }
  /** Steen, erts of vruchtbaarheid (0-255) op een plek met deze hoogte en helling; geldt in het hele rijk. */
  private bodem(soort: 0 | 1 | 2, x: number, z: number, y: number, hel: number): number { const s = this.seed; return Math.round(255 * (soort === 0 ? smoothstep(.52, .72, fbm(x / 640 + 7, z / 640, 1, 3, s + 61, .5, false)) * smoothstep(14, 34, y) : soort === 1 ? smoothstep(.62, .76, fbm(x / 520 - 3, z / 520, 1, 3, s + 87, .5, false)) * smoothstep(22, 46, y) : clamp(1.25 - hel * 3.2 - Math.max(0, y - 14) / 60, 0, 1) * (y > .8 ? 1 : 0) * (.7 + .3 * fbm(x / 300, z / 300, 1, 2, s + 9, .5, false)))); }

  // ─── Landschapsfunctie ───
  /** Midden van de rivier: z als functie van x. */
  rivierZ(x: number) { const s = this.seed; if (this.veld) return this.veld === 'zee' || this.veld === 'kust' ? -9000 : -760 + 120 * Math.sin(x / 430 + hash01(s, 3) * 6) + 46 * Math.sin(x / 171 + hash01(s, 4) * 6); return 250 + 150 * Math.sin(x / 430 + hash01(s, 3) * 1.2) + 62 * Math.sin(x / 171 + hash01(s, 4) * 6) + 340 * smoothstep(900, 2600, x) - 260 * smoothstep(-900, -2800, x); }
  /** Afstand tot de rivieras (loodrecht benaderd). */
  rivierD(x: number, z: number) { const d = (this.rivierZ(x + 8) - this.rivierZ(x - 8)) / 16; return Math.abs(z - this.rivierZ(x)) / Math.sqrt(1 + d * d); }
  rivierBreedte(x: number) { return 40 + 11 * Math.sin(x / 260 + this.seed) + 14 * smoothstep(200, 1500, x) + (this.land === 2 && !this.veld ? 58 * smoothstep(-430, -800, x) : 0); }
  /** De kust ten westen van de stad: een baai rond de riviermonding, met kapen in het noorden en zuiden. */
  kustX(z: number) { if (this.land === 1) return -2150; const s = this.seed, d = z - this.rivierZ(-820); return -800 - 210 * smoothstep(260, 900, Math.abs(d)) + 62 * Math.sin(z / 340 + hash01(s, 11) * 6) + 26 * Math.sin(z / 121 + hash01(s, 12) * 6); }
  /** Afstand tot de kust in het speelveld (zee negatief). */
  kustD(x: number, z: number) { return this.land === 1 ? 1200 : clamp((x - this.kustX(z)) * .92, -1200, 1200); }
  /** Inhammen en landtongen, overal hetzelfde patroon zodat de kust doorloopt. */
  kustRuis(x: number, z: number) { return perlin(x / 190, z / 190, 0, this.seed + 92) * 74 + perlin(x / 61, z / 61, 0, this.seed + 93) * 22; }

  /** Vallei, heuvels en bergen zonder rivierbedding: alleen brede golven. */
  /** Kustlijn van een zeeveld: ten zuiden hiervan (grotere z) is het water. */
  kustZ(x: number) { const s = this.seed; return 34 + 34 * Math.sin(x / 210 + hash01(s, 5) * 6) + 15 * Math.sin(x / 78 + hash01(s, 6) * 6) + 260 * smoothstep(620, 1500, Math.abs(x)); }
  /** Eilanden in een zeeslag. */
  private eiland(x: number, z: number) { let m = 0; for (let i = 0; i < 9; i++) { const w = 40 + 80 * hash01(this.seed, i, 9), ex = (i % 2 ? 1 : -1) * (190 + w + 380 * hash01(this.seed, i, 7)), ez = (i / 8 - .5) * 1300 + 90 * hash01(this.seed, i, 8), d = Math.hypot(x - ex, (z - ez) * (1 + .5 * hash01(this.seed, i, 10))) + perlin(x / 38, z / 38, 0, this.seed + 14) * 22; m = Math.max(m, 1 - smoothstep(w * .35, w * 1.25, d)); } return m; }
  /** Slagvelden: het midden is goed begaanbaar, naar de randen toe rijzen heuvels en bergen op. */
  private breedVeld(x: number, z: number): number {
    const s = this.seed, r = Math.hypot(x, z), rand = smoothstep(430, 1500, r), berg = smoothstep(1900, 5600, r), rug = berg > 0 ? 1 - Math.abs(fbm(x / 2600, z / 2600, 1, 5, s + 41, .52, false) * 2 - 1) : 0, hoog = berg * (90 + 780 * Math.pow(rug, 2.2)), glooi = fbm(x / 330, z / 330, 1, 4, s, .5, false) - .5, klein = perlin(x / 95, z / 95, 0, s + 5);
    if (this.veld === 'zee') { const e = this.eiland(x, z), land = berg * (z < 0 ? 1 : .55); return -14 + e * (24 + 16 * glooi) + (land > 0 ? smoothstep(.12, .5, land) * 26 + hoog * .8 * smoothstep(.3, .8, land) : 0) + klein * .8; }
    const ruw = this.veld === 'gebergte' ? 46 : this.veld === 'woud' ? 24 : 15; let h = 7 + glooi * ruw * (1 + rand * 2) + klein * (this.veld === 'gebergte' ? 2.6 : 1.3) + rand * 30 * fbm(x / 520, z / 520, 1, 3, s + 21, .55, false) + hoog; if (this.veld === 'gebergte') h += 40 * smoothstep(.56, .8, fbm(x / 240 + 4, z / 240, 1, 3, s + 71, .5, false)) * smoothstep(90, 240, Math.hypot(x, z * .55)); h = Math.max(h, 2.4);
    if (this.veld === 'kust') { const d = this.kustZ(x) - z; h = d > 0 ? lerp(.1, h, smoothstep(0, 95, d)) + Math.min(d, 30) * .055 : Math.max(-15, d * .16 - .1); }
    return h;
  }
  private breed(x: number, z: number): number {
    if (this.veld) return this.breedVeld(x, z);
    const s = this.seed, d = this.rivierD(x, z), r = Math.hypot(x, z), ver = smoothstep(700, 1700, d), glooi = (fbm(x / 900, z / 900, 1, 4, s, .5, false) - .5);
    let h = 3.2 + smoothstep(0, 620, d) * 9 + glooi * lerp(9, 60, ver); if (ver > 0) h += ver * 34 * fbm(x / 520, z / 520, 1, 3, s + 21, .55, false);
    const rand = smoothstep(1050, 1900, Math.abs(z)); if (rand > 0) h += rand * 58 * (.35 + .9 * fbm(x / 760, z / 760, 1, 4, s + 31, .5, false));
    const berg = smoothstep(2300, 6200, r); if (berg > 0) { const rug = 1 - Math.abs(fbm(x / 2600, z / 2600, 1, 5, s + 41, .52, false) * 2 - 1); h += berg * (90 + 780 * Math.pow(rug, 2.2)) * (.45 + .55 * smoothstep(.25, .8, Math.abs(z) / (r + 1))); }
    return h + perlin(x / 120, z / 120, 0, s + 5) * lerp(1.1, 5, ver);
  }
  private ruig(x: number, z: number) { return perlin(x / 46, z / 46, 0, this.seed + 8) * 11; }
  /** Het land zonder rivier, burcht en kust: daar sluit de rest van het rijk op aan. */ basis(x: number, z: number) { return this.breed(x, z); }
  natuur(x: number, z: number): number { return this.vorm(x, z, this.breed(x, z), this.ruig(x, z)); }
  private vorm(x: number, z: number, h: number, ruig: number): number {
    if (this.land === 2 && !this.veld && x < 0) { const sd = this.kustD(x, z); if (sd < 460) h = kustVorm(h, sd + this.kustRuis(x, z), x, z, this.seed); }
    // Burchtheuvel.
    const b = this.burcht; if (b && b.h) { const q = Math.hypot(x - b.x, (z - b.z) * 1.12) + ruig; const t = 1 - smoothstep(b.plat, b.r, q); h = lerp(h, Math.max(h, b.h), t); if (q < b.plat + 14) h = lerp(h, b.h, 1 - smoothstep(b.plat - 6, b.plat + 14, q)); }
    if (this.veld === 'zee' || this.veld === 'kust') return h;
    return this.rivierVorm(x, z, h);
  }
  /** Rivierbedding met zandige oever; in zee gaat de geul over in de zeebodem. */
  rivierVorm(x: number, z: number, h: number): number { return Math.abs(z - this.rivierZ(x)) > 420 ? h : this.geul(h, this.rivierD(x, z), this.rivierBreedte(x)); }
  geul(h: number, d: number, hb: number): number { const over = d - hb; if (over > 60) return h; h = lerp(Math.min(-5.5, h), h, smoothstep(-hb * .8, 34, over)); if (over < 60 && over > -4) h = Math.min(h, lerp(.35, 7, smoothstep(-2, 60, over)) + (h > 12 ? (h - 12) * smoothstep(18, 60, over) : 0));
    return h;
  }
  /** Natuurlijke kans op bos, ook buiten het speelveld. */
  bosKans(x: number, z: number, y: number) {
    const s = this.seed, d = this.rivierD(x, z), b = this.burcht, stad = Math.hypot(x - b.x, z - b.z); if (this.veld) { const r = Math.hypot(x, z), dicht = this.veld === 'woud' ? .5 : this.veld === 'gebergte' ? .57 : .62; let k = smoothstep(dicht, dicht + .1, fbm(x / 150, z / 150, 1, 4, s + 51, .55, false) + .1 * smoothstep(300, 700, r)); if (this.veld === 'beleg') k *= smoothstep(250, 380, stad); k *= smoothstep(12, 60, Math.abs(x) * .35 + Math.abs(z - (this.veld === 'beleg' ? 200 : 0)) * .3); const open = (zz: number) => { const m = this.veld === 'woud' ? .72 : 1; k *= smoothstep(.72, 1.12, Math.hypot(x / (135 * m), (z - zz) / (66 * m))); }; /* op de verzamelplaatsen is gekapt */ if (this.veld === 'beleg') open(176); else if (this.veld === 'kust') open(-105); else { open(148); open(-148); } if (y < 2.2) k = 0; return clamp(k * (1 - smoothstep(150, 320, y)), 0, 1); }
    let k = smoothstep(.47, .6, fbm(x / 420, z / 420, 1, 4, s + 51, .55, false) + .14 * smoothstep(500, 1500, d) + .06 * smoothstep(20, 60, y));
    k *= smoothstep(330, 620, stad); k = Math.max(k, .5 * smoothstep(.6, .7, fbm(x / 90, z / 90, 1, 2, s + 52, .5, false)) * smoothstep(260, 520, stad));
    if (y < 1.6) k = 0; return clamp(k * (1 - smoothstep(170, 330, y)), 0, 1);
  }

  // ─── Uitlezen ───
  binnen(x: number, z: number, m = 0) { return !this.buiten(x, z, m); }
  /** Waarom je hier niet mag bouwen, of null. m: zoveel meter eromheen moet ook van ons zijn. */
  buiten(x: number, z: number, m = 0): string | null { if (Math.abs(x) < HALF - m && Math.abs(z) < HALF - m) return null; const g = this.grens; if (!g) return 'Buiten de grenzen van je land'; for (const [a, b] of m ? [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]] : [[0, 0]]) { const px = x + a, pz = z + b; if (Math.abs(px) < HALF && Math.abs(pz) < HALF) continue; const r = g(px, pz); if (r) return r; } return null; }
  hoogte(x: number, z: number): number {
    if (this.wijd && (x > HALF || x < -HALF || z > HALF || z < -HALF)) { const L = this.lappen?.bij(x, z); return L ? L.hoogte(x, z) : this.wijd.hoogte(x, z); }
    const fx = clamp((x + HALF) / STAP, 0, N - 1.001), fz = clamp((z + HALF) / STAP, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * N + i, h = this.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v;
  }
  helling(x: number, z: number) { const e = 4; return Math.hypot(this.hoogte(x + e, z) - this.hoogte(x - e, z), this.hoogte(x, z + e) - this.hoogte(x, z - e)) / (2 * e); }
  nat(x: number, z: number, marge = .5) { return this.hoogte(x, z) < WATER + marge; }
  bosBij(x: number, z: number) { const i = Math.floor((x + HALF) / BSTAP), j = Math.floor((z + HALF) / BSTAP); return i < 0 || j < 0 || i >= BN || j >= BN ? this.wijd?.bosBij(x, z) ?? 0 : this.bos[j * BN + i] / 255; }
  vakBij(x: number, z: number) { const i = clamp(Math.floor((x + HALF) / BSTAP), 0, BN - 1), j = clamp(Math.floor((z + HALF) / BSTAP), 0, BN - 1); return j * BN + i; }
  /** Een bodemlaag op een plek (0-255), ook buiten het speelveld; -1 waar geen land bekend is. */
  laagBij(laag: Uint8Array, x: number, z: number): number { if (Math.abs(x) < HALF && Math.abs(z) < HALF) return laag[this.vakBij(x, z)]; if (!this.wijd) return -1; if (laag === this.bos) return this.wijd.bosBij(x, z) * 255; const y = this.hoogte(x, z); return this.bodem(laag === this.steen ? 0 : laag === this.erts ? 1 : 2, x, z, y, laag === this.vrucht ? this.helling(x, z) : 0); }
  /** Gemiddelde van een bodemlaag binnen straal r (0-1). */
  gemiddeld(laag: Uint8Array, x: number, z: number, r: number) { let s = 0, n = 0; for (let dz = -r; dz <= r; dz += BSTAP) for (let dx = -r; dx <= r; dx += BSTAP) { if (dx * dx + dz * dz > r * r) continue; const v = this.laagBij(laag, x + dx, z + dz); if (v < 0) continue; s += v; n++; } return n ? s / n / 255 : 0; }

  // ─── Wijzigen ───
  private meld(x0: number, z0: number, x1: number, z1: number) { this.vuil.push({ x0, z0, x1, z1 }); }
  haalVuil(): Rand | null { if (!this.vuil.length) return null; const r = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }; for (const v of this.vuil) { r.x0 = Math.min(r.x0, v.x0); r.z0 = Math.min(r.z0, v.z0); r.x1 = Math.max(r.x1, v.x1); r.z1 = Math.max(r.z1, v.z1); } this.vuil.length = 0; return r; }
  /** Hoogte per rasterpunt aanpassen binnen een rechthoek. */
  bewerk(x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number, h: number) => number) {
    const i0 = clamp(Math.ceil((x0 + HALF) / STAP), 0, N - 1), i1 = clamp(Math.floor((x1 + HALF) / STAP), 0, N - 1), j0 = clamp(Math.ceil((z0 + HALF) / STAP), 0, N - 1), j1 = clamp(Math.floor((z1 + HALF) / STAP), 0, N - 1); let anders = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i, o = this.h[k], n = f(i * STAP - HALF, j * STAP - HALF, o); if (Math.abs(n - o) > 1e-3) { this.h[k] = n; anders = true; } }
    if (anders) this.meld(x0 - STAP, z0 - STAP, x1 + STAP, z1 + STAP); const wijd = this.wijd; if (!wijd) return; const r = { x0, z0, x1, z1 };
    if (this.lappen && (x0 < -HALF || z0 < -HALF || x1 > HALF || z1 > HALF)) anders = this.lappen.bewerk(r, f) || anders; if (anders) wijd.neem(r);
  }
  /** Bouwplaats egaliseren: vlak binnen halve maten b x d (gedraaid), met een zachte overgang. */
  egaliseer(x: number, z: number, rot: number, b: number, d: number, y: number, uitloop = 6) {
    const ver = Math.max(uitloop, 20), R = Math.hypot(b, d) + ver, c = Math.cos(rot), s = Math.sin(rot), vast = this.bezet;
    this.bewerk(x - R, z - R, x + R, z + R, (px, pz, h) => { if (h < WATER - .4) return h; const dx = px - x, dz = pz - z, lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c), q = Math.hypot(Math.max(0, lx - b), Math.max(0, lz - d)); if (q >= ver) return h; const u = clamp(Math.abs(y - h) * 1.7, uitloop, ver); return q >= u || (q > uitloop && vast?.(px, pz)) ? h : lerp(y, h, smoothstep(0, u, q)); });
  }
  /** Ondergrond langs een lijnstuk gladstrijken (weg), met een berm die langer wordt naarmate het verschil groter is. Laat water met rust. */
  strijk(a: V2, b: V2, ya: number, yb: number, br: number) {
    const ver = 5 + clamp(Math.max(Math.abs(ya - this.hoogte(a.x, a.z)), Math.abs(yb - this.hoogte(b.x, b.z)), Math.abs((ya + yb) / 2 - this.hoogte((a.x + b.x) / 2, (a.z + b.z) / 2))) * 2, 3, 23), R = br + ver, vast = this.bezet; this.bewerk(Math.min(a.x, b.x) - R, Math.min(a.z, b.z) - R, Math.max(a.x, b.x) + R, Math.max(a.z, b.z) + R, (x, z, h) => {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (d > R || h < .3) return h; const y = lerp(ya, yb, t), u = clamp(Math.abs(y - h) * 1.8, 5, ver); return d >= br + u || (d > br + 1.5 && vast?.(x, z)) ? h : lerp(y, h, smoothstep(br, br + u, d)); });
  }
  zetBos(x: number, z: number, r: number, f: (oud: number) => number) {
    let n = 0; for (let j = Math.floor((z - r + HALF) / BSTAP); j <= (z + r + HALF) / BSTAP; j++) for (let i = Math.floor((x - r + HALF) / BSTAP); i <= (x + r + HALF) / BSTAP; i++) { if (i < 0 || j < 0 || i >= BN || j >= BN) { if (this.wijd && this.wijd.zetBos(i * BSTAP - HALF, j * BSTAP - HALF, x, z, r, f)) n++; continue; } const cx = (i + .5) * BSTAP - HALF, cz = (j + .5) * BSTAP - HALF; if (Math.hypot(cx - x, cz - z) > r + BSTAP * .5) continue; const k = j * BN + i, v = Math.round(clamp(f(this.bos[k]), 0, 255)); if (v !== this.bos[k] && (v < this.bos[k] || this.hoogte(cx, cz) > 1.4)) { this.bos[k] = v; n++; } }
    if (n) { this.bosVersie++; this.bosVuil.push({ x0: x - r - BSTAP, z0: z - r - BSTAP, x1: x + r + BSTAP, z1: z + r + BSTAP }); } return n;
  }
  bosVuil: Rand[] = [];
}

import { fbm, perlin } from './noise';
import { clamp, lerp, smoothstep } from './math';
import { hash01 } from './rng';
import type { Continent } from './continent';
import type { Lap, Lappen } from './lappen';
import { rekenGrond } from './grond';
import type { Vormers } from './grond';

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

/** Een rechthoek uit het land: punt (i, j) ligt op (i, j) x STAP, R is de hoogte. */
export interface Raster { i: number; j: number; n: number; m: number; R: Float32Array }
/** Een stuk raster: het speelveld of een lap erbuiten; i en j zijn de plek van het eerste punt op het raster van het hele rijk. */
export interface Rasterdeel { h: Float32Array; ruw: Float32Array; n: number; i: number; j: number; lap: Lap | null }

export class Kaart {
  /** Het hele rijk rond het speelveld; null op een los slagveld. */ wijd: Continent | null = null;
  /** Fijne grond buiten het speelveld, waar gebouwd is. */ lappen: Lappen | null = null;
  /** Mag hier buiten het speelveld gebouwd worden? Geeft de reden als het niet mag. Zonder deze regel stopt het land bij het speelveld. */ grens: ((x: number, z: number) => string | null) | null = null;
  /** De wegen en gebouwen die hun plek in de grond maken; null in een stadje van een ander, dat op de grond staat zoals die is. */ vormers: Vormers | null = null;
  /** Staat of loopt hier buiten het speelveld iets van een ander? Dan blijft de grond daar liggen zoals hij is. */ vreemd: ((x: number, z: number) => boolean) | null = null;
  /** De grond zoals je hem ziet, met wegen en gebouwen erin. */ readonly h = new Float32Array(N * N);
  /** Het land zelf: natuur, plus wat de speler ophoogde of afgroef. */ readonly ruw: Float32Array;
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
    if (!veld) this.randVlak(); this.begin = this.h.slice(); this.ruw = this.h.slice();
    for (let j = 0; j < BN; j++) for (let i = 0; i < BN; i++) {
      const x = (i + .5) * BSTAP - HALF, z = (j + .5) * BSTAP - HALF, y = this.hoogte(x, z), k = j * BN + i, hel = this.helling(x, z);
      this.bos[k] = Math.round(255 * this.bosKans(x, z, y));
      this.steen[k] = this.bodem(0, x, z, y, 0); this.erts[k] = this.bodem(1, x, z, y, 0); this.vrucht[k] = this.bodem(2, x, z, y, hel);
    }
  }

  /** De buitenste 24 m loopt recht tussen de punten van 12 m, want zo grof is het land erbuiten: geen kiertje of drempel op de grens. */
  private randVlak() { const h = this.h, o = h.slice(), F = 4, B = 8, lees = (i: number, j: number) => { const I = Math.min(Math.floor(i / F), (N - 1) / F - 1), J = Math.min(Math.floor(j / F), (N - 1) / F - 1), u = i / F - I, v = j / F - J, k = J * F * N + I * F; return (o[k] * (1 - u) + o[k + F] * u) * (1 - v) + (o[k + F * N] * (1 - u) + o[k + F * N + F] * u) * v; }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = Math.min(i, j, N - 1 - i, N - 1 - j); if (r >= B) { if (i < N - B) i = N - B - 1; continue; } h[j * N + i] = lerp(lees(i, j), o[j * N + i], smoothstep(0, B, r)); } }
  /** Steen, erts of vruchtbaarheid (0-255) op een plek met deze hoogte en helling; geldt in het hele rijk. */
  private bodem(soort: 0 | 1 | 2, x: number, z: number, y: number, hel: number): number { const s = this.seed; return Math.round(255 * (soort === 0 ? smoothstep(.52, .72, fbm(x / 640 + 7, z / 640, 1, 3, s + 61, .5, false)) * smoothstep(14, 34, y) : soort === 1 ? smoothstep(.62, .76, fbm(x / 520 - 3, z / 520, 1, 3, s + 87, .5, false)) * smoothstep(22, 46, y) : clamp(Math.max(1.25 - hel * 3.2 - Math.max(0, y - 14) / 60, /* dalgrond in de bergen: schraal, maar er groeit rogge en haver */ (.42 - hel * 1.6) * smoothstep(190, 160, y)), 0, 1) * (y > .8 ? 1 : 0) * (.7 + .3 * fbm(x / 300, z / 300, 1, 2, s + 9, .5, false)))); }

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
    /* open plekken: weitjes en oude kapvlakken midden in het bos */ if (k > 0) k *= 1 - .96 * smoothstep(.27, .4, perlin(x / 115, z / 115, 0, s + 55));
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
  /** De stukken raster (speelveld en lappen erbuiten) die in deze rechthoek vallen, met hun plek op het raster van het hele rijk. */
  private vakken(r: Rand): Rasterdeel[] { const uit: Rasterdeel[] = []; if (r.x0 <= HALF && r.x1 >= -HALF && r.z0 <= HALF && r.z1 >= -HALF) uit.push({ h: this.h, ruw: this.ruw, n: N, i: -HALF / STAP, j: -HALF / STAP, lap: null }); if (this.wijd && this.lappen && (r.x0 < -HALF || r.z0 < -HALF || r.x1 > HALF || r.z1 > HALF)) uit.push(...this.lappen.vakken(r)); return uit; }
  /** Rekent de grond in een rechthoek opnieuw uit: het land zelf, met daarin de wegen en gebouwen van nu. */
  hervorm(r: Rand) {
    const V = this.vormers; if (!V) return; const i0 = Math.floor(r.x0 / STAP), j0 = Math.floor(r.z0 / STAP), n = Math.ceil(r.x1 / STAP) - i0 + 1, m = Math.ceil(r.z1 / STAP) - j0 + 1, D = this.vakken(r); if (!D.length) return; const R = new Float32Array(n * m).fill(NaN), q: Rand = { x0: i0 * STAP, z0: j0 * STAP, x1: (i0 + n - 1) * STAP, z1: (j0 + m - 1) * STAP };
    const elk = (d: Rasterdeel, f: (k: number, o: number, i: number, j: number) => void) => { const a = Math.max(0, d.i - i0), b = Math.min(n - 1, d.i + d.n - 1 - i0), c = Math.max(0, d.j - j0), e = Math.min(m - 1, d.j + d.n - 1 - j0); for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) f((j + j0 - d.j) * d.n + i + i0 - d.i, j * n + i, i, j); };
    for (const d of D) elk(d, (k, o) => { R[o] = d.ruw[k]; }); const T = rekenGrond(q.x0, q.z0, STAP, n, m, R, V.banen(q), V.voeten(q)), vr = this.vreemd; if (vr) for (const d of D) if (d.lap) elk(d, (k, o, i, j) => { if (Math.abs(T[o] - R[o]) > .02 && vr(q.x0 + i * STAP, q.z0 + j * STAP)) T[o] = R[o]; }); let a = 1e9, b = -1e9, c = 1e9, e = -1e9;
    for (const d of D) { let hier = false; elk(d, (k, o, i, j) => { const v = Math.abs(T[o] - d.h[k]); if (v === 0) return; d.h[k] = T[o]; if (v < 1e-3) return; hier = true; if (i < a) a = i; if (i > b) b = i; if (j < c) c = j; if (j > e) e = j; }); if (hier && d.lap) this.lappen!.raak(d.lap, q); }
    if (b < a) return; const g: Rand = { x0: q.x0 + (a - 1) * STAP, z0: q.z0 + (c - 1) * STAP, x1: q.x0 + (b + 1) * STAP, z1: q.z0 + (e + 1) * STAP }; this.meld(g.x0, g.z0, g.x1, g.z1); this.wijd?.neem(g); this.bosOpnieuw(g);
  }
  /** Het land zelf in een rechthoek, zonder wegen en gebouwen: één raster over het speelveld en de lappen heen. NaN waar geen fijne grond is. */
  raster(r: Rand): Raster { const i = Math.floor(r.x0 / STAP), j = Math.floor(r.z0 / STAP), n = Math.ceil(r.x1 / STAP) - i + 1, m = Math.ceil(r.z1 / STAP) - j + 1, g: Raster = { i, j, n, m, R: new Float32Array(n * m).fill(NaN) }; this.elkVak(g, r, (d, k, o) => { g.R[o] = d.ruw[k]; }); return g; }
  /** Schrijft zo'n raster terug in het land; daarna hoort `hervorm` over hetzelfde gebied. */
  zetRaster(g: Raster) { this.elkVak(g, { x0: g.i * STAP, z0: g.j * STAP, x1: (g.i + g.n - 1) * STAP, z1: (g.j + g.m - 1) * STAP }, (d, k, o) => { const v = g.R[o]; if (v === v) d.ruw[k] = v; }); }
  private elkVak(g: Raster, r: Rand, f: (d: Rasterdeel, k: number, o: number) => void) { for (const d of this.vakken(r)) { const a = Math.max(0, d.i - g.i), b = Math.min(g.n - 1, d.i + d.n - 1 - g.i), c = Math.max(0, d.j - g.j), e = Math.min(g.m - 1, d.j + d.n - 1 - g.j); for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) f(d, (j + g.j - d.j) * d.n + i + g.i - d.i, j * g.n + i); } }
  /** De bomen in dit gebied staan op grond die veranderd is: opnieuw neerzetten. */
  bosOpnieuw(r: Rand) { if (r.x0 <= r.x1) this.bosVuil.push({ ...r }); }
  zetBos(x: number, z: number, r: number, f: (oud: number, x?: number, z?: number) => number) {
    let n = 0; for (let j = Math.floor((z - r + HALF) / BSTAP); j <= (z + r + HALF) / BSTAP; j++) for (let i = Math.floor((x - r + HALF) / BSTAP); i <= (x + r + HALF) / BSTAP; i++) { if (i < 0 || j < 0 || i >= BN || j >= BN) { if (this.wijd && this.wijd.zetBos(i * BSTAP - HALF, j * BSTAP - HALF, x, z, r, f)) n++; continue; } const cx = (i + .5) * BSTAP - HALF, cz = (j + .5) * BSTAP - HALF; if (Math.hypot(cx - x, cz - z) > r + BSTAP * .5) continue; const k = j * BN + i, v = Math.round(clamp(f(this.bos[k], cx, cz), 0, 255)); if (v !== this.bos[k] && (v < this.bos[k] || this.hoogte(cx, cz) > 1.4)) { this.bos[k] = v; n++; } }
    if (n) { this.bosVersie++; this.bosVuil.push({ x0: x - r - BSTAP, z0: z - r - BSTAP, x1: x + r + BSTAP, z1: z + r + BSTAP }); } return n;
  }
  bosVuil: Rand[] = [];
}

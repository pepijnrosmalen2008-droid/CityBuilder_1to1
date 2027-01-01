import { BSTAP, HALF, STAP, type Rand } from '../core/kaart';
import { V2, clamp, dist2, lerp, smoothstep } from '../core/math';
import { overlap } from '../core/kavels';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// GRONDWERK: het land zelf vormgeven
// Kwasten zoals in Cities Skylines: ophogen, afgraven, vlak maken, glad strijken, een schuine helling tussen twee punten,
// bomen planten en rooien. Alles verandert het land zelf (de laag onder wegen en gebouwen); wat er staat blijft op zijn
// hoogte liggen en de grond sluit er weer op aan. Aarde is niet gratis: wat je afgraaft ligt in voorraad voor wat je ophoogt,
// en wat je tekortkomt brengen karren van ver. Water, stadsmuren en andermans land blijven zoals ze zijn.
// ════════════════════════════════════════════════════════════════════════════════════

export type Grondstand = 'op' | 'af' | 'vlak' | 'glad' | 'helling' | 'plant' | 'rooi';
export const GRONDNAAM: Record<Grondstand, string> = { op: 'Ophogen', af: 'Afgraven', vlak: 'Vlak maken', glad: 'Glad strijken', helling: 'Helling', plant: 'Bomen planten', rooi: 'Bomen rooien' };
/** Kwast: straal in meters en kracht van 0 tot 1. */
export interface Kwast { r: number; kracht: number }
export const KWASTEN = [12, 24, 42, 70], KRACHTEN = [.2, .5, 1];
/** Goud per kuub: spitten en rijden, en aarde die van elders komt. */
export const SPIT = .004, KAR = .009;
/** Goud voor een vol bosvak (vier bomen), en het hout dat eruit komt. */ const POOT = 1.4, STAM = .6;
/** Zo laag mag je graven; daaronder komt grondwater. */ const LAAGST = 2, HOOGST = 320;
/** Steiler dan dit rolt losse aarde naar beneden. */ const TALUD = 1.05 * STAP;
export interface Streek { /** Kuub die verplaatst is. */ m3: number; goud: number; /** Waarom er hier niets gebeurt. */ reden: string | null }
interface Klus { stand: Grondstand; grond: Map<number, number>; bos: Map<number, number>; r: Rand; goud: number; aarde: number; hout: number; m3: number }
const sl = (i: number, j: number) => (i + 32768) * 65536 + j + 32768, MAX = 24;

export class Grondwerk {
  /** Losse aarde in voorraad, in kuub. */ aarde = 0;
  private nu: Klus | null = null; private terug: Klus[] = []; private vooruit: Klus[] = []; /** Hoogte waar 'vlak maken' naartoe werkt. */ doel = 0;
  constructor(private w: Wereld) {}

  /** Stukken land die af zijn: wat erop staat (hekken, erven, akkers) moet opnieuw neergezet worden. */ readonly anders: Rand[] = [];
  get kanTerug() { return this.terug.length > 0; } get kanVooruit() { return this.vooruit.length > 0; }
  get bezig() { return !!this.nu; }

  /** Een nieuwe streek: alles tot `eind` is één stap voor ongedaan maken. */
  begin(stand: Grondstand, p: V2, /** Vaste hoogte voor vlak maken. */ doel?: number) { if (this.nu) this.eind(); this.nu = { stand, grond: new Map(), bos: new Map(), r: { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }, goud: 0, aarde: 0, hout: 0, m3: 0 }; this.doel = doel ?? this.w.kaart.hoogte(p.x, p.z); }
  /** Sluit de streek af en geeft terug wat hij kostte. */
  eind(): { goud: number; m3: number; hout: number } | null { const k = this.nu; this.nu = null; if (!k || (!k.grond.size && !k.bos.size)) return null; this.terug.push(k); if (this.terug.length > MAX) this.terug.shift(); this.vooruit = []; this.w.kaart.bosOpnieuw(k.r); this.anders.push(k.r); return { goud: k.goud, m3: k.m3, hout: k.hout }; }

  /** Werkt een tel (dt in seconden) met de kwast op p. */
  streek(p: V2, q: Kwast, dt: number): Streek {
    const k = this.nu; if (!k) return { m3: 0, goud: 0, reden: null }; const buiten = this.w.kaart.buiten(p.x, p.z); if (buiten) return { m3: 0, goud: 0, reden: buiten }; if (k.stand === 'plant' || k.stand === 'rooi') return this.bos(k, p, q, dt); if (k.stand === 'helling') return { m3: 0, goud: 0, reden: null };
    const T = k.stand, t = Math.min(dt, .1), rand = { x0: p.x - q.r - 12, z0: p.z - q.r - 12, x1: p.x + q.r + 12, z1: p.z + q.r + 12 };
    return this.werk(k, rand, (x, z) => { const d = Math.hypot(x - p.x, z - p.z) / q.r; return d >= 1 ? 0 : T === 'vlak' ? 1 - smoothstep(.55, 1, d) : T === 'glad' ? 1 - smoothstep(.35, 1, d) : (1 - d * d) ** 2; }, T === 'op' || T === 'af' ? (h, f) => h + (T === 'op' ? 1 : -1) * f * (1 + 7.5 * q.kracht) * t : T === 'vlak' ? (h, f) => h + (this.doel - h) * f * (1 - Math.exp(-t * (1.5 + 9 * q.kracht))) : (h, f, _x, _z, g) => h + (g - h) * f * (1 - Math.exp(-t * (3 + 16 * q.kracht))), T === 'glad' ? Math.max(1, Math.round(q.r / STAP / 5)) : 0);
  }

  /** Een rechte helling van a naar b, met zachte zijkanten. */
  maakHelling(a: V2, b: V2, q: Kwast): Streek {
    const f = this.hellingKeur(a, b); if (f) return { m3: 0, goud: 0, reden: f }; this.begin('helling', a); const s = this.werk(this.nu!, this.hellingRand(a, b, q), ...this.hellingVorm(a, b, q)); this.eind(); return s;
  }
  /** Wat zo'n helling kost, zonder hem te maken. */
  hellingPlan(a: V2, b: V2, q: Kwast) { const K = this.w.kaart, L = dist2(a, b), ya = K.hoogte(a.x, a.z), yb = K.hoogte(b.x, b.z), f = this.hellingKeur(a, b), s = f ? null : this.reken(this.hellingRand(a, b, q), ...this.hellingVorm(a, b, q)); return { L, van: ya, naar: yb, procent: L > 1 ? (yb - ya) / L * 100 : 0, goud: s?.goud ?? 0, m3: s?.m3 ?? 0, fout: f }; }
  private hellingKeur(a: V2, b: V2) { return dist2(a, b) < 12 ? 'Sleep wat verder, naar het andere eind van de helling' : dist2(a, b) > 420 ? 'Te lang: hooguit 420 m in één keer' : this.w.kaart.buiten(a.x, a.z) ?? this.w.kaart.buiten(b.x, b.z); }
  private hellingRand(a: V2, b: V2, q: Kwast): Rand { const m = q.r * 1.7 + 6; return { x0: Math.min(a.x, b.x) - m, z0: Math.min(a.z, b.z) - m, x1: Math.max(a.x, b.x) + m, z1: Math.max(a.z, b.z) + m }; }
  private hellingVorm(a: V2, b: V2, q: Kwast): [(x: number, z: number) => number, (h: number, f: number, x: number, z: number) => number] {
    const K = this.w.kaart, L = dist2(a, b) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, ya = K.hoogte(a.x, a.z), yb = K.hoogte(b.x, b.z), langs = (x: number, z: number) => (x - a.x) * ux + (z - a.z) * uz;
    return [(x, z) => { const t = langs(x, z), e = Math.hypot(t < 0 ? -t : t > L ? t - L : 0, (x - a.x) * uz - (z - a.z) * ux); return 1 - smoothstep(q.r * .7, q.r * 1.6, e); }, (h, f, x, z) => lerp(h, lerp(ya, yb, clamp(langs(x, z) / L, 0, 1)), f)];
  }

  // ─── Rekenen ───
  /** Het nieuwe land binnen een rechthoek: waar mag het, hoeveel aarde scheelt het en wat kost dat. */
  private reken(r: Rand, gewicht: (x: number, z: number) => number, nieuw: (h: number, f: number, x: number, z: number, gemiddeld: number) => number, vaag = 0) {
    const K = this.w.kaart, g = K.raster(r), { n, m, R } = g, U = R.slice(), M = vaag ? this.vervaag(R, n, m, vaag) : R, muur = this.muren(r); let op = 0, af = 0, reden: string | null = null, raak = 0;
    for (let j = 1; j < m - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i, h = R[k]; if (!(h === h)) continue; const x = (g.i + i) * STAP, z = (g.j + j) * STAP; let f = gewicht(x, z); if (f <= 0) continue; raak++; if (h < 1.9) { /* water en oever blijven */ f *= smoothstep(1.2, 1.9, h); if (f <= 0) { reden ??= 'Het water blijft waar het is'; continue; } } const b = (x <= -HALF || x >= HALF || z <= -HALF || z >= HALF) ? K.buiten(x, z) ?? (K.vreemd?.(x, z) ? 'Daar staat al een stad' : null) : null; if (b) { reden ??= b; continue; } if (muur.length) { let d = 99; for (const s of muur) d = Math.min(d, afstand(x, z, s.a, s.b)); f *= smoothstep(5, 13, d); if (f <= 0) { reden ??= 'De stadsmuur staat hier vast'; continue; } } const v = nieuw(h, f, x, z, M[k]); U[k] = clamp(v, Math.min(h, LAAGST), Math.max(h, HOOGST)); }
    // Losse aarde blijft niet op een wand liggen: de streek mag een helling niet steiler maken dan het talud.
    for (let q = 0; q < 3; q++) for (let j = 1; j < m - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i, h = R[k], v = U[k]; if (v === h || !(v === v)) continue; const op = v > h ? 1 : -1; let l = 1e9; for (let c = 0; c < 8; c++) { const b = U[k + (c < 4 ? [-1, 1, -n, n][c] : [-n - 1, -n + 1, n - 1, n + 1][c - 4])]; if (b === b) l = Math.min(l, b * op + (c < 4 ? TALUD : TALUD * 1.414)); } if (v * op > l) U[k] = op > 0 ? Math.max(h, l) : Math.min(h, -l);
    }
    for (let k = 0; k < U.length; k++) { const d = U[k] - R[k]; if (d > 0) op += d; else if (d < 0) af -= d; } op *= STAP * STAP; af *= STAP * STAP; const kort = Math.max(0, op - af - this.aarde); return { g, U, op, af, m3: op + af, goud: (op + af) * SPIT + kort * KAR, aarde: af - op + kort, reden: op + af > .5 || !raak ? null : reden };
  }
  private werk(k: Klus, r: Rand, gewicht: (x: number, z: number) => number, nieuw: (h: number, f: number, x: number, z: number, gemiddeld: number) => number, vaag = 0): Streek {
    const s = this.reken(r, gewicht, nieuw, vaag), w = this.w, { g, U } = s; if (s.m3 < .05) return { m3: 0, goud: 0, reden: s.reden }; if (w.goud < s.goud) return { m3: 0, goud: 0, reden: `Nog ${Math.ceil(s.goud - w.goud)} goud nodig voor het grondwerk` };
    for (let j = 0; j < g.m; j++) for (let i = 0; i < g.n; i++) { const q = j * g.n + i; if (U[q] === g.R[q] || !(U[q] === U[q])) continue; const c = sl(g.i + i, g.j + j); if (!k.grond.has(c)) k.grond.set(c, g.R[q]); } w.betaal('Grondwerk', s.goud); this.aarde += s.aarde; k.goud += s.goud; k.aarde += s.aarde; k.m3 += s.m3; groei(k.r, r); g.R = U; w.kaart.zetRaster(g); w.kaart.hervorm(r); return { m3: s.m3, goud: s.goud, reden: null };
  }
  /** Gemiddelde over (2s+1)² punten; gaten tellen niet mee. */
  private vervaag(R: Float32Array, n: number, m: number, s: number) { let A = R; for (const [dx, a, b] of [[1, n, m], [n, m, n]] as const) { const B = A.slice(); for (let q = 0; q < b; q++) for (let p = 0; p < a; p++) { let t = 0, c = 0; for (let e = -s; e <= s; e++) { const i = p + e; if (i < 0 || i >= a) continue; const v = dx === 1 ? A[q * n + i] : A[i * n + q]; if (v === v) { t += v; c++; } } if (c) B[dx === 1 ? q * n + p : p * n + q] = t / c; } A = B; } return A; }
  private muren(r: Rand) { const u: { a: V2; b: V2 }[] = []; for (const m of this.w.muren) for (const s of this.w.muurDelen(m).stukken) if (Math.max(s.a.x, s.b.x) > r.x0 - 14 && Math.min(s.a.x, s.b.x) < r.x1 + 14 && Math.max(s.a.z, s.b.z) > r.z0 - 14 && Math.min(s.a.z, s.b.z) < r.z1 + 14) u.push(s); return u; }

  // ─── Bomen ───
  private bos(k: Klus, p: V2, q: Kwast, dt: number): Streek {
    const w = this.w, K = w.kaart, plant = k.stand === 'plant', v = (plant ? 90 : 260) * (.3 + q.kracht) * Math.min(dt, .1), r = Math.max(6, q.r - BSTAP * .5); if (plant && w.goud < 2) return { m3: 0, goud: 0, reden: 'Er is geen goud voor jonge bomen' }; let som = 0, bezet = false;
    K.zetBos(p.x, p.z, r, (o, x = 0, z = 0) => { const n = clamp(o + (plant ? v * (.5 + .5 * (1 - Math.hypot(x - p.x, z - p.z) / (q.r + BSTAP))) : -v), 0, 255); if (plant && n > o) { if (K.hoogte(x, z) < 1.9) return o; if (this.vol(x, z)) { bezet = true; return o; } } const c = sl(Math.round(x), Math.round(z)), e = Math.round(n); if (e === o) return o; if (!k.bos.has(c)) k.bos.set(c, o); som += Math.abs(e - o) / 255; return e; });
    if (!som) return { m3: 0, goud: 0, reden: plant && bezet ? 'Hier is geen plaats voor bomen' : null }; groei(k.r, { x0: p.x - q.r - BSTAP, z0: p.z - q.r - BSTAP, x1: p.x + q.r + BSTAP, z1: p.z + q.r + BSTAP }); if (plant) { w.betaal('Grondwerk', som * POOT); k.goud += som * POOT; return { m3: 0, goud: som * POOT, reden: null }; } const h = w.stop('hout', som * STAM); k.hout += h; return { m3: 0, goud: 0, reden: null };
  }
  /** Staat er in dit bosvak al iets waar geen boom bij past? */
  private vol(x: number, z: number) { const w = this.w; if (w.net.wegBij({ x, z }, 11)) return true; const b = { x, z, rot: 0, b: BSTAP, d: BSTAP }; for (const g of w.gebouwenBij(x, z, 62)) if (overlap(b, w.blok(g), 1)) return true; return w.akkerRaakt(b); }

  // ─── Ongedaan maken ───
  /** Draait de laatste streek terug: grond, bomen, goud, aarde en hout. */
  neemTerug(): boolean { this.eind(); const k = this.terug.pop(); if (!k) return false; this.vooruit.push(this.ruil(k)); return true; }
  /** Een streek die niet de bedoeling was (tweede vinger erbij): weg zonder spoor. */
  breekAf() { const k = this.nu, v = this.vooruit; if (!k) return; if (!k.grond.size && !k.bos.size) { this.nu = null; return; } this.eind(); this.neemTerug(); this.vooruit = v; }
  doeOpnieuw(): boolean { this.eind(); const k = this.vooruit.pop(); if (!k) return false; this.terug.push(this.ruil(k)); return true; }
  /** Zet de bewaarde hoogten en bomen terug en onthoudt wat er stond, zodat het ook weer andersom kan. */
  private ruil(k: Klus): Klus {
    const w = this.w, K = w.kaart, n: Klus = { ...k, grond: new Map(), bos: new Map(), goud: -k.goud, aarde: -k.aarde, hout: -k.hout }; if (k.grond.size) { const g = K.raster(k.r); for (let j = 0; j < g.m; j++) for (let i = 0; i < g.n; i++) { const c = sl(g.i + i, g.j + j), o = k.grond.get(c); if (o === undefined) continue; const q = j * g.n + i; n.grond.set(c, g.R[q]); g.R[q] = o; } K.zetRaster(g); K.hervorm(k.r); }
    if (k.bos.size) K.zetBos((k.r.x0 + k.r.x1) / 2, (k.r.z0 + k.r.z1) / 2, Math.hypot(k.r.x1 - k.r.x0, k.r.z1 - k.r.z0) / 2 + BSTAP, (o, x = 0, z = 0) => { const c = sl(Math.round(x), Math.round(z)), v = k.bos.get(c); if (v === undefined) return o; n.bos.set(c, o); return v; });
    w.betaal('Grondwerk', -k.goud); this.aarde = Math.max(0, this.aarde - k.aarde); if (k.hout) w.stop('hout', -k.hout); K.bosOpnieuw(k.r); this.anders.push(k.r); return n;
  }
  /** Een geladen of nieuw spel begint met een schone lei. */
  wis() { this.nu = null; this.terug = []; this.vooruit = []; }
}
const groei = (r: Rand, q: Rand) => { r.x0 = Math.min(r.x0, q.x0); r.z0 = Math.min(r.z0, q.z0); r.x1 = Math.max(r.x1, q.x1); r.z1 = Math.max(r.z1, q.z1); };
const afstand = (x: number, z: number, a: V2, b: V2) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };

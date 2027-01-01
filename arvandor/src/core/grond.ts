import { clamp, lerp, smoothstep } from './math';
import type { Rand } from './kaart';

// ════════════════════════════════════════════════════════════════════════════════════
// GROND: hoe wegen en gebouwen in het land liggen
// Het land zelf (natuur plus wat de speler met schep en hark doet) wordt apart bewaard. De grond
// die je ziet volgt daaruit: een weg ligt vlak in de breedte en glad in de lengte, met een talud
// dat breder wordt naarmate het verschil groter is; onder een gebouw blijft de grond tussen de
// vloer en de onderkant van het fundament. Alles wordt per gebied in één keer uitgerekend, dus het
// maakt niet uit in welke volgorde er gebouwd is, en wat weg gaat geeft de grond terug.
// ════════════════════════════════════════════════════════════════════════════════════

/** Een stuk weg: hoogte (y) en helling (s, in de richting van a naar b) aan beide einden, en de halve breedte. */
export interface Baan { ax: number; az: number; bx: number; bz: number; ya: number; yb: number; sa: number; sb: number; br: number }
/** Een gebouw: halve maten b x d, vloer op y, en hoe diep het fundament zichtbaar mag worden. */
export interface Voet { x: number; z: number; rot: number; b: number; d: number; y: number; diep: number; /** Hoe steil de grond ernaast mag aflopen. */ af: number }
export interface Vormers { banen(r: Rand): Baan[]; voeten(r: Rand): Voet[] }
/** Verder dan dit reikt een talud niet. */
export const REIK = 26;
/** Naast de weg ligt nog een vlakke strook, zodat het raster van 3 m nergens door het wegdek steekt. */
const BERM = 2.2;

/** Hoogte langs een stuk weg (t van 0 tot 1): vloeiend, zonder knik bij de knopen. */
export function opBaan(ya: number, yb: number, sa: number, sb: number, L: number, t: number) { const a = t * t, b = a * t; return (2 * b - 3 * a + 1) * ya + (b - 2 * a + t) * L * sa + (3 * a - 2 * b) * yb + (b - a) * L * sb; }

/** De grond op een raster van n x m punten (eerste punt x0, z0, stap in m). R is het land zelf; NaN waar geen land is. */
export function rekenGrond(x0: number, z0: number, stap: number, n: number, m: number, R: Float32Array, B: Baan[], V: Voet[]): Float32Array {
  const T = R.slice(), K = n * m; if (B.length) {
    const W = new Float32Array(K), Y = new Float32Array(K), F = new Float32Array(K), E = new Float32Array(K).fill(9); for (const q of B) {
      const c = q.br + BERM, r = c + REIK, dx = q.bx - q.ax, dz = q.bz - q.az, l2 = dx * dx + dz * dz || 1, L = Math.sqrt(l2), i0 = Math.max(0, Math.ceil((Math.min(q.ax, q.bx) - r - x0) / stap)), i1 = Math.min(n - 1, Math.floor((Math.max(q.ax, q.bx) + r - x0) / stap)), j0 = Math.max(0, Math.ceil((Math.min(q.az, q.bz) - r - z0) / stap)), j1 = Math.min(m - 1, Math.floor((Math.max(q.az, q.bz) + r - z0) / stap));
      for (let j = j0; j <= j1; j++) { const z = z0 + j * stap - q.az; for (let i = i0; i <= i1; i++) { const x = x0 + i * stap - q.ax, v = (x * dx + z * dz) / l2, t = v < 0 ? 0 : v > 1 ? 1 : v, ex = x - dx * t, ez = z - dz * t, d2 = ex * ex + ez * ez; if (d2 >= r * r) continue; const k = j * n + i, h = R[k]; if (!(h >= .3)) continue; const d = Math.sqrt(d2), e = d > c ? d - c : 0, /* voorbij het einde loopt de helling nog even door, dan sluiten de stukken van een weg zonder tree op elkaar aan */ y = v < 0 ? q.ya + q.sa * Math.max(-7, v * L) : v > 1 ? q.yb + q.sb * Math.min(7, (v - 1) * L) : opBaan(q.ya, q.yb, q.sa, q.sb, L, t), u = clamp(Math.abs(y - h) * 2.3, 4.5, REIK); if (e >= u) continue; const f = 1 - smoothstep(0, u, e), w = f / (e * e * e + .02 + .1 * d2 / (c * c)); W[k] += w; Y[k] += w * y; if (f > F[k]) F[k] = f; if (d - q.br < E[k]) E[k] = d - q.br; } }
    } for (let k = 0; k < K; k++) if (F[k] > 0) T[k] = lerp(R[k], Y[k] / W[k], F[k]);
    if (V.length) voeten(x0, z0, stap, n, m, R, T, E, V);
  } else if (V.length) voeten(x0, z0, stap, n, m, R, T, null, V); return T;
}
/** Zachte kleinste van twee. */
const zmin = (a: number, b: number, k: number) => { if (k < .01) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
function voeten(x0: number, z0: number, stap: number, n: number, m: number, R: Float32Array, T: Float32Array, /** Afstand tot de rand van de dichtstbijzijnde weg. */ E: Float32Array | null, V: Voet[]) {
  /* Elk gebouw zegt hoe hoog de grond bij hem hooguit en minstens mag zijn; hoe dichterbij, hoe zwaarter dat telt. Onder het gebouw zelf beslist alleen dat gebouw. */
  const K = n * m, W = new Float32Array(K), Y = new Float32Array(K); for (const g of V) {
    const r = Math.hypot(g.b, g.d) + 20, c = Math.cos(g.rot), s = Math.sin(g.rot), i0 = Math.max(0, Math.ceil((g.x - r - x0) / stap)), i1 = Math.min(n - 1, Math.floor((g.x + r - x0) / stap)), j0 = Math.max(0, Math.ceil((g.z - r - z0) / stap)), j1 = Math.min(m - 1, Math.floor((g.z + r - z0) / stap));
    for (let j = j0; j <= j1; j++) { const dz = z0 + j * stap - g.z; for (let i = i0; i <= i1; i++) { const dx = x0 + i * stap - g.x, a = Math.abs(dx * c - dz * s) - g.b, b = Math.abs(dx * s + dz * c) - g.d; if (a >= 20 || b >= 20) continue; const q = a > 0 ? b > 0 ? Math.sqrt(a * a + b * b) : a : b > 0 ? b : 0; if (q >= 20) continue; const k = j * n + i, t = T[k], hi = g.y - .03 + (q > 2 ? (q - 2) * g.af : 0), lo = g.y - g.diep - (q > 2.4 ? (q - 2.4) * g.af : 0); let h = t; if (q < 3) h = t > hi ? hi : t < lo ? lo : t; else { const z = 1.1 * smoothstep(3, 7, q); if (t > hi - z) h = zmin(t, hi, z); if (t < lo + z) h = -zmin(-h, -lo, z); } const w = (q > 14 ? 1 - smoothstep(14, 20, q) : 1) / (q * q * q + .02); W[k] += w; Y[k] += w * h; } }
  }
  for (let k = 0; k < K; k++) { if (!W[k] || !(R[k] >= -.4)) continue; const weg = E ? 1 - smoothstep(.7, 2.3, E[k]) : 0; if (weg >= 1) continue; const h = (Y[k] + T[k] * .0004) / (W[k] + .0004); T[k] = weg ? lerp(h, T[k], weg) : h; }
}

/** Glad lengteprofiel voor een nieuwe weg: volgt het land, maar strijkt bulten van minder dan zo'n 70 m weg en blijft onder de helling `max` waar dat kan. s: afstand langs de weg, t: hoogte van het land, vast: punten die al ergens op liggen, w: hoe zwaar een punt telt. */
export function profiel(s: number[], t: number[], vast: boolean[], max: number, w?: number[], stijf = 80): number[] {
  const n = s.length, y = t.slice(); if (n < 2) return y; const L = s.slice(1).map((q, i) => Math.max(3.5, q - s[i]));
  const glad = (keer: number) => { for (let r = 0; r < keer; r++) for (let q = 0; q < n; q++) { const i = r % 2 ? n - 1 - q : q; if (vast[i]) continue; const g = (w?.[i] ?? 1) * ((L[i - 1] ?? 0) + (L[i] ?? 0)) / 28; let teller = g * t[i], noemer = g; for (let j = Math.max(1, i - 1); j <= Math.min(n - 2, i + 1); j++) { const p = 1 / L[j - 1], o = 1 / L[j], A = [p, -(p + o), o], a = A[i - j + 1], rest = A[0] * y[j - 1] + A[1] * y[j] + A[2] * y[j + 1] - a * y[i]; teller -= stijf * a * rest; noemer += stijf * a * a; } y[i] = teller / noemer; } };
  glad(Math.min(260, 60 + n * 8));
  // Zo steil als nodig is om tussen twee vaste punten te komen, maar niet steiler.
  let nodig = max; for (let i = 0, v = -1; i < n; i++) if (vast[i]) { if (v >= 0) nodig = Math.max(nodig, Math.abs(y[i] - y[v]) / Math.max(1, s[i] - s[v]) * 1.06); v = i; }
  // Lukt dat alleen met een diepe kuil of een hoge dam, dan wordt de hele weg gelijkmatig wat steiler in plaats van op één plek.
  const y0 = y.slice(); for (let keer = 0; ; keer++) {
    for (let r = 0; r < 160; r++) { let mis = 0; for (let q = 0; q < n - 1; q++) { const i = r % 2 ? n - 2 - q : q, d = y[i + 1] - y[i], o = Math.abs(d) - nodig * L[i]; if (o <= 1e-3) continue; const a = vast[i], b = vast[i + 1]; if (a && b) continue; mis = Math.max(mis, o); const e = Math.sign(d) * o; if (!a) y[i] += a || b ? e : e / 2; if (!b) y[i + 1] -= a || b ? e : e / 2; } if (mis < .01) break; }
    let af = 0; for (let i = 0; i < n; i++) if (!vast[i]) af = Math.max(af, Math.abs(y[i] - t[i])); if (af < 3.2 || keer > 9) return y; nodig *= 1.16; for (let i = 0; i < n; i++) y[i] = y0[i];
  }
}

import { clamp } from './math';
import { fbm } from './noise';
import { hash01, Rng } from './rng';

// ════════════════════════════════════════════════════════════════════════════════════
// LANDKAART: provincies van het bekende land (Voronoi met grillige grenzen), 1000 x 640
// ════════════════════════════════════════════════════════════════════════════════════
export const LK = { b: 1000, h: 640 };
export type Aard = 'vlakte' | 'woud' | 'gebergte' | 'kust';
export interface Vlak { id: number; x: number; y: number; vorm: number[]; buren: number[]; aard: Aard; zee: boolean }

type P = [number, number];
const knip = (p: P[], ax: number, ay: number, c: number): P[] => { const r: P[] = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = a[0] * ax + a[1] * ay - c, db = b[0] * ax + b[1] * ay - c; if (da <= 0) r.push(a); if (da < 0 !== db < 0) { const t = da / (da - db); r.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return r; };
/** Middelpuntverschuiving: beide buren krijgen exact dezelfde kronkel. */
function grillig(a: P, b: P, uit: number[], seed: number, d = 4) { const om = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), [p, q] = om ? [b, a] : [a, b]; const L: P[] = [p, q]; for (let k = 0; k < d; k++) for (let i = L.length - 1; i > 0; i--) { const u = L[i - 1], v = L[i], l = Math.hypot(v[0] - u[0], v[1] - u[1]); if (l < 7) continue; const h = (hash01(Math.round(u[0] * 9 + v[0] * 7), Math.round(u[1] * 9 + v[1] * 7), seed) - .5) * l * .34, nx = -(v[1] - u[1]) / l, ny = (v[0] - u[0]) / l; L.splice(i, 0, [(u[0] + v[0]) / 2 + nx * h, (u[1] + v[1]) / 2 + ny * h]); } if (om) L.reverse(); for (let i = 0; i + 1 < L.length; i++) uit.push(L[i][0], L[i][1]); }

/** Het vlak voor de eigen hoofdstad: aan de kust, dicht bij het midden, met de zee pal in het westen (land 2). */
export function kiesThuis(V: Vlak[], land: 1 | 2): Vlak {
  const L = V.filter(v => !v.zee), k = L.filter(v => v.aard === 'kust').sort((a, b) => Math.hypot(a.x - 430, a.y - 330) - Math.hypot(b.x - 430, b.y - 330)); if (land === 1) return k[0] ?? L[0];
  const in_ = (v: Vlak, x: number, y: number) => { let q = false; const p = v.vorm; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) q = !q; return q; };
  return k.find(v => { for (let x = v.x; x > 2; x -= 2) { const q = V.find(o => in_(o, x, v.y)); if (q && q !== v) return q.zee; } return false; }) ?? k[0] ?? L[0];
}

export function maakLandkaart(seed: number, n = 24): Vlak[] {
  const r = new Rng(seed ^ 0x33c7), tot = n + 11; let pts: P[] = []; for (let i = 0; i < tot; i++) { const k = i / tot; pts.push([((k * 7.13 + r.next() * .3) % 1) * LK.b, ((k * 3.71 + r.next() * .4) % 1) * LK.h]); }
  const cel = (i: number): { v: P[]; b: number[] } => { let p: P[] = [[0, 0], [LK.b, 0], [LK.b, LK.h], [0, LK.h]]; const [x, y] = pts[i]; for (let j = 0; j < pts.length; j++) if (j !== i) { const [u, v] = pts[j], ax = u - x, ay = v - y; p = knip(p, ax, ay, (u * u + v * v - x * x - y * y) / 2); } const b: number[] = []; for (let j = 0; j < pts.length; j++) if (j !== i) { const [u, v] = pts[j], c = (u * u + v * v - x * x - y * y) / 2; let t = 0; for (const q of p) if (Math.abs(q[0] * (u - x) + q[1] * (v - y) - c) < 1e-3 * (Math.abs(c) + 1)) t++; if (t >= 2) b.push(j); } return { v: p, b }; };
  for (let k = 0; k < 14; k++) pts = pts.map((_, i) => { const { v } = cel(i); let sx = 0, sy = 0; for (const q of v) { sx += q[0]; sy += q[1]; } return [sx / v.length, sy / v.length]; });
  // Zee aan de westkant en in een baai in het zuiden.
  const nat = pts.map((p, i) => ({ i, w: p[0] + 180 * Math.sin(p[1] / 130 + seed) * .4 + (p[1] > 470 ? 1 : 0) * Math.abs(p[0] - 640) * .9 + (p[1] > 470 ? -60 : 160) })).sort((a, b) => a.w - b.w).slice(0, tot - n).map(q => q.i), zee = new Set(nat);
  return pts.map((p, i) => { const { v, b } = cel(i), vorm: number[] = []; for (let k = 0; k < v.length; k++) { const a = v[k], q = v[(k + 1) % v.length], rand = (a[0] < 1 && q[0] < 1) || (a[1] < 1 && q[1] < 1) || (a[0] > LK.b - 1 && q[0] > LK.b - 1) || (a[1] > LK.h - 1 && q[1] > LK.h - 1); if (rand) vorm.push(a[0], a[1]); else grillig(a, q, vorm, seed); } const berg = fbm(p[0] / 260, p[1] / 260, 1, 3, seed + 5, .5, false) + clamp((p[0] - 700) / 900, 0, .2), bos = fbm(p[0] / 200 + 9, p[1] / 200, 1, 3, seed + 6, .5, false); const kust = b.some(j => zee.has(j)); return { id: i, x: p[0], y: p[1], vorm, buren: b, aard: kust ? 'kust' : berg > .56 ? 'gebergte' : bos > .5 ? 'woud' : 'vlakte', zee: zee.has(i) } as Vlak; });
}

import type { Continent } from './continent';
import { CSTAP } from './continent';
import { HALF, N, STAP } from './kaart';
import type { Rand } from './kaart';
import { clamp, lerp, smoothstep } from './math';

// ════════════════════════════════════════════════════════════════════════════════════
// LAPPEN: fijne grond buiten het speelveld, waar er gebouwd wordt
// Het rijk heeft een hoogtepunt per 12 m; te grof voor een erf of een straat. Zodra er ergens iets
// aan de grond verandert, komt daar een lap van 768 m met een punt per 3 m, net als in het speelveld.
// De randen van een lap liggen precies op het grove land of op de lap ernaast.
// ════════════════════════════════════════════════════════════════════════════════════

export const LAP = 768, LN = LAP / STAP + 1, LAP_MAX = 64;
const D = 64, M0 = D / 2, F = CSTAP / STAP;
const cub = (t: number) => { const a = t * t, b = a * t; return [-.5 * t + a - .5 * b, 1 - 2.5 * a + 1.5 * b, .5 * t + 2 * a - 1.5 * b, -.5 * a + .5 * b]; };
export class Lap {
  readonly h = new Float32Array(LN * LN); /** Gewijzigd stuk sinds de laatste keer tekenen. */ vuil: Rand | null = null; readonly x0: number; readonly z0: number;
  constructor(readonly nr: number, readonly ix: number, readonly iz: number) { this.x0 = ix * LAP; this.z0 = iz * LAP; }
  hoogte(x: number, z: number) { const fx = clamp((x - this.x0) / STAP, 0, LN - 1.001), fz = clamp((z - this.z0) / STAP, 0, LN - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * LN + i, h = this.h; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + LN] * (1 - u) + h[k + LN + 1] * u) * v; }
}
export class Lappen {
  readonly alle: Lap[] = []; private vak: (Lap | null)[] = new Array(D * D).fill(null); versie = 0;
  constructor(readonly C: Continent) {}
  private sl(ix: number, iz: number) { return ix < -M0 || iz < -M0 || ix >= M0 || iz >= M0 ? -1 : (iz + M0) * D + ix + M0; }
  op(ix: number, iz: number): Lap | null { const k = this.sl(ix, iz); return k < 0 ? null : this.vak[k]; }
  bij(x: number, z: number): Lap | null { return this.op(Math.floor(x / LAP), Math.floor(z / LAP)); }
  get vol() { return this.alle.length >= LAP_MAX; }
  /** Ligt dit vak buiten het speelveld en op de kaart? */
  private kan(ix: number, iz: number) { const C = this.C, x = ix * LAP, z = iz * LAP; return !(x >= -HALF && x < HALF && z >= -HALF && z < HALF) && x >= C.x0 && z >= C.z0 && x + LAP <= C.x1 && z + LAP <= C.z1; }
  /** De lap op dit vak; wordt gemaakt als hij er nog niet is. */
  zeker(ix: number, iz: number): Lap | null {
    const er = this.op(ix, iz); if (er) return er; if (!this.kan(ix, iz) || this.vol) return null; const L = new Lap(this.alle.length, ix, iz), C = this.C, { h: G, nx, nz } = C, h = L.h, i0 = (L.x0 - C.x0) / CSTAP, j0 = (L.z0 - C.z0) / CSTAP, W = [0, 1, 2, 3].map(q => cub(q / F)), g = (i: number, j: number) => G[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)];
    // Vloeiend tussen de grove punten; langs de rand recht, zodat hij op de buren past.
    // Eerst langs x, dan langs z: dezelfde uitkomst als zestien buren per punt, maar een stuk vlugger.
    const RJ = Math.ceil((LN - 1) / F) + 4, rij = new Float64Array(RJ * LN); for (let r = 0; r < RJ; r++) { const J = j0 + r - 1; for (let i = 0; i < LN; i++) { const I = i0 + Math.floor(i / F), a = W[i % F]; let c = 0; for (let p = 0; p < 4; p++) c += g(I - 1 + p, J) * a[p]; rij[r * LN + i] = c; } }
    for (let j = 0; j < LN; j++) { const q = Math.floor(j / F), J = j0 + q, v = j % F, b = W[v], o = q * LN; for (let i = 0; i < LN; i++) { const I = i0 + Math.floor(i / F), u = i % F, r = Math.min(i, j, LN - 1 - i, LN - 1 - j) * STAP; if (r >= 24 && (u || v)) { h[j * LN + i] = rij[o + i] * b[0] + rij[o + LN + i] * b[1] + rij[o + 2 * LN + i] * b[2] + rij[o + 3 * LN + i] * b[3]; continue; } const t = smoothstep(0, 24, r), fu = u / F, fv = v / F; let y = (g(I, J) * (1 - fu) + g(I + 1, J) * fu) * (1 - fv) + (g(I, J + 1) * (1 - fu) + g(I + 1, J + 1) * fu) * fv; if (t > 0 && (u || v)) y = lerp(y, rij[o + i] * b[0] + rij[o + LN + i] * b[1] + rij[o + 2 * LN + i] * b[2] + rij[o + 3 * LN + i] * b[3], t); h[j * LN + i] = y; } }
    this.vak[this.sl(ix, iz)] = L; this.alle.push(L); this.naad(L); L.vuil = { x0: L.x0, z0: L.z0, x1: L.x0 + LAP, z1: L.z0 + LAP }; this.versie++; return L;
  }
  /** Neemt de rand over van buurlappen en van het speelveld. */
  private naad(L: Lap) { const K = this.C.kaart, rij = (f: (t: number) => number, uit: (x: number, z: number) => number | null, x: (t: number) => number, z: (t: number) => number) => { for (let t = 0; t < LN; t++) { const y = uit(x(t), z(t)); if (y !== null) L.h[f(t)] = y; } }; for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const B = this.op(L.ix + dx, L.iz + dz), k = dx ? (t: number) => t * LN + (dx > 0 ? LN - 1 : 0) : (t: number) => (dz > 0 ? LN - 1 : 0) * LN + t, x = dx ? () => L.x0 + (dx > 0 ? LAP : 0) : (t: number) => L.x0 + t * STAP, z = dx ? (t: number) => L.z0 + t * STAP : () => L.z0 + (dz > 0 ? LAP : 0); if (B) rij(k, (px, pz) => B.h[Math.round((pz - B.z0) / STAP) * LN + Math.round((px - B.x0) / STAP)], x, z); else rij(k, (px, pz) => Math.abs(px) <= HALF && Math.abs(pz) <= HALF ? K.h[Math.round((pz + HALF) / STAP) * N + Math.round((px + HALF) / STAP)] : null, x, z); } }
  /** Verandert de hoogte per punt binnen een rechthoek; maakt lappen aan waar dat nodig is. */
  bewerk(r: Rand, f: (x: number, z: number, h: number) => number): boolean {
    let anders = false; for (let iz = Math.floor(r.z0 / LAP); iz * LAP <= r.z1; iz++) for (let ix = Math.floor(r.x0 / LAP); ix * LAP <= r.x1; ix++) { const L = this.zeker(ix, iz); if (!L) continue; const c = (v: number, op: boolean) => clamp(op ? Math.floor(v / STAP) : Math.ceil(v / STAP), 0, LN - 1), i0 = c(r.x0 - L.x0, false), i1 = c(r.x1 - L.x0, true), j0 = c(r.z0 - L.z0, false), j1 = c(r.z1 - L.z0, true); let hier = false; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * LN + i, o = L.h[k], n = f(L.x0 + i * STAP, L.z0 + j * STAP, o); if (Math.abs(n - o) > 1e-3) { L.h[k] = n; hier = true; } } if (hier) { anders = true; this.raak(L, r); } } return anders;
  }
  /** Dit stuk moet opnieuw getekend worden. */
  raak(L: Lap, r: Rand) { const v = L.vuil; L.vuil = v ? { x0: Math.min(v.x0, r.x0), z0: Math.min(v.z0, r.z0), x1: Math.max(v.x1, r.x1), z1: Math.max(v.z1, r.z1) } : { ...r }; }
  raakGebied(r: Rand) { for (const L of this.alle) if (L.x0 <= r.x1 && L.x0 + LAP >= r.x0 && L.z0 <= r.z1 && L.z0 + LAP >= r.z0) this.raak(L, r); }

  // ─── Bewaren: hoogte in stapjes van 1 cm ───
  naarJson() { return this.alle.map(L => { const h = new Uint16Array(LN * LN); for (let k = 0; k < h.length; k++) h[k] = clamp(Math.round((L.h[k] + 20) * 100), 0, 65535); return { ix: L.ix, iz: L.iz, h }; }); }
  vanJson(j: { ix: number; iz: number; h: Uint16Array }[]) { for (const q of j) { const L = this.zeker(q.ix, q.iz); if (!L) continue; for (let k = 0; k < L.h.length; k++) L.h[k] = q.h[k] / 100 - 20; this.C.neem(L.vuil!); } }
}

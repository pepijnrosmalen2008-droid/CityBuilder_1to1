import { V2, clamp, dist2, lerp, puntTotLijnstuk, snijLijnstukken } from './math';
import { Kaart } from './kaart';

// ════════════════════════════════════════════════════════════════════════════════════
// WEGENNET
// Knopen met korte rechte wegvakken (bochten zijn rijen knopen). Een weg is dus beeld én netwerk:
// routes (A*), afstanden tot voorzieningen (Dijkstra) en drukte lopen over dezelfde graaf.
// ════════════════════════════════════════════════════════════════════════════════════

export type WegType = 'pad' | 'weg' | 'straat';
export interface WegInfo { naam: string; b: number; kosten: number; steen: number; snel: number; uitleg: string }
/** Breedte (m), kosten per 10 m, snelheid (m/s te voet; karren en ruiters schalen mee). */
export const WEGEN: Record<WegType, WegInfo> = {
  pad: { naam: 'Pad', b: 3.2, kosten: 2, steen: 0, snel: 1.15, uitleg: 'Aangestampte aarde. Goedkoop, maar traag voor karren.' },
  weg: { naam: 'Landweg', b: 4.6, kosten: 5, steen: 0, snel: 1.4, uitleg: 'Grind en karrensporen. Goed tussen dorpen en akkers.' },
  straat: { naam: 'Kasseistraat', b: 6, kosten: 12, steen: 2, snel: 1.7, uitleg: 'Kinderkopjes. Snel, verhoogt de grondwaarde.' },
};
export interface Knoop { id: number; x: number; z: number; y: number; wegen: number[] }
export interface Weg { id: number; a: number; b: number; type: WegType; L: number; naam: string; brug: boolean; /** Drukte: reizigers per speluur, voortschrijdend. */ druk: number }

const CEL = 48;
export class Wegennet {
  knopen = new Map<number, Knoop>();
  wegen = new Map<number, Weg>();
  private volg = 1;
  versie = 0;
  events: { soort: '+' | '-' | '~'; weg: Weg; a: V2; b: V2 }[] = [];
  private raster = new Map<number, Set<number>>();
  constructor(readonly kaart: Kaart) {}

  // ─── Ruimtelijk raster ───
  private cellen(a: V2, b: V2, m = 0) { const r: number[] = []; for (let i = Math.floor((Math.min(a.x, b.x) - m) / CEL); i <= Math.floor((Math.max(a.x, b.x) + m) / CEL); i++) for (let j = Math.floor((Math.min(a.z, b.z) - m) / CEL); j <= Math.floor((Math.max(a.z, b.z) + m) / CEL); j++) r.push((i + 512) * 1024 + j + 512); return r; }
  bijGebied(a: V2, b: V2, m = 0): Set<number> { const s = new Set<number>(); for (const c of this.cellen(a, b, m)) for (const w of this.raster.get(c) ?? []) s.add(w); return s; }
  private inRaster(w: Weg, erin: boolean) { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; for (const c of this.cellen(a, b)) { let s = this.raster.get(c); if (!s) this.raster.set(c, s = new Set()); if (erin) s.add(w.id); else s.delete(w.id); } }

  knoopBij(p: V2, r: number): Knoop | null { let best: Knoop | null = null, bd = r; for (const id of this.bijGebied(p, p, r)) { const w = this.wegen.get(id)!; for (const k of [w.a, w.b]) { const n = this.knopen.get(k)!, d = dist2(n, p); if (d < bd) { bd = d; best = n; } } } return best; }
  wegBij(p: V2, r: number): { weg: Weg; t: number; d: number; p: V2 } | null { let best: { weg: Weg; t: number; d: number; p: V2 } | null = null; for (const id of this.bijGebied(p, p, r)) { const w = this.wegen.get(id)!, a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!, q = puntTotLijnstuk(p, a, b); if (q.d < (best?.d ?? r)) best = { weg: w, t: q.t, d: q.d, p: { x: lerp(a.x, b.x, q.t), z: lerp(a.z, b.z, q.t) } }; } return best; }

  // ─── Bouwen ───
  private knoop(p: V2): Knoop { const k: Knoop = { id: this.volg++, x: p.x, z: p.z, y: this.dekHoogte(p), wegen: [] }; this.knopen.set(k.id, k); return k; }
  /** Hoogte van het wegdek: het terrein, of een brugdek boven water. */
  dekHoogte(p: V2) { const h = this.kaart.hoogte(p.x, p.z); return h < 1.6 ? 4.2 : h; }
  private leg(a: Knoop, b: Knoop, type: WegType, naam: string): Weg | null {
    if (a === b) return null; for (const id of a.wegen) { const w = this.wegen.get(id)!; if (w.a === b.id || w.b === b.id) { if (WEGEN[type].kosten > WEGEN[w.type].kosten) { w.type = type; this.events.push({ soort: '~', weg: w, a, b }); this.versie++; } return w; } }
    let brug = false; for (let t = 0; t <= 1; t += .25) if (this.kaart.hoogte(lerp(a.x, b.x, t), lerp(a.z, b.z, t)) < .9) brug = true;
    const w: Weg = { id: this.volg++, a: a.id, b: b.id, type, L: dist2(a, b), naam, brug, druk: 0 }; this.wegen.set(w.id, w); a.wegen.push(w.id); b.wegen.push(w.id); this.inRaster(w, true); this.versie++;
    if (!brug) this.kaart.strijk(a, b, a.y, b.y, WEGEN[type].b / 2 + 1); this.events.push({ soort: '+', weg: w, a, b }); return w;
  }
  private haalWeg(w: Weg) { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; this.inRaster(w, false); this.wegen.delete(w.id); this.versie++; this.events.push({ soort: '-', weg: w, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } }); for (const k of [a, b]) { k.wegen = k.wegen.filter(i => i !== w.id); if (!k.wegen.length) this.knopen.delete(k.id); } }
  splits(w: Weg, p: V2): Knoop { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; if (dist2(a, p) < 2.5) return a; if (dist2(b, p) < 2.5) return b; const k = this.knoop(p), t = w.type, n = w.naam; k.y = lerp(a.y, b.y, dist2(a, p) / w.L); this.haalWegStil(w, a, b); this.leg(a, k, t, n); this.leg(k, b, t, n); return k; }
  private haalWegStil(w: Weg, a: Knoop, b: Knoop) { this.inRaster(w, false); this.wegen.delete(w.id); this.events.push({ soort: '-', weg: w, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } }); a.wegen = a.wegen.filter(i => i !== w.id); b.wegen = b.wegen.filter(i => i !== w.id); }
  /** Ander wegdek op hetzelfde stuk. */
  zetType(id: number, type: WegType) { const w = this.wegen.get(id); if (!w || w.type === type) return; w.type = type; this.events.push({ soort: '~', weg: w, a: this.knopen.get(w.a)!, b: this.knopen.get(w.b)! }); this.versie++; }
  /** Alle stukken van kruispunt tot kruispunt waar dit stuk bij hoort. */
  streng(id: number): number[] { const w0 = this.wegen.get(id); if (!w0) return []; const uit = [id], S = new Set(uit); for (const k0 of [w0.a, w0.b]) { let w = w0, k = k0; for (;;) { const n = this.knopen.get(k)!; if (n.wegen.length !== 2) break; const v = this.wegen.get(n.wegen[0] === w.id ? n.wegen[1] : n.wegen[0])!; if (S.has(v.id) || v.type !== w0.type) break; S.add(v.id); uit.push(v.id); w = v; k = v.a === k ? v.b : v.a; } } return uit; }
  verwijder(id: number) { const w = this.wegen.get(id); if (w) this.haalWeg(w); }

  /** Punten vastklikken op knopen en wegen. */
  klik(p: V2, r = 7): { p: V2; op: 'knoop' | 'weg' | 'vrij' } { const k = this.knoopBij(p, r); if (k) return { p: { x: k.x, z: k.z }, op: 'knoop' }; const w = this.wegBij(p, r); if (w) return { p: w.p, op: 'weg' }; return { p, op: 'vrij' }; }
  /** Bemonster een kwadratische bocht (of rechte lijn) in stukken van ~14 m. */
  static lijn(a: V2, c: V2 | null, b: V2, stap = 14): V2[] { const L = c ? dist2(a, c) + dist2(c, b) : dist2(a, b), n = Math.max(1, Math.round(L / stap)), r: V2[] = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; r.push(c ? { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z } : { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }); } return r; }
  /** Kan deze lijn gebouwd worden? Geeft kosten en een reden als het niet kan. */
  keur(pts: V2[], type: WegType): { goud: number; steen: number; lengte: number; brug: number; fout: string | null } {
    let L = 0, brug = 0, fout: string | null = null; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = dist2(a, b); L += l; const gr = this.kaart.buiten(b.x, b.z, 8); if (gr) fout = gr; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; if (this.kaart.hoogte(m.x, m.z) < .9) brug += l; else if (l > 3 && Math.abs(this.dekHoogte(a) - this.dekHoogte(b)) / l > .55) fout = 'Te steil voor een weg'; }
    if (brug > 170) fout = 'Deze oversteek is te lang voor een brug'; if (L < 5) fout = 'Te kort'; const W = WEGEN[type]; return { goud: Math.round(L / 10 * W.kosten + brug * 3), steen: Math.round(L / 10 * W.steen + brug * .6), lengte: L, brug, fout };
  }
  /** Legt een lijn van punten aan: klikt vast, maakt kruispunten waar hij bestaande wegen snijdt. */
  bouw(pts: V2[], type: WegType, naam: string): Weg[] {
    const uit: Weg[] = []; let vorig = this.vast(pts[0]);
    for (let i = 1; i < pts.length; i++) {
      const doel = i === pts.length - 1 ? this.vast(pts[i]) : this.vastTussen(pts[i]); if (doel === vorig) continue;
      const snij: { t: number; k: Knoop }[] = []; for (const id of [...this.bijGebied(vorig, doel, 2)]) { const w = this.wegen.get(id); if (!w || w.a === vorig.id || w.b === vorig.id || w.a === doel.id || w.b === doel.id) continue; const t = snijLijnstukken(vorig, doel, this.knopen.get(w.a)!, this.knopen.get(w.b)!); if (t === null || t < .01 || t > .99) continue; const p = { x: lerp(vorig.x, doel.x, t), z: lerp(vorig.z, doel.z, t) }; snij.push({ t, k: this.splits(w, p) }); }
      snij.sort((a, b) => a.t - b.t); for (const s of snij) { if (s.k === vorig || s.k === doel) continue; const w = this.leg(vorig, s.k, type, naam); if (w) uit.push(w); vorig = s.k; } const w = this.leg(vorig, doel, type, naam); if (w) uit.push(w); vorig = doel;
    }
    return uit;
  }
  private vast(p: V2): Knoop { const k = this.knoopBij(p, 4.5); if (k) return k; const w = this.wegBij(p, 4.5); return w ? this.splits(w.weg, w.p) : this.knoop(p); }
  private vastTussen(p: V2): Knoop { return this.knoopBij(p, 3) ?? this.knoop(p); }

  // ─── Routes ───
  private kost(w: Weg) { const f = 1 + Math.min(1.2, w.druk / (WEGEN[w.type].b * 26)); return w.L / WEGEN[w.type].snel * f; }
  /** Dijkstra vanaf een of meer knopen; geeft reistijd in s per knoop, tot `max`. */
  afstanden(van: Iterable<number>, max: number, vooraf?: Map<number, number>): Map<number, number> {
    const D = new Map<number, number>(vooraf), H = new Hoop(); for (const k of van) if (this.knopen.has(k)) { D.set(k, 0); H.zet(k, 0); }
    while (H.n) { const [k, d] = H.pak(); if (d > (D.get(k) ?? 1e9) + 1e-6) continue; for (const wid of this.knopen.get(k)!.wegen) { const w = this.wegen.get(wid)!, o = w.a === k ? w.b : w.a, nd = d + this.kost(w); if (nd < max && nd < (D.get(o) ?? 1e9)) { D.set(o, nd); H.zet(o, nd); } } } return D;
  }
  /** Kortste route (A*): rij knopen van a naar b, of null. */
  route(a: number, b: number, maxStappen = 6000): number[] | null {
    const B = this.knopen.get(b); if (!B || !this.knopen.has(a)) return null; if (a === b) return [a]; const G = new Map<number, number>([[a, 0]]), van = new Map<number, number>(), H = new Hoop(), h = (k: number) => { const n = this.knopen.get(k)!; return Math.hypot(n.x - B.x, n.z - B.z) / 1.75; }; H.zet(a, h(a)); const klaar = new Set<number>();
    while (H.n && maxStappen--) { const [k] = H.pak(); if (k === b) { const r = [b]; let q = b; while (q !== a) { q = van.get(q)!; r.push(q); } return r.reverse(); } if (klaar.has(k)) continue; klaar.add(k); const g = G.get(k)!; for (const wid of this.knopen.get(k)!.wegen) { const w = this.wegen.get(wid)!, o = w.a === k ? w.b : w.a, ng = g + this.kost(w); if (ng < (G.get(o) ?? 1e9)) { G.set(o, ng); van.set(o, k); H.zet(o, ng + h(o)); } } } return null;
  }
  wegTussen(a: number, b: number): Weg | null { for (const id of this.knopen.get(a)?.wegen ?? []) { const w = this.wegen.get(id)!; if (w.a === b || w.b === b) return w; } return null; }

  naarJson() { return { v: this.volg, k: [...this.knopen.values()].map(k => [k.id, +k.x.toFixed(2), +k.z.toFixed(2), +k.y.toFixed(2)]), w: [...this.wegen.values()].map(w => [w.id, w.a, w.b, w.type, w.naam]) }; }
  vanJson(j: ReturnType<Wegennet['naarJson']>) { this.knopen.clear(); this.wegen.clear(); this.raster.clear(); this.volg = j.v; for (const [id, x, z, y] of j.k as number[][]) this.knopen.set(id, { id, x, z, y, wegen: [] }); for (const [id, a, b, type, naam] of j.w as [number, number, number, WegType, string][]) { const A = this.knopen.get(a)!, B = this.knopen.get(b)!; let brug = false; for (let t = 0; t <= 1; t += .25) if (this.kaart.hoogte(lerp(A.x, B.x, t), lerp(A.z, B.z, t)) < .9) brug = true; const w: Weg = { id, a, b, type, naam, L: dist2(A, B), brug, druk: 0 }; this.wegen.set(id, w); A.wegen.push(id); B.wegen.push(id); this.inRaster(w, true); } this.versie++; }
}

/** Kleine binaire hoop voor de routezoekers. */
class Hoop {
  private k: number[] = []; private p: number[] = [];
  get n() { return this.k.length; }
  zet(k: number, p: number) { let i = this.k.length; this.k.push(k); this.p.push(p); while (i) { const o = (i - 1) >> 1; if (this.p[o] <= p) break; this.k[i] = this.k[o]; this.p[i] = this.p[o]; i = o; } this.k[i] = k; this.p[i] = p; }
  pak(): [number, number] { const rk = this.k[0], rp = this.p[0], k = this.k.pop()!, p = this.p.pop()!, n = this.k.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && this.p[c + 1] < this.p[c]) c++; if (this.p[c] >= p) break; this.k[i] = this.k[c]; this.p[i] = this.p[c]; i = c; } this.k[i] = k; this.p[i] = p; } return [rk, rp]; }
}
export { clamp };

import { V2, clamp, dist2, lerp, puntTotLijnstuk, snijLijnstukken } from './math';
import { Kaart } from './kaart';
import type { Rand } from './kaart';
import { Baan, opBaan, profiel, REIK } from './grond';

// ════════════════════════════════════════════════════════════════════════════════════
// WEGENNET
// Knopen met korte rechte wegvakken (bochten zijn rijen knopen). Een weg is dus beeld én netwerk:
// routes (A*), afstanden tot voorzieningen (Dijkstra) en drukte lopen over dezelfde graaf.
// ════════════════════════════════════════════════════════════════════════════════════

export type WegType = 'pad' | 'weg' | 'straat';
export interface WegInfo { naam: string; b: number; kosten: number; steen: number; snel: number; /** Zo steil mag hij het liefst worden; op een steile berg moet het soms steiler. */ steil: number; uitleg: string }
/** Breedte (m), kosten per 10 m, snelheid (m/s te voet; karren en ruiters schalen mee). */
export const WEGEN: Record<WegType, WegInfo> = {
  pad: { naam: 'Pad', b: 3.2, kosten: 2, steen: 0, snel: 1.15, steil: .24, uitleg: 'Aangestampte aarde. Goedkoop, maar traag voor karren.' },
  weg: { naam: 'Landweg', b: 4.6, kosten: 5, steen: 0, snel: 1.4, steil: .17, uitleg: 'Grind en karrensporen. Goed tussen dorpen en akkers.' },
  straat: { naam: 'Kasseistraat', b: 6, kosten: 12, steen: 2, snel: 1.7, steil: .15, uitleg: 'Kinderkopjes. Snel, verhoogt de grondwaarde.' },
};
export interface Knoop { id: number; x: number; z: number; y: number; wegen: number[] }
export interface Weg { id: number; a: number; b: number; type: WegType; L: number; naam: string; brug: boolean; /** Drukte: reizigers per speluur, voortschrijdend. */ druk: number }

const CEL = 48; /** Steiler dan dit kan een kar niet op. */ export const TE_STEIL = .42; /** Op de centimeter, want zo wordt het bewaard. */ const cm = (y: number) => Math.round(y * 100) / 100;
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
  bijGebied(a: V2, b: V2, m = 0): Set<number> { const s = new Set<number>(); for (const c of this.cellen(a, b, m)) { const r = this.raster.get(c); if (r) for (const w of r) s.add(w); } return s; }
  private inRaster(w: Weg, erin: boolean) { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; for (const c of this.cellen(a, b)) { let s = this.raster.get(c); if (!s) this.raster.set(c, s = new Set()); if (erin) s.add(w.id); else s.delete(w.id); } }

  knoopBij(p: V2, r: number): Knoop | null { let best: Knoop | null = null, bd = r; for (const id of this.bijGebied(p, p, r)) { const w = this.wegen.get(id)!; for (const k of [w.a, w.b]) { const n = this.knopen.get(k)!, d = dist2(n, p); if (d < bd) { bd = d; best = n; } } } return best; }
  wegBij(p: V2, r: number): { weg: Weg; t: number; d: number; p: V2 } | null { let best: { weg: Weg; t: number; d: number; p: V2 } | null = null; for (const id of this.bijGebied(p, p, r)) { const w = this.wegen.get(id)!, a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!, q = puntTotLijnstuk(p, a, b); if (q.d < (best?.d ?? r)) best = { weg: w, t: q.t, d: q.d, p: { x: lerp(a.x, b.x, q.t), z: lerp(a.z, b.z, q.t) } }; } return best; }

  // ─── Bouwen ───
  private knoop(p: V2): Knoop { const k: Knoop = { id: this.volg++, x: p.x, z: p.z, y: this.dekHoogte(p), wegen: [] }; this.knopen.set(k.id, k); this.vers.add(k.id); return k; }
  /** Knopen die tijdens deze bouw gemaakt zijn en nog op hoogte gelegd moeten worden. */ private vers = new Set<number>();
  /** Hoogte van het wegdek: het terrein, of een brugdek boven water. */
  dekHoogte(p: V2) { const h = this.kaart.hoogte(p.x, p.z); return h < 1.6 ? 4.2 : h; }
  private leg(a: Knoop, b: Knoop, type: WegType, naam: string): Weg | null {
    if (a === b) return null; for (const id of a.wegen) { const w = this.wegen.get(id)!; if (w.a === b.id || w.b === b.id) { if (WEGEN[type].kosten > WEGEN[w.type].kosten) { w.type = type; this.events.push({ soort: '~', weg: w, a, b }); this.versie++; } return w; } }
    let brug = false; for (let t = 0; t <= 1; t += .25) if (this.kaart.hoogte(lerp(a.x, b.x, t), lerp(a.z, b.z, t)) < .9) brug = true;
    const w: Weg = { id: this.volg++, a: a.id, b: b.id, type, L: dist2(a, b), naam, brug, druk: 0 }; this.wegen.set(w.id, w); a.wegen.push(w.id); b.wegen.push(w.id); this.inRaster(w, true); this.versie++;
    this.events.push({ soort: '+', weg: w, a, b }); return w;
  }
  private haalWeg(w: Weg) { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; this.inRaster(w, false); this.wegen.delete(w.id); this.versie++; this.events.push({ soort: '-', weg: w, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } }); for (const k of [a, b]) { k.wegen = k.wegen.filter(i => i !== w.id); if (!k.wegen.length) this.knopen.delete(k.id); } }
  splits(w: Weg, p: V2): Knoop { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; if (dist2(a, p) < 2.5) return a; if (dist2(b, p) < 2.5) return b; const k = this.knoop(p), t = w.type, n = w.naam, ux = (b.x - a.x) / w.L, uz = (b.z - a.z) / w.L, ga = this.vlak(a), gb = this.vlak(b), f = dist2(a, p) / w.L; k.y = cm(w.brug ? lerp(a.y, b.y, f) : opBaan(a.y, b.y, ga.x * ux + ga.z * uz, gb.x * ux + gb.z * uz, w.L, f)); this.vers.delete(k.id); this.haalWegStil(w, a, b); this.leg(a, k, t, n); this.leg(k, b, t, n); return k; }
  private haalWegStil(w: Weg, a: Knoop, b: Knoop) { this.inRaster(w, false); this.wegen.delete(w.id); this.events.push({ soort: '-', weg: w, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } }); a.wegen = a.wegen.filter(i => i !== w.id); b.wegen = b.wegen.filter(i => i !== w.id); }
  /** Ander wegdek op hetzelfde stuk. */
  zetType(id: number, type: WegType) { const w = this.wegen.get(id); if (!w || w.type === type) return; w.type = type; this.events.push({ soort: '~', weg: w, a: this.knopen.get(w.a)!, b: this.knopen.get(w.b)! }); this.versie++; }
  /** Alle stukken van kruispunt tot kruispunt waar dit stuk bij hoort. */
  streng(id: number): number[] { const w0 = this.wegen.get(id); if (!w0) return []; const uit = [id], S = new Set(uit); for (const k0 of [w0.a, w0.b]) { let w = w0, k = k0; for (;;) { const n = this.knopen.get(k)!; if (n.wegen.length !== 2) break; const v = this.wegen.get(n.wegen[0] === w.id ? n.wegen[1] : n.wegen[0])!; if (S.has(v.id) || v.type !== w0.type) break; S.add(v.id); uit.push(v.id); w = v; k = v.a === k ? v.b : v.a; } } return uit; }
  verwijder(id: number) { const w = this.wegen.get(id); if (!w) return; const r = this.omtrek([this.knopen.get(w.a)!, this.knopen.get(w.b)!]); this.haalWeg(w); this.kaart.hervorm(r); }

  /** Punten vastklikken op knopen en wegen. */
  klik(p: V2, r = 7): { p: V2; op: 'knoop' | 'weg' | 'vrij' } { const k = this.knoopBij(p, r); if (k) return { p: { x: k.x, z: k.z }, op: 'knoop' }; const w = this.wegBij(p, r); if (w) return { p: w.p, op: 'weg' }; return { p, op: 'vrij' }; }
  /** Bemonster een kwadratische bocht (of rechte lijn) in stukken van ~14 m. */
  static lijn(a: V2, c: V2 | null, b: V2, stap = 14): V2[] { const L = c ? dist2(a, c) + dist2(c, b) : dist2(a, b), n = Math.max(1, Math.round(L / stap)), r: V2[] = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; r.push(c ? { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z } : { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }); } return r; }
  /** Kan deze lijn gebouwd worden? Geeft kosten en een reden als het niet kan. */
  keur(pts: V2[], type: WegType): { goud: number; steen: number; lengte: number; brug: number; /** Steilste stuk na het gladstrijken. */ steil: number; fout: string | null } {
    let L = 0, brug = 0, fout: string | null = null, steil = 0; const s = [0], t: number[] = [], vast: boolean[] = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], h = this.kaart.hoogte(p.x, p.z); t.push(h < 1.6 ? 4.2 : h); vast.push(h < 1.6); if (i) s.push(s[i - 1] + dist2(pts[i - 1], p)); }
    const y = pts.length > 2 ? profiel(s, t, vast, WEGEN[type].steil) : t; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = dist2(a, b); L += l; const gr = this.kaart.buiten(b.x, b.z, 8); if (gr) fout = gr; if (this.kaart.hoogte((a.x + b.x) / 2, (a.z + b.z) / 2) < .9) brug += l; else if (l > 3) steil = Math.max(steil, Math.abs(y[i + 1] - y[i]) / l); } if (steil > TE_STEIL) fout ??= 'Te steil voor een weg. Maak eerst een helling bij Landschap';
    if (brug > 170) fout = 'Deze oversteek is te lang voor een brug'; if (L < 5) fout = 'Te kort'; const W = WEGEN[type]; return { goud: Math.round(L / 10 * W.kosten + brug * 3), steen: Math.round(L / 10 * W.steen + brug * .6), lengte: L, brug, steil, fout };
  }
  /** Legt een lijn van punten aan: klikt vast, maakt kruispunten waar hij bestaande wegen snijdt. */
  bouw(pts: V2[], type: WegType, naam: string): Weg[] {
    this.vers.clear(); const uit: Weg[] = []; let vorig = this.vast(pts[0]); const rij = [vorig];
    for (let i = 1; i < pts.length; i++) {
      const doel = i === pts.length - 1 ? this.vast(pts[i]) : this.vastTussen(pts[i]); if (doel === vorig) continue;
      const snij: { t: number; k: Knoop }[] = []; for (const id of [...this.bijGebied(vorig, doel, 2)]) { const w = this.wegen.get(id); if (!w || w.a === vorig.id || w.b === vorig.id || w.a === doel.id || w.b === doel.id) continue; const t = snijLijnstukken(vorig, doel, this.knopen.get(w.a)!, this.knopen.get(w.b)!); if (t === null || t < .01 || t > .99) continue; const p = { x: lerp(vorig.x, doel.x, t), z: lerp(vorig.z, doel.z, t) }; snij.push({ t, k: this.splits(w, p) }); }
      snij.sort((a, b) => a.t - b.t); for (const s of snij) { if (s.k === vorig || s.k === doel) continue; const w = this.leg(vorig, s.k, type, naam); if (w) uit.push(w); rij.push(vorig = s.k); } const w = this.leg(vorig, doel, type, naam); if (w) uit.push(w); rij.push(vorig = doel);
    }
    this.opHoogte(rij, type); this.kaart.hervorm(this.omtrek(rij)); return uit;
  }
  private vast(p: V2): Knoop { const k = this.knoopBij(p, 4.5); if (k) return k; const w = this.wegBij(p, 4.5); return w ? this.splits(w.weg, w.p) : this.knoop(p); }
  private vastTussen(p: V2): Knoop { return this.knoopBij(p, 3) ?? this.knoop(p); }

  // ─── Hoogte ───
  /** Legt de nieuwe knopen van een weg op een glad lengteprofiel. Wat er al lag blijft liggen waar het ligt. */
  private opHoogte(rij: Knoop[], type: WegType) {
    const K = this.kaart; if (!K.vormers || rij.length < 2) return; const s = [0], t: number[] = [], vast: boolean[] = [], w: number[] = []; for (let i = 0; i < rij.length; i++) {
      const k = rij[i], a = rij[Math.max(0, i - 1)], b = rij[Math.min(rij.length - 1, i + 1)], L = dist2(a, b) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, nat = K.hoogte(k.x, k.z) < 1.6, ligt = !this.vers.has(k.id) || nat || k.wegen.every(q => this.wegen.get(q)!.brug); if (i) s.push(s[i - 1] + Math.max(.5, dist2(rij[i - 1], k))); vast.push(ligt); w.push(1); if (ligt) { t.push(k.y); continue; }
      /* het gemiddelde van de grond eromheen telt, niet de ene kluit waar de knoop op valt */ let h = 0, n = 0; for (const [l, d, g] of [[0, 0, 2], [0, 3, 1], [0, -3, 1], [5, 0, 1], [-5, 0, 1]]) { const y = K.hoogte(k.x + ux * l - uz * d, k.z + uz * l + ux * d); if (y > 1.2) { h += y * g; n += g; } } let y = n ? Math.max(1.6, h / n) : k.y;
      /* langs bestaande huizen blijft de straat ter hoogte van de drempel */ for (const g of K.vormers.voeten({ x0: k.x - 14, z0: k.z - 14, x1: k.x + 14, z1: k.z + 14 })) { const c = Math.cos(g.rot), q = Math.sin(g.rot), dx = k.x - g.x, dz = k.z - g.z, d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * q) - g.b), Math.max(0, Math.abs(dx * q + dz * c) - g.d)); if (d < 9) { y = lerp(y, g.y - .12, .6); w[i] = 2.5; } } t.push(y);
    }
    const y = profiel(s, t, vast, WEGEN[type].steil, w); rij.forEach((k, i) => { if (!vast[i]) k.y = cm(y[i]); });
  }
  /** Legt het hele net opnieuw op het land, de hoofdwegen eerst: voor een spel dat bewaard is toen wegen nog los op de grond lagen. */
  herleg(vast: (k: Knoop) => boolean) {
    this.vers.clear(); for (const k of this.knopen.values()) if (!vast(k) && !k.wegen.some(q => this.wegen.get(q)!.brug)) this.vers.add(k.id); const gehad = new Set<number>(), rijen: { rij: Knoop[]; type: WegType; L: number }[] = [], ander = (w: Weg, k: Knoop) => this.knopen.get(w.a === k.id ? w.b : w.a)!;
    const verder = (k: Knoop, van: Weg): Weg | null => { const o = ander(van, k); let best: Weg | null = null, bc = .7; for (const id of k.wegen) { const w = this.wegen.get(id)!; if (gehad.has(id) || w.brug || w.type !== van.type) continue; const n = ander(w, k), c = ((n.x - k.x) * (k.x - o.x) + (n.z - k.z) * (k.z - o.z)) / (w.L * van.L || 1); if (c > bc) { bc = c; best = w; } } return best; };
    for (const w of this.wegen.values()) { if (gehad.has(w.id) || w.brug) continue; gehad.add(w.id); const rij = [this.knopen.get(w.a)!, this.knopen.get(w.b)!], in_ = new Set(rij); let L = w.L; for (const achter of [true, false]) { let k = achter ? rij[rij.length - 1] : rij[0], v = w; for (;;) { const n = verder(k, v); if (!n) break; gehad.add(n.id); k = ander(n, k); if (in_.has(k)) break; in_.add(k); if (achter) rij.push(k); else rij.unshift(k); L += n.L; v = n; } } rijen.push({ rij, type: w.type, L }); }
    rijen.sort((a, b) => WEGEN[a.type].steil - WEGEN[b.type].steil || b.L - a.L); for (const r of rijen) { this.opHoogte(r.rij, r.type); for (const k of r.rij) this.vers.delete(k.id); } this.vers.clear(); this.versie++;
  }
  /** Hoe de grond op een knoop helt: het vlak dat het best langs alle wegen past die erop uitkomen. Zo liggen kruispunten vlak en lopen wegen zonder knik door. */
  private vlak(k: Knoop): V2 { let a = .04, b = 0, c = .04, p = 0, q = 0; for (const id of k.wegen) { const w = this.wegen.get(id)!; if (w.brug) continue; const o = this.knopen.get(w.a === k.id ? w.b : w.a)!, x = (o.x - k.x) / w.L, z = (o.z - k.z) / w.L, s = (o.y - k.y) / Math.max(4, w.L); a += x * x; b += x * z; c += z * z; p += x * s; q += z * s; } const D = a * c - b * b, gx = (p * c - q * b) / D, gz = (q * a - p * b) / D, l = Math.hypot(gx, gz), f = l > .5 ? .5 / l : 1; return { x: gx * f, z: gz * f }; }
  /** Alles waar de grond verandert als deze knopen verschuiven. */
  private omtrek(rij: Iterable<Knoop>): Rand { const r: Rand = { x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }, zet = (k: V2) => { r.x0 = Math.min(r.x0, k.x); r.z0 = Math.min(r.z0, k.z); r.x1 = Math.max(r.x1, k.x); r.z1 = Math.max(r.z1, k.z); }; for (const k of rij) { zet(k); for (const i of k.wegen) { const w = this.wegen.get(i)!, o = this.knopen.get(w.a === k.id ? w.b : w.a)!; zet(o); for (const j of o.wegen) { const v = this.wegen.get(j)!; zet(this.knopen.get(v.a === o.id ? v.b : v.a)!); } } } const m = REIK + 7; return { x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m }; }
  /** Het wegdek als stuk baan, met de helling aan beide einden. */
  baan(w: Weg): Baan { const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!, ux = (b.x - a.x) / w.L, uz = (b.z - a.z) / w.L, p = this.vlak(a), q = this.vlak(b); return { ax: a.x, az: a.z, bx: b.x, bz: b.z, ya: a.y, yb: b.y, sa: p.x * ux + p.z * uz, sb: q.x * ux + q.z * uz, br: WEGEN[w.type].b / 2 }; }
  /** Hoogte van het wegdek op een stuk weg (t van 0 tot 1). */
  dek(w: Weg, t: number) { const q = this.baan(w); return w.brug ? lerp(q.ya, q.yb, t) : opBaan(q.ya, q.yb, q.sa, q.sb, w.L, t); }
  /** Alle wegen die de grond in dit gebied vormen. */
  banen(r: Rand): Baan[] { const m = REIK + 6, uit: Baan[] = []; for (const id of [...this.bijGebied({ x: r.x0, z: r.z0 }, { x: r.x1, z: r.z1 }, m)].sort((a, b) => a - b)) { const w = this.wegen.get(id)!; if (w.brug) continue; const a = this.knopen.get(w.a)!, b = this.knopen.get(w.b)!; if (Math.max(a.x, b.x) < r.x0 - m || Math.min(a.x, b.x) > r.x1 + m || Math.max(a.z, b.z) < r.z0 - m || Math.min(a.z, b.z) > r.z1 + m) continue; uit.push(this.baan(w)); } return uit; }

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

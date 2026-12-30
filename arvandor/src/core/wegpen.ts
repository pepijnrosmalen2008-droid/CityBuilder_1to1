import { DIEP } from './kavels';
import { V2, dist2 } from './math';
import { WEGEN, WegType, Wegennet } from './wegen';

// ════════════════════════════════════════════════════════════════════════════════════
// WEGPEN: wegen tekenen zoals in Cities: Skylines
// Een stand (recht, bocht, S-bocht, vloeiend, raster, ombouwen), vier vangers die elk aan of uit kunnen
// (wegen, hoeken, lengte, hulplijnen) en een aanwijzer die laat zien waaraan hij vastklikt.
// Weet niets van beeld of muis: punten erin, wegen en hulplijnen eruit.
// ════════════════════════════════════════════════════════════════════════════════════
export type Penstand = 'recht' | 'bocht' | 'dubbel' | 'vloeiend' | 'raster' | 'ombouw';
export type Vanger = 'weg' | 'hoek' | 'maat' | 'lijn';
export interface Hulplijn { p: V2; d: V2; soort: 'verlengde' | 'haaks' | 'naast' | 'hoek' }
export interface Vangst { p: V2; soort: 'knoop' | 'weg' | 'kruis' | 'lijn' | 'hoek' | 'vrij'; lijnen: Hulplijn[] }
/** Zoveel punten zet je voordat de weg er ligt. */
export const KLIKKEN: Record<Penstand, number> = { recht: 2, bocht: 3, dubbel: 4, vloeiend: 2, raster: 3, ombouw: 1 };
/** Lengtes klikken vast op hele kavels, zodat de gevels netjes uitkomen. */
export const KAVEL = 7.2;
const STAP = Math.PI / 12, NUL = 1e-6;
const min = (a: V2, b: V2) => ({ x: a.x - b.x, z: a.z - b.z }), eenheid = (d: V2) => { const l = Math.hypot(d.x, d.z) || 1; return { x: d.x / l, z: d.z / l }; }, plus = (a: V2, d: V2, t: number) => ({ x: a.x + d.x * t, z: a.z + d.z * t });
/** Hoek tussen twee richtingen, 0 tot 180 graden. */
export const hoekTussen = (a: V2, b: V2) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.z * b.z))) * 180 / Math.PI;

/** Verdeelt een kromme in gelijke stukken; waar hij scherp draait worden ze korter, zodat een bocht rond oogt. */
export function verdeel(f: (t: number) => V2, doel = KAVEL * 2): V2[] {
  const N = 64, P: V2[] = [], S = [0]; for (let i = 0; i <= N; i++) P.push(f(i / N)); for (let i = 1; i <= N; i++) S.push(S[i - 1] + dist2(P[i - 1], P[i])); const L = S[N]; if (L < 1) return [P[0], P[N]];
  let draai = 0; for (let i = 1; i < N; i++) { const a = eenheid(min(P[i], P[i - 1])), b = eenheid(min(P[i + 1], P[i])); draai += Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)); }
  const n = Math.max(1, Math.round(L / doel), Math.min(Math.floor(L / 6), Math.ceil(draai / .17))), uit: V2[] = [P[0]]; let j = 0; for (let i = 1; i < n; i++) { const s = L * i / n; while (S[j + 1] < s) j++; const t = (s - S[j]) / (S[j + 1] - S[j] || 1); uit.push({ x: P[j].x + (P[j + 1].x - P[j].x) * t, z: P[j].z + (P[j + 1].z - P[j].z) * t }); } uit.push(P[N]); return uit;
}
const recht = (a: V2, b: V2) => (t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const boog = (a: V2, c: V2, b: V2) => (t: number) => { const u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z }; };
const slinger = (a: V2, c: V2, e: V2, b: V2) => (t: number) => { const u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t; return { x: p * a.x + q * c.x + r * e.x + s * b.x, z: p * a.z + q * c.z + r * e.z + s * b.z }; };

export class Wegpen {
  stand: Penstand = 'recht'; type: WegType = 'weg'; vangt: Record<Vanger, boolean> = { weg: true, hoek: true, maat: true, lijn: true }; /** Zo dicht bij een weg klikt de aanwijzer vast (m); groter als je verder weg bent. */ r = 7; punten: V2[] = [];
  /** Richting van de weg waarop je aansluit; hoeken tellen vanaf hier. */ ref: V2 | null = null; /** Richting waarin een vloeiende weg doorloopt. */ raak: V2 | null = null;
  constructor(private net: () => Wegennet, /** Rijkswegen en straten van andere steden. */ private vreemd: (p: V2, r: number) => { x: number; z: number; ri?: V2 } | null = () => null) {}
  wis() { this.punten = []; this.ref = this.raak = null; this.vervolg = false; }
  /** Het eerste punt is vanzelf het eind van de vorige weg. */ private vervolg = false;
  /** Punten die de speler zelf zette; alleen die gaan één voor één terug. */ get gezet() { return this.punten.length - (this.vervolg ? 1 : 0); }
  /** Eén punt terug; waar als er iets te wissen viel. */
  terug() { if (!this.punten.length) return false; this.punten.pop(); if (!this.punten.length) this.wis(); else if (this.punten.length === 1) this.richt(this.punten[0]); return true; }

  /** Onthoudt hoe de weg loopt waar je begint. */
  private richt(p: V2) {
    this.ref = this.raak = null; const net = this.net(), k = net.knoopBij(p, .6); if (k?.wegen.length) { const w = net.wegen.get(k.wegen[0])!, o = net.knopen.get(w.a === k.id ? w.b : w.a)!, d = eenheid(min(k, o)); this.ref = d; if (k.wegen.length === 1) this.raak = d; return; }
    const w = net.wegBij(p, .6); if (w) { this.ref = eenheid(min(net.knopen.get(w.weg.b)!, net.knopen.get(w.weg.a)!)); return; } const v = this.vreemd(p, 1); if (v?.ri) this.ref = v.ri;
  }
  /** Hulplijnen van wegen in de buurt: het verlengde van een eind, haaks erop, en evenwijdig met plaats voor twee rijen kavels. */
  hulplijnen(p: V2, ver = 130): Hulplijn[] {
    const net = this.net(), uit: Hulplijn[] = [], K = new Set<number>(), erbij = (l: Hulplijn) => { if (!uit.some(u => Math.abs(u.d.x * l.d.z - u.d.z * l.d.x) < .02 && Math.abs((l.p.x - u.p.x) * u.d.z - (l.p.z - u.p.z) * u.d.x) < .8)) uit.push(l); };
    for (const id of net.bijGebied(p, p, ver)) { const w = net.wegen.get(id)!, a = net.knopen.get(w.a)!, b = net.knopen.get(w.b)!; K.add(w.a).add(w.b); if (w.L < 6 || Math.min(dist2(a, p), dist2(b, p)) > 75) continue; const d = eenheid(min(b, a)), n = { x: -d.z, z: d.x }, af = WEGEN[w.type].b / 2 + WEGEN[this.type].b / 2 + 2 * (DIEP + 1); for (const k of [1, -1]) erbij({ p: plus(a, n, af * k), d, soort: 'naast' }); }
    for (const id of K) { const k = net.knopen.get(id)!; if (k.wegen.length === 2 || dist2(k, p) > ver) continue; for (const wi of k.wegen) { const w = net.wegen.get(wi)!, o = net.knopen.get(w.a === id ? w.b : w.a)!, d = eenheid(min(k, o)); erbij({ p: k, d, soort: 'verlengde' }); erbij({ p: k, d: { x: -d.z, z: d.x }, soort: 'haaks' }); } } return uit;
  }
  /** Waar de aanwijzer aan vastklikt. Volgorde: kruispunt, weg, kruising van hulplijnen, hulplijn, hoek en lengte. */
  vang(p: V2): Vangst {
    const net = this.net(), V = this.vangt, los = (q: V2, soort: Vangst['soort'], lijnen: Hulplijn[] = []): Vangst => ({ p: { x: q.x, z: q.z }, soort, lijnen }), eind = this.eind;
    /* De diepte van een raster loopt altijd haaks op de eerste straat, om de twee rijen kavels. */ if (this.stand === 'raster' && this.punten.length === 2) { const [a, b] = this.punten, u = eenheid(min(b, a)), n = { x: -u.z, z: u.x }, h = (p.x - b.x) * n.x + (p.z - b.z) * n.z, d = 2 * (DIEP + 1) + WEGEN[this.type].b; return los(plus(b, n, Math.sign(h || 1) * Math.max(1, Math.min(12, Math.round(Math.abs(h) / d))) * d), 'hoek'); }
    if (V.weg && !(this.stand === 'raster' && this.punten.length)) { const k = net.knoopBij(p, this.r); if (k) return los(k, 'knoop'); const w = net.wegBij(p, this.r); if (w) return los(w.p, 'weg'); const o = this.vreemd(p, this.r); if (o) return los(o, 'weg'); }
    const L: Hulplijn[] = V.lijn ? this.hulplijnen(p) : [], basis = this.basis; if (eind && V.hoek) for (let i = 0; i < 12; i++) { const h = Math.atan2(basis.z, basis.x) + i * STAP; L.push({ p: eind, d: { x: Math.cos(h), z: Math.sin(h) }, soort: 'hoek' }); }
    const af = (l: Hulplijn) => Math.abs((p.x - l.p.x) * l.d.z - (p.z - l.p.z) * l.d.x), bij = L.map(l => ({ l, a: af(l) })).filter(q => q.a < this.r && !(eind && q.l.soort !== 'hoek' && dist2(q.l.p, eind) < NUL && V.hoek)).sort((a, b) => a.a - b.a).slice(0, 10); let best: { q: V2; d: number; l: Hulplijn[] } | null = null;
    for (let i = 0; i < bij.length; i++) for (let j = i + 1; j < bij.length; j++) { const A = bij[i].l, B = bij[j].l, den = A.d.x * B.d.z - A.d.z * B.d.x; if ((A.soort === 'hoek' && B.soort === 'hoek') || Math.abs(den) < .25) continue; const t = ((B.p.x - A.p.x) * B.d.z - (B.p.z - A.p.z) * B.d.x) / den, q = plus(A.p, A.d, t), d = dist2(q, p); if (d < this.r && (!best || d < best.d) && (!eind || dist2(q, eind) > 5)) best = { q, d, l: [A, B] }; } if (best) return los(best.q, 'kruis', best.l);
    const op = (l: Hulplijn, m: V2) => { const t = (m.x - l.p.x) * l.d.x + (m.z - l.p.z) * l.d.z; return l.soort === 'hoek' && V.maat ? plus(l.p, l.d, this.rond(t)) : plus(l.p, l.d, t); }, H = bij.find(q => q.l.soort !== 'hoek' && q.a < this.r * .7), G = bij.find(q => q.l.soort === 'hoek'); if (H) return los(op(H.l, p), 'lijn', [H.l]);
    if (G && eind && (G.a < this.r * .55 || G.a / Math.max(1, dist2(p, eind)) < .06)) return los(op(G.l, p), 'hoek', [G.l]);
    if (eind && V.maat) { const d = eenheid(min(p, eind)); return los(plus(eind, d, this.rond(dist2(p, eind))), 'vrij'); } return los(p, 'vrij');
  }
  /** Hele kavels; bij een bocht telt ook: even lang als het eerste been, dan is hij mooi rond. */
  private rond(t: number) { const P = this.punten; if (this.stand === 'bocht' && P.length === 2) { const g = dist2(P[0], P[1]); if (Math.abs(Math.abs(t) - g) < Math.max(4, this.r * .6)) return Math.sign(t) * g; } return Math.sign(t) * Math.max(KAVEL, Math.round(Math.abs(t) / KAVEL) * KAVEL); }
  /** Laatst gezette punt. */ get eind(): V2 | null { return this.punten[this.punten.length - 1] ?? null; }
  /** Nulrichting voor hoeken: het vorige been, of anders de weg waar je begon. */
  get basis(): V2 { const P = this.punten, n = P.length; return n > 1 ? eenheid(min(P[n - 1], P[n - 2])) : this.ref ?? { x: 1, z: 0 }; }

  /** Wat er komt te liggen als je hier klikt. Bij een raster zijn het meer wegen. */
  lijnen(p: V2): V2[][] {
    const P = this.punten, a = P[0]; if (!a || this.stand === 'ombouw') return []; const kort = dist2(P[P.length - 1], p) < 2; if (this.stand === 'raster') return P.length < 2 ? kort ? [] : [verdeel(recht(a, p))] : this.raster(p); if (this.stand === 'vloeiend') { const c = this.glad(p); return kort ? [] : [verdeel(c ? boog(a, c, p) : recht(a, p))]; }
    if (P.length === 1) return kort ? [] : [verdeel(recht(a, p))]; if (this.stand === 'bocht') return [verdeel(boog(a, P[1], p))]; if (P.length === 2) return [verdeel(boog(a, P[1], p))]; return [verdeel(slinger(a, P[1], P[2], p))];
  }
  /** Buigpunt waarmee een weg zonder knik verder loopt. */
  private glad(b: V2): V2 | null { const a = this.punten[0], r = this.raak; if (!r) return null; const d = min(b, a), L2 = d.x * d.x + d.z * d.z, t = r.x * d.x + r.z * d.z; if (L2 < 1 || t < Math.sqrt(L2) * .12) return null; return plus(a, r, Math.min(L2 / (2 * t), Math.sqrt(L2) * 1.2)); }
  /** Bouwblokken: langs de eerste lijn om de zes kavels een straat, in de diepte om de twee rijen kavels. */
  private raster(p: V2): V2[][] {
    const [a, b] = this.punten, u = eenheid(min(b, a)), n = { x: -u.z, z: u.x }, Lu = dist2(a, b), h = (p.x - a.x) * n.x + (p.z - a.z) * n.z, v = h < 0 ? { x: -n.x, z: -n.z } : n, br = WEGEN[this.type].b, du = 6 * KAVEL + br + 2, dv = 2 * (DIEP + 1) + br, nu = Math.max(1, Math.min(12, Math.round(Lu / du))), nv = Math.max(1, Math.min(12, Math.round(Math.abs(h) / dv))), uit: V2[][] = [], q = (i: number, j: number) => plus(plus(a, u, Lu * i / nu), v, dv * j);
    for (let j = 0; j <= nv; j++) { const l: V2[] = [q(0, j)]; for (let i = 0; i < nu; i++) l.push(...verdeel(recht(q(i, j), q(i + 1, j))).slice(1)); uit.push(l); } for (let i = 0; i <= nu; i++) { const l: V2[] = [q(i, 0)]; for (let j = 0; j < nv; j++) l.push(...verdeel(recht(q(i, j), q(i, j + 1))).slice(1)); uit.push(l); } return uit;
  }
  /** Zet een punt. Geeft de wegen die nu gelegd moeten worden, of null als er nog een punt bij moet. */
  zet(p: V2): V2[][] | null { if (!this.punten.length) { this.punten = [{ ...p }]; this.richt(p); return null; } if (dist2(this.eind!, p) < 2) return null; if (this.punten.length < KLIKKEN[this.stand] - 1) { this.punten.push({ ...p }); return null; } return this.lijnen(p); }
  /** De weg ligt er: ga door vanaf het eind, in de richting waarin hij aankwam. */
  verder(l: V2[][]) { if (this.stand === 'raster' || !l.length) { this.wis(); return; } const w = l[l.length - 1], n = w.length, d = eenheid(min(w[n - 1], w[n - 2])); this.punten = [{ ...w[n - 1] }]; this.ref = this.raak = d; this.vervolg = true; }
  /** Hoek met het vorige stuk en lengte, om erbij te schrijven. */
  maten(p: V2): { hoek: number | null; lengte: number } { const e = this.eind; if (!e) return { hoek: null, lengte: 0 }; const d = min(p, e), l = Math.hypot(d.x, d.z), heeft = this.punten.length > 1 || this.ref; return { hoek: l > 1 && heeft ? 180 - hoekTussen(this.basis, eenheid(d)) : null, lengte: l }; }
}

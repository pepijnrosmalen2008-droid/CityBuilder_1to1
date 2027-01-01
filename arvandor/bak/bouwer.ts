import { Laag, laagNr, MAAT, RAAM, STOF, DEEL } from '../src/render/lagen';
import type { Dak, Gat } from './fijn';

export type V = [number, number, number];
export const plus = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const min = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const maal = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
export const kruis = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const inp = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V) => Math.hypot(...a);
export const nrm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const meng = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const BAKSTEEN = laagNr('baksteen'), VER = laagNr('ver');
export interface O { tint?: number; deel?: number; w?: number | number[]; seg?: [number, number]; uv?: [number, number][]; uo?: number; vo?: number; gloed?: number; n?: V[]; ao?: number }
export type Kant = 'v' | 'a' | 'l' | 'r';

/** Verzamelt driehoeken met positie, normaal, uv (in textuurherhalingen) en extra's. +z = straatkant. */
export class Bouwer {
  p: number[] = []; n: number[] = []; uv: number[] = []; ex: number[] = []; w: number[] = []; aoVast: number[] = []; idx: number[] = [];
  private T: { o: V; c: number; s: number; f: number } = { o: [0, 0, 0], c: 1, s: 0, f: 1 };
  private stapel: typeof this.T[] = [];
  private z = 1; private dn = 0;
  /** Het fijnste niveau: niveau 0 met alles uit fijn.ts erbij. */
  fijn = false;
  /** Bouwstijl: 0 middeleeuws, 1 renaissance, 2 classicistisch, 3 vroege industrie. */
  stijl = 0; /** Baksteen in de eigen kleur van dit pand (zie `steenkleur` in bieb.ts). */ bont = false; /** Teken de straatkant even sober als de achterkant (binnenhoven en zijvleugels van een paleis). */ grof = false; /** Hoogte van de nok van het laatste huis in een latere stijl. */ nok = 0;
  /** Voert details uit met een eigen toevalsrij, alleen op het fijnste niveau. */
  detail(f: () => void) { if (!this.fijn) return; const z = this.z; this.z = (++this.dn * 48271 + 11) % 2147483647; this.rnd(); this.rnd(); f(); this.z = z; }
  /** Dakvlak en dakdetail, gezet door fijn.ts (anders verwijzen de bestanden in een kring). */
  static dak: { vlak(B: Bouwer, D: Dak, k: number): void; detail(B: Bouwer, D: Dak): void } | null = null;
  /** Landstreek (1 tot 5, zie landstreek.ts); 0 is Rivierland. */ volk = 0; /** Bouwstoffen die hier door andere vervangen worden. */ wissel: Partial<Record<Laag, Laag>> | null = null;
  constructor(readonly niv: number, seed = 1) { this.z = seed * 7919 + 13; }
  rnd() { this.z = (this.z * 16807) % 2147483647; return this.z / 2147483647; }
  tussen(a: number, b: number) { return a + (b - a) * this.rnd(); }

  /** Voert `f` uit in een verschoven, om y gedraaid en geschaald assenstelsel. */
  in(o: V, rot: number, f: () => void, schaal = 1) {
    const T = this.T; this.stapel.push(T);
    const w = this.wereld(o); const c = Math.cos(rot), s = Math.sin(rot);
    this.T = { o: w, c: T.c * c - T.s * s, s: T.s * c + T.c * s, f: T.f * schaal };
    f(); this.T = this.stapel.pop()!;
  }
  private wereld(v: V): V { const { o, c, s, f } = this.T; return [o[0] + (v[0] * c + v[2] * s) * f, o[1] + v[1] * f, o[2] + (-v[0] * s + v[2] * c) * f]; }
  private draai(v: V): V { const { c, s } = this.T; return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }

  /** Richting in het huidige assenstelsel. */
  richting(v: V): V { return this.draai(v); }
  punt(p: V, n: V, u: number, v: number, laag: number, o: O, i = 0) {
    this.p.push(...this.wereld(p)); this.n.push(...this.draai(n)); this.uv.push(u, v);
    this.ex.push(laag, o.deel ?? 0, Math.round((o.tint ?? 0) * 255), Math.round((o.gloed ?? (this.stijl && laag === laagNr('pleister') ? .25 /* glad gestuukt */ : this.bont && (laag === BAKSTEEN || laag === VER) ? .42 : 0)) * 255));
    this.w.push(Array.isArray(o.w) ? o.w[i] : o.w ?? 0); this.aoVast.push(o.ao ?? -1);
    return this.p.length / 3 - 1;
  }
  /** Vierhoek a-b-c-d, linksom gezien van buiten. UV in meters langs a→b en a→d, tenzij opgegeven. */
  vier(a: V, b: V, c: V, d: V, laag: Laag, o: O = {}) {
    laag = this.wissel?.[laag] ?? laag;
    const L = laagNr(laag), m = MAAT[laag], n0 = nrm(kruis(min(b, a), min(d, a))); const N = len(kruis(min(b, a), min(d, a))) < 1e-9 ? nrm(kruis(min(c, b), min(d, b))) : n0;
    const lu = len(min(b, a)), lu2 = len(min(c, d)), lv = len(min(d, a));
    const uv = o.uv ?? [[0, 0], [lu / m, 0], [(lu + lu2) / 2 / m, lv / m], [((lu - lu2) / 2) / m, lv / m]].map(([x, y]) => [x + (o.uo ?? 0), y + (o.vo ?? 0)] as [number, number]);
    const [su, sv] = o.seg ?? [1, 1], o0 = this.p.length / 3;
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
      const s = i / su, t = j / sv, P = meng(meng(a, b, s), meng(d, c, s), t);
      const u = (uv[0][0] * (1 - s) + uv[1][0] * s) * (1 - t) + (uv[3][0] * (1 - s) + uv[2][0] * s) * t, v = (uv[0][1] * (1 - s) + uv[1][1] * s) * (1 - t) + (uv[3][1] * (1 - s) + uv[2][1] * s) * t;
      let nn = N; if (o.n) nn = nrm(meng(meng(o.n[0], o.n[1], s), meng(o.n[3], o.n[2], s), t));
      let oo = o; if (Array.isArray(o.w)) { const W = o.w; oo = { ...o, w: (W[0] * (1 - s) + W[1] * s) * (1 - t) + (W[3] * (1 - s) + W[2] * s) * t }; }
      this.punt(P, nn, u, v, L, oo);
    }
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const q = o0 + j * (su + 1) + i; this.idx.push(q, q + 1, q + su + 2, q, q + su + 2, q + su + 1); }
  }
  drie(a: V, b: V, c: V, laag: Laag, o: O = {}) {
    laag = this.wissel?.[laag] ?? laag;
    const L = laagNr(laag), m = MAAT[laag], N = nrm(kruis(min(b, a), min(c, a))); const u = nrm(min(b, a)), v = kruis(N, u);
    const f = (p: V): [number, number] => [inp(min(p, a), u) / m + (o.uo ?? 0), inp(min(p, a), v) / m + (o.vo ?? 0)];
    const uv = o.uv ?? [f(a), f(b), f(c)], q = this.p.length / 3; [a, b, c].forEach((p, i) => this.punt(p, o.n?.[i] ?? N, uv[i][0], uv[i][1], L, o, i)); this.idx.push(q, q + 1, q + 2);
  }
  /** Rechtop blok; zonder = weg te laten vlakken (v a l r b o). */
  blok(cx: number, y: number, cz: number, b: number, h: number, d: number, laag: Laag, o: O & { zonder?: string; top?: Laag; seg?: [number, number] } = {}) {
    const x0 = cx - b / 2, x1 = cx + b / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y + h, w = o.zonder ?? 'o', vo = y / MAAT[laag];
    const oo = { ...o, vo };
    if (!w.includes('v')) this.vier([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], laag, oo);
    if (!w.includes('a')) this.vier([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], laag, oo);
    if (!w.includes('r')) this.vier([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], laag, oo);
    if (!w.includes('l')) this.vier([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], laag, oo);
    if (!w.includes('b')) this.vier([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o.top ?? laag, { ...o, seg: undefined });
    if (!w.includes('o')) this.vier([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], laag, { ...o, seg: undefined });
  }
  /** Balk tussen twee punten (vierkante doorsnede), nerf in de lengte. */
  balk(a: V, b: V, dik: number, laag: Laag = 'balk', o: O & { dik2?: number; kop?: boolean } = {}) {
    const as = nrm(min(b, a)), L = len(min(b, a)), m = MAAT[laag]; let u: V = Math.abs(as[1]) > .95 ? [1, 0, 0] : [0, 1, 0]; const s = nrm(kruis(u, as)); u = kruis(as, s); // s, u, as: rechtsdraaiend, zodat de vlakken naar buiten wijzen
    const h = dik / 2, k = (o.dik2 ?? dik) / 2, r = this.rnd();
    const P = (q: V, x: number, y: number): V => plus(q, plus(maal(s, x * h), maal(u, y * k)));
    const zijde = (x0: number, y0: number, x1: number, y1: number, i: number) => { const w = i * .23 + r; this.vier(P(a, x0, y0), P(a, x1, y1), P(b, x1, y1), P(b, x0, y0), laag, laag === 'stof' && o.uv ? o : { ...o, uv: [[w, 0], [w + dik / m, 0], [w + dik / m, L / m / 1.6], [w, L / m / 1.6]] }); };
    zijde(-1, -1, 1, -1, 0); zijde(1, -1, 1, 1, 1); zijde(1, 1, -1, 1, 2); zijde(-1, 1, -1, -1, 3);
    if (o.kop !== false) { this.vier(P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1), laag, o); this.vier(P(a, 1, -1), P(a, -1, -1), P(a, -1, 1), P(a, 1, 1), laag, o); }
  }
  /** Omwentelingsvorm: ringen van [straal, hoogte]; glad belicht. */
  draaibank(cx: number, cz: number, prof: [number, number][], n: number, laag: Laag, o: O & { vlak?: boolean; van?: number; tot?: number; ex?: number; uvak?: number } = {}) {
    laag = this.wissel?.[laag] ?? laag; const m = MAAT[laag], van = o.van ?? 0, tot = o.tot ?? Math.PI * 2, L = laagNr(laag), ex = o.ex ?? 1; let v = prof[0][1] / m;
    const rmax = Math.max(...prof.map(q => q[0])), rond = Math.max(1, Math.round((tot - van) * rmax / m));
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], h = Math.hypot(r1 - r0, y1 - y0); if (h < 1e-6) continue;
      const nr = (y1 - y0) / h, ny = -(r1 - r0) / h, o0 = this.p.length / 3, dv = h / m;
      for (let i = 0; i <= n; i++) {
        const a = van + (tot - van) * i / n, c = Math.sin(a), s = Math.cos(a), u = o.uvak !== undefined ? .5 : i / n * rond;
        const uu = o.uv ? o.uv[0][0] : u;
        this.punt([cx + c * r0 * ex, y0, cz + s * r0], nrm([c * nr, ny, s * nr]), uu, o.uv ? o.uv[0][1] : v, L, o); this.punt([cx + c * r1 * ex, y1, cz + s * r1], nrm([c * nr, ny, s * nr]), uu, o.uv ? o.uv[0][1] : v + dv, L, o);
      }
      for (let i = 0; i < n; i++) { const q = o0 + i * 2; if (r0 > 1e-4) this.idx.push(q, q + 2, q + 3); if (r1 > 1e-4) this.idx.push(q, q + 3, q + 1); else if (r0 <= 1e-4) this.idx.push(q, q + 3, q + 1); }
      v += dv;
    }
  }
  cil(cx: number, y: number, cz: number, r: number, h: number, n: number, laag: Laag, o: O & { r1?: number; dop?: Laag | false } = {}) {
    this.draaibank(cx, cz, [[r, y], [o.r1 ?? r, y + h]], n, laag, o);
    if (o.dop !== false) this.schijf(cx, y + h, cz, o.r1 ?? r, n, o.dop ?? laag, o);
  }
  schijf(cx: number, y: number, cz: number, r: number, n: number, laag: Laag, o: O = {}) {
    laag = this.wissel?.[laag] ?? laag; const m = MAAT[laag], L = laagNr(laag), c = this.punt([cx, y, cz], [0, 1, 0], o.uv?.[0][0] ?? 0, o.uv?.[0][1] ?? 0, L, o); const o0 = this.p.length / 3;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; this.punt([cx + x, y, cz + z], [0, 1, 0], o.uv?.[0][0] ?? x / m, o.uv?.[0][1] ?? z / m, L, o); }
    for (let i = 0; i < n; i++) this.idx.push(c, o0 + i, o0 + i + 1);
  }
  /** Raam/deur/bord uit de atlas op een wand. */
  raam(c: V, richting: number, b: number, h: number, soort: keyof typeof RAAM, o: O & { diep?: number } = {}) {
    const [k, r] = RAAM[soort], e = .004, u0 = k / 4 + e, u1 = (k + 1) / 4 - e, v1 = 1 - r / 4 - e, v0 = 1 - (r + 1) / 4 + e;
    this.in(c, richting, () => this.vier([-b / 2, 0, o.diep ?? .03], [b / 2, 0, o.diep ?? .03], [b / 2, h, o.diep ?? .03], [-b / 2, h, o.diep ?? .03], 'ramen', { ...o, uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] }));
  }
  /** Rond wiel uit de atlas, met een loopvlak: zijkanten op x ± d. */
  wiel(x: number, z: number, R: number, d: number, o: O = {}, band: () => O = () => this.kleur('staalDonker'), laag: Laag = 'stof') {
    const n = [14, 9, 7][this.niv], [k, r] = RAAM.wiel, uc = (k + .5) / 4, vc = 1 - (r + .5) / 4, ur = .125 - .004, L = laagNr('ramen');
    for (const f of [1, -1]) { const N: V = [f, 0, 0], c = this.punt([x + f * d, R, z], N, uc, vc, L, o), o0 = this.p.length / 3; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, s = Math.sin(a), q = Math.cos(a); this.punt([x + f * d, R + q * R, z + s * R], N, uc - f * s * ur, vc + q * ur, L, o); } for (let i = 0; i < n; i++) if (f > 0) this.idx.push(c, o0 + i, o0 + i + 1); else this.idx.push(c, o0 + i + 1, o0 + i); }
    for (let i = 0; i < n; i++) { const P = (j: number, w: number): V => { const a = j / n * Math.PI * 2; return [x + w, R + Math.cos(a) * R, z + Math.sin(a) * R]; }; this.vier(P(i, d), P(i, -d), P(i + 1, -d), P(i + 1, d), laag, band()); }
  }
  /** UV-midden van een effen kleur. */
  kleur(k: keyof typeof STOF): { uv: [number, number][] } { const i = 16 + STOF[k], u = (i % 8 + .5) / 8, v = 1 - (Math.floor(i / 8) + .5) / 8; const q: [number, number] = [u, v]; return { uv: [q, q, q, q] }; }
  /** Markiesstrepen: vak 0-3 (rood, blauw, groen, zand), herhaald over n banen. */
  streep(i: number): { uv: [number, number][] } { const u0 = i / 4 + .004, u1 = (i + 1) / 4 - .004; return { uv: [[u0, .76], [u1, .76], [u1, .99], [u0, .99]] }; }

  // ─── Daken ───
  /**
   * Zadeldak over breedte b (x) en diepte d (z). nok 'x' = nok evenwijdig aan de straat, 'z' = kop aan de straat.
   * Met overstek, windveren, en een licht doorgezakte nok.
   */
  zadel(b: number, d: number, y0: number, h: number, nok: 'x' | 'z', dak: Laag, gevel: Laag, o: { over?: number; kopover?: number; zak?: number; tint?: number; wolf?: number; gevelUV?: (x: number, y: number) => [number, number]; c?: [number, number]; gevelO?: O; /** Afdak zonder kamer eronder: het dak heeft dan ook een binnenkant. */ open?: boolean; /** Ramen in de topgevel, voor het reliëf eromheen. */ gaten?: Gat[]; /** De topgevels tekent iemand anders. */ kaal?: boolean } = {}) {
    const doe = (B: number, D: number) => { // nok langs z, lokaal; het dak ligt met zijn dikte óp de muur, zodat er geen balken doorheen steken
      const ym = y0; let y = ym + (this.niv < 2 && !o.open ? dak === 'riet' ? .24 : .1 : 0);
      const ov = o.over ?? .4, ko = o.kopover ?? .35, hb = B / 2, hd = D / 2, s = h / hb, yo = y - ov * s, X = hb + ov, Z = hd + ko, L = Math.hypot(X, h + ov * s), m = MAAT[dak];
      const zak = this.niv === 0 ? o.zak ?? .12 : 0, seg = this.niv === 0 ? 4 : 1, wolf = o.wolf ?? 0; const F = this.fijn ? Bouwer.dak : null, fD: Dak = { hb, hd, X, Z, yo, y, ym, h, s, dak, zak, e: wolf * h * .5 / s, dk: dak === 'riet' ? .32 : .13, gevel, g: o.gevelUV, gaten: o.gaten, open: o.open, tint: o.tint ?? 1 };
      for (const k of [1, -1]) {
        if (F) F.vlak(this, fD, k); else for (let i = 0; i < seg; i++) {
          const t0 = i / seg, t1 = (i + 1) / seg, z0 = Z - 2 * Z * t0, z1 = Z - 2 * Z * t1; const zk = (t: number) => zak * Math.sin(t * Math.PI);
          const inw = (z: number, t: number): number => { const e = wolf * (h * .5) / s; return t === 0 ? Z - e : t === 1 ? -Z + e : z; };
          const A: V = [k * X, yo - zk(t0) * .3, z0], Bq: V = [k * X, yo - zk(t1) * .3, z1], C: V = [0, y + h - zk(t1), inw(z1, t1)], Dq: V = [0, y + h - zk(t0), inw(z0, t0)];
          const uv = (p: V, vv: number): [number, number] => [(p[2] * -k) / m, vv];
          if (k > 0) this.vier(A, Bq, C, Dq, dak, { tint: o.tint ?? 1, uv: [uv(A, 0), uv(Bq, 0), uv(C, L / m), uv(Dq, L / m)], seg: this.niv === 0 ? [1, 2] : undefined });
          else this.vier(Bq, A, Dq, C, dak, { tint: o.tint ?? 1, uv: [uv(Bq, 0), uv(A, 0), uv(Dq, L / m), uv(C, L / m)], seg: this.niv === 0 ? [1, 2] : undefined });
        }
        // Onderkant van het overstek en dakrand (dikte).
        if (this.niv < 2) {
          const dk = dak === 'riet' ? .32 : .13;
          this.vier([k * X, yo - dk, k * Z], [k * X, yo - dk, -k * Z], [k * X, yo, -k * Z], [k * X, yo, k * Z], dak === 'riet' ? 'riet' : 'plankgrijs', { tint: .4 });
          this.vier([k * X, yo - dk, -Z * k], [k * X, yo - dk, Z * k], [k * hb, y - dk, Z * k], [k * hb, y - dk, -Z * k], 'plankgrijs');
          if (ko > .02) for (const e of [1, -1]) { // Onderkant van het overstek langs de kopgevel, evenwijdig aan het dakvlak.
            const t = wolf ? 1 - wolf * .5 : 1, P = (f: number, z: number): V => [k * X * (1 - f), yo - dk + (y + h - yo) * f, e * z], q: [V, V, V, V] = [P(0, hd - .02), P(0, Z), P(t, Z), P(t, hd - .02)]; if (k * e < 0) this.vier(q[1], q[0], q[3], q[2], 'plankgrijs', { tint: .4 }); else this.vier(q[0], q[1], q[2], q[3], 'plankgrijs', { tint: .4 });
          }
          for (const e of [1, -1]) { // Windveren langs de kopgevels.
            const zz = e * (Z + .01), top: V = [0, y + h + .04 - (wolf ? wolf * h * .5 : 0), zz], on: V = [k * X, yo - .02, zz], hv = Math.max(.22, dk + .02); const q = [on, top, [top[0], top[1] - hv - .06, zz] as V, [on[0], on[1] - hv, zz] as V] as [V, V, V, V];
            if (!wolf && !o.kaal) { if (k * e > 0) this.vier(q[3], q[0], q[1], q[2], 'balk'); else this.vier(q[2], q[1], q[0], q[3], 'balk'); }
          }
        }
      }
      if (wolf) for (const e of [1, -1]) { // Wolfseinden: afgeschuinde koppen.
        const yw = y + h * (1 - wolf * .5), xw = (y + h - yw) / s, zi = Z - wolf * h * .5 / s; const a: V = [e * xw * 1, yw - .02, e * Z], b2: V = [-e * xw, yw - .02, e * Z];
        void a; void b2; this.drie([-e * xw, yw, e * Z], [e * xw, yw, e * Z], [0, y + h, e * zi], dak, { tint: 1 });
        for (const k of [1, -1]) { const P: V = [k * X, yo, e * Z], Q: V = [k * xw, yw, e * Z], R: V = [0, y + h, e * zi]; if (k * e > 0) this.drie(P, R, Q, dak, { tint: 1 }); else this.drie(P, Q, R, dak, { tint: 1 }); } // de hoek tussen dakvlak en wolfseind
        if (this.niv < 2) { const dk = dak === 'riet' ? .32 : .13, A: V = [-e * xw, yw - dk, e * Z], C: V = [e * xw, yw - dk, e * Z]; this.vier(A, C, [e * xw, yw, e * Z], [-e * xw, yw, e * Z], dak === 'riet' ? 'riet' : 'plankgrijs', { tint: .4 }); this.vier([-e * xw, yw - dk, e * (hd - .02)], [e * xw, yw - dk, e * (hd - .02)], C, A, 'plankgrijs', { tint: .4 }); for (const k of [1, -1]) { const a: V = [k * X, yo - dk, e * Z], b: V = [k * xw, yw - dk, e * Z], c: V = [k * xw, yw, e * Z], d: V = [k * X, yo, e * Z]; if (k * e > 0) this.vier(a, d, c, b, dak === 'riet' ? 'riet' : 'plankgrijs', { tint: .4 }); else this.vier(d, a, b, c, dak === 'riet' ? 'riet' : 'plankgrijs', { tint: .4 }); } }
      }
      if (o.open) for (const k of [1, -1]) { const a: V = [k * hb, y - .02, k * hd], b: V = [k * hb, y - .02, -k * hd], c: V = [0, y + h - .1, -k * hd], d: V = [0, y + h - .1, k * hd]; this.vier(b, a, d, c, 'plankgrijs', { tint: 0 }); } if (o.open) for (const e of [1, -1]) this.drie([e * hb, y, e * (hd - .05)], [-e * hb, y, e * (hd - .05)], [0, y + h, e * (hd - .05)], 'plankgrijs', { tint: 0 });
      y = ym;
      // Kopgevels.
      const g = o.gevelUV; if (!o.kaal) for (const e of [1, -1]) { const A: V = [-e * hb, y, e * hd], C: V = [e * hb, y, e * hd], T: V = [0, y + h, e * hd]; const f = (p: V): [number, number] => g ? g(p[0] * e, p[1]) : [(p[0] * e) / MAAT[gevel], p[1] / MAAT[gevel]]; const yg = y + h * (1 - wolf * .5) + ko * s; if (wolf && yg < y + h) { const xg = (y + h - yg) / s, D: V = [e * xg, yg, e * hd], F: V = [-e * xg, yg, e * hd]; this.vier(A, C, D, F, gevel, { ...o.gevelO, ao: this.niv ? .8 : undefined, seg: this.niv ? undefined : [4, 4], uv: [f(A), f(C), f(D), f(F)] }); } else if (this.niv) this.drie(A, C, T, gevel, { ...o.gevelO, ao: .8, uv: [f(A), f(C), f(T)] }); else for (let j = 0, R = 5; j < R; j++) { /* in stroken, anders kleurt de schaduw onder de nok de hele gevel donker */ const P = (q: number, k: number): V => [k * hb * (1 - q / R), y + h * q / R, e * hd], a = P(j, -e), b = P(j, e), c = P(j + 1, e), d = P(j + 1, -e); if (j < R - 1) this.vier(a, b, c, d, gevel, { ...o.gevelO, seg: [4, 1], uv: [f(a), f(b), f(c), f(d)] }); else this.drie(a, b, T, gevel, { ...o.gevelO, uv: [f(a), f(b), f(T)] }); } }
      if (F) this.detail(() => F.detail(this, fD));
    };
    const [cx, cz] = o.c ?? [0, 0];
    if (nok === 'z') this.in([cx, 0, cz], 0, () => doe(b, d)); else this.in([cx, 0, cz], Math.PI / 2, () => doe(d, b));
  }
  /** Schilddak of tentdak (nok = lengte van de nok langs x). */
  schild(b: number, d: number, y: number, h: number, nok: number, dak: Laag, o: { over?: number; c?: [number, number]; tint?: number; knik?: number } = {}) {
    const ov = o.over ?? .4, m = MAAT[dak]; const [cx, cz] = o.c ?? [0, 0];
    this.in([cx, 0, cz], 0, () => {
      const hb = b / 2 + ov, hd = d / 2 + ov, n = nok / 2; const yo = y - .15;
      const lagen: [number, number, number, number][] = o.knik ? [[hb, hd, n, yo], [n + (hb - n) * .55, hd * .55, n, yo + h * o.knik], [n, .001, n, y + h]] : [[hb, hd, n, yo], [n, .001, n, y + h]];
      for (let i = 0; i + 1 < lagen.length; i++) {
        const [X0, Z0, , Y0] = lagen[i], [X1, Z1, , Y1] = lagen[i + 1]; const q = { tint: o.tint ?? 1 };
        const vl = (a: V, bb: V, c: V, dd: V) => { const L = len(min(meng(c, dd, .5), meng(a, bb, .5))) / m, w = len(min(bb, a)) / m, t = len(min(c, dd)) / m; this.vier(a, bb, c, dd, dak, { ...q, uv: [[-w / 2, 0], [w / 2, 0], [t / 2, L], [-t / 2, L]] }); };
        vl([-X0, Y0, Z0], [X0, Y0, Z0], [X1, Y1, Z1], [-X1, Y1, Z1]); vl([X0, Y0, -Z0], [-X0, Y0, -Z0], [-X1, Y1, -Z1], [X1, Y1, -Z1]);
        vl([X0, Y0, Z0], [X0, Y0, -Z0], [X1, Y1, -Z1], [X1, Y1, Z1]); vl([-X0, Y0, -Z0], [-X0, Y0, Z0], [-X1, Y1, Z1], [-X1, Y1, -Z1]);
      }
      if (this.niv < 2) this.vier([-hb, yo - .01, -hd], [hb, yo - .01, -hd], [hb, yo - .01, hd], [-hb, yo - .01, hd], 'plankgrijs');
    });
  }
  /** Kegeldak met uitgebogen voet (typisch voor kasteeltorens), bol en windvaan. */
  kegel(cx: number, y: number, cz: number, r: number, h: number, dak: Laag = 'lei', o: { vaan?: boolean; tint?: number; n?: number } = {}) {
    const n = o.n ?? [16, 10, 6][this.niv];
    this.draaibank(cx, cz, this.niv < 2 ? [[r * 1.0, y - .05], [r * 1.16, y - .12], [r * .86, y + h * .16], [r * .1, y + h * .93], [0, y + h]] : [[r * .84, y - .02], [r * 1.14, y - .1], [0, y + h]], n, dak, { tint: o.tint ?? 1 });
    if (o.vaan !== false && this.niv < 2) { this.balk([cx, y + h - .3, cz], [cx, y + h + 1.3, cz], .09, 'stof', { ...this.kleur('brons'), kop: false }); if (this.niv === 0) for (const e of [1, -1]) { const q: V[] = [[cx, y + h + .8, cz], [cx + .75, y + h + .86, cz], [cx + .7, y + h + 1.2, cz], [cx, y + h + 1.24, cz]]; if (e < 0) q.reverse(); this.vier(q[0], q[1], q[2], q[3], 'stof', { ...this.kleur('goud') }); } }
  }
  /** Kantelen langs een gesloten of open lijn van punten (buitenkant links van de looprichting = +normaal). */
  kantelen(pts: V[], dik: number, h: number, laag: Laag, o: { stap?: number; dicht?: boolean } = {}) {
    const st = o.stap ?? 1.7, L = o.dicht ? pts.length : pts.length - 1;
    for (let i = 0; i < L; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], l = len(min(b, a)), n = Math.max(1, Math.round(l / st)), r = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
      this.in(a, r, () => { const zij = o.dicht ? 'olr' : 'o'; this.blok(l / 2, 0, 0, l, h * .45, dik, laag, { zonder: zij }); if (this.niv < 2) for (let k = 0; k < n; k++) this.blok((k + .5) * l / n, h * .45, 0, l / n * .58, h * .55, dik, laag, { zonder: 'o' }); else this.blok(l / 2, h * .45, 0, l, h * .3, dik, laag, { zonder: zij }); });
    }
  }
}

// ─── Occlusie: stralen schieten tegen het model zelf en de grond ──────────────────────────────
class BVH {
  tri: Float32Array; order: Int32Array; nodes: { b: Float32Array; l: number; r: number; s: number; e: number }[] = [];
  constructor(p: number[], idx: number[]) {
    const n = idx.length / 3; this.tri = new Float32Array(n * 9); this.order = new Int32Array(n);
    for (let i = 0; i < n; i++) { this.order[i] = i; for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) this.tri[i * 9 + k * 3 + c] = p[idx[i * 3 + k] * 3 + c]; }
    this.bouw(0, n);
  }
  private bouw(s: number, e: number): number {
    const b = new Float32Array([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let i = s; i < e; i++) { const t = this.order[i] * 9; for (let k = 0; k < 9; k++) { const c = k % 3, v = this.tri[t + k]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } }
    const id = this.nodes.length; this.nodes.push({ b, l: -1, r: -1, s, e }); if (e - s <= 4) return id;
    const as = [0, 1, 2].sort((x, y) => (b[y + 3] - b[y]) - (b[x + 3] - b[x]))[0]; const c = (i: number) => this.tri[i * 9 + as] + this.tri[i * 9 + 3 + as] + this.tri[i * 9 + 6 + as];
    const stuk = Array.from(this.order.subarray(s, e)).sort((x, y) => c(x) - c(y)); this.order.set(stuk, s); const m = (s + e) >> 1; const l = this.bouw(s, m), r = this.bouw(m, e); this.nodes[id].l = l; this.nodes[id].r = r; return id;
  }
  /** Afstand tot het eerste geraakte vlak, of max. */
  straal(o: V, d: V, max: number): number {
    let best = max; const st = [0], T = this.tri; const iv = [1 / (d[0] || 1e-9), 1 / (d[1] || 1e-9), 1 / (d[2] || 1e-9)];
    while (st.length) {
      const n = this.nodes[st.pop()!], b = n.b; let t0 = 0, t1 = best;
      for (let k = 0; k < 3; k++) { let a = (b[k] - o[k]) * iv[k], c = (b[k + 3] - o[k]) * iv[k]; if (a > c) { const q = a; a = c; c = q; } if (a > t0) t0 = a; if (c < t1) t1 = c; } if (t0 > t1) continue;
      if (n.l >= 0) { st.push(n.l, n.r); continue; }
      for (let i = n.s; i < n.e; i++) {
        const t = this.order[i] * 9; const e1x = T[t + 3] - T[t], e1y = T[t + 4] - T[t + 1], e1z = T[t + 5] - T[t + 2], e2x = T[t + 6] - T[t], e2y = T[t + 7] - T[t + 1], e2z = T[t + 8] - T[t + 2];
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue; const f = 1 / det;
        const sx = o[0] - T[t], sy = o[1] - T[t + 1], sz = o[2] - T[t + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * f; if (v < 0 || u + v > 1) continue;
        const h = (e2x * qx + e2y * qy + e2z * qz) * f; if (h > 1e-3 && h < best) best = h;
      }
    }
    return best;
  }
}
const RICHT: V[] = Array.from({ length: 40 }, (_, i) => { const y = Math.sqrt((i + .5) / 40), r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
export function occlusie(doel: Bouwer, bron: { p: number[]; idx: number[] }, bereik: number, grond = true, los = .05, fijn = 40): Float32Array {
  const bvh = new BVH(bron.p, bron.idx), nv = doel.p.length / 3, uit = new Float32Array(nv), cache = new Map<string, number>();
  for (let i = 0; i < nv; i++) {
    if (doel.aoVast[i] >= 0) { uit[i] = doel.aoVast[i]; continue; }
    const p: V = [doel.p[i * 3], doel.p[i * 3 + 1], doel.p[i * 3 + 2]], n: V = [doel.n[i * 3], doel.n[i * 3 + 1], doel.n[i * 3 + 2]];
    const s = [...p, ...n].map(x => Math.round(x * fijn)).join(); const c = cache.get(s); if (c !== undefined) { uit[i] = c; continue; }
    const t: V = nrm(Math.abs(n[1]) < .9 ? kruis([0, 1, 0], n) : kruis([1, 0, 0], n)), b = kruis(n, t); const o = plus(p, maal(n, los)); let som = 0;
    for (const q of RICHT) { const d: V = [t[0] * q[0] + n[0] * q[1] + b[0] * q[2], t[1] * q[0] + n[1] * q[1] + b[1] * q[2], t[2] * q[0] + n[2] * q[1] + b[2] * q[2]]; let h = bvh.straal(o, d, bereik); if (grond && d[1] < -.02 && o[1] > 0) h = Math.min(h, Math.max(.6, -o[1] / d[1] * 1.8)); const x = Math.min(1, h / bereik); som += Math.pow(x, .7); }
    uit[i] = Math.min(1, .12 + .92 * som / RICHT.length); cache.set(s, uit[i]);
  }
  return uit;
}
export { DEEL, STOF, RAAM };

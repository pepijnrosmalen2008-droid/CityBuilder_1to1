import * as THREE from 'three';
import { isStuk } from '../core/eenheden';
import type { Gebouw } from '../core/gebouwen';
import { clamp } from '../core/math';
import { hash01 } from '../core/rng';
import type { Veldtocht } from '../simulatie/veldtocht';
import type { Wereld } from '../simulatie/wereld';
import type { Beeld } from './beeld';
import type { BelegBeeld } from './beleg';
import type { Fig, Groep } from './legers';
import { Deeltjes } from './slagbeeld';
import { modelNaam } from './stad';
import { DOET } from './strijd';

// ════════════════════════════════════════════════════════════════════════════════════
// BRAND IN BEELD
// Vlammen die uit het dak en de ramen slaan, vonken, een rookkolom die met de wind wegdrijft, en wat er
// gebeurt als het dak instort. Daarbij de mannen met fakkels die het aanstaken, en de torens die op hen schieten.
// Alleen de dichtstbijzijnde branden krijgen vlammen; van ver zie je rook. Alles zit in één tekenopdracht.
// Dit beeld verandert niets aan het spel; het leest alleen wat er is.
// ════════════════════════════════════════════════════════════════════════════════════

/** Deeltjes in het vat, branden met vlammen, rookkolommen van ver, mannen met een fakkel per groep, pijlen per toren. */
const VEEL = { laag: { vat: 360, vuur: 4, rook: 6, man: 6, pijl: 1, ver: 1100 }, midden: { vat: 900, vuur: 8, rook: 10, man: 9, pijl: 1, ver: 1900 }, hoog: { vat: 2000, vuur: 15, rook: 18, man: 14, pijl: 2, ver: 2800 }, ultra: { vat: 3000, vuur: 20, rook: 24, man: 18, pijl: 2, ver: 3200 } };
/** Zo laat staan de mannen er nog bij nadat het huis vlam vatte. */ const NATIJD = 5;

interface Haard { g: Gebouw; w: Wereld; af: number; /** Maat van de grond en hoogte van het model. */ b: number; d: number; h: number; nr: number; t: [number, number, number]; dicht: boolean; /** Waar het vuur zit: plekken op het dak, van de eerste vonk af naar buiten, en plekken bij ramen en deuren. */ zit?: { dak: Plek[]; raam: Plek[] } }
type Plek = [x: number, y: number, z: number];
interface Klus { g: Gebouw; w: Wereld; tot: number; plek: { x: number; z: number; rot: number }[] }

export class BrandBeeld {
  private haarden: Haard[] = []; private oud = new Map<number, Haard>(); private staat = new WeakMap<Gebouw, string>(); private deel: Deeltjes | null = null; private stil = 0; private t = 0; private kijkT = 1; private klus = new Map<number, Klus>(); private bezet = new WeakSet<Fig>(); private schotT = new Map<number, number>();
  constructor(private B: Beeld, private v: Veldtocht, private groepen: Map<number, Groep>, private y: (x: number, z: number) => number, private beleg: BelegBeeld) {}
  private get veel() { return VEEL[this.B.q.stand]; }
  private get D() { if (!this.deel) this.deel = new Deeltjes(this.B, this.veel.vat, Math.round(this.veel.vat * .55)); this.stil = 0; return this.deel; }
  private maat(g: Gebouw, w: Wereld) { const nr = this.B.bieb.nr.get(modelNaam(this.B.bieb, g, w.stijl)), m = w.maten(g.type, g.model); return { b: Math.min(m.b, 30), d: Math.min(m.d, 26), h: nr === undefined ? 6 : this.B.bieb.info[nr].h, nr: nr ?? -1 }; }
  /** Zoekt op het model zelf waar vlammen uit kunnen slaan, zodat ze op de pannen staan en niet erboven zweven. Vanaf de plek waar het begon kruipt het vuur over het dak. */
  private zoekPlek(h: Haard) {
    const z = h.zit = { dak: [] as Plek[], raam: [] as Plek[] }, id = h.g.id; if (h.nr < 0) { z.dak.push([0, h.h * .6, 0]); return z; } const K = this.B.bieb.hoogteKaart(h.nr), op = (x: number, zz: number) => { const i = Math.round((x + K.R) / K.c), j = Math.round((zz + K.R) / K.c); return i < 0 || j < 0 || i >= K.n || j >= K.n ? -99 : K.echt[j * K.n + i]; };
    /* het middelste van negen vakjes: een schoorsteen of windvaan telt zo niet mee */ const dak = (x: number, zz: number) => { const L: number[] = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) L.push(op(x + a * K.c, zz + b * K.c)); return L.sort((a, b) => a - b)[4]; }, B = Math.min(h.b / 2, K.R), D = Math.min(h.d / 2, K.R);
    const hoog = Math.max(1, ...Array.from({ length: 30 }, (_, i) => dak((hash01(id, i, 84) - .5) * 2 * B, (hash01(id, i, 85) - .5) * 2 * D))); for (let i = 0; i < 70 && z.dak.length < 16; i++) { const x = (hash01(id, i, 84) - .5) * 2 * B, q = (hash01(id, i, 85) - .5) * 2 * D, y = dak(x, q); if (y > hoog * .42 && (i > 40 || !z.dak.some(p => Math.hypot(p[0] - x, p[2] - q) < 1.3))) z.dak.push([x, y, q]); } if (!z.dak.length) z.dak.push([0, hoog > 1 ? hoog * .8 : h.h * .6, 0]); const [o] = z.dak; z.dak.sort((a, b) => Math.hypot(a[0] - o[0], a[2] - o[2]) - Math.hypot(b[0] - o[0], b[2] - o[2]));
    for (let i = 0; i < 24 && z.raam.length < 7; i++) { const lang = hash01(id, i, 86) < .6, kant = hash01(id, i, 87) < .5 ? 1 : -1, u = (hash01(id, i, 88) - .5) * 1.5 * (lang ? B : D); for (let r = lang ? D : B; r > .8; r -= K.c * .5) { const [x, q] = lang ? [u, kant * r] : [kant * r, u], y = op(x, q); if (y < 2.4) continue; const r2 = r + K.c * .55; z.raam.push([lang ? u : kant * r2, Math.min(y * .8, 1.5 + Math.floor(hash01(id, i, 89) * Math.max(1, Math.floor(y / 2.9))) * 2.6), lang ? kant * r2 : u]); break; } } return z;
  }

  // ─── Waar het brandt ───
  private zoek(oog: THREE.Vector3) {
    const L: Haard[] = [], V = this.veel, k = this.B.kijk; for (const w of [this.v.rijk.w, ...[...this.v.gebouwd()].map(q => q.w)]) for (const id of w.br.kapot) {
      const g = w.gebouwen.get(id); if (!g) continue; const was = this.staat.get(g), af = Math.hypot(g.x - oog.x, oog.y - g.y, g.z - oog.z); this.staat.set(g, g.staat); if (g.staat === 'puin' && was && was !== 'puin' && af < 1100) this.instort(g, w, af); if (g.staat !== 'brand' && !(g.staat === 'puin' && g.vuur > .03)) continue; if (Math.hypot(g.x - k.x, g.z - k.z) > V.ver + 900 || af > V.ver * 1.6) continue;
      const o = this.oud.get(g.id); L.push(o && o.g === g ? Object.assign(o, { af }) : { g, w, af, ...this.maat(g, w), t: [Math.random(), Math.random(), Math.random()], dicht: false });
    } L.sort((a, b) => a.af - b.af); L.forEach((h, i) => { h.dicht = i < V.vuur && h.af < V.ver * .5; }); this.haarden = L.slice(0, V.vuur + V.rook); this.oud = new Map(this.haarden.map(h => [h.g.id, h])); this.schijn();
    /* wie er nu staat te slopen of te branden */ for (const q of this.v.rijk.bs.werk) { const K = this.klus.get(q.l.id); if (K?.g === q.g) K.tot = this.t + NATIJD; else this.klus.set(q.l.id, { g: q.g, w: q.w, tot: this.t + NATIJD, plek: this.rondom(q.g, q.w) }); } for (const [id, K] of this.klus) if (K.tot < this.t) this.klus.delete(id);
  }
  /** Wat er brandt verlicht de grond en de gevels eromheen. */
  private schijn() { const U = this.B.k.U.uVuur.value as THREE.Vector4[], F = this.haarden.filter(h => h.g.staat === 'brand').slice(0, U.length); for (let i = 0; i < U.length; i++) { const h = F[i]; if (h) U[i].set(h.g.x, h.g.z, 20 + 1.5 * Math.sqrt(h.b * h.d) + 14 * h.g.vuur, .35 + 1.9 * h.g.vuur); else U[i].w = 0; } }
  /** Zoveel staat er nog van het huis, in meters. */
  private top(h: Haard) { const s = h.g.schade ?? 0; return h.h * (s > .03 ? 1.02 - .84 * s : 1) * (1 - .86 * (h.g.puin?.ruim ?? 0)); }

  // ─── Vlammen, vonken en rook ───
  private stook(h: Haard, dt: number) {
    const { g, t } = h, D = this.D, r = Math.random, puin = g.staat === 'puin', v = g.vuur, maat = clamp(Math.sqrt(h.b * h.d) / 8, .7, 2.1), top = this.top(h), co = Math.cos(g.rot), si = Math.sin(g.rot), P = (lx: number, lz: number) => [g.x + co * lx + si * lz, g.z - si * lx + co * lz] as const, zuinig = this.B.q.rook < 1 ? .6 : 1;
    if (h.dicht) {
      const ver = h.af > 420 ? 1.5 : 1, Z = h.zit ?? this.zoekPlek(h), nD = Math.max(1, Math.min(Z.dak.length, Math.round(Z.dak.length * (puin ? .8 : .18 + .95 * v)))), kies = () => { const i = Math.floor(r() * nD), p = Z.dak[i]; return [p[0] + (r() - .5) * .9, Math.min(p[1], top * (puin ? .5 : 1)), p[2] + (r() - .5) * .9, 1.2 - .55 * i / nD] as const; }; t[0] += dt * (puin ? 3 * v : 8 + 30 * v * v) * maat * zuinig / (ver * ver); for (; t[0] > 1; t[0]--) {
        /* uit de ramen en deuren */ const nR = Math.ceil(Z.raam.length * v), gevel = !puin && nR > 0 && r() < .3, q = gevel ? Z.raam[Math.floor(r() * nR)] : null; if (q && q[1] > top) continue; const [lx, y, lz, mt] = q ? [q[0], q[1], q[2], .62] as const : kies();
        const [x, z] = P(lx, lz), s = (q ? 1 : .8 + .75 * v) * mt * maat * ver * (puin ? .55 : 1) * (.5 + r() * r() * .95); D.zet(x, g.y + Math.max(.2, y - .25 * s), z, .25 + (r() - .5) * .3, .25 + r() * .55, (r() - .5) * .3, .5 + r() * .5, 1, .5, .12, .9, s * .8, s * 1.12, 4);
      }
      t[1] += dt * (puin ? 1 * v + .3 : 1 + 2.9 * v) * zuinig; for (; t[1] > 1; t[1]--) { const [lx, y, lz] = kies(), [x, z] = P(lx, lz), licht = puin ? .22 : .045 + r() * .05; D.zet(x, g.y + y + (puin ? .5 : 2.2 * maat), z, .7 + r() * .5, puin ? 1.7 : 4.2 + r() * 2.4, .4, puin ? 6 + r() * 3 : 6 + r() * 5, licht, licht * .95, licht * .9, puin ? .32 : .66, .9 * maat, (puin ? 4.5 : 7 + r() * 4) * maat, 0); }
      if (!puin && h.af < 380) { t[2] += dt * 3.2 * v * zuinig; for (; t[2] > 1; t[2]--) { const [lx, y, lz] = kies(), [x, z] = P(lx, lz); D.zet(x, g.y + y + .6, z, .8 + r() * 2, 3.5 + r() * 4, (r() - .5) * 2, 1.2 + r() * 1.3, 1, .5, .12, 1, .1, .03, 1); } }
      /* de gloed die 's nachts om het vuur hangt */ if (!puin && r() < dt * 3) { const [x, z] = P(0, 0); D.zet(x, g.y + top * .8, z, 0, .4, 0, 1, 1, .34, .06, (.045 + .11 * this.B.k.nacht) * v, 5 * maat, (7.5 + 5 * this.B.k.nacht) * maat, 1); }
    } else if (!puin) { /* van ver alleen een kolom rook met wat gloed eronder */ t[1] += dt * (.35 + .5 * v) * zuinig; for (; t[1] > 1; t[1]--) { D.zet(g.x, g.y + top + 2, g.z, .6, 5 + r() * 2, .4, 9 + r() * 4, .07, .065, .06, .6, 3 * maat, 15 * maat, 0); D.zet(g.x + (r() - .5) * h.b * .5, g.y + top * .7, g.z, .2, 1.5, 0, 1.4, 1, .5, .12, .85, 2.2 * maat, 2.6 * maat, 4); } }
  }
  /** Het dak komt naar beneden: stof, brokken en een wolk vonken. */
  private instort(g: Gebouw, w: Wereld, af: number) {
    const D = this.D, r = Math.random, m = this.maat(g, w), heet = (g.roet ?? 0) > .6, n = Math.round((af > 500 ? 8 : 20) * this.B.q.rook), co = Math.cos(g.rot), si = Math.sin(g.rot); for (let i = 0; i < n; i++) { const lx = (r() - .5) * m.b, lz = (r() - .5) * m.d, x = g.x + co * lx + si * lz, z = g.z - si * lx + co * lz, a = heet ? .13 : .42; D.zet(x, g.y + .5 + r() * m.h * .3, z, lx * .45 + .6, .8 + r() * 1.6, lz * .45, 3 + r() * 3, a, a * .92, a * .82, .7, 1.2, 5 + r() * 3, 0); if (af > 500) continue; D.zet(x, g.y + 1 + r() * m.h * .5, z, (r() - .5) * 7, 2 + r() * 4, (r() - .5) * 7, 1.2 + r() * .6, heet ? .05 : .33, heet ? .045 : .25, heet ? .04 : .16, 1, .1 + r() * .22, .08, 2, 1); if (heet) for (let j = 0; j < 2; j++) D.zet(x, g.y + 1 + r() * 2, z, (r() - .5) * 5, 5 + r() * 7, (r() - .5) * 5, 1 + r() * 1.6, 1, .5, .12, 1, .12, .03, 1, .15); }
    this.beleg.klank('puin', this.beleg.dicht(g.x, g.z) * 1.3);
  }

  // ─── Mannen met fakkels ───
  /** Plekken rond het gebouw waar je kunt staan: niet in het huis van de buren. */
  private rondom(g: Gebouw, w: Wereld) { const m = w.maten(g.type, g.model), L: Klus['plek'] = [], n = this.veel.man + 6, co = Math.cos(g.rot), si = Math.sin(g.rot); for (let i = 0; i < n && L.length < this.veel.man; i++) { const u = (i * .618 + hash01(g.id, 81)) % 1 * 2 * (m.b + m.d), B = m.b / 2 + 1.1 + hash01(g.id, i, 82) * .8, Z = m.d / 2 + 1.1 + hash01(g.id, i, 83) * .8; let lx: number, lz: number, a: number; if (u < m.b) { lx = u - m.b / 2; lz = Z; a = Math.PI; } else if (u < m.b * 2) { lx = u - m.b * 1.5; lz = -Z; a = 0; } else if (u < m.b * 2 + m.d) { lx = B; lz = u - m.b * 2 - m.d / 2; a = -Math.PI / 2; } else { lx = -B; lz = u - m.b * 2 - m.d * 1.5; a = Math.PI / 2; } const x = g.x + co * lx + si * lz, z = g.z - si * lx + co * lz; if (w.gebouwOp({ x, z }) || this.y(x, z) < 1) continue; L.push({ x, z, rot: g.rot + a + (hash01(g.id, i, 84) - .5) * .5 }); } return L; }
  /** Waar deze figuur heen moet als zijn leger een gebouw onder handen neemt. */
  plek(g: Groep, f: Fig, i: number): { x: number; z: number; rot: number } | null {
    const K = this.klus.get(g.l.id), q = K && !g.l.vloot && !isStuk(f.e) && f.e !== 'monnik' ? K.plek[i] : undefined; if (!q || (g.l.beleg && Math.hypot(K!.g.x - g.x, K!.g.z - g.z) > 300)) { if (this.bezet.has(f)) { this.bezet.delete(f); f.doet = undefined; } return null; }
    this.bezet.add(f); const er = Math.hypot(f.x - q.x, f.z - q.z) < 1.2; f.doet = er && K!.g.staat !== 'puin' && K!.g.staat !== 'brand' ? DOET.slag * 2 + (this.t * (.8 + f.zaad * .3) + f.zaad * 7) % 1 : undefined; return q;
  }
  private fakkels(dt: number) {
    const r = Math.random; for (const [id, K] of this.klus) { const G = this.groepen.get(id); if (!G?.dicht || Math.hypot(K.g.x - this.B.kijk.x, K.g.z - this.B.kijk.z) > 420 || this.B.afstand > 520) continue; const vlam = K.w.br.vlambaar(K.g) > 0, D = this.D; let n = 0; for (const f of G.F) { if (n++ >= this.veel.man) break; if (!this.bezet.has(f)) continue; const y = this.y(f.x, f.z), hx = f.x + Math.cos(f.rot) * .34 + Math.sin(f.rot) * .3, hz = f.z - Math.sin(f.rot) * .34 + Math.cos(f.rot) * .3; if (vlam && n % 2 && r() < dt * 7) D.zet(hx, y + 1.75, hz, .1, .7, 0, .34, 1, .5, .12, .95, .17, .2, 4); if (n % 2 && f.v > .7 && r() < dt * 2) D.zet(hx, y + 2, hz, .2, .9, .1, 1.4, .12, .11, .1, .3, .12, .5, 0); if (K.g.staat !== 'klaar' || f.v > .7) continue;
        /* de een gooit zijn fakkel op het dak, de ander hakt met zijn bijl de deur in */ if (vlam && n % 2) { if (r() < dt * .22) { const T = .95, w = (1 - Math.exp(-.25 * T)) / .25, lx = (r() - .5) * 3, lz = (r() - .5) * 2, dy = Math.min(7, this.maat(K.g, K.w).h * .7); D.zet(hx, y + 1.9, hz, (K.g.x + lx - hx) / w, (dy - 1.9 + 4.9 * T * T) / w, (K.g.z + lz - hz) / w, T, 1, .5, .12, 1, .3, .26, 4, 1); } } else if (r() < dt * 1.1) { D.zet(f.x + Math.sin(f.rot) * 1.1, y + .8 + r(), f.z + Math.cos(f.rot) * 1.1, (r() - .5) * 2.4, 1.4 + r() * 2, (r() - .5) * 2.4, .9, .3, .2, .11, 1, .05 + r() * .07, .05, 2, 1); } } }
  }

  // ─── Torens schieten ───
  private torens(dt: number, oog: THREE.Vector3) {
    for (const s of this.v.rijk.tw.schoten) { const { g, w, l } = s, G = this.groepen.get(l.id); if (!G?.F.length || Math.hypot(g.x - oog.x, g.z - oog.z) > 1100) continue; const t = (this.schotT.get(g.id) ?? Math.random()) - dt; if (t > 0) { this.schotT.set(g.id, t); continue; } this.schotT.set(g.id, s.kanon ? 2.8 + Math.random() * 2.4 : (.85 + Math.random() * .8) / (1 + g.stand * .5)); const f = G.F[Math.floor(Math.random() * G.F.length)]; if (!Number.isFinite(f.x)) continue; const h = this.maat(g, w).h, dx = f.x - g.x, dz = f.z - g.z, D = Math.hypot(dx, dz) || 1, R = g.stand > 1 ? 3.4 : 2; this.beleg.torenschot(g.x + dx / D * R, g.y + h * (s.kanon ? .62 : .8), g.z + dz / D * R, f.x, this.y(f.x, f.z) + .8, f.z, s.kanon, this.veel.pijl); }
    if (this.schotT.size > 60) this.schotT.clear();
  }

  // ─── Per beeld ───
  stap(dt: number, oog: THREE.Vector3) {
    this.t += dt; if ((this.kijkT += dt) > .25 || !dt) { this.kijkT = 0; this.zoek(oog); } if (dt > 0) { const d = Math.min(dt, .1); for (const h of this.haarden) this.stook(h, d); if (this.klus.size) this.fakkels(d); this.torens(d, oog); }
    if (this.deel) { this.deel.stap(dt, .8, .5); if (this.haarden.length) this.stil = 0; else if ((this.stil += dt) > 14) { this.deel.weg(); this.deel = null; } }
  }
}

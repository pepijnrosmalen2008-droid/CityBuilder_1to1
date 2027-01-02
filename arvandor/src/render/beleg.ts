import * as THREE from 'three';
import { Eenheid, eenheid, isStuk } from '../core/eenheden';
import { V2, clamp } from '../core/math';
import { hash01 } from '../core/rng';
import type { Deel, Ring } from '../simulatie/beleg';
import type { Strijd } from '../simulatie/oorlog';
import type { Provincie } from '../simulatie/rijk';
import type { Veldtocht } from '../simulatie/veldtocht';
import type { Wereld } from '../simulatie/wereld';
import type { Beeld } from './beeld';
import type { Emmers, Verzameling } from './bieb';
import type { Fig, Groep } from './legers';
import { vlagVan } from './lagen';
import { Deeltjes } from './slagbeeld';
import { DOET, HOUDING } from './strijd';

// ════════════════════════════════════════════════════════════════════════════════════
// HET BELEG IN BEELD
// Wat de simulatie per dag uitrekent, zie je hier gebeuren: het tuig staat tegenover het stuk muur dat het
// moet breken en schiet, op de muur staan schutters, rond een uitgehongerde stad branden de vuren van de
// wachtposten, en bij een bestorming vecht men eerst in de bres en daarna straat voor straat naar de burcht.
// Dit beeld verandert niets aan het spel; het leest alleen wat er is.
// ════════════════════════════════════════════════════════════════════════════════════

type Zet = (E: Emmers, n: string, x: number, y: number, z: number, rot: number, a: number, b: number, c: number, e: number, oog: THREE.Vector3 | null, groot?: number) => void;
const HT = 7;
const kanon = (e: Eenheid) => e === 'bombarde' || e === 'veldkanon';
/** Hoever het tuig van zijn doel staat, hoelang laden duurt en wanneer het schot valt. */
const STAAT: Partial<Record<Eenheid, { af: number; duur: number; los: number }>> = { ram: { af: 5.4, duur: 2.6, los: .16 }, katapult: { af: 62, duur: 6.5, los: .2 }, blijde: { af: 86, duur: 9.5, los: .5 }, bombarde: { af: 98, duur: 11, los: .03 }, veldkanon: { af: 84, duur: 7.5, los: .03 } };
const VEEL = { laag: { boog: 5, post: 4, storm: 12, stof: 160 }, midden: { boog: 9, post: 6, storm: 22, stof: 340 }, hoog: { boog: 14, post: 8, storm: 36, stof: 620 }, ultra: { boog: 18, post: 9, storm: 48, stof: 800 } };
/** Hoogte van de weergang boven de grond. */
const WEER = 7.05, /** En van de loopgang achter een palissade. */ HOUTGANG = 2.62;

interface Vlucht { n: 'kei' | 'pijl'; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; T: number; h: number; raak: 'steen' | 'niets' }
interface Wacht { x: number; y: number; z: number; rot: number; zaad: number; was: number }
interface Toneel {
  p: Provincie; R: Ring; w: Wereld; sl: string; /** Waar het tuig op slaat, met de richting naar buiten. */ doel: { x: number; z: number; y: number; ux: number; uz: number; burcht: boolean } | null; muur: Deel | null; burcht: { x: number; z: number; r: number } | null;
  schutters: Wacht[]; posten: { x: number; z: number; rot: number }[]; postSl: string; plek: Map<string, V2>; S: Strijd | null; gevallen: { x: number; z: number; rot: number; h: number; m: string; zaad: number }[]; valT: number; schijf: V2 | null; brandT: number;
}

export class BelegBeeld {
  private T = new Map<number, Toneel>(); private vl: Vlucht[] = []; private deel: Deeltjes | null = null; private stil = 0; private t = 0; private kijkT = 1;
  /** Klank van een inslag of een schot, met de sterkte. */ klank: (n: string, v: number) => void = () => {};
  constructor(private B: Beeld, private v: Veldtocht, private kampen: Verzameling, private zet: Zet, private y: (x: number, z: number) => number, private weg: Set<number>) {}
  private get bl() { return this.v.rijk.bl; }
  private get veel() { return VEEL[this.B.q.stand]; }
  /** Zijn er nu belegeringen te zien? */ get bezig() { return this.T.size > 0 || this.vl.length > 0; }

  // ─── Het toneel klaarzetten ───
  private burcht(p: Provincie, w: Wereld) { const g = this.bl.kasteel(p); if (!g) return null; const m = w.maten('kasteel', g.model); return { x: g.x, z: g.z, r: Math.max(m.b, m.d) * .5 }; }
  private zoek(oog: THREE.Vector3) {
    const bl = this.bl, o = this.v.rijk.o; for (const [id, R] of bl.ring) {
      const p = this.v.rijk.prov[id], w = bl.wereld(p); if (!w) continue; const B = bl.leger(p); let T = this.T.get(id); const k = T?.burcht ?? this.burcht(p, w), x = k?.x ?? p.x, z = k?.z ?? p.y, ver = Math.hypot(x - oog.x, oog.y, z - oog.z) > (this.B.q.stand === 'laag' ? 900 : 1500); if (ver || !B.length || B.some(l => this.weg.has(l.id))) { if (T) this.ruim(T); continue; }
      if (!T || T.w !== w || T.R !== R) { if (T) this.ruim(T); this.T.set(id, T = { p, R, w, sl: '', doel: null, muur: null, burcht: k, schutters: [], posten: [], postSl: '', plek: new Map(), S: null, gevallen: [], valT: 0, schijf: null, brandT: 0 }); }
      T.S = o.strijden.find(s => s.prov === id && s.gaande) ?? null; const G = T.S?.gaande, sl = `${R.doel}|${R.aanpak}|${R.binnen}|${G ? `${G.x},${G.z}` : ''}|${w.muurVersie}|${bl.gaten(p)}`; if (sl !== T.sl) { T.sl = sl; this.richt(T); } this.posten(T);
    } for (const [id, T] of this.T) if (!bl.ring.has(id)) this.ruim(T);
  }
  private ruim(T: Toneel) { if (T.postSl) for (const q of T.posten) this.kampen.haal(this.id(T), q.x, q.z, 14); this.T.delete(T.p.id); this.B.k.schVuil[0] = this.B.k.schVuil[1] = true; }
  private id(T: Toneel) { return -2e5 - T.p.id; }
  /** Bepaalt waar op geslagen wordt, en wie er op de muur staat. */
  private richt(T: Toneel) {
    const { p, R, w } = T, D = this.bl.delen(p), k = T.burcht, mid = k ?? { x: p.x, z: p.y }; T.plek.clear(); const buiten = (d: Deel): V2 => { let ux = Math.sin(d.rot), uz = Math.cos(d.rot); const dx = d.x - mid.x, dz = d.z - mid.z, L = Math.hypot(dx, dz) || 1; if (d.soort === 'toren') { ux = dx / L; uz = dz / L; } else if (ux * dx + uz * dz < 0) { ux = -ux; uz = -uz; } return { x: ux, z: uz }; };
    const G = T.S?.gaande, gat = G ? D.map(d => ({ d, a: Math.hypot(d.x - G.x, d.z - G.z) })).sort((a, b) => a.a - b.a)[0]?.d : D.filter(d => d.hp <= 0)[0], naarBurcht = R.binnen || R.doel === 'burcht' || !this.bl.ommuurd(p), d = naarBurcht ? null : D.find(q => q.sleutel === R.doel) ?? null, ref = G ? gat ?? null : d ?? gat ?? null; T.muur = ref ?? null; T.doel = null;
    if (naarBurcht && k) { const u = gat ? buiten(gat) : { x: 0, z: 1 }, dx = gat ? gat.x - k.x : u.x * 60, dz = gat ? gat.z - k.z : u.z * 60, L = Math.hypot(dx, dz) || 1; T.doel = { x: k.x + dx / L * k.r * .8, z: k.z + dz / L * k.r * .8, y: w.kaart.hoogte(k.x, k.z) + 9, ux: dx / L, uz: dz / L, burcht: true }; } else if (d) { const u = buiten(d); T.doel = { x: d.x, z: d.z, y: Math.max(1, w.kaart.hoogte(d.x, d.z)) + (d.hout ? 2.4 : d.soort === 'poort' ? 3.4 : 4.6), ux: u.x, uz: u.z, burcht: false }; }
    // Schutters op de weergang rond de plek waar het gebeurt.
    T.schutters = []; const bij = ref ?? null; if (bij && !R.binnen) { const M = D.filter(q => q.soort === 'muur' && q.hp > .42).map(q => ({ q, a: Math.hypot(q.x - bij.x, q.z - bij.z) })).filter(q => q.a < 58).sort((a, b) => a.a - b.a); let i = 0; const n = Math.min(this.veel.boog, Math.ceil(this.bl.bezetting(p) / 9)); for (const { q } of M) { const u = buiten(q), rot = Math.atan2(u.x, u.z); for (const s of [-.3, .02, .33]) { if (i >= n) break; const h = hash01(p.id, i, 31), l = (s + (h - .5) * .12) * q.b; if (h < .24) { i += .5; continue; } T.schutters.push({ x: q.x + Math.cos(q.rot) * l - u.x * (q.hout ? .95 : .25), z: q.z - Math.sin(q.rot) * l - u.z * (q.hout ? .95 : .25), y: Math.max(1, w.kaart.hoogte(q.x, q.z)) + (q.hout ? HOUTGANG : WEER), rot: rot + (h - .5) * .5, zaad: h, was: 0 }); i++; } } }
  }
  /** Wachtposten op de wegen rond een stad die uitgehongerd wordt. */
  private posten(T: Toneel) {
    const { p, R, w } = T, k = T.burcht, n = R.aanpak === 'honger' && !R.binnen ? Math.round(clamp(R.dicht, .3, 1) * this.veel.post) : 0, sl = n ? `${n}|${R.door}|${w.muurVersie}` : ''; if (sl === T.postSl) return; if (T.postSl) for (const q of T.posten) this.kampen.haal(this.id(T), q.x, q.z, 14); T.postSl = sl; T.posten = []; this.B.k.schVuil[0] = this.B.k.schVuil[1] = true; if (!n || !k) return;
    const D = this.bl.delen(p), L = this.bl.leger(p)[0], h = L ? this.v.halte(L) : k, a0 = Math.atan2(h.x - k.x, h.z - k.z), M = this.B.bieb, zet = (naam: string, x: number, z: number, rot: number, s = 1) => { const nr = M.nr.get(naam), y = this.v.C.kaart.hoogte(x, z); if (nr !== undefined && y > 1.2 && !this.v.dicht(x, z, false)) this.kampen.voeg(nr, x, y, z, rot, s, (R.door * .19 + .07) % 1, 0, vlagVan(R.door), this.id(T)); };
    for (let i = 1; i <= n; i++) { const a = a0 + i / (n + 1) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a); let r = k.r + 70; for (const d of D) { const dx = d.x - k.x, dz = d.z - k.z, l = dx * sx + dz * sz; if (l > 0 && Math.abs(dx * sz - dz * sx) < 26) r = Math.max(r, l + 46); } for (const e of [0, 14, 30, 48]) { const x = k.x + sx * (r + e), z = k.z + sz * (r + e); if (this.v.C.kaart.hoogte(x, z) < 1.4 || this.v.dicht(x, z, false)) continue; T.posten.push({ x, z, rot: a + Math.PI }); zet('tent', x + sx * 7, z + sz * 7, a + hash01(p.id, i) * .8, .95); zet('fakkel', x + sz * 2.6, z - sx * 2.6, 0); if (i % 2) zet('banier', x - sz * 3.4 + sx * 2, z + sx * 3.4 + sz * 2, a, 1.05); break; } }
  }

  // ─── Waar iedereen staat ───
  /** Plaats voor een figuur van een leger dat hier belegert of bestormt. Geeft null als hij gewoon in het kamp blijft. */
  plek(g: Groep, f: Fig, i: number): { x: number; z: number; rot: number } | null {
    f.doet = undefined; f.arm = 0; f.ren = false; if (g.l.vloot || !this.T.size) return null; const T = this.T.get(g.l.prov); if (!T) return null; const S = T.S; if (S?.gaande) { if (S.a.legers.includes(g.l.id) && !isStuk(f.e) && !f.rust) { f.ren = true; return this.storm(T, S, i, 0, f); } } if (!g.l.beleg) return null; const d = T.doel; if (!d || T.R.aanpak !== 'sloop' && !T.R.binnen) return null;
    const st = STAAT[f.e]; if (st) { const q = this.tuig(T, g, f, st.af); if (!q) return null; this.schiet(T, f, st, q); return q; }
    const E = eenheid(f.e); if (E.schot && !f.rust && E.klasse !== 'ruiter' && !d.burcht && !S) { const k = `${g.l.id}:s${i}`; let q = T.plek.get(k); if (!q) { const nr = i % 24, l = (nr % 12 - 5.5) * 2.1, a = 46 + Math.floor(nr / 12) * 2.6; q = this.vrij(d.x + d.ux * a + d.uz * l, d.z + d.uz * a - d.ux * l, d); T.plek.set(k, q); } const w = (this.t * .23 + f.zaad) % 1; f.doet = f.v > .5 ? undefined : w < .5 ? DOET.schiet * 2 + w * .99 : w < .62 ? DOET.schiet * 2 + .52 + (w - .5) / .12 * .47 : 0; if (f.v < .5 && this.over(f, w, .5) && T.schutters.length) { const m = T.schutters[Math.floor(f.zaad * 97 + this.t) % T.schutters.length]; this.pijl(f.x, this.y(f.x, f.z) + 1.5, f.z, m.x + (f.zaad - .5) * 3, m.y + .6, m.z); } return { ...q, rot: Math.atan2(-d.ux, -d.uz) }; }
    // De rest staat in slagorde achter het tuig, klaar om door de bres te gaan.
    if (!f.rust && !isStuk(f.e) && !S) { const k = `${g.l.id}:v${i}`; let q = T.plek.get(k); if (!q) { const m = T.muur ?? d, ruiter = E.klasse === 'ruiter', nr = i % 128, kol = nr % 16, rij = Math.floor(nr / 16), zij = g.l.id % 2 ? 1 : -1, bin = T.R.binnen, l = bin ? (kol - 7.5) * 1.9 : zij * (24 + kol * (ruiter ? 2.4 : 1.6)), a = bin ? 13 + rij * 2.6 : 74 + rij * (ruiter ? 3.8 : 1.9) + (ruiter ? 14 : 0), o = bin ? d : m; q = this.vrij(o.x + d.ux * a + d.uz * l, o.z + d.uz * a - d.ux * l, d); T.plek.set(k, q); } return { ...q, rot: Math.atan2(-d.ux, -d.uz) }; }
    return null;
  }
  private laatst = new WeakMap<object, number>();
  /** Waar op het moment dat een cyclus dit punt passeert. */
  private over(o: object, w: number, punt: number) { const v = this.laatst.get(o) ?? w; this.laatst.set(o, w); return v < punt && w >= punt && w - v < .5; }
  /** Zoekt een vrije plek, zo nodig wat verder van de muur of opzij. */
  private vrij(x: number, z: number, d: { ux: number; uz: number }, ruim = 0): V2 { for (const [a, l] of [[0, 0], [6, 0], [-8, 0], [0, 9], [0, -9], [14, 6], [14, -6], [-18, 0], [22, 14], [22, -14], [34, 0]] as const) { const q = { x: x + d.ux * a + d.uz * l, z: z + d.uz * a - d.ux * l }; if (!this.v.dicht(q.x, q.z, false) && (!ruim || [[ruim, 0], [-ruim, 0], [0, ruim], [0, -ruim]].every(([p, r]) => !this.v.dicht(q.x + p, q.z + r, false)))) return q; } return { x, z }; }
  private tuig(T: Toneel, g: Groep, f: Fig, af: number): { x: number; z: number; rot: number } | null {
    const d = T.doel!, k = `${g.l.id}:${f.e}${Math.round(f.lx)}`; let q = T.plek.get(k); const kijk = { x: d.x, z: d.z }; if (!q) { const Z = [...T.plek.keys()].filter(s => s.includes(f.e)).length, zij = (Z % 2 ? -1 : 1) * Math.ceil(Z / 2); if (f.e === 'ram') { const m = T.muur; q = d.burcht && m && !T.R.binnen ? { x: m.x + d.ux * (24 + Z * 9), z: m.z + d.uz * (24 + Z * 9) } : { x: d.x + d.ux * af + d.uz * zij * 5.4, z: d.z + d.uz * af - d.ux * zij * 5.4 }; } else { /* de burcht wordt van buiten de muur beschoten, over de huizen heen */ let bx = d.x, bz = d.z, a = af; if (d.burcht) { const m = T.muur; if (m) { bx = m.x; bz = m.z; } else a += 24; a *= .55; } const l = zij * (f.e === 'katapult' ? 13 : 17) + (f.e === 'katapult' ? 6 : kanon(f.e) ? -9 : 0); q = this.vrij(bx + d.ux * a + d.uz * l, bz + d.uz * a - d.ux * l, d, 3); } T.plek.set(k, q); }
    return { ...q, rot: Math.atan2(kijk.x - q.x, kijk.z - q.z) };
  }
  /** Laden, loslaten, inslaan. */
  private schiet(T: Toneel, f: Fig, st: { duur: number; los: number }, q: V2) {
    const d = T.doel!; if (f.v > .4 || Math.hypot(f.x - q.x, f.z - q.z) > 2 || T.S || T.R.tempo <= 0 || (f.e === 'ram' && d.burcht && !T.R.binnen && this.bl.ommuurd(T.p))) return; const w = (this.t + f.zaad * st.duur) % st.duur, na = w, vuur = this.over(f, w / st.duur, st.los / st.duur), dx = d.x - f.x, dz = d.z - f.z, D = Math.hypot(dx, dz) || 1, y = this.y(f.x, f.z);
    if (f.e === 'ram') { f.arm = na < .9 ? 1.15 * Math.sin(Math.min(1, na / .16) * 1.57) * (1 - Math.max(0, na - .16) / .74) : na > st.duur - .7 ? -(1 - (st.duur - na) / .7) * .8 : 0; if (vuur) this.klap(d.x + d.ux * 1.3, d.y - 1.8, d.z + d.uz * 1.3, .5, T.muur?.soort === 'poort' && !d.burcht); return; }
    this.haal(f, st, na, vuur, dx / D, dz / D);
    if (vuur) { const r = Math.random, h = f.e === 'blijde' ? 6.6 : f.e === 'katapult' ? 3.2 : 1.4, breed = d.burcht ? 9 : 2.4; this.vlieg('kei', f.x, y + h, f.z, d.x + d.uz * (r() - .5) * breed, d.y + (r() - .35) * 3, d.z - d.ux * (r() - .5) * breed, kanon(f.e) ? .55 + D / 260 : 1.5 + D / 74, kanon(f.e) ? 1.5 : f.e === 'blijde' ? 24 + D * .1 : 11 + D * .05, 'steen'); this.klank('slinger', this.dicht(f.x, f.z)); }
  }
  /** De arm van het tuig, of de terugslag van een kanon. */
  private haal(f: Fig, st: { duur: number; los: number }, na: number, vuur: boolean, ux: number, uz: number) {
    if (kanon(f.e)) { f.terug = na < 1.6 ? .55 * Math.min(1, na / .08) * (1 - na / 1.6) : 0; if (vuur) this.knal(f.x + ux * 2.4, this.y(f.x, f.z) + 1.3, f.z + uz * 2.4); } else { const top = f.e === 'blijde' ? 2.3 : 1.45, op = st.los; f.arm = na < op ? top * (na / op) ** 2 : na < op + .8 ? top + Math.sin((na - op) * 9) * .12 * (op + .8 - na) : top * (1 - Math.min(1, (na - op - .8) / (st.duur * .7 - op - .8))); }
  }
  /** Tuig in het open veld: laden en schieten op wie daar staat. */
  veldschot(f: Fig, x: number, y: number, z: number) { const st = STAAT[f.e]; if (!st || f.e === 'ram') return; const w = (this.t + f.zaad * st.duur) % st.duur, vuur = this.over(f, w / st.duur, st.los / st.duur), dx = x - f.x, dz = z - f.z, D = Math.hypot(dx, dz) || 1, r = Math.random, K = kanon(f.e); this.haal(f, st, w, vuur, dx / D, dz / D); if (vuur) { this.vlieg('kei', f.x, this.y(f.x, f.z) + (f.e === 'blijde' ? 6.6 : f.e === 'katapult' ? 3.2 : 1.4), f.z, x + (r() - .5) * 6, y + .3, z + (r() - .5) * 6, K ? .3 + D / 260 : 1 + D / 60, K ? 1.5 : 11 + D * .05, 'steen'); this.klank('slinger', this.dicht(f.x, f.z)); } }
  /** Bij een bestorming: hoe ver de voorste rij is, van buiten de bres tot voor de burcht. */
  private front(T: Toneel, S: Strijd) { const G = S.gaande!, m = T.muur, k = T.burcht, bres = m ?? { x: G.x, z: G.z }, naar = k ?? { x: G.x, z: G.z - 40 }, dx = naar.x - bres.x, dz = naar.z - bres.z, L0 = Math.hypot(dx, dz) || 1, L = Math.max(14, L0 - (k?.r ?? 0) - 7), t = clamp((G.t + (this.v.rijk.w.tel % 10) / 10) / G.duur, 0, 1), s = G.wint ? -7 + (L + 7) * Math.max(0, t - .12) / .88 : -7 + (L * .42 + 7) * Math.sin(Math.min(1, t * 1.1) * Math.PI); return { x: bres.x + dx / L0 * s, z: bres.z + dz / L0 * s, vx: dx / L0, vz: dz / L0, s, t }; }
  /** Plaats in het gedrang bij de bres of in de straat; kant 1 verdedigt. */
  private storm(T: Toneel, S: Strijd, i: number, kant: 0 | 1, f: Fig | null): { x: number; z: number; rot: number } {
    const F = this.front(T, S), breed = Math.abs(F.s) < 9 ? 4 : 7, kol = i % breed, rij = Math.floor(i / breed), z0 = hash01(T.p.id, i, 9 + kant), r = kant ? 1 : -1; let lat = (kol - (breed - 1) / 2) * 1.5 + (z0 - .5) * .8, diep = 1.05 + rij * 1.6 + z0 * .5; const kijk = Math.atan2(F.vx * -r, F.vz * -r); let x = 0, z = 0; for (let q = 0; q < 6; q++) { x = F.x + F.vx * diep * r + F.vz * lat; z = F.z + F.vz * diep * r - F.vx * lat; if (!T.w.gebouwOp({ x, z })) break; if (q % 2) diep += 2.4; else lat *= q > 2 ? -.8 : .35; }
    if (f) { const w = (this.t * (.75 + z0 * .3) + z0) % 1; f.doet = f.v > 1.6 ? undefined : rij < 2 ? DOET.slag * 2 + w * .99 : DOET.geveld * 2; } return { x, z, rot: kijk + (z0 - .5) * .5 };
  }

  // ─── Schoten, stof en vuur ───
  dicht(x: number, z: number) { return Math.exp(-Math.hypot(x - this.B.kijk.x, z - this.B.kijk.z) / 130) * Math.min(1, 100 / Math.max(35, this.B.afstand)); }
  /** Hoeveel er tegelijk door de lucht mag vliegen. */ ruim_ = 70;
  private vlieg(n: Vlucht['n'], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, T: number, h: number, raak: Vlucht['raak']) { if (this.vl.length < Math.max(this.ruim_, this.B.q.stand === 'laag' ? 24 : 70)) this.vl.push({ n, x0, y0, z0, x1, y1, z1, t: 0, T, h, raak }); }
  pijl(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { const D = Math.hypot(x1 - x0, z1 - z0); this.vlieg('pijl', x0, y0, z0, x1, y1, z1, .35 + D / 44, 2 + D * .07, 'niets'); }
  /** Een toren schiet op een groep: een paar pijlen, of een kogel met een knal. */
  torenschot(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kogel: boolean, n: number) { const r = Math.random, v = this.dicht(x0, z0); if (kogel) { const D = Math.hypot(x1 - x0, z1 - z0); this.knal(x0, y0, z0); this.vlieg('kei', x0, y0, z0, x1 + (r() - .5) * 5, y1, z1 + (r() - .5) * 5, .45 + D / 280, 1.4, 'steen'); return; } for (let i = 0; i < n; i++) this.pijl(x0 + (r() - .5) * 1.6, y0 + (r() - .5), z0 + (r() - .5) * 1.6, x1 + (r() - .5) * 3, y1 - .6, z1 + (r() - .5) * 3); if (v > .05 && r() < .5) this.klank('pijlen', v * .5); }
  get D() { if (!this.deel) this.deel = new Deeltjes(this.B, this.veel.stof); this.stil = 0; return this.deel; }
  private knal(x: number, y: number, z: number) { const D = this.D, r = Math.random; D.zet(x, y, z, 0, 0, 0, .13, 1, .6, .2, 1, .7, 1.5, 1); for (let i = 0; i < 5; i++) D.zet(x + r() - .5, y, z + r() - .5, (r() - .5) * 4, .8 + r(), (r() - .5) * 4, 2.6 + r() * 2.5, .74, .73, .7, .6, .7, 2.8, 0); this.klank('knal', this.dicht(x, z)); }
  /** Een steen of ram raakt de muur: brokken eraf en een wolk stof. */
  private klap(x: number, y: number, z: number, k: number, hout = false) { const D = this.D, r = Math.random, n = Math.max(2, Math.round((4 + k * 7) * Math.min(1, this.B.q.rook + .3))); for (let i = 0; i < n; i++) D.zet(x + (r() - .5), y + (r() - .5), z + (r() - .5), (r() - .5) * 7, 1.5 + r() * 5, (r() - .5) * 7, 1.1 + r() * .7, hout ? .3 : .34, hout ? .2 : .31, hout ? .11 : .26, 1, (.12 + k * .16) * (.5 + r()), .08, 2, 1); for (let i = 0; i < n * .6; i++) D.zet(x + (r() - .5) * 1.6, y + (r() - .5) * 1.6, z + (r() - .5) * 1.6, (r() - .5) * 2.6, .4 + r() * 1.4, (r() - .5) * 2.6, 1.8 + r() * 2, .5, .46, .4, .5, .5 + k * .5, 1.8 + k * 2.6, 0); this.klank(hout ? 'ram' : 'steen', this.dicht(x, z) * (.4 + k * .6)); }
  /** Een muur stort in. */
  val(x: number, z: number) { if (Math.hypot(x - this.B.kijk.x, z - this.B.kijk.z) > 900) return; const y = Math.max(1, this.v.C.kaart.hoogte(x, z)); for (let i = 0; i < 3; i++) this.klap(x + (i - 1) * 2.4, y + 1.5 + i, z + (i - 1) * 1.6, 1.3); this.klank('puin', this.dicht(x, z) * 1.4); }

  // ─── Per beeld ───
  stap(dt: number, oog: THREE.Vector3) {
    this.t += dt; if ((this.kijkT += dt) > .2 || !dt) { this.kijkT = 0; this.zoek(oog); } if (dt > 0) for (const T of this.T.values()) { this.brand(T, dt); this.vallen(T, dt); }
    for (let i = this.vl.length - 1; i >= 0; i--) { const q = this.vl[i]; if ((q.t += dt) >= q.T) { this.vl.splice(i, 1); if (q.raak === 'steen') this.klap(q.x1, q.y1, q.z1, .9); } }
    if (this.deel) { this.deel.stap(dt, .8, .5); if ((this.stil += dt) > 9 && !this.T.size) { this.deel.weg(); this.deel = null; } }
  }
  /** Rook boven een kapotte burcht; brandende huizen staan in render/brand.ts. */
  private brand(T: Toneel, dt: number) {
    if ((T.brandT += dt) < .22) return; T.brandT = 0; const r = Math.random, K = T.w.kaart;
    const k = T.burcht, h = 1 - this.bl.heel(T.p); if (k && h > .12 && r() < .35 + h * .4) this.D.zet(k.x + (r() - .5) * k.r, K.hoogte(k.x, k.z) + 8 + (1 - h) * 9, k.z + (r() - .5) * k.r, .6, 2.2, .3, 5.5, .12, .11, .1, .42, 2, 8, 0);
  }
  /** Tijdens een bestorming blijven er mannen liggen. */
  private vallen(T: Toneel, dt: number) { const S = T.S; if (!S?.gaande) { if (T.gevallen.length && (T.valT -= dt) < -40) { T.gevallen.shift(); T.valT += 1.5; } return; } if ((T.valT += dt) < .7 || T.gevallen.length >= this.veel.storm * .8) return; T.valT = 0; const F = this.front(T, S), r = Math.random, a = r() < .5 ? 0 : 1, x = F.x + (r() - .5) * 8, z = F.z + (r() - .5) * 8; if (T.w.gebouwOp({ x, z })) return; T.gevallen.push({ x, z, rot: r() * 6.28, h: a ? S.v.huis : S.a.huis, m: r() < .5 ? 's-speer' : 's-zwaard', zaad: r() }); if (r() < .4) this.D.zet(x, this.y(x, z) + .4, z, 0, 1, 0, 1.4, .42, .35, .25, .45, .6, 2, 0); this.klank('kling', this.dicht(x, z)); }
  /** Schutters, wachtposten, verdedigers in de bres en alles wat vliegt. */
  teken(E: Emmers, oog: THREE.Vector3 | null, ziet: (x: number, y: number, z: number, r: number) => boolean) {
    const zet = this.zet, t = this.t; for (const T of this.T.values()) {
      const { p, R } = T, d = T.doel, M = p.eigenaar * 1, S = T.S; const druk = !!S || (R.aanpak === 'sloop' && !!d); for (const q of T.schutters) { const w = (t * .21 + q.zaad * 3) % 1, los = druk && oog && this.over(q, w, .5); if (los && d) { const L = 38 + q.zaad * 26, x1 = S ? S.gaande!.x + d.ux * 9 : d.x + d.ux * (q.zaad < .4 ? 6 : L), z1 = S ? S.gaande!.z + d.uz * 9 : d.z + d.uz * (q.zaad < .4 ? 6 : L); this.pijl(q.x, q.y + 1.5, q.z, x1 + (q.zaad - .5) * 12, this.y(x1, z1) + .5, z1 + (q.zaad * 7 % 1 - .5) * 9); } if (!ziet(q.x, q.y, q.z, 2)) continue; zet(E, 's-boog', q.x, q.y, q.z, q.rot, 1, HOUDING.boog * HT + M + q.zaad * .98, q.zaad * 6, druk ? w < .5 ? DOET.schiet * 2 + w * .99 : w < .62 ? DOET.schiet * 2 + .52 + (w - .5) / .12 * .47 : 0 : 0, oog); }
      for (const [i, q] of T.posten.entries()) for (let j = 0; j < 3; j++) { const a = q.rot + (j - 1) * .9 + hash01(i, j) * .3, x = q.x + Math.sin(a) * (2 + j * .4), z = q.z + Math.cos(a) * (2 + j * .4), y = this.y(x, z); if (ziet(x, y, z, 2)) zet(E, j === 1 ? 's-boog' : 's-speer', x, y, z, q.rot + (j - 1) * .5, 1, (j === 1 ? HOUDING.boog : HOUDING.speer) * HT + R.door + hash01(i, j, 3) * .98, 0, 0, oog); }
      if (S?.gaande) { const n = Math.round(clamp(this.veel.storm * .6 * (S.gaande.wint ? 1 - S.gaande.t / S.gaande.duur * .75 : 1), 3, 40)); for (let i = 0; i < n; i++) { const q = this.storm(T, S, i, 1, null), y = this.y(q.x, q.z), z0 = hash01(p.id, i, 77); if (!ziet(q.x, y, q.z, 2)) continue; const m = i % 3 === 1 ? 's-zwaard' : 's-speer', w = (t * (.7 + z0 * .3) + z0) % 1; zet(E, m, q.x, y, q.z, q.rot, 1, (i % 3 === 1 ? HOUDING.zwaard : HOUDING.speer) * HT + S.v.huis + z0 * .98, 0, i < 14 ? DOET.slag * 2 + w * .99 : DOET.geveld * 2, oog); } }
      else if (R.binnen && T.burcht && d) { /* de laatsten staan voor de poort van de burcht */ for (let i = 0; i < Math.min(8, this.veel.boog); i++) { const l = (i - 3.5) * 2, x = d.x + d.uz * l - d.ux * 2, z = d.z - d.ux * l - d.uz * 2, y = this.y(x, z); if (ziet(x, y, z, 2)) zet(E, 's-speer', x, y, z, Math.atan2(d.ux, d.uz), 1, HOUDING.speer * HT + M + hash01(i, 5) * .98, 0, DOET.geveld * 2, oog); } }
      for (const q of T.gevallen) { const y = this.y(q.x, q.z); if (ziet(q.x, y, q.z, 2)) zet(E, q.m, q.x, y, q.z, q.rot, 1, HOUDING.zwaard * HT + q.h + q.zaad * .98, 0, DOET.dood * 2 + 1, oog); }
    }
    if (oog) for (const q of this.vl) { const k = Math.min(1, q.t / q.T), x = q.x0 + (q.x1 - q.x0) * k, z = q.z0 + (q.z1 - q.z0) * k, y = q.y0 + (q.y1 - q.y0) * k + q.h * 4 * k * (1 - k), D = Math.hypot(q.x1 - q.x0, q.z1 - q.z0) || 1, rot = Math.atan2(q.x1 - q.x0, q.z1 - q.z0); if (!ziet(x, y, z, 2)) continue; if (q.n === 'pijl') zet(E, 'pijl', x, y, z, rot, 0, .5, -Math.atan2(q.y1 - q.y0 + q.h * 4 * (1 - 2 * k), D), 0, oog, 1.6); else zet(E, 'kei', x, y, z, rot + k * 9, 0, .5, 0, 0, oog, 2); }
  }
}

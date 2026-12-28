import { Continent, Lijn, Zetel, maakLijn, opLijn, rond } from '../core/continent';
import { eenheid, troepLijst } from '../core/eenheden';
import { HALF } from '../core/kaart';
import { V2, clamp, dist2 } from '../core/math';
import { boerenkant, bouwStadje, leegLand } from './nederzetting';
import type { Leger, Strijd } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import { Toneel, legerplaats } from './slag/opzet';
import type { SlagSoort } from './slag/slag';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// VELDTOCHT: waar alles van het rijk in de wereld staat
// De oorlog rekent in provincies; hier krijgt elk leger en elke vloot daar een echte plek bij: een kamp
// voor de poort, een ankerplaats voor de kust, of een punt onderweg. Alles volgt uit de stand van het
// spel, dus er hoeft niets extra's bewaard te worden.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Plek { x: number; z: number; rot: number }
export interface Mars { l: Lijn; d: number }
/** Meters per seconde bij gewone snelheid. De klok van het rijk loopt veel sneller dan een voetganger. */
export const TEMPO = { voet: 19, tuig: 15, ruiter: 29, zee: 25 };
/** Afstand van een vijandelijk leger tot de rand van de stad: buiten schootsafstand, of in het open veld. */
const BELEG = 205, VELD = 306;
const om = (p: Plek, x: number, z: number, rot = p.rot): Plek => ({ x: p.x + Math.cos(p.rot) * x + Math.sin(p.rot) * z, z: p.z - Math.sin(p.rot) * x + Math.cos(p.rot) * z, rot });

export class Veldtocht {
  private paden = new Map<string, Lijn>(); private stadjes = new Map<number, { w: Wereld; fort: number }>(); private zt = new Map<number, Zetel>(); private veld: { v: number; aan: Plek; eigen: Plek; mid: V2; R: number } | null = null; private kustP = new Map<number, Plek | null>(); private randV = ''; versie = 0;
  constructor(private r: Rijk, readonly C: Continent) { for (const q of C.zetels) this.zt.set(q.prov, q); this.verbind(); this.thuisveld(); /* nu alvast, onder het laadscherm */ }
  get rijk() { return this.r; }
  get zetels() { return this.C.zetels; }
  zetel(p: number) { return this.zt.get(p) ?? null; }

  // ─── Steden ───
  /** Het stadje van een provincie; wordt pas gebouwd als iemand erom vraagt. */
  stad(p: number): Wereld | null { if (p === this.C.thuis) return this.r.w; const q = this.zt.get(p); if (!q) return null; const P = this.r.prov[p], s = this.stadjes.get(p); if (s && s.fort === P.fort) return s.w; const w = bouwStadje(this.C, q, P.fort, P.bevolking); w.naam = P.naam; this.stadjes.set(p, { w, fort: P.fort }); this.versie++; return w; }
  /** Bouwt het dichtstbijzijnde stadje dat nog ontbreekt of een nieuwe muur kreeg. */
  bouwVerder(x: number, z: number): boolean { let b: Zetel | null = null, bd = 1e9; for (const q of this.C.zetels) { const s = this.stadjes.get(q.prov); if (s && s.fort === this.r.prov[q.prov].fort) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } if (!b) return false; this.stad(b.prov); return true; }
  /** Gebouw van een stadje onder dit punt; de hoofdstad kent haar eigen gebouwen. */
  gebouwOp(x: number, z: number) { for (const q of this.C.zetels) if (Math.hypot(q.x - x, q.z - z) < q.r + 90) { const w = this.stadjes.get(q.prov)?.w; return w ? w.gebouwOp({ x, z }) : null; } return null; }
  *gebouwd() { for (const [prov, s] of this.stadjes) yield { prov, w: s.w }; }
  /** Sluit de wegen van de stad aan op de rijkswegen, waar ze het speelveld uit lopen. */
  verbind() {
    const net = this.r.w.net, eind: V2[] = []; for (const k of net.knopen.values()) if (Math.max(Math.abs(k.x), Math.abs(k.z)) > HALF - 46 && k.wegen.length === 1 && !eind.some(e => dist2(e, k) < 40)) eind.push({ x: k.x, z: k.z }); const v = eind.map(e => `${Math.round(e.x)},${Math.round(e.z)}`).sort().join('|'); if (v === this.randV) return; this.randV = v; const C = this.C, T = C.thuis; for (let i = C.wegen.length - 1; i >= 0; i--) if (C.wegen[i].a === T) C.wegen.splice(i, 1);
    const L = eind.length ? eind : [{ x: HALF, z: 0 }]; for (const b of this.r.prov[T].buren) { const q = this.zt.get(b); if (!q) continue; const p = C.poort(q), k = [...L].sort((a, c) => dist2(a, p) - dist2(c, p)).slice(0, 2).map(e => C.zoekPad(e, p, 'land')).filter((l): l is V2[] => !!l).map(maakLijn).sort((a, c) => a.L - c.L)[0]; if (k) C.legWeg(T, b, k.pts); } this.paden.clear(); this.versie++;
  }

  // ─── Vaste plekken ───
  /** Het open veld bij de hoofdstad: waar een belegeraar zijn kamp opslaat, en waar het eigen leger ligt. */
  private thuisveld() { const w = this.r.w, v = w.muren.length * 1000 + [...w.gebouwen.values()].filter(g => g.type === 'kasteel').length; if (this.veld?.v === v) return this.veld; const a = legerplaats(w), h = Math.atan2(a.start.x - a.burcht.x, a.start.z - a.burcht.z), b = legerplaats(w, h); return this.veld = { v, aan: a.start, eigen: { x: b.start.x, z: b.start.z, rot: b.start.rot + Math.PI }, mid: a.mid, R: a.R }; }
  /** Plaats van de kust bij een provincie: het strand, met rot het land in. */
  strand(p: number): Plek | null { if (this.kustP.has(p)) return this.kustP.get(p)!; const C = this.C, q = this.zt.get(p), c = q ?? { x: C.kaart.kustX(C.kaart.rivierZ(-820) - 420) + 60, z: C.kaart.rivierZ(-820) - 420 }; let b: Plek | null = null, bd = 1e9; for (let r = 30; r < 3400 && !b; r += 45) for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, h = C.kaart.hoogte(x, z); if (h > -.3 || C.kust(x, z) > 20 || C.kaart.rivierD(x, z) < 260) continue; const g = this.landin(x, z); let vlak = 0; for (let d = 20; d <= 200; d += 30) vlak += Math.max(0, C.kaart.hoogte(x + Math.sin(g) * d, z + Math.cos(g) * d) - d * .09); const s = r + vlak * 3; if (s < bd) { bd = s; b = { x, z, rot: g }; } } this.kustP.set(p, b); return b; }
  private landin(x: number, z: number) { const C = this.C, d = 70; return Math.atan2(C.kust(x + d, z) - C.kust(x - d, z), C.kust(x, z + d) - C.kust(x, z - d)); }
  /** Ankerplaats van een huis in een zee: voor de eigen kust als die eraan grenst, anders midden op het water. */
  rede(zee: number, huis: number): Plek {
    const C = this.C, P = this.r.prov, H = P[this.r.huizen[huis].hoofd], bij = [H, ...this.r.landen(huis)].find(p => p.eigenaar === huis && p.buren.includes(zee)) ?? (P[this.C.thuis].buren.includes(zee) ? P[this.C.thuis] : P.find(p => !p.zee && p.buren.includes(zee))), z = P[zee], mx = C.wx(z.x), mz = C.wz(z.y), s = bij ? this.strand(bij.id) : null; if (!s) return { x: mx, z: mz, rot: 0 };
    // Van het strand af het water op, een stuk in de richting van het midden van deze zee.
    const uit = s.rot + Math.PI; let x = s.x, w = s.z; for (let d = 0; d < 1400; d += 20) { x = s.x + Math.sin(uit) * d; w = s.z + Math.cos(uit) * d; if (C.kust(x, w) < -250) break; } const L = Math.hypot(mx - x, mz - w) || 1, t = Math.min(L * .35, 260); for (let f = 1; f > 0; f -= .25) { const px = x + (mx - x) / L * t * f, pz = w + (mz - w) / L * t * f; if (C.kust(px, pz) < -190) { x = px; w = pz; break; } } return { x, z: w, rot: s.rot + Math.PI / 2 };
  }
  /** Waar een leger of vloot staat als het in deze provincie is. nr: de hoeveelste in dezelfde plaats. */
  plaats(p: Provincie, l: { huis: number; vloot: boolean }, vijand: boolean, nr: number): Plek {
    const zij = nr ? (nr % 2 ? 1 : -1) * Math.ceil(nr / 2) : 0; if (l.vloot || p.zee) { const r = this.rede(p.zee ? p.id : this.r.o.thuiszee(l.huis), l.huis), eigen = this.r.landen(l.huis).some(q => q.buren.includes(p.id)), H = eigen ? 0 : (l.huis % 2 ? 1 : -1) * Math.ceil(l.huis / 2) /* vaste ligplaats per huis: niemand schuift op als er een vloot bij komt */; for (const f of [1, .6, .3, 0]) { const q = om(r, 150 * H * f, 170 * zij * f); if (this.C.kust(q.x, q.z) < -70) return q; } return r; }
    if (p.id === this.C.thuis) { const v = this.thuisveld(); return vijand ? om(v.aan, 120 * zij, 0) : om(v.eigen, 120 * zij, 0); } const q = this.zt.get(p.id); if (!q) return { x: 0, z: 0, rot: 0 }; const o: Plek = { x: q.x, z: q.z, rot: q.rot }; if (!vijand) return om(o, -boerenkant(this.C.kaart.seed, p.id) * (112 + 95 * nr), q.r + 92); return om(o, 125 * zij, p.fort > 1 ? q.r + BELEG : q.r + VELD, q.rot + Math.PI);
  }

  // ─── Onderweg ───
  /** Kosten om door de eigen stad te trekken: niet door muren, alleen over bruggen de rivier over. */
  private stadskosten = (x: number, z: number) => { if (Math.max(Math.abs(x), Math.abs(z)) > HALF) return 1; const w = this.r.w, v = (w.versie + w.muurVersie) * 4096 + w.net.versie, M = this.kosten; if (v !== M.v) { M.v = v; M.m.clear(); } const k = Math.round(x) * 8192 + Math.round(z); let c = M.m.get(k); if (c === undefined) M.m.set(k, c = this.reken(w, x, z)); return c; };
  /** Onthouden tot er in de stad gebouwd wordt: zoeken vraagt dezelfde plekken telkens opnieuw. */
  private kosten = { v: -1, m: new Map<number, number>() };
  private reken = (w: Wereld, x: number, z: number) => { if (w.binnenMuur({ x, z })) return 9; const h = w.kaart.hoogte(x, z), weg = w.net.wegBij({ x, z }, h < 1.2 ? 34 : 15); if (h < 1.2) return weg?.weg.brug ? 1 : 60; return weg ? .7 : 1.4 + (w.gebouwenBij(x, z, 24).length ? 2 : 0); };
  /** De weg tussen twee plekken, over land of over zee. */
  tussen(a: Plek | V2, b: Plek | V2, vloot: boolean): Lijn { const k = `${Math.round(a.x)},${Math.round(a.z)}>${Math.round(b.x)},${Math.round(b.z)}${vloot ? 'z' : ''}`; let l = this.paden.get(k); if (!l) { const om_ = `${Math.round(b.x)},${Math.round(b.z)}>${Math.round(a.x)},${Math.round(a.z)}${vloot ? 'z' : ''}`, o = this.paden.get(om_); if (o) l = maakLijn([...o.pts].reverse()); else { const p = this.C.zoekPad(a, b, vloot ? 'zee' : 'land', vloot ? null : this.stadskosten) ?? [a, b]; l = maakLijn(rond(p.map(q => ({ x: q.x, z: q.z })), 2)); } if (this.paden.size > 260) this.paden.delete(this.paden.keys().next().value!); this.paden.set(k, l); } return l; }
  private nr(l: Leger) { let n = 0; for (const q of this.r.o.legers) { if (q === l) break; if (q.vloot === l.vloot && q.prov === l.prov && (l.vloot ? q.huis === l.huis : !!q.beleg === !!l.beleg)) n++; } return n; }
  /** Waar dit leger thuishoort in zijn huidige provincie. */
  halte(l: Leger): Plek { const p = this.r.prov[l.prov]; return this.plaats(p, l, !p.zee && !l.vloot && this.r.o.isVijand(l.huis, p.eigenaar), this.nr(l)); }
  /** De lijn die een leger nu aflegt, of null als het stilstaat. */
  tocht(l: Leger): Lijn | null { if (!l.pad.length) return null; const o = this.r.o, p = this.r.prov[l.pad[0]], van = l.start ?? (l.start = this.punt(this.halte(l))); if (l.vloot && !p.zee) { const s = this.strand(p.id); if (s) return this.tussen({ x: van[0], z: van[1] }, { x: s.x - Math.sin(s.rot) * 150, z: s.z - Math.cos(s.rot) * 150 }, true); } const door = l.pad.length > 1 && !(!p.zee && o.isVijand(l.huis, p.eigenaar)); const q0 = door && !p.zee ? this.zt.get(p.id) : null, naar = q0 ? this.C.poort(q0) : this.plaats(p, l, !p.zee && o.isVijand(l.huis, p.eigenaar), door ? 0 : o.legers.filter(q => q !== l && q.vloot === l.vloot && q.prov === p.id && (!l.vloot || q.huis === l.huis) && !q.pad.length).length); return this.tussen({ x: van[0], z: van[1] }, naar, l.vloot); }
  private punt(p: V2): [number, number] { return [Math.round(p.x), Math.round(p.z)]; }
  tempo(l: Leger) { const T = troepLijst(l.troep); return l.vloot ? TEMPO.zee : T.some(([e]) => eenheid(e).klasse === 'tuig') ? TEMPO.tuig : T.every(([e]) => eenheid(e).klasse === 'ruiter') ? TEMPO.ruiter : TEMPO.voet; }
  /** De weg die een leger nu aflegt en hoeveel meter het al gelopen heeft; null als het stilstaat. */
  mars(l: Leger): Mars | null { const t = this.tocht(l); if (t) return { l: t, d: clamp(l.t, 0, 1) * t.L }; if (l.keer && l.keer.t < 1) { const p = this.tussen({ x: l.keer.x, z: l.keer.z }, this.halte(l), l.vloot); return { l: p, d: l.keer.t * p.L }; } return null; }
  /** Lengte van de terugtocht. */
  keerweg(l: Leger) { return l.keer ? this.tussen({ x: l.keer.x, z: l.keer.z }, this.halte(l), l.vloot).L : 0; }
  /** Einde van de mars van dit moment: daar begint de volgende. */
  eind(l: Leger): [number, number] { const t = this.tocht(l), p = t?.pts[t.pts.length - 1] ?? this.halte(l); return this.punt(p); }
  /** Tellen tot de volgende provincie. */
  duur(l: Leger) { const t = this.tocht(l); return t ? Math.max(40, t.L / this.tempo(l) * 10) : 1; }
  /** Plek op dit moment, met de richting waarin het leger kijkt. */
  plek(l: Leger): Plek & { loopt: boolean } { const t = this.tocht(l); if (t) return { ...opLijn(t, clamp(l.t, 0, 1) * t.L), loopt: true }; const h = this.halte(l); if (l.keer && l.keer.t < 1) { const p = this.tussen({ x: l.keer.x, z: l.keer.z }, h, l.vloot); return { ...opLijn(p, l.keer.t * p.L), loopt: true }; } return { ...h, loopt: false }; }

  // ─── Slagvelden in de wereld ───
  /** Droog en vlak genoeg om op te staan. */
  private goed(x: number, z: number, w: Wereld) { const K = this.C.kaart; return K.hoogte(x, z) > 1.6 && K.helling(x, z) < .7 && !w.binnenMuur({ x, z }); }
  /** Waar en hoe een slag in de wereld zelf wordt uitgevochten. */
  toneel(s: Strijd): Toneel | null {
    const C = this.C, p = this.r.prov[s.prov], q = this.zt.get(p.id) ?? null, thuis = p.id === C.thuis, L = (k: Strijd['a']) => this.r.o.legers.filter(l => k.legers.includes(l.id)), rug = (o: Plek): Plek => ({ ...o, rot: o.rot + Math.PI }), T = (soort: SlagSoort, w: Wereld, a: Plek, v: Plek, mid: V2, R: number, o: Partial<Toneel> = {}): Toneel => ({ soort, w, a, v, mid: { x: mid.x, z: mid.z }, R, C: 4, doel: null, muurDicht: false, ...o });
    if (s.soort === 'stad') return null; /* de eigen stad had altijd al haar eigen slagveld */
    if (s.soort === 'zee') return this.zeeslag(this.plek(L(s.v)[0] ?? L(s.a)[0]), this.plek(L(s.a)[0] ?? L(s.v)[0]), T);
    const w = thuis ? this.r.w : this.stad(p.id); if (!w) return null;
    if (s.soort === 'landing') { const k = this.strand(p.id); if (!k) return null; const zee = rug(k); return T('landing', w, om(k, 0, 30), rug(om(k, 0, 115)), om(k, 0, -50), 420, { C: 5, muurDicht: true, vlootA: om(k, 0, -310), vlootV: { ...om(k, 210, -150), rot: zee.rot + 1.2 } }); }
    if (s.soort === 'beleg' && q) { const o: Plek = { x: q.x, z: q.z, rot: q.rot }; return T('beleg', w, rug(om(o, 0, q.r + BELEG)), om(o, 0, 84), om(o, 0, 152), 360, { doel: om(o, 0, p.fort > 2 ? 46 : 38) }); }
    // Ontzet of uitval: rond het kamp van de belegeraar. De helpers komen van buiten, het garnizoen uit de poort.
    if (s.uitval || !q) { const K = L(s.v)[0] ? this.plek(L(s.v)[0]) : this.thuisveld().aan, k: Plek = { x: K.x, z: K.z, rot: K.rot }, uitPoort = s.a.garnizoen || !q; let a: Plek | null = null; if (uitPoort) { for (let d = 210; d > 90 && !a; d -= 15) { const b = om(k, 0, d); if (this.goed(b.x, b.z, w)) a = rug(b); } } else for (const h of [0, .7, -.7, 1.3, -1.3]) { const b = om({ ...k, rot: k.rot + Math.PI + h }, 0, 250); if (this.goed(b.x, b.z, w)) { a = rug(b); break; } } a ??= rug(om(k, 0, 200)); return T('veld', w, a, { ...k, rot: Math.atan2(a.x - k.x, a.z - k.z) }, { x: (a.x + k.x) / 2, z: (a.z + k.z) / 2 }, 330, { muurDicht: true }); }
    const o: Plek = { x: q.x, z: q.z, rot: q.rot }; return T('veld', w, rug(om(o, 0, q.r + VELD)), om(o, 0, q.r + 26), om(o, 0, q.r + 166), 330, { muurDicht: true });
  }
  /** Diep en ruim genoeg water vlak bij de ankerplaats van de verdediger. */
  private zeeslag(V: Plek, A: Plek, T: (soort: SlagSoort, w: Wereld, a: Plek, v: Plek, mid: V2, R: number, o?: Partial<Toneel>) => Toneel): Toneel {
    const C = this.C, d0 = dist2(A, V) > 60 ? Math.atan2(V.x - A.x, V.z - A.z) : V.rot, uit = this.landin(V.x, V.z) + Math.PI; let best = { x: V.x, z: V.z, d: d0 }, bs = -1e9; for (const ver of [0, 120, 260, 420, 640]) for (const h of [0, .5, -.5, 1, -1, 1.57, -1.57]) { const x = V.x + Math.sin(uit) * ver, z = V.z + Math.cos(uit) * ver, d = d0 + h; let ruim = 1e9; for (const f of [-1, 0, 1]) for (const g of [-110, 110]) ruim = Math.min(ruim, -C.kust(x + Math.sin(d) * 270 * f + Math.cos(d) * g, z + Math.cos(d) * 270 * f - Math.sin(d) * g)); const s = Math.min(ruim, 90) - ver * .06 - Math.abs(h) * 14; if (s > bs) { bs = s; best = { x, z, d }; } }
    const m: Plek = { x: best.x, z: best.z, rot: best.d }; return T('zee', leegLand(C.kaart, m.x, m.z), om(m, 0, -270), { ...om(m, 0, 270), rot: m.rot + Math.PI }, m, 600, { C: 8 });
  }
}

import { STIJLDOEL, verbouw } from '../core/stijl';
import { Continent, Lijn, Zetel, maakLijn, opLijn, rond } from '../core/continent';
import { eenheid, troepLijst } from '../core/eenheden';
import { HALF } from '../core/kaart';
import type { Blok } from '../core/kavels';
import { V2, clamp, dist2 } from '../core/math';
import { Lappen } from '../core/lappen';
import type { Knoop } from '../core/wegen';
import { Brug, rijksbruggen, stadsbruggen } from './bruggen';
import { Buurland } from './buurland';
import { volgorde, wal } from './bouwplan';
import { Oer, Stadje, boerenkant, leegLand, oergrond } from './nederzetting';
import type { Leger, Strijd } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import { Toneel, legerplaats } from './slag/opzet';
import type { SlagSoort } from './slag/slag';
import type { Vorm } from './stadsvormen';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// VELDTOCHT: waar alles van het rijk in de wereld staat
// De oorlog rekent in provincies; hier krijgt elk leger en elke vloot daar een echte plek bij: een kamp
// voor de poort, een ankerplaats voor de kust, of een punt onderweg. Alles volgt uit de stand van het
// spel, dus er hoeft niets extra's bewaard te worden.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Plek { x: number; z: number; rot: number; /** Schepen achter elkaar in plaats van naast elkaar. */ kolom?: boolean }
export interface Mars { l: Lijn; d: number }
/** Een plek waar een leger omheen trekt: x, z, straal, en hoeveel duurder het daarbinnen is. */
export type Boog = [number, number, number, number];
/** Meters per seconde bij gewone snelheid. Ruiters zijn anderhalf keer zo snel als voetvolk en tuig sjokt erachteraan; niemand schiet meer over de kaart terwijl de rest wandelt. */
export const /* ijlmars */ IJL = 1.35, /* over de wegen van eigen of bevriend land */ GIDS = 1.25, TEMPO = { voet: 10, tuig: 8, ruiter: 15, zee: 14 };
/** Afstand van een vijandelijk leger tot de rand van de stad: buiten schootsafstand, of in het open veld. */
const BELEG = 205, VELD = 306;
const om = (p: Plek, x: number, z: number, rot = p.rot): Plek => ({ x: p.x + Math.cos(p.rot) * x + Math.sin(p.rot) * z, z: p.z - Math.sin(p.rot) * x + Math.cos(p.rot) * z, rot });

export class Veldtocht {
  private paden = new Map<string, Lijn>(); private stadjes = new Map<number, Stadje>(); private zt = new Map<number, Zetel>(); private oer = new Map<number, Oer>(); private veld: { v: number; aan: Plek; eigen: Plek; mid: V2; R: number } | null = null; private kustP = new Map<number, Plek | null>(); private randV = '?'; versie = 0;
  constructor(private r: Rijk, readonly C: Continent) { for (const q of C.zetels) { this.zt.set(q.prov, q); this.oer.set(q.prov, oergrond(C, q.x, q.z)); } this.uitvalswegen(); this.verbind(); this.thuisveld(); /* nu alvast, onder het laadscherm */ const K = C.kaart; K.lappen = new Lappen(C); this.buurland = new Buurland(r, C, p => this.stad(p)); K.grens = this.buurland.grens; K.vreemd = this.buurland.vreemd; r.w.buurland = this.buurland; this.langsRivier(); }
  readonly buurland: Buurland;
  /** Alles wat er aan de grond buiten het speelveld veranderd is, om te bewaren. */
  naarGrond() { this.werkAf(); const L = this.C.kaart.lappen!, B = this.C.bosAnders, k = new Uint32Array(B.size), b = new Uint8Array(B.size); let i = 0; for (const [q, v] of B) { k[i] = q; b[i++] = v; } return { lappen: L.naarJson(), k, b }; }
  vanGrond(g: ReturnType<Veldtocht['naarGrond']> | undefined) { if (!g) return; const C = this.C; C.kaart.lappen!.vanJson(g.lappen); for (let i = 0; i < g.k.length; i++) { const k = g.k[i]; if (k >= C.bos.length) continue; C.bos[k] = g.b[i]; C.bosAnders.set(k, g.b[i]); } /* waar al gebouwd is staan geen bomen, ook niet in spellen van toen het land er nog anders uitzag */ const w = this.r.w; for (const g of w.gebouwen.values()) { if (Math.max(Math.abs(g.x), Math.abs(g.z)) < HALF - 20) continue; for (const q of [w.blok(g), ...g.akkers ?? []]) C.kaart.zetBos(q.x, q.z, Math.max(q.b, q.d) / 2 + 4, () => 0); } }
  get rijk() { return this.r; }
  get zetels() { return this.C.zetels; }
  zetel(p: number) { return this.zt.get(p) ?? null; }

  // ─── Steden ───
  /** Het stadje van een provincie; wordt pas gebouwd als iemand erom vraagt. */
  stad(p: number): Wereld | null { if (p === this.C.thuis) return this.r.w; const q = this.zt.get(p); if (!q) return null; return this.stadjes.get(p)?.w ?? this.bouw(q).w; }
  /** Zet het stadje neer zoals het er nu bij staat, of loopt achter wat er sindsdien gebouwd is. */
  private bouw(q: Zetel): Stadje {
    this.straks.delete(q.prov); const P = this.r.prov[q.prov], { rij, op } = volgorde(P), deel = this.delen(P, op); let s = this.stadjes.get(q.prov), stuk = this.stuk.get(q.prov); this.stuk.delete(q.prov); const nieuw = !s || !rij.startsWith(s.gedaan); if (!s || !rij.startsWith(s.gedaan)) { stuk ??= s?.w.br.lijst() ?? []; s = new Stadje(this.C, q, this.r.b.groot.has(q.prov), P.goed, (b, straat) => this.vreemd(b) ?? (straat && this.buurland?.opRijksweg(b) ? 'Ligt op een rijksweg' : null), P.plat as Vorm | undefined, P.plat ? this.oer.get(q.prov) : undefined, P.groei); s.w.naam = P.naam; this.r.bs?.koppel(s.w, P); this.stadjes.set(q.prov, s); this.versie++; }
    s.w.stijl = 0; /* elk huis volgt de stijl van het stadje, dus zelf legt het er geen vast */ for (let i = s.gedaan.length; i < rij.length; i++) s.stap(rij[i], deel.get(i) ?? 1); s.werk(deel); this.r.bl?.toepas(P); s.w.stijl = this.stijl(P); this.r.tw?.kleed(s.w, P, nieuw); if (stuk?.length) s.w.br.leg(stuk); return s;
  }
  /** Hoe ver elk lopend werk is, op plaats in het rijtje stappen. */ private delen(P: Provincie, op: number[]) { return new Map(op.map((i, j) => [i, clamp(P.werken![j].t / P.werken![j].duur, .01, .99)])); }
  private stijl(P: Provincie) { return P.stijl ?? STIJLDOEL[this.r.b.eeuw(P.eigenaar)]; }
  /** Het stadje krijgt nieuwe gevels als de tijd van zijn heer verder is. */ kleed(p: number) { const s = this.stadjes.get(p); if (s && verbouw(s.w, this.stijl(this.r.prov[p]))) s.w.versie++; }
  /** Staat er op deze plek iets van de speler? Dan bouwt het stadje eromheen. */
  private vreemd(b: Blok) { const w = this.r.w, r = Math.hypot(b.b, b.d) / 2; if (Math.max(Math.abs(b.x), Math.abs(b.z)) + r < HALF && this.C.provincie(b.x, b.z) !== this.C.thuis) return null; return w.botst(b) || !w.kavels.wegVrij(b) || w.muurRaakt(b, 1.6) || w.akkerRaakt(b) ? 'Hier heeft de kroon al gebouwd' : null; }
  /** Er begint een nieuw bouwwerk, of het schiet op. Een stadje dat nog niemand zag hoeft niets te doen. */
  bouwt(p: number) { if (this.stadjes.has(p)) this.straks.add(p); }
  /** Stadjes die nog aan de beurt moeten komen. Aan het begin van een maand gaan ze bijna allemaal tegelijk bouwen; één per tel scheelt een hapering. */
  private straks = new Set<number>();
  aanHetWerk() { for (const p of this.straks) { this.straks.delete(p); this.bouw(this.zt.get(p)!); return; }
    /* en af en toe alvast een stadje dat nog niemand bekeek: anders moeten ze er allemaal tegelijk staan zodra een leger zijn weg zoekt */ if (this.r.w.tel % 40 !== 7 || this.stadjes.size >= this.zt.size) return; const b = this.C.kaart.burcht; let q: Zetel | null = null; for (const k of this.zt.values()) if (!this.stadjes.has(k.prov) && (!q || dist2(k, b) < dist2(q, b))) q = k; if (q) this.bouw(q); }
  /** De hele rij in één keer, bijvoorbeeld vlak voor het bewaren. */ werkAf() { while (this.straks.size) this.aanHetWerk(); }
  vordert(p: number, af = false) { const s = this.stadjes.get(p), P = this.r.prov[p]; if (!s || (!af && this.straks.has(p))) return; if (af) this.bouw(this.zt.get(p)!); else s.werk(this.delen(P, volgorde(P).op)); }
  /** Waar in dit stadje de steigers staan. */ bouwplaats(p: number) { return this.stadjes.get(p)?.plaats ?? null; }
  /** Een deel van de huizen in brand, tegelijk. */ steekAan(p: number, deel: number, door: 'vuur' | 'vijand' = 'vijand', meest = 24) { if (this.stad(p)) return this.stadjes.get(p)?.brand(deel, door, meest) ?? 0; return 0; }
  brandt(dt: number) { for (const s of this.stadjes.values()) s.tik(dt); }
  /** Wat er kapot is in steden die nog opgezet moeten worden, per provincie. */ private stuk = new Map<number, number[][]>();
  /** Het stadje als het er al staat; bouwt niets. */ stadKlaar(p: number) { return this.stadjes.get(p)?.w ?? null; }
  /** Hoeveel er in een stad in puin ligt, of null als niemand haar nog opgezet heeft. */ brandstand(p: number) { return this.stadjes.get(p)?.w.br.cijfers() ?? null; }
  naarBrand() { const U: [number, number[][]][] = [...this.stuk]; for (const [p, s] of this.stadjes) { const L = s.w.br.lijst(); if (L.length) U.push([p, L]); } return U; }
  vanBrand(U: [number, number[][]][]) { this.stuk = new Map(U); for (const [p, s] of this.stadjes) { const L = this.stuk.get(p); if (L) { this.stuk.delete(p); s.w.br.leg(L); } } }
  /** Bouwt het dichtstbijzijnde stadje dat nog ontbreekt. */
  bouwVerder(x: number, z: number): boolean { let b: Zetel | null = null, bd = 1e9; for (const q of this.C.zetels) { if (this.stadjes.has(q.prov)) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } if (!b) return false; this.stad(b.prov); return true; }
  /** Gebouw van een stadje onder dit punt; de hoofdstad kent haar eigen gebouwen. */
  gebouwOp(x: number, z: number) { for (const q of this.C.zetels) if (Math.hypot(q.x - x, q.z - z) < q.r + 90) { const w = this.stadjes.get(q.prov)?.w; return w ? w.gebouwOp({ x, z }) : null; } return null; }
  *gebouwd() { for (const [prov, s] of this.stadjes) yield { prov, w: s.w }; }
  /** Dode einden bij de rand van het speelveld. */
  private einden(m: number) { const uit: Knoop[] = []; for (const k of this.r.w.net.knopen.values()) if (Math.max(Math.abs(k.x), Math.abs(k.z)) > HALF - m && k.wegen.length === 1 && !uit.some(e => dist2(e, k) < 40)) uit.push(k); return uit; }
  /** Zorgt dat er vanuit de stad een echte weg naar de buren loopt: een spoor dat vlak voor de rand ophoudt wordt doorgetrokken, en is er geen, dan komt er een. */
  private uitvalswegen() {
    const w = this.r.w, net = w.net, C = this.C; if (!net.knopen.size) return; const leg = (p: V2[]) => { const l = maakLijn(rond(p, 2)), n = Math.max(1, Math.round(l.L / 14)), P: V2[] = []; for (let i = 0; i <= n; i++) { const q = opLijn(l, i / n * l.L); P.push({ x: q.x, z: q.z }); } return w.legWeg(P, 'pad', true).ok; }, uit = (p: V2) => Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF - 34;
    if (w.tel < 9) for (const k of this.einden(190)) { if (uit(k)) continue; const v = net.wegen.get(k.wegen[0])!, o = net.knopen.get(v.a === k.id ? v.b : v.a)!, h = Math.abs(k.x) > Math.abs(k.z) ? Math.atan2(Math.sign(k.x), 0) : Math.atan2(0, Math.sign(k.z)), a = Math.atan2(k.x - o.x, k.z - o.z); for (const f of [.5, .8, .2, 1]) { const r = a + Math.atan2(Math.sin(h - a), Math.cos(h - a)) * f, P: V2[] = [{ x: k.x, z: k.z }]; let q: V2 = P[0]; while (!uit(q) && P.length < 24) { q = { x: q.x + Math.sin(r) * 14, z: q.z + Math.cos(r) * 14 }; P.push(q); } if (uit(q) && !P.some((p, i) => i && (w.kaart.hoogte(p.x, p.z) < 1.5 || w.kaart.helling(p.x, p.z) > .4)) && leg(P)) break; } }
    if (this.einden(46).length) return; const c = [...w.gebouwen.values()].find(g => g.type === 'kasteel') ?? w.kaart.burcht, K = [...net.knopen.values()].filter(k => k.y < 90); let klaar = false;
    for (const b of this.r.prov[C.thuis].buren.map(b => this.zt.get(b)).filter((q): q is Zetel => !!q).sort((a, d) => dist2(a, c) - dist2(d, c))) { if (klaar) break; const p = C.poort(b), k = K.reduce((a, d) => dist2(d, p) < dist2(a, p) ? d : a), l = C.zoekPad(k, p, 'land', this.stadskosten); if (!l) continue; const n = l.findIndex(uit); if (n < 1) continue; const a = l[n - 1], d = l[n], t = Math.max(0, Math.min(1, (HALF - 24 - Math.max(Math.abs(a.x), Math.abs(a.z))) / Math.max(1, Math.max(Math.abs(d.x), Math.abs(d.z)) - Math.max(Math.abs(a.x), Math.abs(a.z))))); klaar = leg([{ x: k.x, z: k.z }, ...l.slice(1, n), { x: a.x + (d.x - a.x) * t, z: a.z + (d.z - a.z) * t }]); }
  }
  /** Een nieuwe rijksweg loopt om de stad en om losse gehuchten heen. */ private vrijland = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < HALF + 40 ? 6 : this.r.w.gebouwenBij(x, z, 40).length ? 14 : 1;
  /** Sluit de wegen van de stad aan op de rijkswegen, waar ze het speelveld uit lopen. */
  verbind() {
    const eind = this.einden(46).map(k => ({ x: k.x, z: k.z })), v = eind.map(e => `${Math.round(e.x)},${Math.round(e.z)}`).sort().join('|'); if (v === this.randV) return; this.randV = v; const C = this.C, T = C.thuis; for (let i = C.wegen.length - 1; i >= 0; i--) if (C.wegen[i].a === T) C.wegen.splice(i, 1);
    const W = this.r.w, oud = W.uitwegen?.v === v ? W.uitwegen.l : null, n0 = C.wegen.length; /* na laden lopen ze precies zoals ze liepen, ook als er intussen iets naast gebouwd is */ if (oud) { for (const [q, l] of oud) C.legWeg(T, q, l.map(([x, z]) => ({ x, z }))); if (C.wegen.length > n0) C.effen(C.wegen.slice(n0)); this.paden.clear(); this.versie++; return; }
    const nieuw: [number, V2[]][] = [], L = eind.length ? eind : [{ x: HALF, z: 0 }], buren = this.r.prov[T].buren.map(b => this.zt.get(b)).filter((q): q is Zetel => !!q), gebruikt = new Set<V2>(); for (const q of buren) { const p = C.poort(q), k = [...L].sort((a, c) => dist2(a, p) - dist2(c, p)).slice(0, 2).map(e => ({ e, l: C.zoekPad(e, p, 'land', this.vrijland) })).filter((o): o is { e: V2; l: V2[] } => !!o.l).map(o => ({ e: o.e, l: maakLijn(o.l) })).sort((a, c) => a.l.L - c.l.L)[0]; if (k) { C.legWeg(T, q.prov, k.l.pts); nieuw.push([q.prov, k.l.pts]); gebruikt.add(k.e); } }
    /* Ook de andere wegen die het speelveld uit lopen komen ergens uit. */ for (const e of eind) { if (gebruikt.has(e) || !buren.length) continue; const q = buren.reduce((a, b) => dist2(C.poort(b), e) < dist2(C.poort(a), e) ? b : a), l = C.zoekPad(e, C.poort(q), 'land', this.vrijland); if (l) { C.legWeg(T, q.prov, l); nieuw.push([q.prov, l]); } }
    W.uitwegen = { v, l: nieuw.map(([q, l]) => [q, l.map(p => [p.x, p.z])]) }; if (C.wegen.length > n0) C.effen(C.wegen.slice(n0)); this.paden.clear(); this.versie++;
  }

  // ─── De rivier ───
  /** Provincies langs de rivier, van de monding stroomopwaarts. */ rivier: { prov: number; x0: number; x1: number }[] = []; /** De zee waar de rivier in uitkomt. */ mondzee = -1;
  private langsRivier() { const C = this.C, P = this.r.prov, M = C.mond; this.mondzee = P[C.provincie(M.x, M.z)]?.zee ? C.provincie(M.x, M.z) : P.find(p => p.zee && P[C.thuis].buren.includes(p.id))?.id ?? -1; for (let x = M.x; x < C.x1 - 130; x += 24) { const q = C.geul(x), n = C.provincie(q.x, q.z); if (!P[n] || P[n].zee) continue; const l = this.rivier[this.rivier.length - 1]; if (l && l.prov === n) l.x1 = x; else this.rivier.push({ prov: n, x0: x, x1: x }); } this.rivier = this.rivier.filter(q => q.x1 - q.x0 > 150); }
  aanRivier(p: number) { return this.rivier.some(q => q.prov === p); }
  private brugV = ''; private brugL: Brug[] = [];
  /** Alle ophaalbruggen over de rivier: in de stad en in de rijkswegen. */
  get bruggen(): Brug[] { const w = this.r.w, v = `${this.C.versie}|${w.net.versie}`; if (v !== this.brugV) { this.brugV = v; this.brugL = [...stadsbruggen(w), ...rijksbruggen(this.C, this.brugL)]; w.ophaal = this.brugL; } return this.brugL; }
  /** Halve lengte van een vloot die achter elkaar vaart. */
  private halveSliert(l: Leger) { let n = 0; for (const [e, k] of troepLijst(l.troep)) if (eenheid(e).zee) n += Math.min(6, Math.max(1, Math.round(k))); return (Math.min(12, n) - 1) * 20; }
  /** Eerstvolgende brug op de route van deze vloot, als hij er bijna is. */
  brugVoor(l: Leger): Brug | null { const m = this.mars(l); if (!m || !this.bruggen.length) return null; const p = opLijn(m.l, m.d); if (!this.C.opRivier(p.x, p.z, 0)) return null; const h = this.halveSliert(l), q = opLijn(m.l, m.d + h + 62), a = Math.min(p.x, q.x), b = Math.max(p.x, q.x); let best: Brug | null = null; for (const B of this.bruggen) if (B.x > a && B.x < b && (!best || Math.abs(B.x - p.x) < Math.abs(best.x - p.x))) best = B; return best; }
  /** Welke bruggen er open moeten: voor elk schip dat erdoor mag en er bijna is. */
  bedienBruggen() { const B = this.bruggen; if (!B.length) return; for (const b of B) { b.wil = b.stuk > this.r.w.tel ? 1 : 0; b.bezet = false; }
    for (const l of this.r.o.legers) if (!l.vloot && (l.pad.length || l.keer)) { const p = this.plek(l); if (Math.abs(p.z - this.C.kaart.rivierZ(p.x)) < 110) for (const b of B) if (Math.hypot(b.x - p.x, b.z - p.z) < 48) b.bezet = true; }
    for (const l of this.r.o.legers) if (l.vloot && (l.pad.length || l.keer)) { const p = this.plek(l); if (!this.C.opRivier(p.x, p.z, 0)) continue; const s = Math.sign(Math.sin(p.rot)) || 1, h = this.halveSliert(l); for (const b of B) { const af = (b.x - p.x) * s; if (af > -h - 46 && af < h + 135 && !b.bezet && this.r.o.brugVrij(l.huis, b)) b.wil = 1; } }
    for (const k of this.r.h.brugWens()) for (const b of B) { const af = (b.x - k.x) * k.s; if (af > -52 && af < 120 && !b.bezet && this.r.o.brugVrij(k.huis, b)) b.wil = 1; } }
  /** Moet dit leger wachten omdat de brug voor hem openstaat? */
  brugOpen(l: Leger) { const m = this.mars(l); if (!m) return false; const p = opLijn(m.l, m.d); if (Math.abs(p.z - this.C.kaart.rivierZ(p.x)) > 150) return false; const q = opLijn(m.l, m.d + 70); return this.bruggen.some(b => b.wil && Math.hypot(b.x - p.x, b.z - p.z) >= 48 && Math.hypot(b.x - q.x, b.z - q.z) < 48); }
  private oevers = new Map<number, Plek | null>();
  /** Aanlegplaats aan de rivier: waar troepen aan land gaan, met rot het land in. bij: zo dicht mogelijk bij deze plek. */
  oever(p: number, bij: V2 | null = null): Plek | null {
    if (!bij && this.oevers.has(p)) return this.oevers.get(p)!; const C = this.C, K = C.kaart, c = bij ?? this.zt.get(p) ?? K.burcht; let b: Plek | null = null, bd = 1e9; for (const q of this.rivier) if (q.prov === p) for (let x = q.x0 + 30; x < q.x1 - 20; x += bij ? 14 : 30) { if (this.bruggen.some(o => Math.abs(o.x - x) < 46)) continue; for (const zij of [1, -1]) { const m = C.geul(x), n = { x: Math.cos(m.rot) * -zij, z: Math.sin(m.rot) * zij }, br = K.rivierBreedte(x) + 9, px = m.x + n.x * br, pz = m.z + n.z * br, lx = px + n.x * 55, lz = pz + n.z * 55; if (C.provincie(lx, lz) !== p || K.hoogte(px, pz) < .5 || K.hoogte(lx, lz) < 1.4) continue; const d = Math.hypot(px - c.x, pz - c.z) + Math.max(0, K.hoogte(lx, lz) - 8) * 9; if (d < bd) { bd = d; b = { x: px, z: pz, rot: Math.atan2(n.x, n.z) }; } } }
    if (!bij) this.oevers.set(p, b); return b;
  }
  /** Waar een vloot die in deze provincie wil landen haar troepen afzet: op het strand of aan de rivieroever. gericht: zo dicht mogelijk bij de gevraagde plek. */
  aanLand(p: number, bij: V2, gericht = false): (Plek & { oever: boolean; schip: V2 }) | null { const kust = this.r.prov[p].buren.some(b => this.r.prov[b].zee), k = kust ? this.strand(p) : null, op = this.C.opRivier(bij.x, bij.z, -60), o = this.aanRivier(p) ? this.oever(p, gericht || op ? bij : null) : null; if (o && (!k || (gericht ? dist2(o, bij) < dist2(k, bij) : op))) { const m = this.C.geul(o.x), d = Math.max(4, dist2(m, o) - 27); return { ...o, oever: true, schip: { x: o.x - Math.sin(o.rot) * (dist2(m, o) - d), z: o.z - Math.cos(o.rot) * (dist2(m, o) - d) } }; } return k ? { ...k, oever: false, schip: { x: k.x - Math.sin(k.rot) * 150, z: k.z - Math.cos(k.rot) * 150 } } : null; }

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
    if (p.id === this.C.thuis) { const v = this.thuisveld(); return vijand ? om(v.aan, 120 * zij, 0) : om(v.eigen, 120 * zij, 0); } const q = this.zt.get(p.id); if (!q) return { x: 0, z: 0, rot: 0 }; if (!vijand) return this.droog(q, -boerenkant(this.C.kaart.seed, p.id) * (112 + 95 * nr), q.r + 92, 0); return this.droog(q, 125 * zij, wal(p) ? q.r + BELEG : q.r + VELD, Math.PI);
  }
  private droogP = new Map<string, Plek>();
  /** Een plek bij een stadje, x opzij en z vooruit vanaf de poort. Ligt die in de rivier, op een klif of op de andere oever, dan schuift hij om het stadje heen tot hij goed ligt. */
  private droog(q: Zetel, x: number, z: number, draai: number): Plek {
    const sl = `${q.prov}|${x}|${Math.round(z)}|${draai ? 1 : 0}`, er = this.droogP.get(sl); if (er) return { ...er }; const K = this.C.kaart, op = (d: number, f: number): Plek => om({ x: q.x, z: q.z, rot: q.rot + d }, x * f, z * f, q.rot + d + draai);
    const goed = (p: Plek) => { if (K.hoogte(p.x, p.z) < 1.2 || K.helling(p.x, p.z) > .6) return false; const L = Math.hypot(p.x - q.x, p.z - q.z); let nat = 0; for (let d = q.r; d < L; d += 12) if (K.hoogte(q.x + (p.x - q.x) * d / L, q.z + (p.z - q.z) * d / L) < .6 && ++nat > 1) return false; return true; };
    const eerst = op(0, 1); let b = eerst; if (!goed(b)) zoek: for (const f of [1, .88, 1.15]) for (let d = .12; d < 3.1; d += .12) for (const k of [d, -d]) { const p = op(k, f); if (goed(p)) { b = p; break zoek; } } this.droogP.set(sl, b); return { ...b };
  }

  // ─── Onderweg ───
  /** Kosten om door de eigen stad te trekken: niet door muren, alleen over bruggen de rivier over. */
  private stadskosten = (x: number, z: number) => { if (Math.max(Math.abs(x), Math.abs(z)) > HALF && !this.C.kaart.lappen?.bij(x, z)) return 1; const w = this.r.w, v = (w.versie + w.muurVersie) * 4096 + w.net.versie, M = this.kosten; if (v !== M.v) { M.v = v; M.m.clear(); } const k = Math.round(x) * 8192 + Math.round(z); let c = M.m.get(k); if (c === undefined) M.m.set(k, c = this.reken(w, x, z)); return c; };
  /** Onthouden tot er in de stad gebouwd wordt: zoeken vraagt dezelfde plekken telkens opnieuw. */
  private kosten = { v: -1, m: new Map<number, number>() };
  private reken = (w: Wereld, x: number, z: number) => { if (w.binnenMuur({ x, z })) return 9; const h = w.kaart.hoogte(x, z), weg = w.net.wegBij({ x, z }, h < 1.2 ? 34 : 15); if (h < 1.2) return weg?.weg.brug ? 1 : 60; return weg ? .7 : 1.4 + (w.iets(x, z, 24) ? 2 : 0); };
  /** De weg tussen twee plekken, over land of over zee. */
  tussen(a: Plek | V2, b: Plek | V2, vloot: boolean, /** Hier trekt het met een boog omheen: x, z, straal en hoe zwaar dat weegt. */ mijd?: Boog[]): Lijn {
    const m = vloot ? 'z' : mijd?.length ? `!${mijd.join()}` : '', ka = `${Math.round(a.x)},${Math.round(a.z)}`, kb = `${Math.round(b.x)},${Math.round(b.z)}`, k = `${ka}>${kb}${m}`; let l = this.paden.get(k); if (l) return l;
    /* heen en terug is dezelfde weg, en altijd in dezelfde richting gezocht: dan maakt het niet uit wie er het eerst vroeg, ook niet na laden. Het zoeken begint aan de kant waar het moeilijk gaat, achter muren of water: andersom zoekt het eerst de halve wereld af voor het daar naar binnen wil */ const za = vloot ? 0 : this.stroef(a), zb = vloot ? 0 : this.stroef(b); if (za < zb || (za === zb && ka > kb)) { this.zet(k, l = maakLijn([...this.tussen(b, a, vloot, mijd).pts].reverse())); return l; }
    /* raakt de gewone weg geen enkele boog, dan is dat ook de beste weg eromheen: niet nog eens zoeken */ if (m && !vloot) { l = this.tussen(a, b, false); if (!this.door(l, mijd!)) { this.zet(k, l); return l; } }
    const p = this.C.zoekPad(a, b, vloot ? 'zee' : 'land', vloot ? null : m ? this.metBoog(mijd!) : this.stadskosten, true) ?? [a, b]; l = maakLijn(rond(p.map(q => ({ x: q.x, z: q.z })), 2)); if (!vloot) l = this.doorStraten(l); this.zet(k, l); return l;
  }
  /** Hoe moeilijk je hier wegkomt: de kosten van de grond eromheen. */
  private stroef(p: V2) { if (Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF + 50 && !this.C.kaart.lappen?.bij(p.x, p.z)) return 9; let s = 0; for (const [x, z] of [[0, 0], [48, 0], [-48, 0], [0, 48], [0, -48], [96, 0], [-96, 0], [0, 96], [0, -96]]) s += this.stadskosten(p.x + x, p.z + z); return Math.round(s); }
  private zet(k: string, l: Lijn) { if (this.paden.size > 260) this.paden.delete(this.paden.keys().next().value!); this.paden.set(k, l); }
  /** Komt deze lijn binnen een van de bogen? */
  private door(l: Lijn, M: Boog[]) { for (const [x, z, R] of M) for (let d = 0; d <= l.L;) { const p = opLijn(l, d), e = Math.hypot(p.x - x, p.z - z) - R; if (e < 0) return true; d += Math.max(20, e); } return false; }
  private metBoog(M: Boog[]) { return (x: number, z: number) => { let c = this.stadskosten(x, z); for (const [bx, bz, R, w] of M) if ((x - bx) ** 2 + (z - bz) ** 2 < R * R) c *= w; return c; }; }
  /** Vervangt het begin en het eind van een tocht door een fijne route als die door bebouwing gaat: door de straten en door de poort, niet dwars door een huis. */
  private doorStraten(l: Lijn): Lijn {
    const n = l.pts.length - 1, druk = (p: V2) => this.stedenBij(p.x, p.z).some(w => w.iets(p.x, p.z, 60) || w.muren.length > 0 && w.muurRaakt({ x: p.x, z: p.z, rot: 0, b: 60, d: 60 }, 4)); let raak = false; for (let d = 0; d < Math.min(l.L, 460) && !raak; d += 40) raak = druk(opLijn(l, d)) || druk(opLijn(l, l.L - d)); if (!raak) return l;
    const a = l.pts[0], b = l.pts[n]; if (l.L < 950) { const f = this.fijn(a, b); return f ? maakLijn(rond(f, 1)) : l; } const p = opLijn(l, 430), q = opLijn(l, l.L - 430), A = this.fijn(a, p), B = this.fijn(q, b), mid: V2[] = []; let d = 0; for (let i = 0; i <= n; i++) { if (i) d += dist2(l.pts[i - 1], l.pts[i]); if (d > 430 && d < l.L - 430) mid.push(l.pts[i]); } return maakLijn([...(A ? rond(A, 1) : [a, p]), ...mid, ...(B ? rond(B, 1) : [q, b])]);
  }
  /** Werelden met gebouwen in de buurt: de eigen stad en gehuchten, en het stadje dat hier staat. */
  /** Steden rond een plek die er al staan, met je eigen stad voorop; bouwt er geen bij. */
  stedenKlaar(x: number, z: number, r: number): Wereld[] { const L = [this.r.w]; for (const q of this.C.zetels) { const s = this.stadjes.get(q.prov); if (s && Math.hypot(q.x - x, q.z - z) < q.r + r) L.push(s.w); } return L; }
  private stedenBij(x: number, z: number): Wereld[] { const L = [this.r.w]; for (const q of this.C.zetels) if (Math.hypot(q.x - x, q.z - z) < q.r + 330) { const w = this.stad(q.prov); if (w) L.push(w); } return L; }
  /** Zoekt op een raster van tien meter, om huizen, muren en water heen; wegen lopen het vlotst. */
  private fijn(a: V2, b: V2): V2[] | null {
    const R = 10, m = 180, x0 = Math.min(a.x, b.x) - m, z0 = Math.min(a.z, b.z) - m, nx = Math.ceil((Math.abs(a.x - b.x) + m * 2) / R), nz = Math.ceil((Math.abs(a.z - b.z) + m * 2) / R), W = this.stedenBij((a.x + b.x) / 2, (a.z + b.z) / 2); for (const w of [...this.stedenBij(a.x, a.z), ...this.stedenBij(b.x, b.z)]) if (!W.includes(w)) W.push(w);
    const K = this.C.kaart, C = new Float32Array(nx * nz), G = new Float32Array(nx * nz).fill(1e9), U = new Int32Array(nx * nz).fill(-1), dicht = new Uint8Array(nx * nz), cel = (p: V2) => clamp(Math.round((p.z - z0) / R), 0, nz - 1) * nx + clamp(Math.round((p.x - x0) / R), 0, nx - 1), px = (k: number) => x0 + (k % nx) * R, pz = (k: number) => z0 + Math.floor(k / nx) * R, S = cel(a), E = cel(b);
    /* Eerst alles inkleuren: grond, dan huizen, muren, en de wegen er weer overheen. */ const vlek = (x: number, z: number, r: number, f: (x: number, z: number, k: number) => void) => { for (let j = Math.max(0, Math.ceil((z - r - z0) / R)); j <= Math.min(nz - 1, (z + r - z0) / R); j++) for (let i = Math.max(0, Math.ceil((x - r - x0) / R)); i <= Math.min(nx - 1, (x + r - x0) / R); i++) f(x0 + i * R, z0 + j * R, j * nx + i); }, lijn = (p: V2, q: V2, r: number, c: number) => { const L = dist2(p, q), dx = (q.x - p.x) / (L || 1), dz = (q.z - p.z) / (L || 1); vlek((p.x + q.x) / 2, (p.z + q.z) / 2, L / 2 + r, (x, z, k) => { const t = clamp((x - p.x) * dx + (z - p.z) * dz, 0, L); if (Math.hypot(x - p.x - dx * t, z - p.z - dz * t) < r) C[k] = c; }); };
    const rx = (nx * R) / 2, rz = (nz * R) / 2, straal = Math.hypot(rx, rz); for (const w of W) { for (const g of w.gebouwenBij(x0 + rx, z0 + rz, straal)) { const q = w.blok(g), c = Math.cos(q.rot), s = Math.sin(q.rot); vlek(q.x, q.z, Math.hypot(q.b, q.d) / 2 + 4, (x, z, k) => { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * c - dz * s) < q.b / 2 + 3 && Math.abs(dx * s + dz * c) < q.d / 2 + 3) C[k] = 40; }); } for (const mu of w.muren) for (let i = 0; i + 1 < mu.punten.length + (mu.dicht ? 1 : 0); i++) lijn(mu.punten[i], mu.punten[(i + 1) % mu.punten.length], 6.5, 90); for (const id of w.net.bijGebied({ x: x0, z: z0 }, { x: x0 + nx * R, z: z0 + nz * R }, 8)) { const g = w.net.wegen.get(id)!, p = w.net.knopen.get(g.a)!, q = w.net.knopen.get(g.b)!; lijn(p, q, 5.6, .8); } }
    const hg = new Float32Array(nx * nz).fill(1e9), hoog = (k: number) => hg[k] < 1e8 ? hg[k] : hg[k] = K.hoogte(px(k), pz(k)); /* De helling volgt uit de buren op het raster: dat scheelt vier keer opnieuw uitrekenen. */ const kost = (k: number) => { if (C[k]) return C[k]; const h = hoog(k); if (h < .9) return C[k] = 60; const i = k % nx, o = i < nx - 1 ? k + 1 : k, w = i ? k - 1 : k, d = k + nx < hg.length ? k + nx : k, u = k >= nx ? k - nx : k; return C[k] = 1.3 + Math.hypot((hoog(o) - hoog(w)) / ((o - w) * R), (hoog(d) - hoog(u)) / (((d - u) / nx) * R)) * 3; };
    const hk: number[] = [S], hf: number[] = [0], duw = (k: number, f: number) => { let i = hk.length; hk.push(k); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; } hk[i] = k; hf[i] = f; }, pak = () => { const r = hk[0], k = hk.pop()!, f = hf.pop()!, n = hk.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hk[i] = hk[c]; hf[i] = hf[c]; i = c; } hk[i] = k; hf[i] = f; } return r; };
    G[S] = 0; while (hk.length) { const k = pak(); if (k === E) break; if (dicht[k]) continue; dicht[k] = 1; const i = k % nx, j = Math.floor(k / nx); for (let q = 0; q < 8; q++) { const u = i + [1, -1, 0, 0, 1, 1, -1, -1][q], w = j + [0, 0, 1, -1, 1, -1, 1, -1][q]; if (u < 0 || w < 0 || u >= nx || w >= nz) continue; const n = w * nx + u; if (dicht[n]) continue; const g = G[k] + kost(n) * (q < 4 ? 1 : 1.414); if (g >= G[n]) continue; G[n] = g; U[n] = k; duw(n, g + Math.hypot(px(n) - b.x, pz(n) - b.z) / R * .8); } }
    if (U[E] < 0 && E !== S) return null; const p: V2[] = [{ x: b.x, z: b.z }]; for (let k = U[E]; k >= 0 && k !== S; k = U[k]) p.push({ x: px(k), z: pz(k) }); p.push({ x: a.x, z: a.z }); p.reverse(); /* knikken van het raster eruit zolang de rechte lijn even goedkoop is */ const uit: V2[] = [p[0]]; for (let i = 0; i < p.length - 1;) { let j = i + 1; for (let q = Math.min(p.length - 1, i + 9); q > j; q--) { const L = dist2(p[i], p[q]), n = Math.max(1, Math.round(L / 7)); let s = 0, langs = 0; for (let t = 1; t <= n; t++) s = Math.max(s, kost(cel({ x: p[i].x + (p[q].x - p[i].x) * t / n, z: p[i].z + (p[q].z - p[i].z) * t / n }))); for (let t = i + 1; t <= q; t++) langs = Math.max(langs, kost(cel(p[t]))); if (s <= langs + .15) { j = q; break; } } uit.push(p[j]); i = j; } /* korte stukken, zodat het afronden van een hoek nooit een huis raakt */ return uit.flatMap((q, i) => { if (!i) return [q]; const o = uit[i - 1], n = Math.max(1, Math.ceil(dist2(o, q) / 11)); return Array.from({ length: n }, (_, t) => ({ x: o.x + (q.x - o.x) * (t + 1) / n, z: o.z + (q.z - o.z) * (t + 1) / n })); });
  }

  // ─── Zelf gekozen plekken ───
  /** Provincie waar een leger of vloot op deze plek bij hoort; aan de kust telt het dichtstbijzijnde land of water. */
  gebied(x: number, z: number, vloot: boolean): number { const C = this.C; if (vloot && C.opRivier(x, z, -30)) return this.mondzee; const P = this.r.prov, goed = (n: number) => n >= 0 && P[n] && P[n].zee === vloot; const n = C.provincie(x, z); if (goed(n)) return n; for (const r of [48, 96, 150, 210]) for (let i = 0; i < 12; i++) { const q = C.provincie(x + Math.sin(i * .5236) * r, z + Math.cos(i * .5236) * r); if (goed(q)) return q; } return -1; }
  /** Kan hier een leger staan of een vloot voor anker? Dichtbij genoeg water, vlak genoeg land, en niet in een huis. */
  private staat(x: number, z: number, vloot: boolean) { const C = this.C, K = C.kaart; if (x < C.x0 + 60 || z < C.z0 + 60 || x > C.x1 - 60 || z > C.z1 - 60) return false; if (vloot) return C.kust(x, z) < -96 || C.opRivier(x, z); if (K.hoogte(x, z) < 1.2 || K.helling(x, z) > .75) return false; for (const w of this.stedenBij(x, z)) if (w.botst({ x, z, rot: 0, b: 9, d: 9 }, 0, .5) || (w.muren.length && w.muurRaakt({ x, z, rot: 0, b: 6, d: 6 }, 4))) return false; return true; }
  /** Staat hier een huis, of ligt hier water (voor een schip: land)? Voor de opstelling van een leger dat stilstaat. */
  dicht(x: number, z: number, vloot: boolean) { const h = this.C.kaart.hoogte(x, z); if (vloot) return h > -1.4; if (h < 1) return true; for (const w of this.stedenBij(x, z)) if (w.gebouwOp({ x, z })) return true; return false; }
  /** Dichtstbijzijnde plek waar het wel kan. */
  vrij(x: number, z: number, vloot: boolean): V2 | null { if (this.staat(x, z, vloot)) return { x, z }; if (vloot && this.C.opRivier(x, z, -34)) { const q = this.C.geul(x, z > this.C.kaart.rivierZ(x) ? 99 : -99); return { x: q.x, z: q.z }; } const st = vloot ? 34 : 12; for (let r = 1; r < 13; r++) for (let i = 0, n = 6 + r * 4; i < n; i++) { const a = i / n * 6.2832, px = x + Math.sin(a) * r * st, pz = z + Math.cos(a) * r * st; if (this.staat(px, pz, vloot)) return { x: px, z: pz }; } return null; }
  private nr(l: Leger) { let n = 0; for (const q of this.r.o.legers) { if (q === l) break; if (!q.post && q.vloot === l.vloot && q.prov === l.prov && (l.vloot ? q.huis === l.huis : !!q.beleg === !!l.beleg)) n++; } return n; }
  /** Waar dit leger thuishoort in zijn huidige provincie. */
  halte(l: Leger): Plek { if (l.post && !l.beleg) return { x: l.post[0], z: l.post[1], rot: l.post[2] }; const p = this.r.prov[l.prov]; return this.plaats(p, l, !p.zee && !l.vloot && this.r.o.isVijand(l.huis, p.eigenaar), this.nr(l)); }
  /** De lijn die een leger nu aflegt, of null als het stilstaat. */
  tocht(l: Leger): Lijn | null { if (!l.pad.length) return null; const p = this.r.prov[l.pad[0]], van = l.start ?? (l.start = this.punt(this.halte(l))); if (l.vloot && !p.zee) { const s = this.aanLand(p.id, l.post ? { x: l.post[0], z: l.post[1] } : { x: van[0], z: van[1] }, !!l.post); if (s) return this.tussen({ x: van[0], z: van[1] }, { x: Math.round(s.schip.x), z: Math.round(s.schip.z) }, true); } return this.tussen({ x: van[0], z: van[1] }, this.halverwege(l, l.pad), l.vloot, l.mijd); }
  /** Waar het eerste stuk van deze route eindigt: bij de poort, op de vaste plek of waar het heen gestuurd is. */
  private halverwege(l: Leger, pad: number[]): V2 { const o = this.r.o, p = this.r.prov[pad[0]]; if (l.post && pad.length === 1 && p.zee === l.vloot) return { x: l.post[0], z: l.post[1] }; const vij = !p.zee && (o.isVijand(l.huis, p.eigenaar)), door = pad.length > 1 && !vij, q0 = door && !p.zee ? this.zt.get(p.id) : null; return q0 ? this.C.poort(q0) : this.plaats(p, l, vij, door ? 0 : o.legers.filter(q => q !== l && q.vloot === l.vloot && q.prov === p.id && (!l.vloot || q.huis === l.huis) && !q.pad.length).length); }
  /** Alle stukken van een route over land, van waar het leger nu staat tot het eind. */
  benen(l: Leger, pad: number[], mijd?: Boog[]): Lijn[] { let van = this.punt(this.plek(l)); const uit: Lijn[] = []; for (let i = 0; i < pad.length; i++) { const q = this.tussen({ x: van[0], z: van[1] }, this.halverwege(l, pad.slice(i)), false, mijd); uit.push(q); van = this.punt(q.pts[q.pts.length - 1]); } return uit; }
  private punt(p: V2): [number, number] { return [Math.round(p.x), Math.round(p.z)]; }
  tempo(l: Leger) { const T = troepLijst(l.troep); return (l.vloot ? TEMPO.zee : T.some(([e]) => eenheid(e).klasse === 'tuig') ? TEMPO.tuig : T.every(([e]) => eenheid(e).klasse === 'ruiter') ? TEMPO.ruiter : TEMPO.voet) * this.r.a.leger(l).tempo * (1 - (l.moe ?? 0) * .0016) * (this.ijlt(l) ? IJL : 1) * (l.gids ? GIDS : 1); }
  /** Loopt dit leger nu op ijlmars? Wie doodop is, houdt het niet vol, en tuig laat zich niet opjagen. */
  ijlt(l: Leger) { return !!l.ijl && !l.vloot && (l.moe ?? 0) < 82 && !troepLijst(l.troep).some(([e]) => eenheid(e).klasse === 'tuig'); }
  /** De weg die een leger nu aflegt en hoeveel meter het al gelopen heeft; null als het stilstaat. */
  mars(l: Leger): Mars | null { if (l.slag) { const m = l.slag.mars; if (!m) return null; const p = this.tussen({ x: m.a[0], z: m.a[1] }, { x: m.b[0], z: m.b[1] }, l.vloot), sn = Math.hypot(l.slag.vx, l.slag.vz); return { l: p, d: Math.min(p.L, Math.max(0, m.d - sn * (1 - clamp((this.r.w.tel - l.slag.t) / 10, 0, 1)))) }; } const t = this.tocht(l); if (t) return { l: t, d: clamp(l.t, 0, 1) * t.L }; if (l.keer && l.keer.t < 1) { const p = this.tussen({ x: l.keer.x, z: l.keer.z }, this.halte(l), l.vloot, l.mijd); return { l: p, d: l.keer.t * p.L }; } return null; }
  /** Lengte van de terugtocht. */
  keerweg(l: Leger) { return l.keer ? this.tussen({ x: l.keer.x, z: l.keer.z }, this.halte(l), l.vloot, l.mijd).L : 0; }
  /** Einde van de mars van dit moment: daar begint de volgende. */
  eind(l: Leger): [number, number] { const t = this.tocht(l), p = t?.pts[t.pts.length - 1] ?? this.halte(l); return this.punt(p); }
  /** Tellen tot de volgende provincie. */
  duur(l: Leger) { const t = this.tocht(l); return t ? Math.max(40, t.L / this.tempo(l) * 10) : 1; }
  /** Plek op dit moment, met de richting waarin het leger kijkt. */
  plek(l: Leger): Plek & { loopt: boolean } { const q = l.slag; if (q) { const d = clamp((this.r.w.tel - q.t) / 10, 0, 1); return { x: q.x + q.vx * d, z: q.z + q.vz * d, rot: q.rot, loopt: !!(q.vx || q.vz) }; } const t = this.tocht(l); if (t) return { ...opLijn(t, clamp(l.t, 0, 1) * t.L), loopt: true }; const h = this.halte(l); if (l.keer && l.keer.t < 1) { const p = this.tussen({ x: l.keer.x, z: l.keer.z }, h, l.vloot, l.mijd); return { ...opLijn(p, l.keer.t * p.L), loopt: true }; } return { ...h, loopt: false }; }

  // ─── Slagvelden in de wereld ───
  /** Droog en vlak genoeg om op te staan. */
  private goed(x: number, z: number, w: Wereld) { const K = this.C.kaart; return K.hoogte(x, z) > 1.6 && K.helling(x, z) < .7 && !w.binnenMuur({ x, z }); }
  /** Waar en hoe een slag in de wereld zelf wordt uitgevochten. */
  toneel(s: Strijd): Toneel | null {
    const C = this.C, p = this.r.prov[s.prov], q = this.zt.get(p.id) ?? null, thuis = p.id === C.thuis, L = (k: Strijd['a']) => this.r.o.legers.filter(l => k.legers.includes(l.id)), rug = (o: Plek): Plek => ({ ...o, rot: o.rot + Math.PI }), T = (soort: SlagSoort, w: Wereld, a: Plek, v: Plek, mid: V2, R: number, o: Partial<Toneel> = {}): Toneel => ({ soort, w, a, v, mid: { x: mid.x, z: mid.z }, R, C: 4, doel: null, muurDicht: false, ...o });
    if (s.soort === 'stad') return null; /* de eigen stad had altijd al haar eigen slagveld */
    if (s.soort === 'zee') return this.zeeslag(this.plek(L(s.v)[0] ?? L(s.a)[0]), this.plek(L(s.a)[0] ?? L(s.v)[0]), T);
    if (s.open) return this.openveld(this.plek(L(s.a)[0]), this.plek(L(s.v)[0]), T); const w = thuis ? this.r.w : this.stad(p.id); if (!w) return null;
    if (s.soort === 'landing') { const f = L(s.a)[0], k = this.aanLand(p.id, f ? this.plek(f) : { x: 0, z: 0 }); if (!k) return null; if (k.oever) return T('veld', w, om(k, 0, 16), rug(om(k, 0, 215)), om(k, 0, 105), 330, { muurDicht: true }); const zee = rug(k); return T('landing', w, om(k, 0, 30), rug(om(k, 0, 115)), om(k, 0, -50), 420, { C: 5, muurDicht: true, vlootA: om(k, 0, -310), vlootV: { ...om(k, 210, -150), rot: zee.rot + 1.2 } }); }
    if (s.soort === 'beleg' && q) { const o: Plek = { x: q.x, z: q.z, rot: q.rot }; return T('beleg', w, rug(om(o, 0, q.r + BELEG)), om(o, 0, 84), om(o, 0, 152), 360, { doel: om(o, 0, p.fort > 2 ? 46 : 38) }); }
    // Ontzet of uitval: rond het kamp van de belegeraar. De helpers komen van buiten, het garnizoen uit de poort.
    if (s.uitval || !q) { const K = L(s.v)[0] ? this.plek(L(s.v)[0]) : this.thuisveld().aan, k: Plek = { x: K.x, z: K.z, rot: K.rot }, uitPoort = s.a.garnizoen || !q; let a: Plek | null = null; if (uitPoort) { for (let d = 210; d > 90 && !a; d -= 15) { const b = om(k, 0, d); if (this.goed(b.x, b.z, w)) a = rug(b); } } else for (const h of [0, .7, -.7, 1.3, -1.3]) { const b = om({ ...k, rot: k.rot + Math.PI + h }, 0, 250); if (this.goed(b.x, b.z, w)) { a = rug(b); break; } } a ??= rug(om(k, 0, 200)); return T('veld', w, a, { ...k, rot: Math.atan2(a.x - k.x, a.z - k.z) }, { x: (a.x + k.x) / 2, z: (a.z + k.z) / 2 }, 330, { muurDicht: true }); }
    const o: Plek = { x: q.x, z: q.z, rot: q.rot }; return T('veld', w, rug(om(o, 0, q.r + VELD)), om(o, 0, q.r + 26), om(o, 0, q.r + 166), 330, { muurDicht: true });
  }
  /** Twee legers die elkaar in het veld treffen: zo dicht mogelijk bij waar ze echt staan, op droge en vrije grond. */
  private openveld(A: Plek, V: Plek, T: (soort: SlagSoort, w: Wereld, a: Plek, v: Plek, mid: V2, R: number, o?: Partial<Toneel>) => Toneel): Toneel {
    const mx = (A.x + V.x) / 2, mz = (A.z + V.z) / 2, d0 = dist2(A, V) > 12 ? Math.atan2(V.x - A.x, V.z - A.z) : V.rot, W = this.stedenBij(mx, mz), K = this.C.kaart, H = 125; let best = { x: mx, z: mz, d: d0 }, bs = -1e9; for (const ver of [0, 60, 120, 190, 270]) for (let i = 0; i < (ver ? 8 : 1); i++) for (const h of [0, .5, -.5, 1.1, -1.1]) { const x = mx + Math.sin(i * .785) * ver, z = mz + Math.cos(i * .785) * ver, d = d0 + h; let s = -ver * .05 - Math.abs(h) * 3; for (const f of [-1, 0, 1]) for (const g of [-34, 0, 34]) { const px = x + Math.sin(d) * H * f + Math.cos(d) * g, pz = z + Math.cos(d) * H * f - Math.sin(d) * g; if (K.hoogte(px, pz) < 1.6) s -= 9; s -= K.helling(px, pz) * 5; for (const w of W) if (w.gebouwenBij(px, pz, 20).length || w.binnenMuur({ x: px, z: pz })) s -= 4; } if (s > bs) { bs = s; best = { x, z, d }; } }
    const m: Plek = { x: best.x, z: best.z, rot: best.d }, q = this.C.zetels.find(o => dist2(o, m) < o.r + 400), w = Math.max(Math.abs(m.x), Math.abs(m.z)) < HALF + 330 || this.r.w.gebouwenBij(m.x, m.z, 330).length ? this.r.w : (q && this.stad(q.prov)) ?? leegLand(K, m.x, m.z); return T('veld', w, om(m, 0, -H), { ...om(m, 0, H), rot: m.rot + Math.PI }, m, 330, { muurDicht: true });
  }
  /** Diep en ruim genoeg water vlak bij de ankerplaats van de verdediger. */
  private zeeslag(V: Plek, A: Plek, T: (soort: SlagSoort, w: Wereld, a: Plek, v: Plek, mid: V2, R: number, o?: Partial<Toneel>) => Toneel): Toneel {
    const C = this.C; if (C.opRivier(V.x, V.z, 0) || C.opRivier(A.x, A.z, 0)) return this.rivierslag(V, A, T); const d0 = dist2(A, V) > 60 ? Math.atan2(V.x - A.x, V.z - A.z) : V.rot, uit = this.landin(V.x, V.z) + Math.PI; let best = { x: V.x, z: V.z, d: d0 }, bs = -1e9; for (const ver of [0, 120, 260, 420, 640]) for (const h of [0, .5, -.5, 1, -1, 1.57, -1.57]) { const x = V.x + Math.sin(uit) * ver, z = V.z + Math.cos(uit) * ver, d = d0 + h; let ruim = 1e9; for (const f of [-1, 0, 1]) for (const g of [-110, 110]) ruim = Math.min(ruim, -C.kust(x + Math.sin(d) * 270 * f + Math.cos(d) * g, z + Math.cos(d) * 270 * f - Math.sin(d) * g)); const s = Math.min(ruim, 90) - ver * .06 - Math.abs(h) * 14; if (s > bs) { bs = s; best = { x, z, d }; } }
    const m: Plek = { x: best.x, z: best.z, rot: best.d }; return T('zee', leegLand(C.kaart, m.x, m.z), om(m, 0, -270), { ...om(m, 0, 270), rot: m.rot + Math.PI }, m, 600, { C: 8 });
  }
  /** Twee vloten op de rivier: in kiellinie tegenover elkaar, met de oevers dichtbij. */
  private rivierslag(V: Plek, A: Plek, T: (soort: SlagSoort, w: Wereld, a: Plek, v: Plek, mid: V2, R: number, o?: Partial<Toneel>) => Toneel): Toneel {
    const C = this.C, s = A.x < V.x ? 1 : -1, B = this.bruggen.map(b => b.x); let x = clamp((C.opRivier(V.x, V.z, 0) ? V.x : C.mond.x + 330) - s * 150, C.mond.x + 40, C.x1 - 520); /* niet met een brug ertussen */ for (const st of [0, 90, -90, 180, -180, 270, -270, 380, -380, 500, -500]) if (!B.some(b => Math.abs(b - x - st) < 300) && x + st > C.mond.x + 40) { x += st; break; }
    const a = C.geul(x - s * 165), v = C.geul(x + s * 165), m = C.geul(x); return T('zee', leegLand(C.kaart, m.x, m.z), { x: a.x, z: a.z, rot: s > 0 ? a.rot : a.rot + Math.PI, kolom: true }, { x: v.x, z: v.z, rot: s > 0 ? v.rot + Math.PI : v.rot, kolom: true }, m, 460, { C: 5 });
  }
}

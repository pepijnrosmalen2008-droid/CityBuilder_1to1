import { AMBTEN, AMBT_LIJST, Ambt, Post } from '../core/ambten';
import { opLijn } from '../core/continent';
import type { Gebouw } from '../core/gebouwen';
import { opKade } from '../core/gebouwen';
import { naarWereld } from '../core/kavels';
import { clamp } from '../core/math';
import { achternaam, isVrouw, voornaam } from '../core/namen';
import { Rng, hash01 } from '../core/rng';
import type { Leger } from './oorlog';
import type { Huis, Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// AMBTEN IN HET RIJK: priesters, geleerden, kooplui, gezanten en aanvoerders met een eigen naam
// Ze reizen echt over de wegen en de zee, worden beter in hun vak, worden oud, en kunnen onderweg worden gepakt.
// Alle vorstenhuizen gebruiken dezelfde mensen met dezelfde uitwerking: ook bij ons komt er weleens een prediker langs.
// ════════════════════════════════════════════════════════════════════════════════════
export interface Reis { hier: number; pad: number[]; t: number; zee: boolean }
export interface Persoon {
  id: number; huis: number; ambt: Ambt; naam: string; vrouw?: true; /** Leeftijd in maanden. */ maand: number; /** Bekwaamheid, 0-100. */ kunde: number; /** Het gebouw waar hij is opgeleid en zijn kamer heeft. */ b: number; /** Huis waar zijn familie woont. */ thuis: number;
  /** Een lid van onze vorstenfamilie. */ telg?: number; /** Waar hij werkt, of vanwaar hij vertrok. */ prov: number; /** Leger of vloot waar hij bij hoort. */ leger?: number; reis?: Reis; /** Vorst die hem gevangen houdt. */ cel?: number; /** Hier sinds. */ sinds: number;
}
/** Te paard over de rijksweg, in meters per seconde. */
const RIT = 33, PAK = 135;
const RANG = ['Beginnend', 'Bekwaam', 'Ervaren', 'Vermaard'], VOOR = ['Beginnende', 'Bekwame', 'Ervaren', 'Vermaarde'], trap = (p: Persoon) => Math.min(3, Math.floor(p.kunde / 25));
export const rang = (p: Persoon) => RANG[trap(p)];
/** Bijvoorbeeld: Ervaren priester. */
export const titel = (p: Persoon) => `${VOOR[trap(p)]} ${AMBTEN[p.ambt].naam.toLowerCase()}`;
/** Wat een persoon of leger aan een leger toevoegt. */
export interface Gevolg { kracht: number; moreel: number; heel: number; beleg: number; tempo: number; leer: number }
const NIETS: Gevolg = { kracht: 1, moreel: 0, heel: 0, beleg: 1, tempo: 1, leer: 1 };

export class Ambten {
  lijst: Persoon[] = []; private volg = 1; private rng: Rng; /** Telt op bij elke verandering, voor beeld en panelen. */ versie = 0; private plekken = new Map<string, { x: number; z: number; rot: number }>();
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x2ab9); }
  private get w() { return this.r.w; }
  private get P() { return this.r.prov; }

  // ─── Wie is waar ───
  eigen() { return this.lijst.filter(p => !p.huis); }
  van(b: number, a?: Ambt) { return this.lijst.filter(p => !p.huis && p.b === b && p.telg === undefined && (!a || p.ambt === a)); }
  zoek(id: number) { return this.lijst.find(p => p.id === id) ?? null; }
  werkt(p: Persoon) { return !p.reis && p.cel === undefined; }
  bij(l: Leger) { return this.lijst.filter(p => p.leger === l.id && !p.reis); }
  in(prov: number) { return this.lijst.filter(p => p.prov === prov && p.leger === undefined && this.werkt(p)); }
  private hoofd(h: number) { return this.r.huizen[h].hoofd; }
  post(p: Persoon, prov = p.prov, leger = p.leger): Post { return leger !== undefined ? 'leger' : prov === this.hoofd(p.huis) ? 'stad' : this.P[prov].eigenaar === p.huis ? 'streek' : 'vreemd'; }
  /** Bekwaamheid als factor: een leerling doet half werk, een meester anderhalf. */
  kf(p: Persoon) { return .5 + p.kunde / 100; }
  /** Som van de bekwaamheid; de tweede en derde helpen telkens wat minder. */
  private som(L: Persoon[]) { let s = 0, f = 1; for (const k of L.map(p => this.kf(p)).sort((a, b) => b - a)) { s += k * f; f *= .72; } return s; }
  private groep(prov: number, a: Ambt, huis: number) { return this.som(this.in(prov).filter(p => p.ambt === a && p.huis === huis)); }

  // ─── Nieuwe mensen ───
  /** De les is voorbij: deze inwoner krijgt zijn ambt. */
  nieuw(a: Ambt, i: number, g: Gebouw) {
    const w = this.w, B = w.burgers, h = B.huis[i], p: Persoon = { id: this.volg++, huis: 0, ambt: a, naam: w.hh.naam(i), maand: B.maand[i], kunde: Math.round(12 + B.geleerd[i] * .34 + hash01(i, 88) * 12), b: g.id, thuis: h, prov: this.r.thuis.id, sinds: w.tel }; if (isVrouw(i, w.seed)) p.vrouw = true; this.lijst.push(p); this.r.l.dienst.set(h, (this.r.l.dienst.get(h) ?? 0) + 1); B.weg(i); this.gewijzigd(); w.meld('goed', AMBTEN[a].icoon, `${p.naam} is ${AMBTEN[a].naam.toLowerCase()}`, 'Kies waar deze nieuwe kracht het beste werk kan doen: in de stad, in een streek, bij een leger of over de grens.', g);
  }
  /** Een lid van de vorstenfamilie krijgt een taak, zonder school en zonder loon. */
  vanHof(telg: number, a: Ambt, naam: string, vrouw: boolean, maand: number, kunde: number, b: number) { const p: Persoon = { id: this.volg++, huis: 0, ambt: a, naam, maand, kunde, b, thuis: 0, telg, prov: this.r.thuis.id, sinds: this.w.tel }; if (vrouw) p.vrouw = true; this.lijst.push(p); this.gewijzigd(); return p; }
  /** Terug naar het hof, of eruit door de dood. */
  ontsla(p: Persoon) { this.weg(p); }
  private gewijzigd() { this.versie++; this.r.herreken(); this.r.versie++; }
  private weg(p: Persoon) { this.lijst = this.lijst.filter(q => q !== p); this.gewijzigd(); }

  // ─── Op reis ───
  /** Waarom deze persoon daar niet kan werken, of null. */
  mag(p: Persoon, prov: number): string | null {
    const P = this.P[prov], A = AMBTEN[p.ambt]; if (!P || P.zee) return 'Daar woont niemand'; if (p.cel !== undefined) return `Zit gevangen bij ${this.r.huizen[p.cel].naam}`; if (!A.doet[this.post(p, prov, undefined)]) return p.ambt === 'gezant' ? 'Een gezant hoort aan een vreemd hof' : `Een ${A.naam.toLowerCase()} kan daar niets doen`; if (prov === p.prov && p.leger === undefined && !p.reis) return 'Is daar al';
    const h = this.r.huizen[P.eigenaar]; if (P.eigenaar !== p.huis && h && !h.opstand && this.r.o.isVijand(p.huis, P.eigenaar)) return `We zijn in oorlog met ${h.naam}`; if (p.ambt === 'gezant' && (h?.opstand || prov !== h?.hoofd)) return 'Kies de hoofdstad van een vorst'; return this.weg_(p, prov) ? null : 'Geen veilige weg daarheen';
  }
  private hier(p: Persoon) { const l = p.leger !== undefined ? this.r.o.legers.find(q => q.id === p.leger) : null; return l && !p.reis ? l.vloot ? this.P[l.prov].buren.find(b => !this.P[b].zee) ?? p.prov : l.prov : p.prov; }
  private weg_(p: Persoon, naar: number) { return p.reis ? this.r.h.reisweg(p.reis.pad[0], naar, p.huis) : this.r.h.reisweg(this.hier(p), naar, p.huis); }
  /** Stuurt iemand naar een provincie. */
  stuur(p: Persoon, prov: number): string | null { const f = this.mag(p, prov); if (f) return f; const u = this.vertrek(p, prov); if (!u) p.leger = undefined; return u; }
  /** Stuurt iemand naar een leger of vloot van zijn eigen vorst. */
  naarLeger(p: Persoon, l: Leger): string | null { if (p.cel !== undefined) return 'Zit gevangen'; if (!AMBTEN[p.ambt].doet.leger) return `Een ${AMBTEN[p.ambt].naam.toLowerCase()} heeft in het veld niets te zoeken`; if (l.huis !== p.huis) return 'Dat is niet ons leger'; if (p.leger === l.id) return 'Is daar al'; if (this.lijst.some(q => q !== p && q.leger === l.id && q.ambt === p.ambt)) return `Bij ${l.naam} is al een ${AMBTEN[p.ambt].naam.toLowerCase()}`; const doel = l.vloot ? this.P[l.prov].buren.find(b => !this.P[b].zee && this.P[b].eigenaar === p.huis) : l.prov; if (doel === undefined) return 'De vloot ligt niet voor onze kust'; if (doel === this.hier(p) && !p.reis) { p.leger = l.id; p.sinds = this.w.tel; this.gewijzigd(); return null; } const u = this.vertrek(p, doel); if (!u) p.leger = l.id; return u; }
  private vertrek(p: Persoon, naar: number): string | null {
    const h = this.r.h, van = this.hier(p); if (p.reis) { const R = p.reis, v = R.pad[0]; if (naar === R.hier) { p.reis = { hier: v, pad: [R.hier], t: 1 - R.t, zee: R.zee }; this.versie++; return null; } const w = naar === v ? { pad: [], zee: false } : h.reisweg(v, naar, p.huis); if (!w || (R.zee || w.zee) && naar !== v && R.zee !== w.zee) return 'Eerst deze etappe afmaken'; R.pad = [v, ...w.pad]; this.versie++; return null; }
    if (van === naar) { p.prov = naar; p.leger = undefined; p.sinds = this.w.tel; this.gewijzigd(); return null; } const w = h.reisweg(van, naar, p.huis); if (!w) return 'Geen veilige weg daarheen'; p.reis = { hier: van, pad: w.pad, t: 0, zee: w.zee }; p.prov = van; this.gewijzigd(); return null;
  }
  naarHuis(p: Persoon) { const t = this.hoofd(p.huis); p.leger = undefined; if (p.prov === t && !p.reis) return; if (this.vertrek(p, t)) { if (!p.reis) { p.prov = t; this.gewijzigd(); } } }
  private lijn(p: Persoon) { const R = p.reis!, h = this.r.h; return h.traject(R.hier, R.pad[0], R.zee, true, R.pad.length < 2); }
  duur(p: Persoon) { return p.reis ? Math.max(50, this.lijn(p).L / RIT * 10) : 1; }
  /** Tellen tot aankomst, ongeveer. */
  nog(p: Persoon) { return p.reis ? this.duur(p) * (1 - p.reis.t) + (p.reis.pad.length - 1) * 700 : 0; }
  /** Waar deze persoon nu staat of rijdt; ook tussen twee rekenstappen in. */
  plek(p: Persoon): { x: number; z: number; rot: number; loopt: boolean; zee: boolean } {
    if (p.reis) { const l = this.lijn(p), q = opLijn(l, clamp(p.reis.t + this.w.tel % 10 / this.duur(p), 0, 1) * l.L); return { x: q.x, z: q.z, rot: q.rot, loopt: true, zee: p.reis.zee }; } if (p.leger !== undefined) { const l = this.r.o.legers.find(q => q.id === p.leger); if (l) { const q = this.r.v.plek(l), a = q.rot + 2.2 + AMBT_LIJST.indexOf(p.ambt) * .5; return { x: q.x + Math.sin(a) * 9, z: q.z + Math.cos(a) * 9, rot: q.rot, loopt: q.loopt, zee: l.vloot }; } }
    const g = !p.huis && p.prov === this.r.thuis.id ? this.w.gebouwen.get(p.b) : undefined, k = `${p.id}|${p.prov}|${g?.id ?? ''}`; let q = this.plekken.get(k); if (!q) { if (this.plekken.size > 200) this.plekken.clear(); if (g) { const m = this.w.maten(g.type, g.model), s = p.telg !== undefined ? 7 + p.telg % 4 : this.van(g.id).indexOf(p), d = naarWereld(g, (s % 2 ? 1 : -1) * (1.6 + Math.floor(s / 2) * 1.5), (m.d / 2 + 2.4) * (opKade(g.type) ? -1 : 1)); q = { ...d, rot: g.rot + (s % 2 ? -.4 : .4) }; } else { const Z = this.r.v.C.zetels.find(z => z.prov === p.prov) ?? { ...this.w.kaart.burcht, r: 60 }, a = hash01(p.id, p.prov, 5) * 6.283, d = Z.r + 16, s = this.r.v.vrij(Z.x + Math.sin(a) * d, Z.z + Math.cos(a) * d, false) ?? { x: Z.x + Math.sin(a) * d, z: Z.z + Math.cos(a) * d }; q = { x: s.x, z: s.z, rot: a + Math.PI }; } this.plekken.set(k, q); } return { ...q, loopt: false, zee: false };
  }
  /** Eén seconde: iedereen op reis komt een stuk verder. */
  stap(dt: number) {
    const o = this.r.o, L = this.lijst.some(p => p.reis) ? o.legers.map(l => ({ l, q: this.r.v.plek(l) })) : []; for (const p of [...this.lijst]) {
      const l = p.leger !== undefined ? o.legers.find(q => q.id === p.leger) : undefined; if (p.leger !== undefined && !l) { p.leger = undefined; if (!p.reis) { if (!p.huis) this.w.meld('let', AMBTEN[p.ambt].icoon, `${p.naam} komt alleen terug`, 'Het leger bestaat niet meer.'); this.naarHuis(p); } } if (l && !p.reis) p.prov = l.prov; if (!p.reis) continue; const R = p.reis, was = R.t; R.t += dt / this.duur(p);
      if (Math.floor(was * 12) !== Math.floor(R.t * 12)) { const q = this.plek(p), v = L.find(k => k.l.vloot === R.zee && o.isVijand(p.huis, k.l.huis) && Math.hypot(k.q.x - q.x, k.q.z - q.z) < PAK * (R.zee ? 2 : 1)); if (v) { this.gepakt(p, v.l.huis); continue; } } if (R.t < 1) continue; R.hier = R.pad.shift()!; R.t = 0; R.zee = false; p.prov = R.hier; if (R.pad.length) continue;
      p.reis = undefined; p.sinds = this.w.tel; if (l) { const doel = l.vloot ? this.P[l.prov].buren.includes(p.prov) : l.prov === p.prov; if (!doel && !l.pad.length) { p.leger = undefined; if (this.naarLeger(p, l)) this.naarHuis(p); continue; } if (!doel) { p.leger = undefined; const f = this.naarLeger(p, l); if (f) this.naarHuis(p); continue; } } this.gewijzigd(); if (!p.huis) { const post = this.post(p); this.w.meld('info', AMBTEN[p.ambt].icoon, `${p.naam} is aangekomen`, post === 'leger' ? `Reist mee met ${l!.naam}.` : post === 'stad' ? 'Terug in de stad.' : `Aan het werk in ${this.P[p.prov].naam}.`); }
    }
  }
  private gepakt(p: Persoon, h: number) { p.reis = undefined; p.leger = undefined; if (this.r.huizen[h].opstand || p.huis) { this.naarHuis(p); if (!p.huis) this.w.meld('let', AMBTEN[p.ambt].icoon, `${p.naam} beroofd`, 'Opstandelingen namen alles mee, maar lieten onze reiziger gaan.'); else if (!h) { this.w.ontvang('Losgeld', 60); this.w.meld('goed', AMBTEN[p.ambt].icoon, `${AMBTEN[p.ambt].naam} van ${this.r.huizen[p.huis].naam} gepakt`, 'Onze soldaten kregen er 60 goud losgeld voor.'); } return; } p.cel = h; this.gewijzigd(); this.w.meld('gevaar', AMBTEN[p.ambt].icoon, `${p.naam} is gevangen`, `${this.r.huizen[h].naam} vraagt ${this.losgeld(p)} goud losgeld. Bij vrede komt iedereen vrij.`); }
  /** Na een slag: wie erbij was leerde ervan, en bij een nederlaag kan iemand in handen van de vijand vallen. */
  naSlag(l: Leger, wint: boolean, door: number) { for (const p of this.bij(l)) { p.kunde = Math.min(100, p.kunde + (p.ambt === 'aanvoerder' ? 6 : 3)); if (p.telg !== undefined) { const t = this.r.d.zoek(p.telg); if (t && this.rng.next() < (wint ? .012 : .07) * (t.trek.includes('dapper') ? 1.6 : 1)) { this.r.d.sterf(t, 'op het slagveld'); continue; } } if (!wint && !this.r.huizen[door].opstand && this.rng.next() < .14) { if (!p.huis) this.gepakt(p, door); else if (!door) this.gepakt(p, 0); } } }
  losgeld(p: Persoon) { return Math.round((70 + p.kunde * 2.6) * (p.telg === undefined ? 1 : p.telg === this.r.d.vorst[0] ? 9 : 4) / 5) * 5; }
  koopVrij(p: Persoon): string | null { if (p.cel === undefined) return 'Is al vrij'; const k = this.losgeld(p), f = this.w.heeft(k); if (f) return f; this.w.betaal('Losgeld', k); this.vrij(p); return null; }
  private vrij(p: Persoon) { p.cel = undefined; p.leger = undefined; const t = this.hoofd(p.huis); if (p.prov !== t && this.vertrek(p, t)) p.prov = t; this.gewijzigd(); }
  /** Zet een vreemde prediker, koopman of gezant de grens over. */
  verdrijf(p: Persoon): string | null { const P = this.P[p.prov]; if (!p.huis || P.eigenaar) return 'Dat kan alleen in ons eigen land'; if (p.reis) return 'Is al onderweg'; const h = this.r.huizen[p.huis]; h.relatie = Math.max(-100, h.relatie - (p.ambt === 'gezant' ? 12 : 6)); this.naarHuis(p); this.w.meld('info', AMBTEN[p.ambt].icoon, `${p.naam} moet vertrekken`, `${h.naam} neemt het ons kwalijk.`); return null; }

  // ─── Wat ze doen ───
  /** In de hoofdstad: optellen bij wat ontdekkingen al doen. */
  stad(m: { tevreden: number; gezondheid: number; handel: number; belasting: number; bouw: number; les: number }) { const t = this.r.thuis?.id; if (t === undefined) return; const g = (a: Ambt) => this.groep(t, a, 0); m.tevreden += Math.min(.06, .014 * g('priester')); m.gezondheid += Math.min(.14, .04 * g('heelmeester')); m.handel += .07 * g('koopman'); m.belasting += .035 * g('rentmeester'); m.bouw += .1 * g('bouwmeester'); m.les += .14 * g('aanvoerder'); }
  /** Goud, kennis en welvaart per maand van deze persoon, voor paneel en simulatie. */
  opbrengst(p: Persoon): { goud: number; kennis: number } {
    const k = this.kf(p), post = this.post(p), P = this.P[p.prov], u = { goud: 0, kennis: 0 }; if (!this.werkt(p)) return u; if (p.ambt === 'geleerde' && post === 'stad') u.kennis = 4.5 * k; if (p.ambt === 'geleerde' && post === 'vreemd') u.kennis = (5 + 4 * Math.max(0, this.eeuw(P.eigenaar) - this.eeuw(p.huis) + 1)) * k;
    if (p.ambt === 'koopman' && post === 'vreemd') { const t = this.P[this.hoofd(p.huis)], ver = Math.hypot(P.x - t.x, P.y - t.y) / 130, naast = this.in(p.prov).filter(q => q.ambt === 'koopman' && q.id !== p.id).length + 1; u.goud = (9 + 10 * Math.pow(ver, 1.15)) * k * (.5 + P.welvaart) * (p.huis ? 1 : Math.min(1.6, this.w.mult.handel) * this.r.koers.post()) / Math.sqrt(naast); } return u;
  }
  private eeuw(h: number) { return h < 0 || this.r.huizen[h].opstand ? 0 : h ? this.r.b.eeuw(h) : this.r.tijdperk; }
  /** Extra belasting die een rentmeester in deze streek ophaalt. */
  tol(prov: number) { return 1 + .24 * this.groep(prov, 'rentmeester', this.P[prov].eigenaar); }
  /** Zoveel sneller bouwt deze streek met een bouwmeester. */
  bouw(prov: number) { return 1 + .4 * this.groep(prov, 'bouwmeester', this.P[prov].eigenaar); }
  leger(l: Leger): Gevolg { const B = this.lijst.filter(p => p.leger === l.id && this.werkt(p)); if (!B.length) return NIETS; const g = (a: Ambt) => { const p = B.find(q => q.ambt === a); return p ? this.kf(p) : 0; }, a = g('aanvoerder'), s = g('priester'); return { kracht: 1 + .11 * a + .02 * s, moreel: s, heel: Math.min(.5, .28 * g('heelmeester')), beleg: 1 + .45 * g('bouwmeester'), tempo: 1 + .1 * a, leer: 1 + .7 * a }; }
  /** Wat predikers en rentmeesters met de stemming in een streek doen. */
  onrust(p: Provincie): Reden[] { const uit: Reden[] = [], e = p.eigenaar, H = this.r.huizen; for (const h of H) { const s = this.groep(p.id, 'priester', h.id); if (!s) continue; if (h.id === e) uit.push({ tekst: 'Een priester brengt rust', n: -11 * s }); else uit.push({ tekst: h.id ? `Prediker van ${h.naam}` : 'Onze prediker', n: 10 * s }); } const m = this.groep(p.id, 'rentmeester', e); if (m) uit.push({ tekst: 'Eerlijke rentmeester', n: -7 * m }); return uit; }
  /** Hoeveel liever een vrije provincie bij dit huis hoort, dankzij zijn priesters. */
  trek(p: Provincie, h: number) { return 14 * this.groep(p.id, 'priester', h); }
  /** Redenen in de band met een ander huis. */
  band(h: Huis): Reden[] { const uit: Reden[] = [], daar = this.som(this.lijst.filter(p => !p.huis && p.ambt === 'gezant' && this.werkt(p) && this.P[p.prov].eigenaar === h.id)), hier = this.som(this.lijst.filter(p => p.huis === h.id && p.ambt === 'gezant' && this.werkt(p) && !this.P[p.prov].eigenaar)), koop = this.lijst.filter(p => !p.huis && p.ambt === 'koopman' && this.werkt(p) && this.P[p.prov].eigenaar === h.id).length, stook = this.som(this.lijst.filter(p => !p.huis && p.ambt === 'priester' && this.werkt(p) && this.P[p.prov].eigenaar === h.id)); if (daar) uit.push({ tekst: 'Onze gezant aan hun hof', n: 13 * daar }); if (hier) uit.push({ tekst: 'Hun gezant aan ons hof', n: 6 * hier }); if (koop) uit.push({ tekst: 'Onze handelspost', n: Math.min(8, 4 * koop) }); if (stook) uit.push({ tekst: 'Onze prediker stookt bij hen', n: -9 * stook }); return uit; }
  /** Deel van de aanvalslust dat overblijft als er een gezant van a bij b zit, of andersom. */
  lust(a: number, b: number) { return this.lijst.some(p => p.ambt === 'gezant' && this.werkt(p) && ((p.huis === b && this.P[p.prov].eigenaar === a) || (p.huis === a && this.P[p.prov].eigenaar === b))) ? .55 : 1; }
  loon() { return this.eigen().reduce((s, p) => s + (p.cel === undefined && p.telg === undefined ? AMBTEN[p.ambt].loon : 0), 0); }

  maand() {
    const w = this.w, r = this.rng, o = this.r.o; const loon = this.loon(); if (loon) w.betaal('Ambten', loon);
    for (const p of [...this.lijst]) {
      p.maand++; const post = this.post(p), P = this.P[p.prov], u = this.opbrengst(p), k = this.kf(p); if (this.werkt(p)) { p.kunde = Math.min(100, p.kunde + (post === 'stad' ? .55 : 1) * (1 - p.kunde / 130)); if (p.huis) { if (u.goud) this.r.huizen[p.huis].goud = Math.min(2600, (this.r.huizen[p.huis].goud ?? 0) + u.goud); } else { if (u.goud) w.ontvang('Handelsposten', u.goud); if (u.kennis) w.kennis += u.kennis * w.mult.kennis; }
        if (post === 'streek' && P.id !== this.r.thuis.id) { if (p.ambt === 'heelmeester') P.bevolking += Math.round(P.bevolking * .0014 * k); else if (p.ambt === 'geleerde' || p.ambt === 'koopman') P.welvaart = Math.min(.95, P.welvaart + .006 * k); else if (p.ambt === 'aanvoerder' && !o.belegeraars(P).length) P.garnizoen = Math.min(150 + P.fort * 80, P.garnizoen + Math.round(5 * k)); } }
      const e = P.eigenaar; if (p.cel !== undefined) { if (!o.isVijand(p.huis, p.cel)) { this.vrij(p); if (!p.huis) w.meld('goed', AMBTEN[p.ambt].icoon, `${p.naam} is vrij`, 'Onderweg naar huis.'); } } else if (!p.reis && p.leger === undefined && post === 'vreemd' && e >= 0 && !this.r.huizen[e].opstand && o.isVijand(p.huis, e)) { if (p.ambt === 'gezant' || r.next() < .6) { this.naarHuis(p); if (!p.huis) w.meld('let', AMBTEN[p.ambt].icoon, `${p.naam} komt terug`, `Door de oorlog met ${this.r.huizen[e].naam} is het daar niet meer veilig.`); } else this.gepakt(p, e); } else if (!p.reis && p.leger === undefined && !AMBTEN[p.ambt].doet[post] && post !== 'stad') this.naarHuis(p);
      const j = p.maand / 12; if (p.telg === undefined && j > 58 && r.next() < .0016 * (j - 57)) { this.weg(p); if (!p.huis) { if (w.gebouwen.has(p.thuis)) this.r.l.rouw.set(p.thuis, w.tel); w.meld('let', AMBTEN[p.ambt].icoon, `${p.naam} is overleden`, `${titel(p)}, ${Math.floor(j)} jaar oud. Leid een opvolger op.`); } }
    }
    for (const h of this.r.vorsten()) if (this.r.landen(h.id).length) this.hof(h); this.r.herreken();
  }

  // ─── De andere vorsten ───
  /** Elk hof leidt zijn eigen mensen op en stuurt ze waar ze nut hebben. */
  private hof(h: Huis) {
    const r = this.rng, o = this.r.o, L = this.lijst.filter(p => p.huis === h.id), max = 1 + this.r.b.eeuw(h.id) + (h.aard === 'krijgshaftig' ? 0 : 1); if (L.length < max && r.next() < .1) { const K: Ambt[] = h.aard === 'vroom' ? ['priester', 'priester', 'gezant', 'geleerde'] : h.aard === 'handelsgeest' ? ['koopman', 'koopman', 'gezant', 'geleerde'] : h.aard === 'sluw' ? ['priester', 'gezant', 'koopman', 'aanvoerder'] : ['aanvoerder', 'aanvoerder', 'gezant', 'priester'], a = K[Math.floor(r.next() * K.length)], z = Math.floor(r.next() * 1e6), p: Persoon = { id: this.volg++, huis: h.id, ambt: a, naam: `${voornaam(z, this.w.seed)} ${achternaam(z + 9, this.w.seed)}`, maand: Math.round((26 + r.next() * 18) * 12), kunde: Math.round(15 + r.next() * 25), b: 0, thuis: 0, prov: h.hoofd, sinds: this.w.tel - MAAND * 9 }; if (isVrouw(z, this.w.seed)) p.vrouw = true; this.lijst.push(p); L.push(p); }
    for (const p of L) {
      if (p.reis || p.cel !== undefined) continue; if (p.ambt === 'aanvoerder') { if (p.leger === undefined) { const l = o.legers.filter(q => q.huis === h.id && !q.vloot && !q.pad.length && !this.bij(q).length).sort((a, b) => o.kracht(b) - o.kracht(a))[0]; if (l) this.naarLeger(p, l); } continue; } if (this.w.tel - p.sinds < MAAND * (p.prov === h.hoofd ? 3 : 14) || r.next() > .3) continue;
      if (p.prov !== h.hoofd && r.next() < .4) { this.naarHuis(p); continue; } let d: Provincie | undefined; const land = this.P.filter(q => !q.zee && q.eigenaar >= 0 && q.id !== p.prov); if (p.ambt === 'priester') { const eigen = land.filter(q => q.eigenaar === h.id && q.onrust > 34).sort((a, b) => b.onrust - a.onrust)[0]; d = eigen ?? land.filter(q => q.eigenaar !== h.id && !this.r.huizen[q.eigenaar].opstand && q.id !== this.hoofd(q.eigenaar) && (q.eigenaar ? (o.onder[h.id]?.[q.eigenaar] ?? 0) < 6 : h.relatie < 20)).sort((a, b) => b.onrust - a.onrust + (r.next() - .5) * 20)[0]; } else if (p.ambt === 'gezant') d = this.P[this.hoofd([0, ...this.r.vorsten().map(q => q.id)].filter(q => q !== h.id && this.r.landen(q).length)[Math.floor(r.next() * 3)] ?? 0)]; else d = land.filter(q => q.eigenaar !== h.id)[Math.floor(r.next() * 12)];
      if (d && !this.stuur(p, d.id) && !d.eigenaar && p.ambt === 'priester') this.w.meld('let', 'geloof', `Een vreemde prediker op weg naar ${d.naam}`, `${h.naam} stuurt ${p.naam} om het volk tegen ons op te zetten. Stuur een eigen priester of laat de prediker verdrijven.`);
    }
  }
  naarJson() { return { lijst: this.lijst, volg: this.volg }; }
  vanJson(j: ReturnType<Ambten['naarJson']> | undefined) { this.lijst = j?.lijst ?? []; this.volg = j?.volg ?? 1; this.versie++; }
}

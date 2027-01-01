import type { Ambt } from '../core/ambten';
import { clamp, lerp } from '../core/math';
import { isVrouw, voornaam } from '../core/namen';
import { Rng } from '../core/rng';
import type { Persoon } from './ambten';
import type { Gebeurtenis, Keuze } from './gebeurtenissen';
import type { Huis, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import { AARDBAND } from './staatkunde';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// DE VORSTENFAMILIES: vorsten zijn mensen. Ze worden ouder, krijgen kinderen, voeden ze op, huwen ze uit en sterven.
// Wie er op de troon zit bepaalt hoe een rijk zich gedraagt: bij een ander huis verandert met de opvolger ook het
// karakter, en daarmee de plannen. Een kind op de troon, een lege troon of een gepasseerde broer trekt gieren aan.
// Door te trouwen kun je een kroon winnen zonder één soldaat te sturen. Andersom geldt dat ook.
// ════════════════════════════════════════════════════════════════════════════════════
export type Kunst = 0 | 1 | 2 | 3;
export const KUNSTEN: { naam: string; icoon: string; uitleg: string; leer: string; ambt: Ambt }[] = [
  { naam: 'Bestuur', icoon: 'belasting', uitleg: 'Meer belasting komt binnen', leer: 'Bij de rentmeester', ambt: 'rentmeester' },
  { naam: 'Krijgskunst', icoon: 'zwaard', uitleg: 'Onze legers slaan harder', leer: 'Bij de wapenmeester', ambt: 'aanvoerder' },
  { naam: 'Welsprekendheid', icoon: 'diplomatie', uitleg: 'Andere vorsten mogen ons liever', leer: 'Bij de gezanten', ambt: 'gezant' },
  { naam: 'Geleerdheid', icoon: 'boek', uitleg: 'Onderzoek gaat sneller', leer: 'Bij de monniken', ambt: 'geleerde' },
];
interface Werking { tevreden?: number; belasting?: number; leger?: number; kennis?: number; bouw?: number; onrust?: number; band?: number; leven?: number }
export const TREKKEN: Record<string, { naam: string; tekst: string; goed: boolean } & Werking> = {
  rechtvaardig: { naam: 'Rechtvaardig', tekst: 'Mensen zijn tevredener, minder onrust', goed: true, tevreden: .025, onrust: -3 }, geliefd: { naam: 'Geliefd', tekst: 'Veel minder onrust', goed: true, tevreden: .01, onrust: -6 },
  vroom: { naam: 'Vroom', tekst: 'Tevredener volk, minder onrust', goed: true, tevreden: .015, onrust: -2, band: 2 }, gul: { naam: 'Gul', tekst: 'Tevredener volk en vrienden, minder belasting', goed: true, tevreden: .03, belasting: -.04, band: 4 },
  dapper: { naam: 'Dapper', tekst: 'Het leger vecht beter; loopt meer gevaar in de strijd', goed: true, leger: .05 }, leergierig: { naam: 'Leergierig', tekst: 'Onderzoek gaat sneller', goed: true, kennis: .1 }, handig: { naam: 'Bouwlustig', tekst: 'Bouwen gaat sneller', goed: true, bouw: .1 }, taai: { naam: 'Taai', tekst: 'Wordt oud', goed: true, leven: .5 },
  gierig: { naam: 'Gierig', tekst: 'Meer belasting, minder tevreden volk', goed: false, belasting: .06, tevreden: -.025 }, wreed: { naam: 'Wreed', tekst: 'Meer onrust, gevreesd leger', goed: false, onrust: 6, leger: .03, band: -5 }, driftig: { naam: 'Driftig', tekst: 'Maakt snel ruzie met andere vorsten', goed: false, band: -7, leger: .02 }, ziekelijk: { naam: 'Ziekelijk', tekst: 'Wordt waarschijnlijk niet oud', goed: false, leven: 2.4 },
};
const TREKLIJST = Object.keys(TREKKEN);
/** Hoe een vorst heet, man en vrouw, per huis. */
const TITELS: [string, string][] = [['Koning', 'Koningin'], ['Hertog', 'Hertogin'], ['Doge', 'Dogaressa'], ['Graaf', 'Gravin'], ['Keizer', 'Keizerin'], ['Vorst', 'Vorstin']];
/** Bij het begin: leeftijd en geslacht van de vorst, leeftijd van de partner (0: geen), van de kinderen en van broer of zus. */
const START: { j: number; v: 0 | 1; p: number; k: number[]; b: number[] }[] = [
  { j: 41, v: 0, p: 38, k: [14, 9, 3], b: [24] }, { j: 47, v: 1, p: 50, k: [22, 17, 12], b: [] }, { j: 61, v: 0, p: 0, k: [33, 24], b: [] }, { j: 38, v: 0, p: 35, k: [13, 10], b: [26] }, { j: 55, v: 1, p: 0, k: [], b: [51] }, { j: 29, v: 0, p: 26, k: [4, 1], b: [20] },
];
export const VOLWASSEN = 16;
const AARDEN: Huis['aard'][] = ['handelsgeest', 'krijgshaftig', 'sluw', 'vroom'];
const KARAKTER: Record<Huis['aard'], string> = { eigen: '', krijgshaftig: 'zoekt roem op het slagveld', handelsgeest: 'denkt in winst en verlies', vroom: 'wil rust en geloof', sluw: 'vertrouwt niemand' };

export interface Telg {
  id: number; /** Bij welk hof hij nu hoort. */ huis: number; /** Het huis waar hij geboren is. */ bloed: number; naam: string; v?: 1; /** Maandnummer van de geboorte. */ geb: number; dood?: number; hoe?: string;
  ouders: number[]; partner?: number; /** Aanleg en kunde, 0-10, in de volgorde van KUNSTEN. */ aan: number[]; k: number[]; leer: Kunst; trek: string[]; /** Is hier komen wonen door te trouwen; erft niet. */ aangetrouwd?: 1;
}

export class Dynastie {
  alle: Telg[] = []; private volg = 1; private rng: Rng; /** Wie er regeert, per huis. */ vorst: number[] = []; /** Maandnummer waarop die begon. */ sinds: number[] = []; /** Zelf aangewezen erfgenaam van ons huis. */ kroon = 0; /** Broers of zussen die gepasseerd zijn: maandnummer tot wanneer dat nabrandt. */ wrok = 0; /** Huizen die onze troon opeisen, tot welk maandnummer. */ eis: Record<number, number> = {};
  /** Vorige vorsten van ons rijk: naam, van en tot. */ boek: [string, number, number][] = []; /** Brieven van het eigen hof die op een antwoord wachten. */ rij: Gebeurtenis[] = [];
  /** Jaar waarin onze vorst begon. */ private get van0() { return this.w.begin + Math.floor((this.sinds[0] ?? 0) / 12); }
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x6d1b); }
  private get w() { return this.r.w; }
  private get nu() { return this.w.maandNr; }

  // ─── Wie is wie ───
  zoek(id: number | undefined) { return id === undefined ? null : this.alle.find(t => t.id === id) ?? null; }
  jaren(t: Telg) { return Math.floor(((t.dood ?? this.nu) - t.geb) / 12); }
  volwassen(t: Telg) { return this.nu - t.geb >= VOLWASSEN * 12; }
  leden(h: number) { return this.alle.filter(t => t.huis === h && t.dood === undefined); }
  vorstVan(h: number) { return this.zoek(this.vorst[h]); }
  kinderen(t: Telg) { return this.alle.filter(q => q.ouders.includes(t.id)).sort((a, b) => a.geb - b.geb); }
  titel(h: number, t: Telg) { return TITELS[h % TITELS.length][t.v ? 1 : 0]; }
  /** De vorst is nog een kind, of zit gevangen: een ander regeert zolang. */
  regent(h: number): Telg | null | undefined { const v = this.vorstVan(h); if (!v || (this.volwassen(v) && !(this.ambt(v)?.cel !== undefined))) return undefined; return this.leden(h).filter(t => t !== v && this.volwassen(t)).sort((a, b) => this.som(b) - this.som(a))[0] ?? null; }
  private som(t: Telg) { return t.k.reduce((s, n) => s + n, 0); }
  /** Het ambt dat deze telg vervult, als dat er is. */
  ambt(t: Telg): Persoon | null { return this.r.a.lijst.find(p => p.telg === t.id) ?? null; }
  /** Op volgorde: aangewezen erfgenaam, oudste kinderen met hun kinderen, dan broers en zussen. */
  lijn(h: number): Telg[] {
    const v = this.vorstVan(h), uit: Telg[] = [], kan = (t: Telg | null): t is Telg => !!t && t.dood === undefined && t.huis === h && !t.aangetrouwd && t !== v && !uit.includes(t), tak = (t: Telg) => { for (const k of this.kinderen(t)) { if (kan(k)) uit.push(k); tak(k); } };
    const d = h ? null : this.zoek(this.kroon); if (kan(d)) uit.push(d); if (v) { tak(v); for (const o of v.ouders) { const q = this.zoek(o); if (q) tak(q); } } for (const t of this.leden(h).sort((a, b) => a.geb - b.geb)) if (kan(t)) uit.push(t); return uit;
  }
  erfgenaam(h: number) { return this.lijn(h)[0] ?? null; }
  /** Wat iemand van een ander is, vanuit de vorst gezien. */
  verwant(t: Telg, v = this.vorstVan(t.huis)): string { if (!v || t === v) return v ? this.titel(t.huis, t) : ''; const o = (a: string, b: string) => t.v ? a : b; if (v.partner === t.id) return o('Echtgenote', 'Echtgenoot'); if (t.ouders.includes(v.id)) return o('Dochter', 'Zoon'); if (v.ouders.includes(t.id)) return o('Moeder', 'Vader'); if (t.ouders.some(i => v.ouders.includes(i))) return o('Zus', 'Broer'); if (t.ouders.some(i => this.zoek(i)?.ouders.includes(v.id))) return o('Kleindochter', 'Kleinzoon'); if (t.ouders.some(i => this.zoek(i)?.ouders.some(q => v.ouders.includes(q)))) return o('Nicht', 'Neef'); const p = this.zoek(t.partner); return p && p !== v ? `${t.v ? 'Vrouw' : 'Man'} van ${p.naam}` : 'Familie'; }

  // ─── Begin ───
  private maak(huis: number, j: number, v: boolean | null, ouders: Telg[] = [], extra: Partial<Telg> = {}): Telg {
    const r = this.rng, seed = this.w.seed; let z = 0; do z = Math.floor(r.next() * 1e6); while ((v !== null && isVrouw(z, seed) !== v) || this.leden(huis).some(t => t.naam === voornaam(z, seed))); const aan = [0, 1, 2, 3].map(i => clamp(1 + r.next() * 8.5 * (ouders.length ? .55 : 1) + (ouders.length ? ouders.reduce((s, o) => s + o.aan[i], 0) / ouders.length * .45 : 0), 0, 10)), leer = aan.indexOf(Math.max(...aan)) as Kunst, trek: string[] = []; const o = ouders.flatMap(q => q.trek); if (o.length && r.next() < .3) trek.push(o[Math.floor(r.next() * o.length)]); else if (r.next() < .8) trek.push(TREKLIJST[Math.floor(r.next() * TREKLIJST.length)]); if (j >= VOLWASSEN && r.next() < .4) { const e = TREKLIJST[Math.floor(r.next() * TREKLIJST.length)]; if (!trek.includes(e)) trek.push(e); }
    const t: Telg = { id: this.volg++, huis, bloed: huis, naam: voornaam(z, seed), geb: this.nu - Math.round((j + r.next() * .9) * 12), ouders: ouders.map(q => q.id), aan, k: [0, 0, 0, 0], leer, trek, ...extra }; if (isVrouw(z, seed)) t.v = 1; const m = clamp((j - 6) / 12, 0, 1); t.k = aan.map((a, i) => clamp((a * .5 + (i === leer ? 3.6 : .7)) * m + Math.max(0, j - 20) * .035, 0, 10)); this.alle.push(t); return t;
  }
  /** Zet bij elk huis een familie neer. De vorsten houden de naam en het karakter die ze al hadden. */
  begin(S0?: number[]) {
    this.alle = []; this.vorst = []; this.sinds = []; for (const h of this.r.huizen) {
      if (h.opstand || (h.id && !this.r.landen(h.id).length)) continue; const S = START[S0?.[h.id] ?? h.id % START.length], d = h.id ? Math.round((this.rng.next() - .5) * 5) : 0, v = this.maak(h.id, S.j + d, !!S.v); v.naam = h.vorst; if (h.id) { const i = AARDEN.indexOf(h.aard); v.aan[i] = 9; v.k[i] = Math.max(7.5, v.k[i]); v.leer = i as Kunst; } else { v.k = v.k.map(n => clamp(n, 4, 6)); v.trek = v.trek.filter(t => TREKKEN[t].goed && t !== 'gul').slice(0, 1); if (!v.trek.length) v.trek = ['rechtvaardig']; } this.vorst[h.id] = v.id; this.sinds[h.id] = this.nu - 60;
      let p: Telg | null = null; if (S.p) { p = this.maak(h.id, S.p + d, !S.v, [], { aangetrouwd: 1, bloed: -1 }); p.partner = v.id; v.partner = p.id; } for (const j of S.k) this.maak(h.id, Math.max(0, j + (h.id ? d : 0)), null, p ? [v, p] : [v]); if (S.b.length) { const ouder: Telg = this.maak(h.id, S.j + 28, false); ouder.dood = this.nu - 70; ouder.hoe = 'aan ouderdom'; ouder.trek = []; v.ouders = [ouder.id]; for (const j of S.b) this.maak(h.id, j, null, [ouder]); }
    }
    for (const h of this.r.vorsten()) if (h.huwelijk) { const p = this.paar(h.id); if (p) this.huw(p.ons, p.hun); } this.naam_();
  }
  /** De jaren tussen `van` en `naar` gaan voorbij: elk huis krijgt een nieuw geslacht. Geeft terug hoeveel vorsten er bij ons in die tijd stierven. */
  generaties(van: number, naar: number) {
    const { w, r, rng } = this, H = r.huizen[0], v = this.vorstVan(0), begin = v ? this.van0 - (naar - van) : van, n = Math.max(1, Math.round((naar - van) / 27)), vrouw = () => rng.next() < .4, naam = (f: boolean) => { let z = Math.floor(rng.next() * 9999); while (isVrouw(z, w.seed) !== f) z++; return voornaam(z, w.seed); };
    let t = van; for (let i = 0; i < n; i++) { const eind = Math.round(van + (naar - van) * (i + 1) / n) - (i === n - 1 ? 3 : 0); if (!i && v) { const dood = Math.min(eind, van + Math.max(1, 66 - this.jaren(v))); this.boek.push([`${this.titel(0, v)} ${v.naam}`, begin, dood]); t = dood; } if (i || !v || eind > t + 4) { const f = vrouw(); this.boek.push([`${TITELS[0][f ? 1 : 0]} ${naam(f)}`, t, Math.max(t + 1, eind)]); t = Math.max(t + 1, eind); } }
    for (const p of [...r.a.lijst]) if (p.telg !== undefined) r.a.ontsla(p); for (const h of r.vorsten()) { if (rng.next() < .5) h.aard = AARDEN[Math.floor(rng.next() * AARDEN.length)]; } const S = r.huizen.map(h => h.opstand ? -1 : [0, 1, 3, 5][Math.floor(rng.next() * 4)]); for (const h of r.huizen) if (!h.opstand) h.vorst = naam(!!START[S[h.id]].v); this.kroon = this.wrok = 0; this.eis = {}; this.rij = []; this.begin(S); for (const h of r.huizen) if (!h.opstand) this.sinds[h.id] = this.nu - 36; void H; return Math.max(1, this.boek.filter(b => b[1] >= van - 1).length);
  }
  /** De speler koos zelf een naam, en of het een koning of koningin is. */
  noem(naam: string, vrouw: boolean) { const v = this.vorstVan(0); if (!v) return; v.naam = naam; if (vrouw !== !!v.v) { if (vrouw) v.v = 1; else delete v.v; const p = this.zoek(v.partner); if (p) { if (vrouw) delete p.v; else p.v = 1; let z = p.id * 31; while (isVrouw(z, this.w.seed) !== !vrouw) z++; p.naam = voornaam(z, this.w.seed); } } this.naam_(); }
  /** Namen en titels bijwerken op de plek waar de rest van het spel ze leest. */
  private naam_() { for (const h of this.r.huizen) { const v = this.vorstVan(h.id); if (h.opstand || !v) continue; h.vorst = v.naam; h.titel = this.titel(h.id, v); if (!h.id) this.w.vorst = v.naam; } }

  // ─── Wat een vorst uitmaakt ───
  /** Wie nu beslist: de vorst, of een regent. */
  private bestuurder(h: number) { const g = this.regent(h); return g === undefined ? this.vorstVan(h) : g; }
  /** Kunde boven of onder het gewone: 4 is een doorsnee vorst. */
  kunde(h: number, i: Kunst) { const b = this.bestuurder(h), v = this.vorstVan(h); if (!b) return -1.5; const n = b.k[i] - 4; return b !== v ? Math.min(n, 0) - .5 : this.ambt(v)?.leger !== undefined && i !== 1 ? Math.min(0, n) : n; }
  private trek(h: number, s: keyof Werking) { const b = this.bestuurder(h); return b ? b.trek.reduce((n, t) => n + ((TREKKEN[t]?.[s] as number | undefined) ?? 0), 0) : 0; }
  /** Hoe onzeker de troon is, 0-1: net na een wisseling, met een kind erop of een vorst in gevangenschap. */
  wankel(h: number) { const v = this.vorstVan(h); if (!v) return 0; const n = this.nu - (this.sinds[h] ?? -99), g = this.regent(h) !== undefined; return clamp((n < 18 ? (1 - n / 18) * .6 : 0) + (g ? .5 : 0) + (!h && this.nu < this.wrok ? .25 : 0), 0, 1); }
  /** Telt op bij wat de stad en het leger al doen. */
  stad(m: Wereld['mult']) { if (!this.vorstVan(0)) return; m.belasting += this.kunde(0, 0) * .014 + this.trek(0, 'belasting'); m.kennis += this.kunde(0, 3) * .035 + this.trek(0, 'kennis'); m.tevreden += this.trek(0, 'tevreden') - (this.regent(0) !== undefined ? .02 : 0); m.bouw += this.trek(0, 'bouw'); this.r.legerMult += this.kunde(0, 1) * .014 + this.trek(0, 'leger'); }
  band(h: Huis): Reden[] { const R: Reden[] = [], n = this.kunde(0, 2) * 2 + this.trek(0, 'band'), v = this.vorstVan(0); if (v && Math.abs(n) >= 1) R.push({ tekst: n > 0 ? `${v.naam} weet hoe je met vorsten praat` : `${this.regent(0) !== undefined ? 'Ons hof' : v.naam} maakt weinig indruk`, n }); if (this.eis[h.id] > this.nu) R.push({ tekst: 'Eist onze troon op', n: -22 }); return R; }
  onrust(h: number): Reden[] { const R: Reden[] = [], t = this.trek(h, 'onrust'), b = this.bestuurder(h), W = this.wankel(h); if (b && t) R.push({ tekst: t < 0 ? `${b.naam} is geliefd bij het volk` : `Het volk vreest ${b.naam}`, n: t }); if (W > .12) R.push({ tekst: this.regent(h) !== undefined ? 'Er zit geen echte vorst op de troon' : 'Een nieuwe vorst moet zich bewijzen', n: 13 * W }); return R; }
  /** Heeft dit huis familierecht op de troon van een ander? */
  aanspraak(h: number, op: number) { if (!op && (this.eis[h] ?? 0) > this.nu) return true; return this.alle.some(t => t.dood === undefined && ((t.bloed === h && t.huis === op) || (t.huis === h && !t.aangetrouwd && t.ouders.some(o => this.zoek(o)?.bloed === op)) || (t.huis === op && !t.aangetrouwd && t.ouders.some(o => this.zoek(o)?.bloed === h)))); }

  // ─── Trouwen ───
  vrijers(h: number) { return this.leden(h).filter(t => this.volwassen(t) && this.jaren(t) < 46 && !this.zoek(t.partner) && !(this.ambt(t)?.cel !== undefined)); }
  /** Wie er met wie zou trouwen; onze erfgenaam bewaren we liefst voor het laatst. */
  paar(h: number, ons?: Telg): { ons: Telg; hun: Telg } | null { const erf = this.erfgenaam(0), A = (ons ? [ons] : this.vrijers(0)).sort((a, b) => +(a === erf) - +(b === erf) || a.geb - b.geb), B = this.vrijers(h); for (const a of A) { const b = B.filter(q => !!q.v !== !!a.v).sort((x, y) => Math.abs(x.geb - a.geb) - Math.abs(y.geb - a.geb))[0]; if (b && Math.abs(b.geb - a.geb) < 15 * 12) return { ons: a, hun: b }; } return null; }
  waaromGeenPaar(h: number) { if (this.paar(h)) return null; if (!this.vrijers(0).length) { const k = this.leden(0).filter(t => !this.volwassen(t)).sort((a, b) => a.geb - b.geb)[0]; return k ? `Niemand om uit te huwen: ${k.naam} is ${this.jaren(k)}` : 'Niemand in de familie kan nog trouwen'; } return this.vrijers(h).length ? 'Geen passend paar tussen onze huizen' : 'Zij hebben niemand om uit te huwen'; }
  /** Het paar trekt in bij wie het dichtst bij een troon staat; de ander verhuist mee en erft daar niet. */
  wieGaat(a: Telg, b: Telg) { const plek = (t: Telg) => { const L = this.lijn(t.huis), i = L.indexOf(t); return t.id === this.vorst[t.huis] ? 0 : i < 0 ? 99 : i + 1; }, blijft = plek(a) <= plek(b) ? a : b; return { blijft, gaat: blijft === a ? b : a }; }
  huw(a: Telg, b: Telg) { const { blijft, gaat } = this.wieGaat(a, b); for (const t of [a, b]) { const p = this.ambt(t); if (p && t === gaat) this.r.a.ontsla(p); } a.partner = b.id; b.partner = a.id; if (gaat.huis === 0 && this.kroon === gaat.id) this.kroon = 0; gaat.huis = blijft.huis; gaat.aangetrouwd = 1; this.r.versie++; return { blijft, gaat }; }
  /** Binnen eigen land: een kind van een oude familie trekt bij ons in. */
  huwAdel(t: Telg): string | null { if (!this.vrijers(0).includes(t)) return this.volwassen(t) ? 'Kan nu niet trouwen' : `Pas als ${t.naam} ${VOLWASSEN} is`; const f = this.w.heeft(160); if (f) return f; this.w.betaal('Huwelijk', 160); const p = this.maak(0, clamp(this.jaren(t) + Math.round((this.rng.next() - .5) * 6), 17, 40), !t.v, [], { aangetrouwd: 1, bloed: -1 }); p.partner = t.id; t.partner = p.id; this.w.aanzien += 2; this.w.meld('goed', 'ring', `${t.naam} trouwt met ${p.naam}`, 'Een oude familie uit ons eigen land. In de stad wordt gedanst.'); this.r.versie++; return null; }

  // ─── Keuzes van de speler ───
  wijsAan(id: number): string | null { const t = this.zoek(id), eerst = this.lijn(0).filter(q => q.id !== this.kroon)[0]; if (!t || t.huis || t.dood !== undefined || t.aangetrouwd || t.id === this.vorst[0]) return 'Kan niet erven'; if (this.erfgenaam(0) === t) return 'Is al de erfgenaam'; const was = this.erfgenaam(0); this.kroon = t === eerst ? 0 : t.id; if (was && was !== t && this.volwassen(was)) { this.wrok = this.nu + 60; this.w.aanzien = Math.max(0, this.w.aanzien - 6); this.w.meld('let', 'kroon', `${was.naam} is gepasseerd`, `${t.naam} staat nu vooraan. Dat vergeet ${was.naam} niet snel, en andere hoven horen ervan.`); } this.r.versie++; return null; }
  zetLeer(id: number, k: Kunst): string | null { const t = this.zoek(id); if (!t || t.huis || this.jaren(t) >= 18) return 'Is al volleerd'; t.leer = k; this.r.versie++; return null; }
  /** Welke ambten een telg kan vervullen: de vorst trekt alleen ten strijde. */
  magDienen(t: Telg, a: Ambt): string | null { if (t.huis || t.dood !== undefined) return 'Hoort niet bij ons hof'; if (!this.volwassen(t)) return `Pas vanaf ${VOLWASSEN} jaar`; if (this.ambt(t)) return 'Heeft al een taak'; if (t.id === this.vorst[0] && a !== 'aanvoerder') return 'De vorst regeert al'; if (t === this.regent(0)) return 'Is regent'; return null; }
  dien(t: Telg, a: Ambt): string | null { const f = this.magDienen(t, a); if (f) return f; const i = KUNSTEN.findIndex(q => q.ambt === a), g = [...this.w.gebouwen.values()].find(q => q.type === 'kasteel'); this.r.a.vanHof(t.id, a, `${t.naam} van ${this.w.naam}`, !!t.v, this.nu - t.geb, Math.round(clamp(t.k[Math.max(0, i)] * 10, 5, 100)), g?.id ?? 0); return null; }

  // ─── De tijd ───
  private kans(t: Telg) { const j = (this.nu - t.geb) / 12, zorg = t.huis ? .5 : this.w.stat.dekking.zorg ?? 0; let k = j < 3 ? .0016 : j < 16 ? .0002 : j < 45 ? .0004 : j < 55 ? .0014 : j < 62 ? .004 : j < 70 ? .0085 : .02; for (const q of t.trek) k *= TREKKEN[q]?.leven ?? 1; k *= 1.25 - zorg * .5; if (!t.huis) k *= 1 + this.w.pest * 3; if (t.id === this.vorst[0] && this.w.tel < 300 * 40) return 0; /* het eerste verhaal krijgt de tijd */ return k; }
  maand() {
    const r = this.rng; if (!this.alle.length) return; for (const t of [...this.alle]) { if (t.dood !== undefined) continue; const m = this.nu - t.geb, j = m / 12; if (j >= 6 && j < 18) this.leer(t); const p = t.huis ? null : this.ambt(t); if (p) { const i = KUNSTEN.findIndex(q => q.ambt === p.ambt); if (i >= 0) t.k[i] = Math.max(t.k[i], p.kunde / 10); } else if (t.id === this.vorst[t.huis] && this.volwassen(t)) for (const i of [0, 2] as const) t.k[i] = Math.min(10, t.k[i] + .006);
      if (!t.huis && !t.aangetrouwd) { if (m === 7 * 12 && this.erfgenaam(0) === t) this.opvoeding(t); if (m === VOLWASSEN * 12) this.meerderjarig(t); } if (r.next() < this.kans(t)) { this.sterf(t, j > 62 ? 'aan ouderdom' : !t.huis && this.w.pest > .1 ? 'aan de pest' : j < 4 ? 'aan de koorts' : r.next() < .5 ? 'na een kort ziekbed' : 'aan de koorts'); continue; } if (t.v && t.partner && j < 43 && j > 17) this.geboorte(t); }
    this.liefde(); if (this.nu % 12 === 5) this.snoei();
  }
  private leer(t: Telg) { const a = this.r.a, leraar = t.huis ? 1 : 1 + Math.min(.35, a.eigen().filter(p => p.ambt === 'geleerde' && a.werkt(p) && a.post(p) === 'stad').length * .12 + ((this.w.stat.dekking.onderwijs ?? 0) > .3 ? .1 : 0)); for (let i = 0; i < 4; i++) t.k[i] = Math.min(10, t.k[i] + (t.aan[i] * .5 + (i === t.leer ? 3.6 * leraar : .7)) / 144); }
  private geboorte(m: Telg) { const p = this.zoek(m.partner); if (!p || p.dood !== undefined || p.huis !== m.huis || this.jaren(p) > 66) return; const K = this.kinderen(m), l = K[K.length - 1]; if (this.nu - (l?.geb ?? -99) < 14 || K.length > 5 || this.leden(m.huis).length > 11 || this.rng.next() > .028 * (1 - K.length / 7)) return; const bloed = m.aangetrouwd ? p : m, t = this.maak(m.huis, 0, null, [m, p], { bloed: m.huis }); t.geb = this.nu; t.k = [0, 0, 0, 0]; if (m.huis) return; const v = this.vorstVan(0), erf = this.erfgenaam(0) === t; this.w.aanzien += 1; this.w.meld('goed', 'ring', `${t.v ? 'Een dochter' : 'Een zoon'} voor ${bloed.naam}`, `${t.naam} is gezond geboren.${erf ? ' Er is weer een erfgenaam.' : v === bloed ? ' In de stad luiden de klokken.' : ''}`); this.r.vier('feest', `${t.naam} is geboren`, undefined, 3); this.r.versie++; }
  /** Andere huizen trouwen ook onder elkaar, en binnen hun eigen land. */
  private liefde() { const r = this.rng, V = this.r.vorsten().filter(h => this.r.landen(h.id).length); if (!V.length) return; const h = V[Math.floor(r.next() * V.length)], T = this.vrijers(h.id); if (T.length && r.next() < .055) { const t = T[0], q = V[Math.floor(r.next() * V.length)], o = this.r.o; if (q !== h && !o.isVijand(h.id, q.id) && (o.onder[h.id]?.[q.id] ?? 0) > -10) { const p = this.vrijers(q.id).find(x => !!x.v !== !!t.v && Math.abs(x.geb - t.geb) < 240); if (p) { this.huw(t, p); o.onder[h.id][q.id] = o.onder[q.id][h.id] = Math.min(100, o.onder[h.id][q.id] + 20); o.noteer('ring', `${t.naam} van ${h.naam} trouwt met ${p.naam} van ${q.naam}`); return; } } if (this.jaren(t) > 22 || t.id === this.vorst[h.id]) { const p = this.maak(h.id, clamp(this.jaren(t) + Math.round((r.next() - .5) * 6), 17, 40), !t.v, [], { aangetrouwd: 1, bloed: -1 }); p.partner = t.id; t.partner = p.id; } } }
  /** Wie al lang dood is bij een ander huis hoeft niet bewaard; bij ons blijft de stamboom staan. */
  private snoei() { const nodig = new Set(this.alle.filter(t => t.dood === undefined).flatMap(t => t.ouders)); this.alle = this.alle.filter(t => t.dood === undefined || !t.huis || nodig.has(t.id)); const weg = this.alle.filter(t => t.dood !== undefined && !t.huis && !nodig.has(t.id)); if (weg.length > 24) { const x = new Set(weg.slice(0, weg.length - 24)); this.alle = this.alle.filter(t => !x.has(t)); } }

  // ─── Sterven en opvolgen ───
  sterf(t: Telg, hoe: string) {
    if (t.dood !== undefined) return; const { w, r } = this, h = r.huizen[t.huis], was = t.id === this.vorst[t.huis], erf = !was && this.erfgenaam(t.huis) === t, lijn = this.lijn(t.huis), verwant = this.verwant(t), p = this.ambt(t); t.dood = this.nu; t.hoe = hoe; const q = this.zoek(t.partner); if (q) q.partner = undefined; if (this.kroon === t.id) this.kroon = 0; if (p) r.a.ontsla(p); if (was) this.volgOp(h, t, lijn.find(k => k.dood === undefined) ?? null);
    else if (!t.huis) { w.meld(erf ? 'gevaar' : 'let', 'kroon', erf ? `Onze erfgenaam ${t.naam} is dood` : `${t.naam} is overleden`, `${verwant}, ${this.jaren(t)} jaar oud, ${hoe}.${erf ? (this.erfgenaam(0) ? ` ${this.erfgenaam(0)!.naam} staat nu vooraan.` : ' Er is niemand meer om op te volgen.') : ''}`); this.stemming(erf ? -5 : -2); }
    else if (h.huwelijk && (t.bloed === 0 || this.zoek(t.partner)?.bloed === 0)) w.meld('let', 'ring', `${t.naam} is overleden`, `Verbond ons huis met ${h.naam}. ${this.verwantschap(h.id) ? 'De kinderen houden de band in leven.' : 'De familieband is voorbij.'}`);
    if (h.id && h.huwelijk) h.huwelijk = this.verwantschap(h.id); if (!t.huis) for (const o of r.vorsten()) if (o.huwelijk) o.huwelijk = this.verwantschap(o.id); r.versie++;
  }
  /** Bestaat er nog een levend huwelijk of kind tussen ons en dit huis? */
  verwantschap(h: number) { return this.alle.some(t => t.dood === undefined && ((t.huis === h && t.bloed === 0) || (t.huis === 0 && t.bloed === h) || (t.huis === h && t.ouders.some(o => this.zoek(o)?.bloed === 0)) || (t.huis === 0 && t.ouders.some(o => this.zoek(o)?.bloed === h)))); }
  private stemming(d: number) { const B = this.w.burgers; for (let i = 1; i <= B.top; i++) if (B.huis[i]) B.humeur[i] = clamp(B.humeur[i] + d, 0, 100); }
  private onrust_(h: number, d: number) { for (const p of this.r.landen(h)) if (p.id !== this.r.huizen[h].hoofd) p.onrust = clamp(p.onrust + d, 0, 100); }
  private volgOp(h: Huis, oud: Telg, e: Telg | null) {
    const { r, w } = this, oudNaam = `${this.titel(h.id, oud)} ${oud.naam}`; if (!h.id) this.boek.push([oudNaam, this.van0, w.jaar]); this.sinds[h.id] = this.nu; if (!e) { if (h.id) this.legeTroon(h, oudNaam); else this.uitgestorven(oudNaam); return; } this.vorst[h.id] = e.id; if (this.kroon === e.id) this.kroon = 0; const p = this.ambt(e); if (p && !h.id && p.cel === undefined && p.leger === undefined) r.a.ontsla(p); this.onrust_(h.id, this.volwassen(e) ? 5 : 11); const wie = this.verwant(e, oud).toLowerCase(), j = this.jaren(e);
    if (h.id) { this.nieuwKarakter(h, e); this.naam_(); if (h.leen === 0 && h.relatie < 10 && this.rng.next() < .6) { r.raad.laatVrij(h); h.relatie = Math.min(h.relatie, -4); w.meld('let', 'kroon', `${e.naam} zweert ons geen trouw`, `De eed was van ${oud.naam}. ${h.naam} is onze leenman niet meer.`); } const kind = !this.volwassen(e); r.o.noteer('kroon', `${oudNaam} van ${h.naam} is dood. ${e.naam} volgt op`); r.vier('rouw', `${oudNaam} is dood.`, h.hoofd); if (h.band !== 'vrede' || r.buurhuizen().has(h.id) || h.huwelijk) w.meld(kind ? 'info' : 'let', 'kroon', `${oudNaam} is gestorven`, `${wie[0].toUpperCase()}${wie.slice(1)} ${e.naam} (${j}) regeert nu over ${h.naam}${kind ? '. Zolang het een kind is beslist een regent.' : ` en ${KARAKTER[h.aard]}.`}`); return; }
    for (const o of r.vorsten()) if (o.leen === 0 && o.relatie < 5 && this.rng.next() < .5) { r.raad.laatVrij(o); o.relatie = Math.min(o.relatie, -5); w.meld('let', 'kroon', `${o.naam} zweert niet opnieuw`, `De eed gold voor ${oud.naam}, zeggen ze. Ze zijn onze leenman niet meer.`); }
    this.naam_(); this.stemming(-6); w.meld('gevaar', 'kroon', `${oudNaam} is dood`, `${oud.naam} werd ${this.jaren(oud)} en stierf ${oud.hoe}. ${e.naam} volgt op.`); r.vier('rouw', `${oudNaam} is dood.`); this.kroning(oudNaam, oud, e, wie);
  }
  /** Een ander karakter betekent andere plannen, en een nieuwe kans op vrede. */
  private nieuwKarakter(h: Huis, e: Telg) { const s = AARDEN.map((a, i) => e.k[i] + (a === 'krijgshaftig' && e.trek.some(t => /dapper|wreed|driftig/.test(t)) ? 3 : a === 'handelsgeest' && e.trek.some(t => /gierig|gul/.test(t)) ? 2.5 : a === 'vroom' && e.trek.some(t => /vroom|rechtvaardig/.test(t)) ? 3.5 : 0)); h.aard = AARDEN[s.indexOf(Math.max(...s))]; h.relatie = clamp(lerp(h.relatie, AARDBAND[h.aard] + (h.huwelijk ? 22 : 0), .4), -100, 100); h.nee = 0; this.r.st.moe[h.id] = Math.min(30, (this.r.st.moe[h.id] ?? 0) + 10); if (h.band !== 'oorlog' && h.plan && h.plan.f < 2) this.r.raad.vergeet(h); }
  private kroning(oudNaam: string, oud: Telg, e: Telg, wie: string) {
    const w = this.w, kosten = Math.round(clamp(150 + w.haarden * .1, 150, 2600) / 10) * 10, kind = !this.volwassen(e), g = this.regent(0), beste = e.k.indexOf(Math.max(...e.k)); this.rij.push({ id: 'kroning', titel: kind ? 'Een kind op de troon' : `Leve ${this.titel(0, e).toLowerCase()} ${e.naam}`, icoon: 'kroon', tekst: `${oudNaam} stierf ${oud.hoe}. ${wie[0].toUpperCase()}${wie.slice(1)} ${e.naam}, ${this.jaren(e)} jaar oud, neemt de kroon over.${kind ? ` ${g ? `${g.naam} regeert als regent` : 'De raad regeert'} tot ${e.naam} ${VOLWASSEN} is. Andere vorsten kijken mee.` : ` Sterk in ${KUNSTEN[beste].naam.toLowerCase()}${e.trek.length ? ` en ${TREKKEN[e.trek[0]].naam.toLowerCase()} van aard` : ''}.`}`, als: () => true, keuzes: [
      { tekst: 'Een kroningsfeest voor heel de stad', gevolg: `−${kosten} goud, bewoners blij, +8 aanzien`, kan: q => q.heeft(kosten), doe: q => { q.betaal('Feesten', kosten); this.stemming(10); q.aanzien += 8; this.sinds[0] -= 6; this.r.vier('feest', `de kroning van ${e.naam}`, undefined, 5); } }, { tekst: 'Laat het leger de eed zweren', gevolg: 'Leger +15 moreel, de troon staat steviger', doe: () => { for (const l of this.r.o.eigen()) l.moreel = Math.min(100, l.moreel + 15); this.sinds[0] -= 9; } }, { tekst: 'Een mis en weer aan het werk', gevolg: 'Kost niets', doe: () => { this.stemming(2); } }] });
  }
  /** Ons huis is uitgestorven: de raad kiest, en wie met ons getrouwd was ruikt een kans. */
  private uitgestorven(oudNaam: string) {
    const w = this.w; w.aanzien = Math.round(w.aanzien * .7); this.onrust_(0, 16); this.stemming(-10); for (const h of this.r.vorsten()) if (h.huwelijk && this.r.landen(h.id).length) this.eis[h.id] = this.nu + 60; const K = ([[1, 'Ridder', 'de ridders'], [0, 'Rentmeester', 'de kooplui en gilden'], [3, 'Geleerde', 'de abten']] as const).map(([i, a, door]) => { const t = this.maak(0, 27 + this.rng.next() * 12, null); t.k[i] = 7 + this.rng.next() * 2; t.leer = i; t.huis = -1; return { t, i, a, door }; }), kies = (t: Telg) => { this.alle = this.alle.filter(q => q === t || !K.some(k => k.t === q)); t.huis = 0; this.vorst[0] = t.id; this.naam_(); this.r.herreken(); this.w.meld('let', 'kroon', `${this.titel(0, t)} ${t.naam}`, 'Een nieuw huis draagt de kroon van ' + this.w.naam + '. Trouw en krijg erfgenamen, anders begint dit opnieuw.'); };
    this.vorst[0] = K[0].t.id; K[0].t.huis = 0; this.naam_(); this.rij.unshift({ id: 'uitgestorven', titel: 'De troon is leeg', icoon: 'kroon', tekst: `${oudNaam} is dood en er is geen erfgenaam. In de grote zaal staan drie mensen die denken dat ze het kunnen. ${Object.keys(this.eis).some(h => this.eis[+h] > this.nu) ? 'En over de grens zegt een aangetrouwde neef dat de kroon van hem is.' : ''}`, als: () => true, keuzes: K.map(({ t, i, a, door }) => ({ tekst: `${a} ${t.naam}`, gevolg: `${KUNSTEN[i].naam} ${Math.round(t.k[i])}, gesteund door ${door}${t.trek.length ? `. ${TREKKEN[t.trek[0]].naam}` : ''}`, doe: () => kies(t) } as Keuze)) });
  }
  /** Een ander huis zonder erfgenaam. Wie er familie heeft, heeft nu iets te kiezen. */
  private legeTroon(h: Huis, oudNaam: string) {
    const { r, w } = this, onze = this.aanspraak(0, h.id) && h.band !== 'oorlog' && h.leen !== 0, zet = (neef: boolean) => { const t = this.maak(h.id, 24 + this.rng.next() * 16, null, [], neef ? { bloed: 0 } : {}); this.vorst[h.id] = t.id; this.sinds[h.id] = this.nu; this.nieuwKarakter(h, t); this.naam_(); return t; }; this.onrust_(h.id, 15); const t = zet(false); r.o.noteer('kroon', `${oudNaam} van ${h.naam} sterft zonder erfgenaam. ${t.naam} grijpt de troon`); if (!onze) { w.meld('let', 'kroon', `De troon van ${h.naam} was leeg`, `${oudNaam} had geen erfgenaam. ${t.naam}, een verre ${t.v ? 'nicht' : 'neef'}, heeft de kroon gepakt. Niet iedereen in het land is het daarmee eens.`); return; }
    this.rij.push({ id: 'troon', titel: `De troon van ${h.naam} is leeg`, icoon: 'kroon', tekst: `${oudNaam} is gestorven zonder erfgenaam. Ons huis is er familie. ${t.naam} zit er nu op de troon, maar de zetel wiebelt nog.`, als: () => true, keuzes: [
      { tekst: 'Eis de kroon op', gevolg: 'Ze worden onze leenman, of het wordt oorlog', doe: q => { const k = r.raad.macht(0) / r.raad.macht(h.id); if (this.rng.next() < clamp(k * .5, .15, .92)) { r.raad.wordtLeen(h, 0); q.aanzien += 15; for (const o of r.vorsten()) if (o !== h) { o.relatie -= 6; } r.raad.vrees[0] = Math.min(100, (r.raad.vrees[0] ?? 0) + 14); q.meld('goed', 'kroon', `${h.naam} buigt voor onze kroon`, 'Hun raad erkent ons recht. Geen schot gelost, en toch een rijk erbij. De andere hoven zijn geschrokken.'); } else r.raad.verklaartOns(h); } },
      { tekst: 'Schuif een eigen neef naar voren', gevolg: '−300 goud, familie op hun troon, band +35', kan: q => q.heeft(300), doe: q => { q.betaal('Huwelijk', 300); this.alle = this.alle.filter(x => x !== t); const n = zet(true); h.huwelijk = true; h.relatie = clamp(h.relatie + 35, -100, 100); q.meld('goed', 'kroon', `${n.naam} regeert nu over ${h.naam}`, 'Familie van ons, en dat weten ze.'); } },
      { tekst: 'Laat ze zelf kiezen', gevolg: 'Band +8, +3 aanzien', doe: q => { h.relatie = clamp(h.relatie + 8, -100, 100); q.aanzien += 3; } }] });
  }

  // ─── Opgroeien ───
  private opvoeding(t: Telg) { this.rij.push({ id: 'opvoeding', titel: `${t.naam} is zeven`, icoon: 'boek', tekst: `Vanaf vandaag krijgt ${t.naam} les. ${t.v ? 'Ze' : 'Hij'} is het vaakst te vinden ${['in de rekenkamer', 'bij de zwaarden', 'tussen de gasten aan tafel', 'met de neus in een boek'][t.aan.indexOf(Math.max(...t.aan))]}. Bij wie gaat ${t.v ? 'ze' : 'hij'} in de leer?`, als: () => true, keuzes: KUNSTEN.map((q, i) => ({ tekst: q.leer, gevolg: `${q.naam}: aanleg ${['zwak', 'gewoon', 'goed', 'groot'][clamp(Math.floor(t.aan[i] / 2.6), 0, 3)]}`, doe: () => { t.leer = i as Kunst; } })) }); }
  private meerderjarig(t: Telg) { const erf = this.erfgenaam(0) === t; if (t.trek.length < 2 && this.rng.next() < .6) { const q = (['handig', 'dapper', 'gul', 'leergierig'] as const)[t.leer]; if (!t.trek.includes(q)) t.trek.push(q); } if (t.id === this.vorst[0]) { this.sinds[0] = this.nu - 9; this.w.meld('goed', 'kroon', `${t.naam} regeert zelf`, 'Zestien jaar en geen regent meer nodig.'); this.r.versie++; return; } if (!erf) { this.w.meld('info', 'kroon', `${t.naam} is volwassen`, 'Kan trouwen, of dienen bij het leger of een vreemd hof.'); return; }
    this.rij.push({ id: 'volwassen', titel: `${t.naam} wordt zestien`, icoon: 'kroon', tekst: `De erfgenaam is volwassen. Er is nog tijd om iets te leren wat niet in boeken staat.`, als: () => true, keuzes: [{ tekst: 'Naar het leger', gevolg: 'Krijgskunst +2, wordt dapper', doe: () => { t.k[1] = Math.min(10, t.k[1] + 2); if (!t.trek.includes('dapper')) t.trek = [...t.trek.slice(-1), 'dapper']; } }, { tekst: 'Een jaar langs vreemde hoven', gevolg: '−180 goud, welsprekendheid +2, alle banden +4', kan: w => w.heeft(180), doe: w => { w.betaal('Hofhouding', 180); t.k[2] = Math.min(10, t.k[2] + 2); for (const h of this.r.vorsten()) h.relatie = Math.min(100, h.relatie + 4); } }, { tekst: 'Naast de rentmeester', gevolg: 'Bestuur +2', doe: () => { t.k[0] = Math.min(10, t.k[0] + 2); } }] }); }

  naarJson() { const f = (n: number) => +n.toFixed(2); return { alle: this.alle.map(t => ({ ...t, aan: t.aan.map(f), k: t.k.map(f) })), volg: this.volg, vorst: this.vorst.map(n => n ?? 0), sinds: this.sinds.map(n => n ?? 0), kroon: this.kroon, wrok: this.wrok, eis: this.eis, boek: this.boek }; }
  vanJson(j?: ReturnType<Dynastie['naarJson']>) { this.rij = []; this.rng = new Rng(this.w.seed ^ 0x6d1b ^ this.w.tel); if (!j) { this.begin(); return; } Object.assign(this, { alle: j.alle.filter(t => t.huis >= 0), volg: j.volg, vorst: j.vorst, sinds: j.sinds, kroon: j.kroon, wrok: j.wrok, eis: j.eis, boek: j.boek ?? [] }); this.naam_(); }
}

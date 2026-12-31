import { Gebouw, GebouwType, info } from '../core/gebouwen';
import { V2, clamp } from '../core/math';
import { Rng } from '../core/rng';
import { MAAND, type Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// GROND: wat eronder zit, raakt een keer op
// Elke groeve en elke mijn heeft een ader van een bepaalde maat. Tegen het eind komt er steeds minder uit. Dan graaf je
// dieper (duurder en gevaarlijker), laat je een ertszoeker een nieuwe ader zoeken, of je koopt het van een ander.
// Waar gegraven is, blijft de grond leeg: slopen en opnieuw bouwen helpt niet. Zilver ligt maar op een paar plekken.
// ════════════════════════════════════════════════════════════════════════════════════

export type Erts = 'steen' | 'erts' | 'zilver';
/** Een plek die iemand gevonden heeft of die leeg is. n: rijkdom, of hoeveel er al uit is. */
export interface Plek { soort: Erts; x: number; z: number; r: number; n: number; /** Weten we het al? */ bekend: boolean }
export interface Zoektocht { soort: Erts; klaar: number }
/** Zoveel komt er uit een ader van gemiddelde rijkdom; bij zilver is het goud. */
const MAAT: Partial<Record<GebouwType, number>> = { steengroeve: 9200, ijzermijn: 5400, zilvermijn: 11000 };
export const ERTSNAAM: Record<Erts, string> = { steen: 'steen', erts: 'ijzer', zilver: 'zilver' };
export const soortVan = (t: GebouwType): Erts | null => { const p = info(t).plek; return p === 'steen' || p === 'erts' || p === 'zilver' ? p : null; };
const DIEPER = .55, ZOEK: Record<Erts, [kans: number, goud: number]> = { steen: [.8, 90], erts: [.65, 140], zilver: [.34, 260] };

export class Grond {
  vondsten: Plek[] = []; leeg: Plek[] = []; zoekt: Zoektocht | null = null; /** Hoe vaak er op rij niets gevonden is. */ pech = 0; gezocht = 0; /** Hoe diep een pomp het water nog kan houden: het tijdperk van het rijk. */ eeuw = 0; /** Bergvolk haalt meer uit een ader. */ rek = 1; /** Een eigen munt slaat er meer van. */ munt = 1; versie = 0; private rng: Rng;
  constructor(private w: Wereld) { this.rng = new Rng(w.seed ^ 0x3d71); }

  /** Wat vondsten erbij doen en wat er al weg is, voor een stuk grond. */
  tel(soort: Erts, x: number, z: number, basis: number): number { let v = basis; for (const q of this.vondsten) if (q.soort === soort && q.bekend) { const d = Math.hypot(q.x - x, q.z - z); if (d < q.r * 1.5) v = Math.max(v, q.n * clamp(1.5 - d / q.r, 0, 1)); } for (const q of this.leeg) if (q.soort === soort) { const d = Math.hypot(q.x - x, q.z - z); if (d < q.r * 1.5) v *= 1 - q.n * clamp(1.5 - d / q.r, 0, 1); } return clamp(v, 0, 1); }

  // ─── Een mijn ───
  /** Hoeveel er nog in zit, en hoeveel het was. */
  ader(g: Gebouw): { over: number; vol: number } | null { const M = MAAT[g.type]; if (!M) return null; if (!g.ader) { const vol = Math.round(M * this.rek * (.55 + .65 * g.plek)); g.ader = [vol, vol]; } return { over: g.ader[0], vol: g.ader[1] }; }
  /** Wat er nog uit komt: vol tot het laatste kwart, dan steeds minder. Een lege mijn geeft alleen nog gruis. */
  deel(g: Gebouw) { const a = this.ader(g); if (!a) return 1; const n = a.over <= 0 ? .1 : Math.min(1, .4 + .6 * a.over / (a.vol * .25)); return this.graaft(g) ? n * .5 : n; }
  graaft(g: Gebouw) { return (g.graaft ?? 0) > this.w.tel; }
  win(g: Gebouw, n: number) { const a = this.ader(g); if (!a || n <= 0 || a.over <= 0) return; const kwart = a.vol * .2, was = a.over; g.ader![0] = Math.max(0, was - n); if (was > kwart && g.ader![0] <= kwart) this.w.meld('let', g.type, `${info(g.type).naam} raakt leeg`, `Nog ongeveer ${this.maanden(g)} maanden. Graaf dieper, of laat naar een nieuwe ader zoeken.`, g); else if (g.ader![0] <= 0) this.w.meld('gevaar', g.type, `${info(g.type).naam} is leeg`, 'De mannen vinden alleen nog gruis. Wie blijft, veegt.', g); }
  /** Maanden tot hij leeg is bij de opbrengst van nu. */
  maanden(g: Gebouw): number { const a = this.ader(g); if (!a) return 999; const T = info(g.type), pm = g.type === 'zilvermijn' ? this.zilver(g) : (T.maakt?.steen ?? T.maakt?.ijzer ?? 1) * Math.max(.05, g.rendement) * this.w.mult.winning; return Math.max(0, Math.round(a.over / Math.max(.5, pm))); }
  /** Goud per maand uit een zilvermijn. De munt slaat er elk tijdperk meer van. */
  zilver(g: Gebouw) { return 95 * this.munt * (1 + .45 * this.eeuw) * g.rendement * this.w.mult.winning; }
  /** Hoe diep er nu gegraven kan worden voor het water het wint. */
  get maxDiep() { return 1 + Math.floor((this.eeuw + 1) / 2); }
  dieperKost(g: Gebouw) { const d = (g.diep ?? 0) + 1; return { goud: Math.round((g.type === 'steengroeve' ? 150 : g.type === 'zilvermijn' ? 320 : 210) * d * (1 + .25 * this.eeuw)), mat: { hout: 35 * d, gereedschap: 5 * d }, duur: Math.round(MAAND * (1.2 + .4 * d)) }; }
  magDieper(g: Gebouw): string | null { const a = this.ader(g); if (!a || g.staat !== 'klaar') return 'Hier valt niets te graven'; if (this.graaft(g)) return 'Er wordt al gegraven'; if ((g.diep ?? 0) >= this.maxDiep) return this.eeuw < 5 ? 'Dieper staat alles onder water. Een later tijdperk heeft betere pompen' : 'Dieper kan niet'; if (a.over > a.vol * .6) return 'Er zit nog genoeg in, dieper is nu niet nodig'; const k = this.dieperKost(g); return this.w.heeft(k.goud, k.mat); }
  dieper(g: Gebouw): string | null { const f = this.magDieper(g); if (f) return f; const k = this.dieperKost(g); this.w.betaal('Mijnbouw', k.goud, k.mat); g.graaft = this.w.tel + k.duur; this.versie++; return null; }
  /** Zoveel gevaarlijker is het beneden. */ gevaar(g: Gebouw) { return 1 + .4 * (g.diep ?? 0); }
  /** Een mijn wordt gesloopt: wat eruit is, is eruit. */
  gesloopt(g: Gebouw) { const a = g.ader, s = soortVan(g.type); if (!a || !s) return; const n = clamp(1 - a[0] / a[1] * (1 - .25 * (g.diep ?? 0)), 0, 1); if (n > .05) this.leeg.push({ soort: s, x: g.x, z: g.z, r: 80, n, bekend: true }); this.versie++; }

  // ─── Zoeken ───
  zoekKost(s: Erts) { return Math.round(ZOEK[s][1] * (1 + .3 * this.eeuw) * (1 + Math.min(4, this.gezocht) * .2)); }
  zoekKans(s: Erts) { return clamp(ZOEK[s][0] + this.pech * .18, 0, 1); }
  /** Stuurt een ertszoeker op pad. */
  zoek(s: Erts): string | null { if (this.zoekt) return 'De ertszoeker is al op pad'; const k = this.zoekKost(s), f = this.w.heeft(k); if (f) return f; this.w.betaal('Mijnbouw', k); this.zoekt = { soort: s, klaar: this.w.tel + Math.round(MAAND * (1.6 + this.rng.next())) }; this.gezocht++; return null; }
  /** Zoekt een plek in eigen land waar nog niets staat, liefst in de heuvels. */
  private vind(s: Erts, t: GebouwType): V2 | null { const w = this.w, K = w.kaart, c = K.burcht, r = this.rng; let b: V2 | null = null, bs = -1e9; const stil = w.buurland?.raakt; for (let i = 0; i < 260; i++) { const a = r.next() * 6.2832, d = 420 + r.next() ** .7 * 2300, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (K.buiten(x, z, 40)) continue; const h = K.hoogte(x, z); if (h < 4 || K.helling(x, z) > .3) continue; if (this.leeg.some(q => q.soort === s && Math.hypot(q.x - x, q.z - z) < q.r * 2) || this.vondsten.some(q => Math.hypot(q.x - x, q.z - z) < 260)) continue; const m = w.maten(t), q = { x, z, rot: 0, b: m.b + 8, d: m.d + 8 }; if (w.botst(q) || !w.kavels.wegVrij(q) || w.muurRaakt(q, 10) || w.akkerRaakt(q) || stil?.call(w.buurland, q)) continue; const v = Math.min(40, h) * .7 - d * .012 + r.next() * 8; if (v > bs) { bs = v; b = { x: Math.round(x), z: Math.round(z) }; } } return b; }
  /** Een ader die er altijd al lag. */
  leg(s: Erts, x: number, z: number, n = 1, bekend = false) { this.vondsten.push({ soort: s, x: Math.round(x), z: Math.round(z), r: 78, n, bekend }); this.versie++; }

  stap() {
    const w = this.w; if (this.zoekt && w.tel >= this.zoekt.klaar) { const s = this.zoekt.soort; this.zoekt = null; const t: GebouwType = s === 'steen' ? 'steengroeve' : s === 'erts' ? 'ijzermijn' : 'zilvermijn', raak = this.rng.next() < this.zoekKans(s), /* een ader die er al lag, vindt hij het eerst */ oud = raak ? this.vondsten.filter(q => !q.bekend && q.soort === s && !w.kaart.buiten(q.x, q.z, 30))[0] : undefined, p = raak ? oud ?? this.vind(s, t) : null; if (p) { this.pech = 0; if (oud) oud.bekend = true; else this.leg(s, p.x, p.z, .78 + this.rng.next() * .22, true); this.versie++; w.meld('goed', t, s === 'zilver' ? 'Zilver gevonden!' : `Nieuwe ${s === 'steen' ? 'steenlaag' : 'ijzerader'} gevonden`, `De ertszoeker heeft er een paal met een vlag neergezet. Bouw er een ${info(t).naam.toLowerCase()}.`, p); } else { this.pech++; w.meld('info', 'gereedschap', 'De ertszoeker vond niets', 'Wel een mooie wandeling, schrijft hij. De volgende keer weet hij beter waar hij niet hoeft te kijken.'); } }
    if (w.tel % 10 === 0) for (const g of w.lijstGebouwen) if (g.graaft && g.graaft <= w.tel) { g.graaft = undefined; g.diep = (g.diep ?? 0) + 1; const a = this.ader(g)!, bij = Math.round(MAAT[g.type]! * this.rek * (.55 + .65 * g.plek) * DIEPER); g.ader = [a.over + bij, Math.max(a.vol * .5, a.over + bij)]; this.versie++; w.meld('goed', g.type, `${info(g.type).naam} is dieper`, 'Er is weer werk voor jaren. Het is er wel donkerder.', g); }
  }
  naarJson() { return { v: this.vondsten, l: this.leeg, z: this.zoekt, p: this.pech, g: this.gezocht }; }
  vanJson(j: ReturnType<Grond['naarJson']> | undefined) { if (!j) return; this.vondsten = j.v; this.leeg = j.l; this.zoekt = j.z; this.pech = j.p; this.gezocht = j.g; }
}

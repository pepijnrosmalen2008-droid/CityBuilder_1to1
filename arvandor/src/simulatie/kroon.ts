import type { Smeedwerk } from '../core/eenheden';
import { sterkte } from '../core/eenheden';
import type { Bundel } from '../core/goederen';
import { hash32 } from '../core/rng';
import { EIND } from '../core/tijdperken';
import type { Rijk } from './rijk';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// DE KROON: smederij, het volgende tijdperk, relikwieën, punten en drie wegen naar de overwinning
// Naar het voorbeeld van de grote strategiespellen: je kiest zelf wanneer je een tijdperk ingaat,
// de smid maakt je leger stap voor stap beter en iedereen ziet elkaars punten.
// ════════════════════════════════════════════════════════════════════════════════════
export type Smeedlijn = 'wapens' | 'pijlen' | 'pantser' | 'tuig';
export interface Trap { naam: string; goud: number; mat: Bundel }
export const SMEDERIJ: Record<Smeedlijn, { naam: string; icoon: string; tekst: string; per: number; trappen: [Trap, Trap, Trap] }> = {
  wapens: { naam: 'Klingen', icoon: 'zwaard', tekst: 'Voetvolk en ruiterij slaan harder', per: .07, trappen: [{ naam: 'Gehard ijzer', goud: 260, mat: { ijzer: 30 } }, { naam: 'Gesmeed staal', goud: 800, mat: { ijzer: 90, gereedschap: 20 } }, { naam: 'Damaststaal', goud: 2200, mat: { ijzer: 200, gereedschap: 60 } }] },
  pijlen: { naam: 'Pijlpunten', icoon: 'boog', tekst: 'Schutters en torens raken harder', per: .07, trappen: [{ naam: 'Gevederde pijlen', goud: 220, mat: { hout: 60, ijzer: 15 } }, { naam: 'Priempunten', goud: 700, mat: { hout: 140, ijzer: 60 } }, { naam: 'Pantserbrekers', goud: 1900, mat: { hout: 260, ijzer: 150 } }] },
  pantser: { naam: 'Pantser', icoon: 'schild', tekst: 'Iedereen vangt minder schade op', per: .06, trappen: [{ naam: 'Schubbenpantser', goud: 300, mat: { ijzer: 35, wol: 20 } }, { naam: 'Borstplaat', goud: 950, mat: { ijzer: 110, laken: 20 } }, { naam: 'Vol harnas', goud: 2600, mat: { ijzer: 240, laken: 50 } }] },
  tuig: { naam: 'Tuig en schepen', icoon: 'e-blijde', tekst: 'Belegeringstuig en schepen treffen zwaarder', per: .08, trappen: [{ naam: 'IJzeren beslag', goud: 280, mat: { hout: 90, ijzer: 20 } }, { naam: 'Tegengewichten', goud: 900, mat: { hout: 220, steen: 120 } }, { naam: 'Gietijzer', goud: 2400, mat: { hout: 300, ijzer: 220 } }] },
};
export const SMEEDLIJNEN = Object.keys(SMEDERIJ) as Smeedlijn[];
/** Wat het volgende tijdperk kost, naast vijf ontdekkingen. */
export const TIJDPERKKOSTEN: { goud: number; mat: Bundel; duur: number; opent: [string, string][] }[] = [
  { goud: 0, mat: {}, duur: 0, opent: [] },
  { goud: 1200, mat: { steen: 160, hout: 160 }, duur: MAAND * 2, opent: [['kathedraal', 'De kathedraal en de universiteit'], ['e-piek', 'Piekeniers en kruisboogschutters'], ['e-blijde', 'Katapult en blijde'], ['smidse', 'Tweede trap in de smederij'], ['schip', 'Het Hanzeverbond']] },
  { goud: 4500, mat: { steen: 420, ijzer: 120 }, duur: MAAND * 3, opent: [['e-haakbus', 'Haakbusschutters'], ['e-bombarde', 'De bombarde'], ['e-karveel', 'Karveel en kraak'], ['smidse', 'Derde trap in de smederij'], ['drukkerij', 'De drukkerij en schone kunsten']] },
  { goud: 9000, mat: { steen: 600, hout: 400, ijzer: 220 }, duur: MAAND * 4, opent: [['e-musket', 'Musketiers'], ['e-veldkanon', 'Het veldkanon'], ['compagnie', 'De handelscompagnie'], ['muur', 'Vestingbouw: wallen die geschut verdragen'], ['water', 'Droogmakerijen']] },
  { goud: 15000, mat: { steen: 700, ijzer: 320, laken: 150 }, duur: MAAND * 4, opent: [['sterrenwacht', 'De sterrenwacht'], ['e-dragonder', 'Dragonders'], ['e-linie', 'Het linieschip'], ['economie', 'De staatsbank'], ['zorg', 'Inenting']] },
  { goud: 24000, mat: { steen: 800, ijzer: 450, gereedschap: 180 }, duur: MAAND * 5, opent: [['stoom', 'De stoommachine'], ['spinnerij', 'De spinnerij'], ['hoogoven', 'De hoogoven'], ['wegen', 'Kanalen en straatwegen'], ['brief', 'Rechten voor de burger']] },
];
export const RELIEKNAMEN = ['Het zwaard van Sint-Joris', 'De staf van Sint-Maarten', 'De kroon van Karel', 'Het gouden evangelie', 'De mantel van Elisabeth'];
export type Zege = 'verovering' | 'wonder' | 'relieken' | 'tijd';
export const ZEGES: Record<Zege, { naam: string; icoon: string; uitleg: string; slot: string }> = {
  verovering: { naam: 'Verovering', icoon: 'kroon', uitleg: 'Elk ander huis is verslagen of je bondgenoot.', slot: 'Van de bergen tot de zee buigt elke banier voor de jouwe.' },
  wonder: { naam: 'Wereldwonder', icoon: 'kathedraal', uitleg: 'Bouw de kathedraal en houd haar drie jaar overeind.', slot: 'Pelgrims uit alle landen komen naar je kathedraal kijken.' },
  relieken: { naam: 'Relikwieën', icoon: 'geloof', uitleg: 'Bezit alle vijf de relikwieën, twee jaar lang.', slot: 'De vijf heiligdommen zijn onder jouw hoede. Niemand twijfelt nog aan je recht.' },
  tijd: { naam: 'Geschiedenis', icoon: 'klok', uitleg: `Sta in ${EIND} bovenaan de ranglijst, als de tijdlijn ophoudt.`, slot: 'Van een houten burcht tot rokende schoorstenen. De geschiedenisboeken beginnen met jouw naam.' },
};
const WONDER = 36, RELIEK = 24;

export class Kroon {
  smid: Record<Smeedlijn, number> = { wapens: 0, pijlen: 0, pantser: 0, tuig: 0 }; bezig: { lijn: Smeedlijn; t: number; duur: number } | null = null; /** Tellen tot het volgende tijdperk, of 0. */ opweg = 0; wonder = 0; reliek = 0; gewonnen: Zege[] = []; /** Net bereikt; de bediening laat dit vieren. */ feest: { soort: 'tijdperk' } | { soort: 'zege'; welke: Zege } | { soort: 'verlies'; huis: number; hoe: 'wonder' | 'relieken' } | { soort: 'einde' } | null = null; /** Provincies met een relikwie. */ relieken: number[] = [];
  constructor(private r: Rijk) {}
  private get w() { return this.r.w; }
  /** Vijf vaste vindplaatsen per kaart, nooit in een hoofdstad. */
  begin() { const r = this.r, hoofd = new Set(r.huizen.map(h => h.hoofd)); this.relieken = r.prov.filter(p => !p.zee && !hoofd.has(p.id)).sort((a, b) => hash32(a.id, r.w.seed, 77) - hash32(b.id, r.w.seed, 77)).slice(0, RELIEKNAMEN.length).map(p => p.id); }

  // ─── Smederij ───
  smidse() { for (const g of this.w.gebouwen.values()) if (g.type === 'smidse' && g.staat === 'klaar') return g; return null; }
  magSmeden(l: Smeedlijn): string | null { const n = this.smid[l], t = SMEDERIJ[l].trappen[n]; if (!t) return 'Beter kan de smid het niet maken'; if (n > this.r.tijdperk) return 'Eerst een nieuw tijdperk'; if (this.bezig) return 'De smid is al bezig'; if (!this.smidse()) return 'Er is nog geen smidse. Wijs ambachtskavels aan'; return this.w.heeft(this.smeedPrijs(l)!.goud, this.smeedPrijs(l)!.mat); }
  smeedPrijs(l: Smeedlijn) { const t = SMEDERIJ[l].trappen[this.smid[l]], f = this.r.af.smeden(); return t && { goud: Math.round(t.goud * f), mat: Object.fromEntries(Object.entries(t.mat).map(([k, v]) => [k, Math.round(v! * f)])) as typeof t.mat }; }
  smeed(l: Smeedlijn): string | null { const f = this.magSmeden(l); if (f) return f; const t = this.smeedPrijs(l)!; this.w.betaal('Smederij', t.goud, t.mat); this.bezig = { lijn: l, t: 0, duur: MAAND * (1 + this.smid[l] * .5) }; this.r.versie++; return null; }
  /** Wat het smeedwerk op het slagveld doet; geldt voor de snelle uitslag en voor zelf vechten. */
  smeedwerk(huis: number): Smeedwerk | undefined { const volk = this.r.af.oefening(huis); if (huis) return { val: {}, dek: 1, volk }; const s = this.smid, m = (l: Smeedlijn) => 1 + s[l] * SMEDERIJ[l].per, k = m('wapens'), t = m('tuig'); return { val: { voet: k, speer: k, ruiter: k, schut: m('pijlen'), tuig: t, schip: t }, dek: m('pantser'), volk }; }

  // ─── Tijdperk ───
  ontdekt() { return this.r.ontdekt(this.r.tijdperk); }
  magOpweg(): string | null { const n = this.r.tijdperk + 1, k = TIJDPERKKOSTEN[n]; if (!k) return 'Dit is het laatste tijdperk'; if (this.opweg) return 'We zijn al op weg'; const nog = 5 - this.ontdekt(); if (nog > 0) return `Nog ${nog} ontdekking${nog > 1 ? 'en' : ''} nodig`; return this.w.heeft(k.goud, k.mat); }
  gaVerder(): string | null { const f = this.magOpweg(); if (f) return f; const k = TIJDPERKKOSTEN[this.r.tijdperk + 1]; this.w.betaal('Nieuw tijdperk', k.goud, k.mat); this.opweg = 1; this.r.versie++; return null; }
  get voortgang() { return this.opweg ? Math.min(1, this.opweg / TIJDPERKKOSTEN[this.r.tijdperk + 1].duur) : 0; }

  // ─── Punten ───
  punten(h: number) { const r = this.r, L = r.landen(h); if (!L.length) return 0; const eigen = h === 0, volk = L.reduce((s, p) => s + r.gewicht(p), 0); let leger = L.reduce((s, p) => s + (eigen && p.id === r.thuis.id ? 0 : p.garnizoen * .3), 0) + (eigen ? sterkte(r.o.garnizoen) : 0); for (const l of r.o.legers) if (l.huis === h) leger += sterkte(l.troep); const kennis = eigen ? this.w.technieken.size * 22 + r.tijdperk * 120 + Object.values(this.smid).reduce((a, b) => a + b, 0) * 20 : 60 + r.b.eeuw(h) * 230 + Math.min(210, r.b.gebouwen(h) * .5); return Math.round(L.length * 100 + volk / 32 + leger * .55 + kennis + (eigen ? this.w.aanzien * 2 : 0) + this.relieken.filter(p => r.prov[p]?.eigenaar === h).length * 60 + r.vr.punten(h)); }
  ranglijst() { return this.r.huizen.filter(h => !h.opstand).map(h => ({ h, n: this.punten(h.id) })).sort((a, b) => b.n - a.n); }

  // ─── Overwinning ───
  eigenRelieken() { return this.relieken.filter(p => this.r.prov[p]?.eigenaar === 0).length; }
  stand(z: Zege): [number, number, string] { const r = this.r; if (z === 'verovering') { const h = r.vorsten(), n = h.filter(q => q.band === 'verbond' || !r.landen(q.id).length).length; return [n, h.length, `${n} van ${h.length} huizen`]; } if (z === 'tijd') { if (r.tl.klaar) return [+this.gewonnen.includes('tijd'), 1, `plek ${r.tl.plek} in ${EIND}`]; const L = this.ranglijst(), n = L.findIndex(q => !q.h.id) + 1; return [L.length - n, L.length - 1, `nu plek ${n} van ${L.length}`]; } if (z === 'wonder') return [this.wonder, WONDER, this.wonder ? `nog ${WONDER - this.wonder} maanden` : 'nog niet gebouwd']; const n = this.eigenRelieken(); return n < this.relieken.length ? [n, this.relieken.length, `${n} van ${this.relieken.length} in bezit`] : [this.reliek, RELIEK, `nog ${RELIEK - this.reliek} maanden`]; }
  /** Wat je ervoor moet doen, zoals het in dit spel geldt. */
  uitleg(z: Zege) { return z === 'wonder' && this.r.w.gebouwen.has(this.r.w.oudWonder) ? 'De oude kathedraal telt niet mee. Bouw er zelf een en houd haar drie jaar overeind.' : ZEGES[z].uitleg; }
  /** Het einde van de tijdlijn. */ sluitTijd(eerste: boolean) { if (eerste) this.win('tijd'); else this.feest = { soort: 'einde' }; }
  private win(z: Zege) { if (this.gewonnen.includes(z)) return; this.gewonnen.push(z); this.w.aanzien += 100; this.w.meld('goed', ZEGES[z].icoon, `Overwinning: ${ZEGES[z].naam}`, ZEGES[z].slot); this.feest = { soort: 'zege', welke: z }; this.r.vier('zege', ZEGES[z].naam.toLowerCase(), undefined, 8); this.r.versie++; }

  stap() {
    const w = this.w, b = this.bezig; if (b && ++b.t >= b.duur) { const l = SMEDERIJ[b.lijn], t = l.trappen[this.smid[b.lijn]]; this.smid[b.lijn]++; this.bezig = null; const g = this.smidse(); w.meld('goed', 'smidse', `Gesmeed: ${t.naam}`, `${l.tekst}.`, g ? { x: g.x, z: g.z } : undefined); this.r.versie++; }
    if (this.opweg && ++this.opweg >= TIJDPERKKOSTEN[this.r.tijdperk + 1].duur) this.r.naarTijdperk(this.r.tijdperk + 1);
  }
  maand() {
    const w = this.w, r = this.r, n = this.eigenRelieken(); if (n) { w.ontvang('Relikwieën', n * 40); w.aanzien += n * .4; }
    const af = [...w.gebouwen.values()].some(g => g.type === 'kathedraal' && g.staat === 'klaar' && g.id !== w.oudWonder); if (!af) this.wonder = 0; else if (!this.gewonnen.includes('wonder')) { if (!this.wonder) { for (const h of r.vorsten()) if (h.band !== 'verbond') h.relatie -= 12; w.meld('let', 'kathedraal', 'Een wonder van steen', 'Houd de kathedraal drie jaar overeind. De andere vorsten zien het met lede ogen aan.'); } if (++this.wonder >= WONDER) this.win('wonder'); }
    if (this.relieken.length && n === this.relieken.length) { if (!this.reliek && !this.gewonnen.includes('relieken')) w.meld('let', 'geloof', 'Alle relikwieën zijn van ons', 'Bewaak ze twee jaar lang, dan is het rijk voorgoed het onze.'); if (++this.reliek >= RELIEK) this.win('relieken'); } else this.reliek = 0;
    if (w.maandNr > 6 && r.huizen.slice(1).every(h => h.band === 'verbond' || !r.landen(h.id).length)) this.win('verovering');
  }
  naarJson() { return { smid: this.smid, bezig: this.bezig, opweg: this.opweg, wonder: this.wonder, reliek: this.reliek, gewonnen: this.gewonnen }; }
  vanJson(j?: ReturnType<Kroon['naarJson']>) { if (j) Object.assign(this, { ...j, smid: { ...this.smid, ...j.smid } }); }
}

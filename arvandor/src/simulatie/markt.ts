import { Bundel, GOEDEREN, GOED_LIJST, Goed, isVerre } from '../core/goederen';
import { info } from '../core/gebouwen';
import { clamp, lerp } from '../core/math';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// DE MARKT: elk goed heeft een koers. Verkoop je veel van één ding, dan zakt de prijs; koop je het op, dan stijgt
// ze. Tussen de verkopen door kruipt de koers terug naar wat het goed in het land waard is: schaarste, oorlog en
// het seizoen bepalen dat (handel.ts, `noteer`). Zo loont het om verschillende dingen te maken en op te letten.
// ════════════════════════════════════════════════════════════════════════════════════
const per = <T>(f: (g: Goed) => T) => Object.fromEntries(GOED_LIJST.map(g => [g, f(g)])) as Record<Goed, T>;
/** Hoe snel de koers per maand terugkruipt. */
const HERSTEL = .5;
/** Onder deze koers stopt de markt vanzelf met verkopen: bewaren is dan beter. */
export const BODEM = .42;
/** Boven deze koers koopt de markt niet vanzelf bij: zelf maken of wachten is dan beter. */
export const PLAFOND = 1.7;
const PARTIJEN = [10, 20, 50, 100, 200];

export class Markt {
  /** 1 is de gewone prijs. */ koers = per(() => 1); /** Waar de koers naartoe wil, en waarom. */ doel = per(() => 1); reden = per(() => ''); /** Koersen van de laatste maanden, voor het lijntje in het paneel. */ loop = per(() => [1]);
  /** Goud dat deze en vorige maand aan elk goed opging. */ uit: Bundel = {}; uitV: Bundel = {};
  constructor(private w: Wereld) {}
  havens() { let n = 0; for (const g of this.w.gebouwen.values()) if (g.type === 'haven' && g.staat === 'klaar') n += g.rendement; return n; }
  /** Zonder marktplein of haven koopt niemand iets van ons. */
  get open() { return (this.w.stat.dekking.markt ?? 0) > 0 || this.havens() > 0; }
  /** Hoeveel de markt kan hebben voor de prijs zakt. */
  diepte(havens = this.havens()) { return (90 + 150 * Math.sqrt(havens) + this.w.haarden * .01) * this.w.mult.handel * this.tijden; }
  /** Goede of slechte tijden, zie conjunctuur.ts. */ tijden = 1;
  /** Wat de kooplui per stuk rekenen: hun marge zit erin, en die is kleiner als er schepen komen. */
  prijs(g: Goed, koop = false, havens = this.havens()) { return GOEDEREN[g].prijs * this.koers[g] * (koop ? (havens ? 1.3 : 1.7) * (isVerre(g) ? 1.6 : 1) : havens ? .72 : .5); }
  /** Opbrengst of kosten van een partij: de prijs schuift tijdens het onderhandelen al mee. */
  waarde(g: Goed, n: number, koop = false) { const h = this.havens(), D = this.diepte(h), p = this.prijs(g, koop, h), f = n / D; return n < .01 ? 0 : p * D * (koop ? Math.exp(f) - 1 : 1 - Math.exp(-f)); }
  /** Hoeveel er in één keer over de toonbank gaat: genoeg om te merken, te weinig om de prijs te breken. */
  partij() { const n = this.diepte() * .24; return PARTIJEN.filter(p => p <= n).pop() ?? 10; }
  private kwijt(g: Goed, goud: number) { this.uit[g] = (this.uit[g] ?? 0) + goud; this.w.betaal('Inkoop', goud); }
  private schuif(g: Goed, n: number, D = this.diepte()) { this.koers[g] = clamp(this.koers[g] * Math.exp(n / D), .2, 3); }

  verkoop(g: Goed, n: number): string | null { const w = this.w; if (!this.open) return 'Bouw eerst een marktplein of een haven'; n = Math.min(n, w.voorraad[g]); if (n < 1) return `Geen ${GOEDEREN[g].naam.toLowerCase()} om te verkopen`; const v = this.waarde(g, n); w.stop(g, -n); w.ontvang('Handel', v); this.schuif(g, -n); return null; }
  koop(g: Goed, n: number): string | null { const w = this.w; if (!this.open) return 'Bouw eerst een marktplein of een haven'; n = Math.min(n, w.stat.opslag - w.voorraad[g]); if (n < 1) return 'De schuren zijn vol'; const v = this.waarde(g, n, true); if (w.goud < v) return `Nog ${Math.ceil(v - w.goud)} goud nodig`; this.kwijt(g, v); w.stop(g, n); this.schuif(g, n); return null; }

  /** Wat er aan bouwstof mist voor iets, en wat de kooplui ervoor vragen. Null als er niets mist of als het niet te koop is. */
  tekort(mat: Bundel): { mis: [Goed, number][]; goud: number } | null { const w = this.w, mis = (Object.entries(mat) as [Goed, number][]).map(([g, n]) => [g, Math.ceil(n - w.voorraad[g])] as [Goed, number]).filter(q => q[1] > 0); if (!mis.length || !this.open) return null; return { mis, goud: Math.ceil(mis.reduce((s, [g, n]) => s + this.waarde(g, n, true), 0)) }; }
  /** Alles kopen wat er mist. De voorraad mag hier even boven de schuren uitkomen: het gaat meteen naar de bouwplaats. */
  koopTekort(mat: Bundel, /** Wat er daarna nog over moet zijn. */ rest = 0): string | null { const w = this.w, t = this.tekort(mat); if (!t) return this.open ? null : 'Bouw eerst een marktplein of een haven'; if (w.goud < t.goud + rest) return `Nog ${Math.ceil(t.goud + rest - w.goud)} goud nodig`; for (const [g, n] of t.mis) { this.kwijt(g, this.waarde(g, n, true)); w.voorraad[g] += n; this.schuif(g, n); } return null; }

  /** Eten halen de kooplui zo lang er iets in de kas zit; voor hout, steen en ijzer blijft altijd een maand aan uitgaven liggen, zodat bouwen niet wacht op een voorraad die niemand gebruikt. */
  bodem(g: Goed) { if (g === 'graan' || g === 'meel' || g === 'brood') return 60; let u = 0; for (const n of Object.values(this.w.vorigeMaand.uit)) u += n; return Math.max(240, Math.min(1500, u)); }
  /** Tien keer per maand: overschot verkopen, tekort aanvullen, en de koersen laten herstellen. */
  stap(f: number) {
    const w = this.w, V = w.voorraad, haven = this.havens(), D = this.diepte(haven), cap = ((w.stat.dekking.markt > 0 ? 14 : 0) + haven * 85) * f * w.mult.handel, vast = cap > 0 ? w.bewaard() : {};
    for (const g of GOED_LIJST) { this.koers[g] = lerp(this.koers[g], this.doel[g], 1 - Math.exp(-HERSTEL * f)); const h = w.handel[g]; if (cap <= 0 || !h.aan) continue; const max = h.max >= 400 ? Math.max(h.max, (vast[g] ?? 0) * 1.1) : h.max; if (V[g] > max) { if (this.koers[g] < BODEM) continue; const n = Math.min(cap, V[g] - max), p = this.prijs(g, false, haven); w.stop(g, -n); w.ontvang('Handel', n * p); this.schuif(g, -n, D); } else if (V[g] < h.min && w.goud > this.bodem(g)) { if (this.koers[g] > PLAFOND) continue; const n = Math.min(cap * .8, h.min - V[g]), p = this.prijs(g, true, haven); w.stop(g, n); this.kwijt(g, n * p); this.schuif(g, n, D); } }
  }
  /** In een dorp zonder smid koopt niemand ijzer in. Vanaf de eerste smidse houden de kooplui er wat van achter de hand. */ smid = true;
  maand() { if (!this.smid && [...this.w.gebouwen.values()].some(g => g.staat === 'klaar' && info(g.type).vraagt?.ijzer)) { this.smid = true; const h = this.w.handel.ijzer; if (!h.min) { h.min = 40; this.w.meld('goed', 'ijzer', 'De smid vraagt ijzer', 'De kooplui zorgen vanaf nu dat er 40 ijzer in huis is. Aanpassen kan bij Economie.'); } } this.uitV = this.uit; this.uit = {}; for (const g of GOED_LIJST) { const l = this.loop[g]; l.push(+this.koers[g].toFixed(2)); if (l.length > 18) l.shift(); } }
  naarJson() { return { koers: { ...this.koers }, doel: { ...this.doel }, reden: { ...this.reden }, loop: this.loop, uit: { ...this.uit }, uitV: { ...this.uitV }, smid: this.smid }; }
  vanJson(j?: ReturnType<Markt['naarJson']>) { if (!j) return; for (const k of ['koers', 'doel', 'reden', 'loop'] as const) Object.assign(this[k], j[k]); this.uit = { ...j.uit }; this.uitV = { ...j.uitV }; this.smid = j.smid ?? true; }
}

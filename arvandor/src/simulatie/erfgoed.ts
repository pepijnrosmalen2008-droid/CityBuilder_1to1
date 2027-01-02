import { Gebouw, GebouwType, info } from '../core/gebouwen';
import { hash01 } from '../core/rng';
import { RINGVAK, STIJLEN, muurStijl, nieuweStijl, stijlVan, wisselt } from '../core/stijl';
import type { Uitslag, Wereld } from './wereld';

// ═══════════════════════════════════════════════════════════════════════════════
// OUDE GEVELS: gaat de stad met de tijd mee, of blijft zij zoals zij was?
// De speler kiest dat voor de hele stad, voor een straat met de kwast, of voor één gebouw. Een beschermd gebouw
// houdt `vast`, zijn eigen stijl. Terugbouwen of vrijgeven gaat pand voor pand, met steigers ervoor.
// Wat ouder is dan de tijd trekt reizigers, zolang zij ergens kunnen slapen; het kost ook meer onderhoud.
// ═══════════════════════════════════════════════════════════════════════════════

/** Met de tijd mee, laten staan wat er staat, of alles in één stijl (0 tot 3). */
export type Gevelkeuze = 'mee' | 'bewaar' | number;
/** Wat er met een gebouw gaat gebeuren: naar welke stijl (null: met de tijd mee), en in welke maand het klaar is. */
export interface Klus { naar: number | null; klaar: number; /** De kroon betaalt bij oplevering. */ goud: number }
/** Zoveel maanden duurt het om een hele stad te herstellen of vrij te geven. */
const DUUR = 18, WALDUUR = 8;
/** Hoeveel mensen er per herberg blijven slapen, en wat zij per punt schoonheid achterlaten. */
const SLAAP = 45, BESTEED = .95, ONDERHOUD = .22;
const GROOT: Partial<Record<GebouwType, number>> = { kasteel: 14, kathedraal: 12, kerk: 6, raadhuis: 6, universiteit: 6, kapel: 2.5, wachttoren: 2, haven: 3, kazerne: 2 };

/** Wat van ons is en met de tijd meegaat. Een fort van een ander laten we met rust. */
const onsWerk = (g: Gebouw) => wisselt(g) && g.staat !== 'bezet';

export class Erfgoed {
  /** Wat de hele stad doet, en wat de stadsmuur doet. */ stad: Gevelkeuze = 'mee'; wal: Gevelkeuze = 'mee';
  /** De stijl van de muur als hij niet met de tijd meegaat. */ private walVast: number | null = null; private walKlus: { van: string; naar: number | null; begin: number } | null = null;
  /** Vorige maand: wat er bekeken kon worden en wat dat opbracht. */ laatst = { punten: 0, reizigers: 0, goud: 0, kosten: 0, vol: false };
  constructor(private w: Wereld) {}

  // ─── Eén gebouw ───
  /** De kosten om een gevel in een andere stijl terug te bouwen. */
  prijs(g: Gebouw) { return g.type === 'huis' ? 6 + g.stand * 5 : GROOT[g.type] ? Math.round(20 + GROOT[g.type]! * 22) : 18; }
  /** De nieuwste stijl die er al is. */
  get hoogste() { return Math.max(nieuweStijl(this.w.stijlDoel), Math.ceil(this.w.stijl)); }
  beschermd(g: Gebouw) { return g.klus ? g.klus.naar !== null : g.vast !== undefined; }
  /** Dit gebouw blijft zoals het er nu bij staat. */
  bewaar(g: Gebouw, hand = true): boolean { if (!onsWerk(g) || (this.beschermd(g) && !g.klus && !!g.hand === hand)) return false; const s = stijlVan(g, this.w.stijl); g.vast = s; g.klus = undefined; g.hand = hand || undefined; this.w.versie++; return true; }
  /** Dit gebouw gaat weer met de tijd mee. */
  laat(g: Gebouw, over = 1): boolean { if (!this.beschermd(g)) return false; g.hand = undefined; const nu = stijlVan(g, this.w.stijl), straks = this.natuurlijk(g); if (nu === straks) { g.vast = undefined; g.klus = undefined; } else g.klus = { naar: null, klaar: this.w.maandNr + over, goud: 0 }; this.w.versie++; return true; }
  /** Zo zou het eruitzien als niemand zich ermee bemoeide. */
  private natuurlijk(g: Gebouw) { return stijlVan({ ...g, vast: undefined, klus: undefined } as Gebouw, this.w.stijl); }
  /** Bouwt de gevel in deze stijl (terug). Kost goud bij het begin. */
  herstel(g: Gebouw, stijl: number): Uitslag {
    const w = this.w; if (!wisselt(g)) return { ok: false, reden: 'Dit gebouw heeft maar één gezicht' }; if (g.staat !== 'klaar') return { ok: false, reden: 'Wacht tot het gebouw klaar is' }; if (stijl > this.hoogste) return { ok: false, reden: 'Zo wordt er nog niet gebouwd' };
    if (stijlVan(g, w.stijl) === stijl) { this.bewaar(g); return { ok: true }; } const p = this.prijs(g), f = w.heeft(p, {}); if (f) return { ok: false, reden: f }; w.betaal('Oude gevels', p); g.hand = true; g.vast = stijlVan(g, w.stijl); g.klus = { naar: stijl, klaar: w.maandNr + (GROOT[g.type] ? 2 : 1), goud: 0 }; w.versie++; return { ok: true };
  }
  /** De stijl waarin vandaag gebouwd wordt, voor dit gebouw of voor een nieuw huis. */ bouwStijl(g?: Gebouw) { return g?.klus?.naar ?? g?.vast ?? (typeof this.stad === 'number' ? this.stad : nieuweStijl(this.w.stijl)); }
  /** Een nieuw of groter gebouw: in welke stijl zetten de metselaars het neer? Wat beschermd is, groeit in zijn eigen stijl. */
  bouwt(g: Gebouw) { if (g.klus) { g.vast = g.klus.naar ?? undefined; g.klus = undefined; } if (g.vast !== undefined) return; const s = this.bouwStijl(); if (this.stad !== 'mee' && wisselt(g)) g.vast = s; else if (s) g.stijl = s; }

  // ─── De hele stad ───
  /** Wat het kost om de hele stad in één stijl te brengen; de rekening komt pand voor pand. */
  kosten(s: number) { let n = 0; for (const g of this.w.gebouwen.values()) if (onsWerk(g) && !g.hand && stijlVan(g, this.w.stijl) !== s) n += this.prijs(g) * .3; return Math.round(n); }
  zetStad(k: Gevelkeuze): Uitslag {
    const w = this.w; if (typeof k === 'number' && (k > this.hoogste || k < 0)) return { ok: false, reden: 'Zo wordt er nog niet gebouwd' }; this.stad = k; let i = 0;
    for (const g of w.gebouwen.values()) {
      if (!onsWerk(g) || g.hand) continue; const nu = stijlVan(g, w.stijl), over = 1 + Math.floor(DUUR * (g.type === 'huis' ? .15 + .85 * hash01(g.id, 61) : hash01(g.id, 61) * .5)); i++;
      if (k === 'bewaar') { g.klus = undefined; g.vast = nu; } else if (k === 'mee') { if (g.vast !== undefined || g.klus) { g.vast ??= nu; this.laat(g, over); } }
      else if (nu === k) { g.klus = undefined; g.vast = k; } else { g.vast = nu; g.klus = { naar: k, klaar: w.maandNr + over, goud: Math.round(this.prijs(g) * .3) }; }
    }
    w.versie++; if (w.tel > 1 && i) w.meld('info', 'steen', k === 'mee' ? 'De stad gaat met de tijd mee' : k === 'bewaar' ? 'De oude stad blijft staan' : `De stad wordt ${STIJLEN[k].toLowerCase()}`, k === 'mee' ? 'De bewoners vernieuwen hun gevels weer zoals zij willen.' : k === 'bewaar' ? 'Geen gevel verandert nog. Wat er nieuw bij komt, is van deze tijd.' : 'Straat voor straat komen er steigers. De kroon betaalt een derde.'); return { ok: true };
  }
  /** Hoeveel gebouwen er nog in de steigers staan of moeten komen. */
  get bezig() { let n = 0; for (const g of this.w.gebouwen.values()) if (g.klus) n++; return n; }
  /** De stijl voor lantaarns en ander straatwerk. */
  get sfeer() { return typeof this.stad === 'number' ? this.stad : this.w.stijl; }

  // ─── De stadsmuur ───
  walPrijs() { let n = 0; for (const m of this.w.muren) if (!m.hout) for (let i = 0; i < m.punten.length - (m.dicht ? 0 : 1); i++) { const a = m.punten[i], b = m.punten[(i + 1) % m.punten.length]; n += Math.hypot(a.x - b.x, a.z - b.z); } return Math.round(n * .45 / 10) * 10; }
  zetWal(k: Gevelkeuze): Uitslag {
    const w = this.w; if (!w.muren.some(m => !m.hout)) return { ok: false, reden: w.muren.length ? 'Een palissade blijft van hout. Bouw er eerst een stenen muur van' : 'Er staat nog geen stadsmuur' }; if (typeof k === 'number' && k > this.hoogste) return { ok: false, reden: 'Zo wordt er nog niet gebouwd' }; const nu = this.ring(), G = Math.round([...nu].reduce((t, q) => t + +q, 0) / nu.length);
    if (k === 'bewaar') { this.wal = k; this.walVast = G; this.walKlus = null; } else if (k === 'mee') { this.wal = k; const straks = Array.from({ length: RINGVAK }, (_, i) => muurStijl(w.stijl, i / RINGVAK)).join(''); this.walVast = null; this.walKlus = straks === nu ? null : { van: nu, naar: null, begin: w.maandNr }; }
    else { if (nu !== String(k).repeat(RINGVAK)) { const p = this.walPrijs(), f = w.heeft(p, {}); if (f) return { ok: false, reden: f }; w.betaal('Oude gevels', p); this.walKlus = { van: nu, naar: k, begin: w.maandNr }; } else this.walKlus = null; this.wal = k; this.walVast = k; } w.versie++; return { ok: true };
  }
  /** De stijl van vak `i` van de ring (0 tot 15); `straks` is een maand verder. */
  vak(i: number, straks = false): number { const w = this.w, W = this.walKlus, eind = this.walVast ?? muurStijl(straks ? Math.min(w.stijlDoel, w.stijl + .04) : w.stijl, i / RINGVAK); return W && (w.maandNr - W.begin + (straks ? 1 : 0)) / WALDUUR <= i / RINGVAK ? +W.van[i] : eind; }
  ring(straks = false) { return Array.from({ length: RINGVAK }, (_, i) => this.vak(i, straks)).join(''); }
  /** Wordt er aan de muur gewerkt? */
  get walBezig() { return !!this.walKlus || (this.walVast === null && this.w.stijl < this.w.stijlDoel); }
  /** Een muur uit een vorige tijd houdt geschut minder goed tegen: een tiende per stijl die hij achterloopt. */
  get walSterkte() { if (!this.w.muren.length || this.walVast === null) return 1; return 1 - .1 * Math.max(0, Math.floor(this.w.stijl + .001) - this.walVast); }

  // ─── Per maand ───
  /** Hoeveel er te zien is: elk gebouw dat ouder is dan zijn tijd telt mee, het grote werk het zwaarst. */
  punten() { const nu = Math.floor(this.w.stijl + .001); let n = 0, tel = 0; if (nu) for (const g of this.w.gebouwen.values()) { if (g.staat !== 'klaar' || !wisselt(g)) continue; const d = nu - stijlVan(g, this.w.stijl); if (d <= 0 || g.vast === undefined) continue; tel++; n += d * (GROOT[g.type] ?? (g.type === 'huis' ? .06 + g.stand * .08 : .6)); } if (nu && this.walVast !== null && this.w.muren.length) n += 10 * Math.max(0, nu - this.walVast); return { punten: n, tel }; }
  bedden() { let n = 0; for (const g of this.w.gebouwen.values()) if (g.type === 'herberg' && g.staat === 'klaar') n++; return 12 + n * SLAAP; }
  maand() {
    const w = this.w, nu = w.maandNr; let anders = false; for (const g of w.gebouwen.values()) { const k = g.klus; if (!k) continue; if (k.klaar <= nu + 1) anders = true; if (k.klaar > nu || g.staat !== 'klaar') continue; if (k.goud && w.goud < k.goud + 60) { k.klaar = nu + 1; continue; } if (k.goud) w.betaal('Oude gevels', k.goud); g.vast = k.naar ?? undefined; g.klus = undefined; }
    if (this.walKlus && nu - this.walKlus.begin >= WALDUUR) this.walKlus = null; if (anders || this.walKlus) w.versie++;
    const P = this.punten().punten, bed = this.bedden(), reis = Math.min(P, bed) * (1 - w.omsingeld), goud = Math.round(reis * BESTEED), kosten = Math.round(P * ONDERHOUD); this.laatst = { punten: Math.round(P), reizigers: Math.round(reis * 6), goud, kosten, vol: P > bed + 4 }; if (goud) w.ontvang('Reizigers', goud); if (kosten) w.betaal('Oude gevels', kosten); if (reis > 5) w.aanzien += Math.min(1.5, reis / 160);
  }
  /** Na een sprong in de tijd is al het werk klaar. */
  rondAf() { for (const g of this.w.gebouwen.values()) if (g.klus) { g.vast = g.klus.naar ?? undefined; g.klus = undefined; } this.walKlus = null; }

  naarJson() { return { stad: this.stad, wal: this.wal, walVast: this.walVast, walKlus: this.walKlus, laatst: this.laatst }; }
  vanJson(j?: ReturnType<Erfgoed['naarJson']>) { if (!j) return; this.stad = j.stad; this.wal = j.wal; this.walVast = j.walVast; this.walKlus = j.walKlus; this.laatst = j.laatst; }
}
/** Naam van het gebouw voor een melding. */ export const pandNaam = (g: Gebouw) => g.type === 'huis' ? 'huis' : info(g.type).naam.toLowerCase();

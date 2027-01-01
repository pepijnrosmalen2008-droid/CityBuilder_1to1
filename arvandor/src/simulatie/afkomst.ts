import { Eenheid, eenheid } from '../core/eenheden';
import { GebouwType, info } from '../core/gebouwen';
import { HUISVOLK, VOLKEN, VOLKLIJST, Volk } from '../core/volk';
import type { Huis, Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// AFKOMST: wat elk rijk beter kan dan de rest
// De regels staan in core/volk.ts; hier wordt uitgerekend wat ze doen, voor ons en voor de anderen. Wie een
// hoofdstad inneemt, krijgt er een volk bij: hun soldaten en hun gebouw, maar niet hun aangeboren kracht.
// ════════════════════════════════════════════════════════════════════════════════════
export class Afkomst {
  /** Volk per huis. */ volk: Volk[] = [...HUISVOLK]; /** Wat wij van anderen geleerd hebben. */ geleerd: Volk[] = [];
  constructor(private r: Rijk) {}
  van(h: number): Volk | null { return this.r.huizen[h]?.opstand ? null : this.volk[h] ?? null; }
  /** Plek van dat volk in VOLKLIJST, voor het beeld; opstandelingen bouwen als Rivierlanders. */ nr(h: number) { const v = this.van(h); return v ? VOLKLIJST.indexOf(v) : 0; }
  /** Wie er bij het begin in een provincie woonde. Een stad houdt haar eigen bouwkunst, ook als er een andere vlag op komt. */ eerst: number[] = [];
  streek(prov: number) { return this.nr(Math.max(0, this.eerst[prov] ?? 0)); }
  is(h: number, v: Volk) { return this.van(h) === v; }
  /** De speler kiest zijn volk, voor het spel begint. */
  kies(v: Volk) { const G = this.r.o.garnizoen, oud = VOLKEN[this.volk[0]].eenheid, e = VOLKEN[v].eenheid; let n = G[oud] ?? 0; delete G[oud]; if (!n && (G.zwaard ?? 0) >= 40) { G.zwaard! -= 30; n = 30; } if (n) G[e] = n; this.volk[0] = v; this.r.herreken(); for (const g of this.r.w.gebouwen.values()) g.ader = undefined; this.r.w.versie++; this.r.versie++; }
  kent(v: Volk) { return this.volk[0] === v || this.geleerd.includes(v); }
  /** Waarom wij dit niet kunnen, of null. */
  mag(v: Volk | undefined): string | null { return !v || this.kent(v) ? null : `Alleen ${VOLKEN[v].mensen} kunnen dit. Neem hun hoofdstad in, dan leren ze het ons`; }
  magGebouw(t: GebouwType) { return this.mag(info(t).volk); }
  /** Aantal eigen gebouwen van een volk dat af is. */
  private heeft(t: GebouwType) { return this.r.w.lijstGebouwen.some(g => g.type === t && g.staat === 'klaar'); }

  // ─── Wat het doet ───
  stad(m: Wereld['mult']) {
    const v = this.volk[0], r = this.r; if (v === 'rivier') { m.bouw += .2; m.belasting += .06; } if (v === 'ridder') { m.les += .2; r.legerMult += .05; } if (v === 'kust') m.handel += .18; if (v === 'orde') { m.kennis += .12; r.muurMult += .15; } if (v === 'berg') m.winning += .2; r.w.gr.rek = v === 'berg' ? 1.3 : 1; r.w.gr.munt = this.munt();
    if (this.heeft('munthuis')) m.belasting += .08; if (this.heeft('toernooiveld')) { m.les += .2; r.legerMult += .03; } if (this.heeft('koopmanshof')) m.handel += .2; if (this.heeft('ordehuis')) { m.kennis += .08; m.tevreden += .015; } if (this.heeft('bergsmederij')) m.ambacht += .08;
  }
  leger(h: number) { return this.is(h, 'ridder') ? .04 : 0; }
  /** Eigen soldaten worden met elk tijdperk beter geoefend: ze blijven bij, ook als er kruit in het spel komt. */
  oefening(h: number) { return 1 + .3 * this.r.b.eeuw(h); }
  muur(h: number) { return h > 0 && this.is(h, 'orde') ? 1.12 : 1; }
  fort(h: number) { return this.is(h, 'orde') ? 1.15 : 1; }
  zicht(h: number) { return (this.is(h, 'woud') ? 1.2 : 1) * (h === 0 && this.heeft('jachtslot') ? 1.12 : 1); }
  hinderlaag(h: number) { return this.is(h, 'woud') ? 1.5 : 1; }
  /** De eigen soldaten van een huis. */ soort(h: number): Eenheid | undefined { const v = this.van(h); return v ? VOLKEN[v].eenheid : undefined; }
  /** Prijs van een soort, met de korting van ons volk. */
  prijs(e: Eenheid) { return eenheid(e).zee && this.is(0, 'kust') ? .85 : 1; }
  smeden() { return this.heeft('bergsmederij') ? .7 : 1; }
  munt() { return this.heeft('munthuis') ? 1.4 : 1; }
  /** Elke maand: wie goed is in geld, houdt er bij de anderen ook iets aan over. */
  maand() { const extra: Partial<Record<Volk, number>> = { kust: 5, rivier: 3, berg: 3 }; for (const h of this.r.vorsten()) h.goud = (h.goud ?? 0) + this.r.landen(h.id).length * (extra[this.volk[h.id]] ?? 0); }
  band(h: Huis): Reden[] { return this.volk[0] === this.volk[h.id] ? [{ tekst: `Net als wij ${VOLKEN[this.volk[0]].mensen}`, n: 8 }] : []; }
  onrust(h: number): Reden[] { return h === 0 && this.heeft('ordehuis') ? [{ tekst: 'Het ordehuis zorgt voor zieken en armen', n: -4 }] : []; }

  // ─── Leren ───
  /** Een hoofdstad valt: de meesters daar werken voortaan voor ons. */
  veroverd(p: Provincie) { const v = this.r.b.groot.has(p.id) ? this.van(this.r.h.h[p.id]?.heer ?? -1) : null; if (!v || this.kent(v)) return; this.geleerd.push(v); const V = VOLKEN[v]; this.r.w.meld('goed', V.icoon, `We leren van de ${V.mensen}`, `${eenheid(V.eenheid).naam} en ${/^[aeiou]/i.test(info(V.gebouw).naam) ? 'het' : 'een'} ${info(V.gebouw).naam.toLowerCase()}: voortaan kunnen wij dat ook.`); this.r.w.versie++; this.r.herreken(); }
  /** Het gebouw dat bij een stadje van dit huis hoort, als letter in het bouwrijtje. */
  stap(h: number) { const v = this.van(h); return v ? VOLKEN[v].stap : ''; }
  naarJson() { return { v: this.volk, g: this.geleerd }; }
  vanJson(j: ReturnType<Afkomst['naarJson']> | undefined) { if (!j) return; if (j.v.every(q => VOLKLIJST.includes(q))) this.volk = j.v; this.geleerd = j.g; }
}

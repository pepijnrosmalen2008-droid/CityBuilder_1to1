import { deel, Eenheid, eenheid, troepLijst, Troepen, troepTel } from '../core/eenheden';
import { GOEDEREN, Goed } from '../core/goederen';
import { Rng } from '../core/rng';
import type { Huis, Rijk } from './rijk';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// HUURLINGEN: soldaten die je niet opleidt maar koopt
// Vrije compagnieën trekken langs herbergen en havens. Ze zijn duur, geoefend en meteen klaar, en het zijn
// niet je eigen mensen: hun verlies laat geen huis leeg achter. Maar wie ze niet betaalt, ziet ze vertrekken,
// en andere vorsten bieden op dezelfde bende.
// ════════════════════════════════════════════════════════════════════════════════════
export interface Bende { naam: string; tekst: string; eeuw: number; troep: Troepen; erv: number; zee?: boolean }
export const BENDES: Bende[] = [
  { naam: 'De Kale Knechten', tekst: 'Ontslagen soldaten uit een vergeten oorlog. Goedkoop en hongerig.', eeuw: 0, troep: { speer: 60, boog: 20 }, erv: 34 },
  { naam: 'De Zwarte Bende', tekst: 'Zwaar voetvolk dat zijn eigen vaandel heilig houdt.', eeuw: 0, troep: { zwaard: 70, boog: 20 }, erv: 58 },
  { naam: 'Jagers van de Hoge Es', tekst: 'Ze schieten een vogel uit de lucht en klagen over het eten.', eeuw: 0, troep: { boog: 90 }, erv: 62 },
  { naam: 'Vrije Lansen', tekst: 'Jongste zonen van oude huizen, zonder land maar met een goed paard.', eeuw: 0, troep: { ridder: 26, verkenner: 30 }, erv: 60 },
  { naam: 'Steppenruiters', tekst: 'Ze rijden kringen om een leger heen tot het zich omdraait.', eeuw: 0, troep: { boogruiter: 55 }, erv: 66 },
  { naam: 'Kapers van de Drakensond', tekst: 'Drie schepen en geen vragen.', eeuw: 0, troep: { kogge: 2, galei: 1 }, erv: 55, zee: true },
  { naam: 'Bergvolk van Grauwtand', tekst: 'Een vierkant van pieken dat nooit een stap achteruit deed.', eeuw: 1, troep: { piek: 100 }, erv: 70 },
  { naam: 'Schutters van de Kaap', tekst: 'Kruisbogen, grote schilden en een contract van zes bladzijden.', eeuw: 1, troep: { kruisboog: 85 }, erv: 68 },
  { naam: 'Meester Albrecht', tekst: 'Een geschutgieter met zijn eigen stukken. Doof aan een oor.', eeuw: 2, troep: { bombarde: 2, haakbus: 45 }, erv: 60 },
  { naam: 'Het Vrijkorps', tekst: 'Musketten, hoeden met een veer en een schuld in elke stad waar ze sliepen.', eeuw: 3, troep: { musket: 90, piek: 20 }, erv: 64 },
  { naam: 'Regiment van de Ravenhof', tekst: 'Een vorst zonder geld verhuurt zijn eigen regiment. Ze lopen in de maat, ook naar de herberg.', eeuw: 4, troep: { musket: 80, dragonder: 24, veldkanon: 2 }, erv: 74 },
];
/** Een bende kost ruim drie keer zo veel als zelf opleiden. */
export const bendePrijs = (b: Bende) => Math.round(troepLijst(b.troep).reduce((s, [e, n]) => { const E = eenheid(e as Eenheid); let m = E.goud; for (const g in E.mat) m += E.mat[g as Goed]! * GOEDEREN[g as Goed].prijs; return s + n * m; }, 0) * (b.zee ? 2 : 2.6) * (1 + b.erv / 200) / 10) * 10;

export class Huurlingen {
  /** Wie er nu in de herberg zit: nummer van de bende, en tot wanneer ze blijven. */ aanbod: { i: number; tot: number }[] = []; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x5e19); }
  /** Waarom er geen bendes langskomen, of null. */
  waarom(): string | null { for (const g of this.r.w.gebouwen.values()) if (g.staat === 'klaar' && (g.type === 'herberg' || g.type === 'haven')) return null; return 'Bouw een herberg of haven. Daar zoeken vrije compagnieën werk'; }
  lijst() { return this.aanbod.map(a => ({ ...a, b: BENDES[a.i], prijs: bendePrijs(BENDES[a.i]) })); }
  neem(i: number): string | null {
    const { r } = this, w = r.w, a = this.aanbod.find(q => q.i === i), b = BENDES[i]; if (!a || !b) return 'Die bende is al vertrokken'; const k = bendePrijs(b), f = w.heeft(k); if (f) return f; const z = b.zee ? r.o.thuiszee(0) : r.thuis.id; if (z < 0) return 'Geen haven aan zee'; if (r.beleg && !b.zee) return 'De vijand staat voor de poort: ze komen er niet in';
    w.betaal('Huurlingen', k); this.aanbod = this.aanbod.filter(q => q !== a); const l = r.o.nieuw(0, z, !!b.zee, { ...b.troep }, b.naam); l.erv = b.erv; l.huur = true; l.mond = 2; r.o.tel(); w.meld('goed', b.zee ? 'schip' : 'zwaard', `${b.naam} vecht voor ons`, 'Ze staan klaar. Betaal op tijd, anders zoeken ze een ander.'); r.versie++; return null;
  }
  /** Andere vorsten bieden mee als ze in oorlog zijn en geld hebben. */
  private bied(h: Huis) { const { r } = this, o = r.o; if (!o.vijanden(h.id).some(v => v !== r.st.vrij) || (h.goud ?? 0) < 900) return; const a = this.aanbod.find(q => !BENDES[q.i].zee && BENDES[q.i].eeuw <= r.b.eeuw(h.id)); if (!a || this.rng.next() > .12) return; const b = BENDES[a.i]; h.goud! -= 700; this.aanbod = this.aanbod.filter(q => q !== a); const l = o.nieuw(h.id, h.hoofd, false, { ...b.troep }, `${b.naam} van ${h.naam}`); l.erv = b.erv; o.noteer('goud', `${h.naam} huurt ${b.naam}`); if (o.isVijand(0, h.id) && !this.waarom()) r.w.meld('let', 'goud', `${h.naam} was ons voor`, `${b.naam} vecht nu voor hen.`); }
  maand() {
    const { r, rng } = this, w = r.w, weg = this.aanbod.filter(a => a.tot < w.tel); if (weg.length) { this.aanbod = this.aanbod.filter(a => a.tot >= w.tel); r.versie++; } const eeuw = Math.max(r.tijdperk, ...r.vorsten().map(h => r.b.eeuw(h.id)));
    if (this.aanbod.length < 3 && w.maandNr > 5 && rng.next() < .24) { const K = BENDES.map((b, i) => i).filter(i => BENDES[i].eeuw <= eeuw && !this.aanbod.some(a => a.i === i) && !r.o.legers.some(l => l.naam.startsWith(BENDES[i].naam)) && (!BENDES[i].zee || r.o.thuiszee(0) >= 0)); if (K.length) { const i = K[Math.floor(rng.next() * K.length)]; this.aanbod.push({ i, tot: w.tel + MAAND * (5 + rng.next() * 6) }); r.versie++; if (!this.waarom() && w.maandNr > 12) w.meld('info', 'goud', `${BENDES[i].naam} zoekt werk`, `${BENDES[i].tekst} Kijk bij Leger onder Huurlingen.`); } }
    for (const h of r.vorsten()) if (r.landen(h.id).length) this.bied(h);
    /* zonder soldij geen trouw: eerst vertrekken ze, en in een oorlog lopen ze over */ if (w.goud < 0) for (const l of [...r.o.legers]) if (!l.huis && l.huur && !l.beleg && !r.o.strijden.some(s => [...s.a.legers, ...s.v.legers].includes(l.id)) && rng.next() < .4) { const v = r.vorsten().find(h => h.band === 'oorlog' && r.landen(h.id).length), n = Math.round(troepTel(l.troep)); r.o.ontbindt(l); if (v && !l.vloot && rng.next() < .5) { const q = r.o.nieuw(v.id, v.hoofd, false, { ...deel(l.troep, false) }, `${l.naam} van ${v.naam}`); q.erv = l.erv; w.meld('gevaar', 'goud', `${l.naam} loopt over`, `De soldij kwam niet. ${n} man vecht nu voor ${v.naam}.`); } else w.meld('let', 'goud', `${l.naam} vertrekt`, 'De soldij kwam niet, dus zijn ze weg.'); r.o.tel(); }
  }
  naarJson() { return { a: this.aanbod }; }
  vanJson(j?: { a: { i: number; tot: number }[] }) { this.aanbod = j?.a ?? []; }
}

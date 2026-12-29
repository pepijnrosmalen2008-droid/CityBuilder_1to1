import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import type { Huis, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// DE KOERS VAN HET RIJK: bij elk nieuw tijdperk een keuze die niet meer teruggaat
// Elke weg geeft iets blijvends, kost iets blijvends en opent een eigen daad. Twee keuzes samen maken een rijk dat
// anders speelt dan het vorige. De andere vorsten kiezen ook, naar hun karakter.
// ════════════════════════════════════════════════════════════════════════════════════
export type Weg = 'gilden' | 'ridders' | 'abdijen' | 'oosten' | 'leger' | 'steden';
export interface WegInfo { naam: string; icoon: string; tijdperk: 1 | 2; tekst: string; plus: string[]; min: string; bij: string; daad: { naam: string; tekst: string; icoon: string; goud: number; /** Maanden voor het weer kan. */ rust: number } }
export const WEGEN: Record<Weg, WegInfo> = {
  gilden: { naam: 'Rijk van de gilden', icoon: 'ambacht', tijdperk: 1, tekst: 'De meesters krijgen een zetel in de raad.', plus: ['Werkplaatsen maken 15% meer', 'Handel +20%'], min: 'Leger −6%: burgers vechten niet graag', bij: 'de gilden', daad: { naam: 'Jaarmarkt', tekst: 'Drie maanden lang kopen en verkopen kooplui uit alle windstreken: handel +50%', icoon: 'drukte', goud: 180, rust: 14 } },
  ridders: { naam: 'Rijk van de ridders', icoon: 'e-ridder', tijdperk: 1, tekst: 'Wie land krijgt, zweert te vechten.', plus: ['Leger +10%', 'Opleiden gaat 25% sneller'], min: 'Belasting −8%: adel betaalt niet', bij: 'de adel', daad: { naam: 'Toernooi', tekst: 'Alle legers krijgen moreel en ervaring, en krijgshaftige vorsten kijken anders naar ons', icoon: 'vlag', goud: 350, rust: 16 } },
  abdijen: { naam: 'Rijk van de abdijen', icoon: 'kerk', tijdperk: 1, tekst: 'Kloosters krijgen grond, scholen en rust.', plus: ['Onderzoek +30%', 'Minder onrust, tevredener volk'], min: 'Handel −12%: woeker is verboden', bij: 'de kerk', daad: { naam: 'Bedevaart', tekst: 'Onrust zakt in alle provincies en pelgrims brengen goud mee, meer bij een relikwie', icoon: 'geloof', goud: 120, rust: 18 } },
  oosten: { naam: 'Handelsrijk over zee', icoon: 'schip', tijdperk: 2, tekst: 'Kaarten van verre kusten gaan voor goud over tafel.', plus: ['Handel +30%', 'Kooplui in den vreemde verdienen 40% meer'], min: 'Andere vorsten worden jaloers: banden −7', bij: 'de reders', daad: { naam: 'Vloot naar het oosten', tekst: 'Leg 1500 goud in. Na een jaar komt de vloot terug, meestal rijk, soms half, heel soms niet', icoon: 'e-karveel', goud: 1500, rust: 13 } },
  leger: { naam: 'Staand leger', icoon: 'leger', tijdperk: 2, tekst: 'Soldaat is voortaan een beroep.', plus: ['Soldij −25%', 'Leger +8%'], min: 'Tevredenheid −2%: soldaten in elke straat', bij: 'de legerleiding', daad: { naam: 'Wapenschouw', tekst: 'Heel het leger marcheert langs de grens. Wie een aanval op ons voorbereidt, bedenkt zich vaak', icoon: 'schild', goud: 400, rust: 16 } },
  steden: { naam: 'Rijk van vrije steden', icoon: 'stad', tijdperk: 2, tekst: 'Steden krijgen eigen rechten, zegels en rechters.', plus: ['Belasting +12%', 'Bouwen gaat 20% sneller'], min: 'Provincies zijn eigenzinniger: onrust +5', bij: 'de steden', daad: { naam: 'Stadsrechten verlenen', tekst: 'Elke provincie betaalt eenmalig voor een zegel, en nieuwe mensen trekken naar de stad', icoon: 'brief', goud: 0, rust: 20 } },
};
export const WEGLIJST = Object.keys(WEGEN) as Weg[];
export const wegenVan = (t: number) => WEGLIJST.filter(k => WEGEN[k].tijdperk === t);
const VOORKEUR: Record<Huis['aard'], [Weg, Weg]> = { eigen: ['gilden', 'steden'], krijgshaftig: ['ridders', 'leger'], handelsgeest: ['gilden', 'oosten'], vroom: ['abdijen', 'steden'], sluw: ['gilden', 'leger'] };

export class Koers {
  /** Per huis de keuze uit elk tijdperk. */ keus: Weg[][] = []; /** Maandnummer waarop een daad weer kan. */ klaar: Partial<Record<Weg, number>> = {}; /** Loopt de jaarmarkt nog, en tot wanneer. */ markt = 0; vloot: { terug: number; inleg: number } | null = null; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x51d7); }
  private get w() { return this.r.w; }
  van(h: number) { return this.keus[h] ?? []; }
  heeft(k: Weg, h = 0) { return this.van(h).includes(k); }
  /** Het tijdperk waarvoor nog gekozen moet worden, of 0. */
  open() { const K = this.van(0); return K.length < Math.min(2, this.r.tijdperk) ? K.length + 1 : 0; }
  kies(k: Weg): string | null { if (WEGEN[k].tijdperk !== this.open()) return 'Nu niet te kiezen'; (this.keus[0] ??= []).push(k); this.w.aanzien += 5; this.w.meld('goed', WEGEN[k].icoon, WEGEN[k].naam, `${WEGEN[k].plus.join('. ')}. Bij Rijk staat een nieuwe daad: ${WEGEN[k].daad.naam.toLowerCase()}.`); this.r.herreken(); this.r.versie++; return null; }

  stad(m: Wereld['mult']) {
    const h = (k: Weg) => this.heeft(k); if (h('gilden')) { m.ambacht += .15; m.handel += .2; this.r.legerMult -= .06; } if (h('ridders')) { m.les += .25; m.belasting -= .08; this.r.legerMult += .1; } if (h('abdijen')) { m.kennis += .3; m.tevreden += .02; m.handel -= .12; }
    if (h('oosten')) m.handel += .3; if (h('leger')) { m.tevreden -= .02; this.r.legerMult += .08; } if (h('steden')) { m.belasting += .12; m.bouw += .2; } if (this.markt > this.w.maandNr) m.handel += .5;
  }
  soldij() { return this.heeft('leger') ? .75 : 1; }
  post() { return this.heeft('oosten') ? 1.4 : 1; }
  /** Slagkracht van een ander huis door zijn keuzes. */
  leger(h: number) { return (this.heeft('ridders', h) ? .05 : 0) + (this.heeft('leger', h) ? .05 : 0) - (this.heeft('gilden', h) ? .03 : 0); }
  onrust(h: number): Reden[] { const R: Reden[] = []; if (this.heeft('abdijen', h)) R.push({ tekst: 'De abdijen zorgen voor de armen', n: -6 }); if (this.heeft('steden', h)) R.push({ tekst: 'Vrije steden laten zich niet alles zeggen', n: 5 }); return R; }
  band(h: Huis): Reden[] { const R: Reden[] = []; if (this.heeft('oosten')) R.push({ tekst: 'Jaloers op onze handel', n: -7 }); const s = this.van(0).filter(k => this.heeft(k, h.id)); if (s.length) R.push({ tekst: `Net als wij luisteren ze naar ${WEGEN[s[0]].bij}`, n: 6 * s.length }); return R; }

  // ─── De daad ───
  magDaad(k: Weg): string | null { if (!this.heeft(k)) return 'Niet onze weg'; const n = (this.klaar[k] ?? 0) - this.w.maandNr; if (n > 0) return `Weer mogelijk over ${n} ${n === 1 ? 'maand' : 'maanden'}`; if (k === 'oosten' && !this.w.mk.havens()) return 'Bouw eerst een haven'; if ((k === 'leger' || k === 'ridders') && !this.r.o.eigen().some(l => !l.vloot)) return 'Er is geen leger in het veld'; if (k === 'steden' && this.r.landen(0).length < 2) return 'We hebben nog geen provincies'; const g = WEGEN[k].daad.goud; return g ? this.w.heeft(g) : null; }
  daad(k: Weg): string | null {
    const f = this.magDaad(k); if (f) return f; const { w, r } = this, D = WEGEN[k].daad; this.klaar[k] = w.maandNr + D.rust; if (D.goud) w.betaal(k === 'oosten' ? 'Verre handel' : 'Feesten', D.goud);
    if (k === 'gilden') { this.markt = w.maandNr + 3; w.meld('goed', D.icoon, 'De jaarmarkt is open', 'Drie maanden lang staan er kooplui uit alle windstreken op de markt. Een goed moment om te verkopen.'); }
    if (k === 'ridders') { for (const l of r.o.eigen()) if (!l.vloot) { l.moreel = Math.min(100, l.moreel + 25); l.erv = Math.min(100, (l.erv ?? 0) + 6); } for (const h of r.vorsten()) h.relatie = clamp(h.relatie + (h.aard === 'krijgshaftig' ? 10 : 2), -100, 100); w.aanzien += 6; w.meld('goed', D.icoon, 'Het toernooi', 'Drie dagen lansen, modder en gejuich. Zelfs onze vijanden stuurden ridders om te kijken.'); }
    if (k === 'abdijen') { const L = r.landen(0), n = r.k.relieken.filter(p => r.prov[p].eigenaar === 0).length, g = Math.round(60 + L.length * 40 + n * 220); for (const p of L) p.onrust = Math.max(0, p.onrust - 16); w.ontvang('Pelgrims', g); w.meld('goed', D.icoon, 'De bedevaart', `Van heinde en verre lopen mensen langs onze kerken. Ze laten ${g} goud achter en gaan rustiger naar huis.`); }
    if (k === 'oosten') { this.vloot = { terug: w.maandNr + 12, inleg: D.goud }; w.meld('info', D.icoon, 'De vloot is vertrokken', 'Volle ruimen, verse kaarten en een kapitein die zegt dat het niet ver is. Over een jaar weten we het.'); }
    if (k === 'leger') { let n = 0; for (const h of r.vorsten()) if (h.plan && h.plan.h === 0 && h.plan.f < 2 && this.rng.next() < .7) { r.raad.vergeet(h); n++; } w.meld('goed', D.icoon, 'Wapenschouw aan de grens', n ? `${n === 1 ? 'Een vorst die plannen met ons had, heeft' : `${n} vorsten die plannen met ons hadden, hebben`} zich bedacht.` : 'Trommels van horizon tot horizon. Voorlopig durft niemand.'); w.aanzien += 4; }
    if (k === 'steden') { let g = 0; for (const p of r.landen(0)) if (p !== r.thuis) { g += Math.round(r.gewicht(p) * .035 * (.5 + p.welvaart)); p.welvaart = Math.min(.95, p.welvaart + .04); } w.ontvang('Stadsrechten', g); w.toeloop = Math.min(1, w.toeloop + .35); w.meld('goed', D.icoon, 'Zegels voor de steden', `De steden betalen samen ${g} goud voor hun rechten. Het nieuws trekt mensen aan.`); }
    r.herreken(); r.versie++; return null;
  }

  maand() {
    const { r, w } = this; if (this.markt === w.maandNr) w.meld('info', 'drukte', 'De jaarmarkt is voorbij', 'De kramen gaan weer op de wagen.');
    if (this.vloot && w.maandNr >= this.vloot.terug) { const { inleg } = this.vloot, k = this.rng.next(); this.vloot = null; if (k < .07) w.meld('let', 'e-karveel', 'De vloot is niet teruggekomen', 'Er spoelde alleen een kist met natte kaarten aan. De inleg is weg.'); else if (k < .27) { const n = Math.round(inleg * .75); w.ontvang('Verre handel', n); w.meld('let', 'e-karveel', 'De halve vloot is terug', `Storm bij de kaap. De lading bracht ${n} goud op.`); } else { const n = Math.round(inleg * (1.7 + this.rng.next() * 1.3)); w.ontvang('Verre handel', n); w.aanzien += 6; w.meld('goed', 'e-karveel', 'De vloot is terug!', `Peper, zijde en een aap. Samen ${n} goud.`); } }
    /* de andere vorsten kiezen zodra hun steden zover zijn */ for (const h of r.vorsten()) { if (!r.landen(h.id).length) continue; const K = this.van(h.id), t = Math.min(2, r.b.eeuw(h.id)); if (K.length >= t || this.rng.next() > .35) continue; const n = K.length as 0 | 1, k = this.rng.next() < .75 ? VOORKEUR[h.aard][n] : wegenVan(n + 1)[Math.floor(this.rng.next() * 3)]; (this.keus[h.id] ??= []).push(k); r.o.noteer(WEGEN[k].icoon, `${h.naam} kiest: ${WEGEN[k].naam.toLowerCase()}`); r.versie++; }
  }
  /** Wie in de late middeleeuwen begint, heeft de eerste keuze al achter de rug. De andere vorsten ook. */
  begin(showcase: boolean) { this.keus = this.r.huizen.map(h => showcase && !h.opstand ? [h.id ? VOORKEUR[h.aard][0] : 'gilden' as Weg] : []); }
  naarJson() { return { keus: this.keus.map(k => k ?? []), klaar: this.klaar, markt: this.markt, vloot: this.vloot }; }
  vanJson(j?: ReturnType<Koers['naarJson']>) { this.keus = j?.keus ?? this.r.huizen.map(() => []); this.klaar = j?.klaar ?? {}; this.markt = j?.markt ?? 0; this.vloot = j?.vloot ?? null; this.rng = new Rng(this.w.seed ^ 0x51d7 ^ this.w.tel); }
}

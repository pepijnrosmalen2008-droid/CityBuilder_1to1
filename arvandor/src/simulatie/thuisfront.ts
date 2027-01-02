import { STANDEN } from '../core/gebouwen';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import type { Gebeurtenis } from './gebeurtenissen';
import type { Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import { MAAND, type Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// THUISFRONT: wat een oorlog thuis doet
// Een oorlog wordt niet alleen aan de grens gevoerd. Elke gevallen soldaat komt uit een huis, een dichte haven legt de
// kade stil en wie zijn land verliest staat met een kar voor onze poort. Zo raakt het volk langzaam oorlogsmoe. Dan
// wordt het stiller in de werkplaatsen, melden zich minder mannen, staan we zwakker aan de onderhandelingstafel en
// vraagt iemand op een dag hardop waar we dit voor doen. Een goede zaak, een zege of een dankdienst houdt dat tegen.
// ════════════════════════════════════════════════════════════════════════════════════

/** Vanaf hier vraagt het volk om vrede. */ export const ROEP = 46;
/** Zo lang hebben we na een belofte, in maanden. */ const WOORD = 12;
export const MOENAAM = (n: number) => n < 12 ? 'Strijdbaar' : n < 28 ? 'Gelaten' : n < ROEP ? 'Mopperend' : n < 68 ? 'Oorlogsmoe' : 'Uitgeput';

export class Thuisfront {
  /** Hoe moe ons volk van de oorlog is, 0 tot 100. */ moe = 0; /** Gesneuvelden op de duizend inwoners; dat slijt langzaam. */ bloed = 0; /** Verloren land, slijt nog langzamer. */ verlies = 0; /** Hoeveel maanden de haven al dicht is. */ dicht = 0;
  /** Tot welke maand onze belofte van vrede loopt, of 0. */ belofte = 0; /** In welke maand we ons woord braken. */ gebroken = -99; private gevraagd = -99; herdacht = -99; /** Mensen die met een kar voor de poort staan. */ wacht: { n: number; van: string; p: number } | null = null; private opgevangen = -99; /** Het kamp buiten de muur: hoeveel mensen, en tot wanneer. */ kamp: { n: number; tot: number } | null = null; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x6a3d); }
  private get w() { return this.r.w; }
  /** Vorsten met wie we in oorlog zijn. */
  vijanden() { const V = this.r.st.vrij; return this.r.o.vijanden(0).filter(h => h !== V && this.r.landen(h).length); }
  naam() { return MOENAAM(this.moe); }

  // ─── Waarom ───
  /** Waar de moeheid naartoe kruipt, in punten van honderd. */
  redenen(): Reden[] {
    const { r, w } = this, V = this.vijanden(), R: Reden[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 1) R.push({ tekst, n: Math.round(n) }); }, m = (r.st.moe[0] ?? 0) * 2, H = V.map(h => r.huizen[h]);
    if (V.length) { zet(m < 3 ? 'Het is oorlog' : `Al ${Math.round(m)} maanden oorlog`, 6 + Math.min(34, m * .85)); if (V.length > 1) zet('Oorlog met meer dan één vorst', 5 * (V.length - 1)); } else if (m > 2) zet('De oorlog is nog niet vergeten', Math.min(14, m * .35));
    zet('Onze gesneuvelden', Math.min(30, this.bloed * 3.4)); zet('Land verloren', Math.min(24, this.verlies * 10)); if (this.dicht) zet('De haven is dicht', Math.min(16, 5 + this.dicht * 1.6)); if (r.beleg) zet('Vijand voor de poort', 10); if (w.opDeMuur) zet('Mensen staan op de muur', Math.min(9, 2 + w.opDeMuurMnd * .7)); if (V.length && w.stat.voedselMnd < 1) zet('Lege schuren', 9); if (w.maandNr - this.gebroken < 36) zet('De kroon brak haar woord over vrede', 16);
    if (V.length) { const beste = Math.max(...H.map(h => h.oorlogsstand)); if (beste > 8) zet('We zijn aan de winnende hand', -Math.min(14, beste * .35)); if (H.every(h => h.plan?.f === 3 && h.plan.h === 0)) zet('Zij begonnen, wij verdedigen ons', -10); const K = r.sd.actief ? r.sd.gunst.kerk : 50; if (K > 62) zet('De kerk bidt voor het leger', -Math.min(6, (K - 56) * .3)); } if (r.viert(r.thuis.id)?.soort === 'zege') zet('Een zege om te vieren', -10); if (w.beleid.feest) zet('Feesten in de stad', -3 * w.beleid.feest); if (w.maandNr - this.herdacht < 10) zet('De gevallenen kregen een dienst', -8); if (this.belofte) zet('Vrede is beloofd', -12);
    return R.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
  }
  doel() { return clamp(this.redenen().reduce((s, q) => s + q.n, 0), 0, 100); }

  // ─── Wat het doet ───
  /** Wat de moeheid nu kost, in gewone woorden. */
  gevolgen(): string[] { const m = this.moe, U: string[] = []; if (m < 4) return U; U.push(`Tevredenheid −${Math.round(m * .2)}`); U.push(`Opleiden ${Math.round(m * .5)}% trager`); if (m > 20) U.push(`${Math.round(m * .16)} punten zwakker aan de onderhandelingstafel`); if (m > 60) U.push('Soldaten in vreemd land verliezen de moed'); return U; }
  stad(m: Wereld['mult']) { m.les *= 1 - .005 * this.moe; }
  /** Zet door wat de stad ervan merkt. */ private zet() { const w = this.w; w.oorlogsmoe = Math.round(this.moe * 10) / 10; w.zeedicht = this.r.o.blokkade ? 1 : 0; }

  // ─── Wat er gebeurt ───
  /** Er zijn er zoveel van ons gevallen. */
  val(n: number) { if (n >= 1) this.bloed = Math.min(14, this.bloed + n / Math.max(.6, this.w.stat.bewoners / 1000)); }
  /** Een provincie ging verloren. Wie kan lopen, loopt naar ons toe. */
  kwijt(p: Provincie) { this.verlies = Math.min(3, this.verlies + 1); this.vlucht(p, .055); }
  /** Komen er deze keer mensen onze kant op? */ klopt() { return this.rng.next() < .45; }
  /** Mensen op de vlucht uit een stad die viel, op weg naar de onze. */
  vlucht(p: Provincie, deel: number) { const { w } = this, n = Math.round(Math.min(p.bevolking * deel, w.stat.bewoners * .05, 1400)); if (n < 30 || w.stat.bewoners < 150 || this.r.beleg) return; if (this.wacht) { this.wacht.n += Math.round(n * .6); return; } this.wacht = { n, van: p.naam, p: p.id }; }
  /** Plaats voor zoveel mensen: eerst lege bedden, dan hooguit twee extra per huis. */
  private opvang(n: number) { const { w, rng } = this, B = w.burgers; let op = 0; for (const extra of [0, 2]) { const L = w.lijstGebouwen.filter(g => g.type === 'huis' && g.staat === 'klaar' && (g.knoop || g.langs) && g.stand < 3); for (let k = 0; k < L.length * 2 && op < n && L.length; k++) { const g = L[Math.floor(rng.next() * L.length)], max = STANDEN[g.stand].bewoners + extra, l = B.leden.get(g.id)?.length ?? 0; if (l >= max) continue; const q = Math.min(n - op, max - l, 4), stam = B.nieuweStam(g.id); for (let i = 0; i < q; i++) { const x = B.nieuw(g.id, i < 2 ? 19 + rng.next() * 30 : rng.next() * 15, stam); if (!x) return op; B.humeur[x] = 52; op++; } } } w.stat.nieuw += op; return op; }
  /** De vraag aan de poort. */
  private poort(q: NonNullable<Thuisfront['wacht']>): Gebeurtenis {
    const { r, w } = this, n = q.n, onze = r.prov[q.p]?.eigenaar !== 0 && r.h.h[q.p]?.heer === 0, kost = Math.round(clamp(n * .55, 40, 1400) / 10) * 10, kerk = (t: string, k: number) => r.sd.feit('kerk', t, k, 36);
    return { id: 'gevlucht', icoon: 'mensen', titel: `Karren uit ${q.van}`, tekst: `${n} mensen uit ${q.van} staan voor de poort. Voorop loopt een vrouw met een koe, achteraan duwt iemand een klok op een kruiwagen. ${onze ? 'Het is ons eigen volk.' : 'Ze vragen niet veel: een dak, en werk.'}`, als: () => true, keuzes: [
      { tekst: 'Doe de poort open', gevolg: `+${n} inwoners, de huizen raken voller`, doe: () => { const op = this.opvang(n); w.aanzien += 3; kerk('De poort ging open voor vluchtelingen', 7); this.opgevangen = w.maandNr; w.cijfers(); w.meld('goed', 'mensen', `${op} mensen vinden een dak`, 'Ze brengen hun ambacht mee, en een paar hoestende kinderen. Het is even passen in huis.'); w.hh.besmet(.003); } },
      { tekst: 'Zet een kamp op buiten de muur', gevolg: `−${kost} goud, de helft gaat later weer naar huis`, kan: k => k.heeft(kost), doe: () => { w.betaal('Opvang', kost); this.kamp = { n, tot: w.maandNr + 9 }; kerk('Er kwam soep en zeildoek', 3); } },
      { tekst: 'Houd de poort dicht', gevolg: onze ? '−8 aanzien, het volk schaamt zich' : '−4 aanzien', doe: () => { w.aanzien = Math.max(0, w.aanzien - (onze ? 8 : 4)); kerk('De poort bleef dicht', onze ? -14 : -9); if (onze) this.moe = Math.min(100, this.moe + 6); } }] };
  }

  // ─── Het volk vraagt om vrede ───
  private roep(): Gebeurtenis {
    const { r, w } = this, V = this.vijanden().map(h => r.huizen[h].naam).join(' en '), steun = Math.round(clamp(w.inkomen * .5, 120, 9000) / 10) * 10, top = this.redenen().filter(q => q.n > 0).slice(0, 2).map(q => q.tekst.toLowerCase()).join(' en ');
    return { id: 'vredesroep', icoon: 'duif', titel: 'Waar doen we dit voor?', tekst: `Een weduwe legt de helm van haar man op de trap van de burcht. De volgende dag liggen er elf. Iedereen praat over ${V || 'de oorlog'}: ${top}.`, als: () => true, keuzes: [
      { tekst: 'Beloof vrede binnen een jaar', gevolg: 'De moeheid zakt meteen. Houd je woord, anders wordt het erger', doe: () => { this.belofte = w.maandNr + WOORD; this.moe = Math.max(0, this.moe - 12); w.meld('info', 'duif', 'Vrede beloofd', 'Het volk telt de maanden. Onderhandelen kan bij Diplomatie.'); } },
      { tekst: 'Geef de gezinnen van de gevallenen een toelage', gevolg: `−${steun} goud, minder moe`, kan: q => q.heeft(steun), doe: () => { w.betaal('Weduwen en wezen', steun); this.moe = Math.max(0, this.moe - 9); this.bloed *= .6; r.sd.feit('boeren', 'De kroon zorgde voor de weduwen', 8, 36); } },
      { tekst: 'We vechten door tot we winnen', gevolg: 'De adel knikt, de boeren niet', doe: () => { this.moe = Math.min(100, this.moe + 4); r.sd.feit('adel', 'De kroon hield stand', 7, 24); r.sd.feit('boeren', 'Niemand luisterde naar de weduwen', -10, 36); } }] };
  }
  /** Waarom er nu geen dankdienst kan zijn, of null. */
  magHerdenken(): string | null { const { w } = this; if (this.moe < 8 && this.bloed < .5) return 'Er is nu niemand om te herdenken'; if (w.maandNr - this.herdacht < 14) return `De vorige dienst is pas ${w.maandNr - this.herdacht} maanden geleden`; if (!w.lijstGebouwen.some(g => (g.type === 'kerk' || g.type === 'kathedraal' || g.type === 'kapel') && g.staat === 'klaar')) return 'Zonder kerk of kapel gaat dat niet'; return w.heeft(this.dienstKost()); }
  dienstKost() { return Math.round(clamp(this.w.haarden * .03 + 40, 40, 1100) / 10) * 10; }
  /** Een dienst voor de gevallenen: de klokken luiden, de rouw slijt sneller en de stad staat er een dag bij stil. */
  herdenk(): string | null { const f = this.magHerdenken(); if (f) return f; const { w, r } = this; w.betaal('Dankdienst', this.dienstKost()); this.herdacht = w.maandNr; this.bloed *= .55; this.moe = Math.max(0, this.moe - 7); for (const [h, t] of w.rouw) w.rouw.set(h, t - MAAND * 3); r.sd.feit('kerk', 'Een dienst voor de gevallenen', 6, 24); r.vier('rouw', 'de gevallenen worden herdacht', r.thuis.id, 1); w.meld('info', 'geloof', 'De klokken luiden voor de gevallenen', 'Een uur lang staat alles stil. Daarna is het iets lichter.'); r.versie++; return null; }

  maand() {
    const { r, w } = this, V = this.vijanden(); this.bloed *= .955; if (this.bloed < .05) this.bloed = 0; this.verlies *= .972; if (this.verlies < .05) this.verlies = 0; this.dicht = r.o.blokkade ? this.dicht + 1 : 0;
    if (this.belofte && !V.length) { this.belofte = 0; this.moe = Math.max(0, this.moe - 10); w.aanzien += 5; r.sd.feit('boeren', 'De kroon hield woord: er is vrede', 12, 48); w.meld('goed', 'duif', 'De kroon hield woord', 'Er is vrede, zoals beloofd. Op de markt wordt gedanst.'); } else if (this.belofte && w.maandNr >= this.belofte) { this.belofte = 0; this.gebroken = w.maandNr; w.aanzien = Math.max(0, w.aanzien - 8); w.meld('gevaar', 'duif', 'De beloofde vrede kwam er niet', 'Een jaar voorbij en nog altijd oorlog. Het volk gelooft de kroon niet meer op haar woord.'); }
    const d = this.doel(), was = this.moe; this.moe = clamp(this.moe + (d - this.moe) * (d > this.moe ? .11 : .1), 0, 100); if (this.moe < .3 && !d) this.moe = 0; if (was < 30 && this.moe >= 30) w.meld('let', 'duif', 'Het volk wordt moe van de oorlog', `${this.redenen().filter(q => q.n > 0).slice(0, 2).map(q => q.tekst).join(', ')}. Kijk bij Bevolking onder Stad wat je kunt doen.`);
    /* wie het thuis niet meer ziet zitten, vecht ver weg ook niet harder */ if (this.moe > 60) for (const l of r.o.legers) if (!l.huis && !l.vloot && !l.slag && r.prov[l.prov]?.eigenaar !== 0) l.moreel = Math.max(30, l.moreel - (this.moe - 60) * .07);
    if (this.kamp && w.maandNr >= this.kamp.tot) { const n = this.kamp.n, op = this.opvang(Math.round(n * .5)); this.kamp = null; w.meld('goed', 'mensen', 'Het kamp wordt opgebroken', `${op} mensen blijven en krijgen een huis in de stad. De rest gaat kijken wat er nog staat.`); }
    if (!r.keuze) { if (this.wacht) { const q = this.wacht; this.wacht = null; if (w.maandNr - this.opgevangen > 3) r.stel(this.poort(q)); else this.opvang(Math.round(q.n * .5)); } else if (this.moe >= ROEP && V.length && !this.belofte && w.maandNr - this.gevraagd > 15) { this.gevraagd = w.maandNr; r.stel(this.roep()); } } this.zet();
  }
  naarJson() { return { moe: +this.moe.toFixed(3), bloed: +this.bloed.toFixed(3), verlies: +this.verlies.toFixed(3), dicht: this.dicht, belofte: this.belofte, gebroken: this.gebroken, gevraagd: this.gevraagd, herdacht: this.herdacht, wacht: this.wacht, opgevangen: this.opgevangen, kamp: this.kamp, rng: this.rng.staat }; }
  vanJson(j?: ReturnType<Thuisfront['naarJson']>) { if (j) { const { rng, ...q } = j; Object.assign(this, q); this.rng.staat = rng; } this.zet(); }
}

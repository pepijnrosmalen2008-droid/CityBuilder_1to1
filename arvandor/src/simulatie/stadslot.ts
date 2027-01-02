import { info, type Gebouw } from '../core/gebouwen';
import { clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { brandbaar } from '../core/stijl';
import type { Gebeurtenis } from './gebeurtenissen';
import type { Rijk } from './rijk';
import type { Reden } from './staatkunde';

// ════════════════════════════════════════════════════════════════════════════════════
// STADSLOT: de hoofdstad leeft naar dezelfde regels als elke andere stad
// Een stad groeit niet eindeloos. Ze kan zoveel mensen dragen als haar akkers, haar haven, haar provincies en haar eeuw
// toelaten. Daarboven wordt het dringen: meer ziekte, meer gemor, en nieuwe mensen zoeken een andere stad. De haven
// slibt dicht, een hete zomer legt een wijk in de as, een crisis zet mensen op straat. Bij elk daarvan hoort een
// antwoord, en dat antwoord blijft nog jaren te merken.
// ════════════════════════════════════════════════════════════════════════════════════

/** Vanaf deze drukte komt er minder volk bij, en vanaf hier niemand meer. */ export const KRAP = .84, VOL = 1.06;
/** Hoe diep het slib mag worden voor de schippers klagen. */ const KLACHT = [.42, .76];
export const DRUKNAAM = (n: number) => n < .6 ? 'Ruim' : n < KRAP ? 'Gezond vol' : n < .96 ? 'Krap' : n < VOL ? 'Overvol' : 'Barst uit haar voegen';

export class Stadslot {
  /** Zoveel mensen kan de stad dragen; volgt traag wat er verandert. */ draag = 0; /** Hoe ver de haven is dichtgeslibd, 0 tot 1. */ slib = 0; /** Een gegraven vaargeul met kade slibt veel langzamer dicht. */ geul = false; private klacht = 0;
  /** Brandkeur: 0 niets, .5 brede straten, 1 alleen steen en pannen. */ keur = 0; /** De laatste wijkbrand: waar, hoeveel huizen, en wanneer de vraag komt hoe het weer wordt opgebouwd. */ brand: { m: number; x: number; z: number; n: number; klaar: boolean } | null = null;
  /** Werkverschaffing: tot welke maand, en wat ze per maand kost. */ werk: { tot: number; kost: number } | null = null; private crisis = -1; private mager = 0; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x3c19); }
  private get w() { return this.r.w; }
  begin() { const s = this.w.seed; this.slib = this.havens() ? .08 + hash01(s, 3, 17) * .18 : 0; this.draag = Math.max(this.doel(), this.w.stat.bewoners * 1.04); this.zet(); }
  private havens() { let n = 0; for (const g of this.w.gebouwen.values()) if (g.type === 'haven' && g.staat === 'klaar') n++; return n; }

  // ─── Hoeveel mensen de stad kan dragen ───
  /** Zoveel monden voeden de eigen boeren, vissers en herders in een gewoon jaar. */
  private monden() { let n = 0; for (const g of this.w.lijstGebouwen) if (g.staat === 'klaar') { const T = info(g.type); if (T.groep !== 'voedsel' || T.vraagt || !T.maakt) continue; const M = T.maakt; n += ((M.graan ?? 0) * .55 + (M.vis ?? 0) + (M.vlees ?? 0)) * clamp(g.rendement, 0, 1.1); } return n * 30 * this.w.mult.voedsel; }
  /** Alles wat bepaalt hoe groot de stad kan worden, in mensen. */
  gronden(): Reden[] {
    const { r, w } = this, R: Reden[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 100) R.push({ tekst, n: Math.round(n / 100) * 100 }); }, s = w.stat, h = this.havens(), T = r.lv.l[r.thuis.id];
    zet('Wat een stad in deze eeuw aankan', 17000 + 9500 * r.tijdperk); zet('Akkers, vee en vis rond de stad', Math.min(30000, this.monden() * .3)); let land = 0; for (const p of r.landen(0)) if (p.id !== r.thuis.id) land += (1800 + r.gewicht(p) * .32) * clamp(1 - p.onrust / 90, 0, 1) * (r.o.belegeraars(p).length ? .2 : 1); zet('Onze provincies sturen graan en handel', Math.min(40000, land));
    if (h) { const vol = (10000 + 2500 * Math.min(3, h - 1)) * r.cj.vraag(); zet('Haven en handel over zee', vol); zet('Slib in de haven', -vol * .7 * this.slib); if (r.o.blokkade) zet('De haven is geblokkeerd', -vol * .7); } zet('Kooplui langs de weg', 4500 * clamp(r.lv.verkeer(r.thuis), 0, 2)); zet('Schoon water en hospitalen', (s.dekking.water ?? 0) * 5000 + (s.dekking.zorg ?? 0) * 4000); if (w.muren.some(m => m.dicht)) zet('Veilig achter de muur', 2500);
    if (this.keur) zet(this.keur < 1 ? 'Brede straten' : 'Stenen huizen, hoger en veiliger', 2500 + 1500 * this.keur); if (r.cj.crisis) zet('Handelscrisis', -6000 * r.cj.crisis.diep); if (T && Math.abs(T.tij) > .08) zet(T.tij > 0 ? 'Een goede plek, juist nu' : 'De plek heeft haar beste tijd gehad', T.tij * 8000); if (w.omsingeld > .1) zet('De vijand sluit de wegen af', -R.reduce((n, q) => n + q.n, 0) * .3 * w.omsingeld); return R.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
  }
  doel() { return Math.max(9000, this.gronden().reduce((n, q) => n + q.n, 0)); }
  /** Hoe vol de stad zit: 1 is precies wat ze kan dragen. */ get drukte() { return this.w.stat.bewoners / Math.max(1, this.draag); }

  // ─── Wat de stad ervan merkt ───
  private zet() {
    const { r, w } = this, C = r.cj.crisis, steun = this.werk ? .3 : 1; w.drukte = Math.round(this.drukte * 1000) / 1000; w.slib = Math.round(this.slib * 1000) / 1000; w.brandkeur = this.keur; w.slap = w.stat.bewoners < 1500 ? 0 : Math.round(clamp(((C ? .1 + C.diep * .2 : 0) + r.cj.stilte(0) * .22) * steun, 0, .36) * 100) / 100;
  }
  /** Waar geen plaats meer voor is op het werk, gaat naar huis. */
  private ontslag() { const { w } = this; if (!w.slap && !w.zeedicht) return 0; const B = w.burgers; let n = 0; for (const g of w.lijstGebouwen) { const P = B.ploeg.get(g.id); if (!P || g.type === 'huis' || g.type === 'kasteel') continue; let te = P.length - w.plekken(g); while (te-- > 0 && P.length) { B.ontsla(P[P.length - 1]); n++; } } return n; }

  // ─── De haven ───
  baggerKost(groot = false) { return Math.round(clamp(this.w.inkomen * (groot ? 2.6 : .9), groot ? 700 : 260, groot ? 42000 : 15000) / 10) * 10; }
  /** Waarom er nu niet gebaggerd kan worden, of null. */
  magBaggeren(groot = false): string | null { const { w } = this; if (!this.havens()) return 'We hebben geen haven'; if (this.slib < .12 && !groot) return 'De geul is diep genoeg'; if (groot && this.geul) return 'De diepe geul ligt er al'; if (w.omsingeld > .2 || this.r.o.blokkade) return 'Niet zolang de vijand voor de haven ligt'; return groot ? w.heeft(this.baggerKost(true), { hout: 160, steen: 120 }) : w.heeft(this.baggerKost()); }
  bagger(groot = false): string | null { const f = this.magBaggeren(groot); if (f) return f; const { w, r } = this; w.betaal(groot ? 'Nieuwe vaargeul' : 'Baggeren', this.baggerKost(groot), groot ? { hout: 160, steen: 120 } : {}); this.slib = groot ? 0 : Math.min(this.slib, .04); this.klacht = 0; if (groot) { this.geul = true; w.aanzien += 4; r.gh.feit('haven', `${r.thuis.naam} graaft een diepe vaargeul en een nieuwe kade`, r.thuis.id, 2); } w.meld('goed', 'haven', groot ? 'De nieuwe vaargeul ligt er' : 'De haven is weer diep', groot ? 'De grootste schepen leggen aan, en het slib blijft voor een generatie weg.' : 'Drie weken modder scheppen, en nu varen de koggen weer tot aan de kade.'); this.zet(); r.versie++; return null; }
  private verzand(stap: number): Gebeurtenis { const a = this.baggerKost(), b = this.baggerKost(true); return { id: 'verzand', icoon: 'haven', titel: stap ? 'De haven is haast een weiland' : 'De haven slibt dicht', tekst: stap ? 'Bij eb staan er koeien waar vroeger koggen lagen. De kooplui hebben al een kaart van een andere haven op tafel.' : 'Een schipper uit het noorden vloekt op de kade. Zijn schip zit vast in de modder, voor de derde keer dit jaar. De loodsen meten elke maand een hand minder water.', als: () => true, keuzes: [{ tekst: 'Laat de geul uitbaggeren', gevolg: `−${a} goud, over een jaar of acht is het weer zover`, kan: () => this.magBaggeren(), doe: () => { this.bagger(); } }, ...(this.geul ? [] : [{ tekst: 'Graaf een nieuwe, diepe vaargeul', gevolg: `−${b} goud, 160 hout en 120 steen, blijft een generatie diep`, kan: () => this.magBaggeren(true), doe: () => { this.bagger(true); } }]), { tekst: 'De rivier doet wat hij wil', gevolg: 'De haven levert elk jaar minder op', doe: () => { this.r.sd.feit('burgers', 'De haven verzandt en niemand doet iets', -7, 36); } }] }; }

  // ─── Brand in een wijk ───
  private kanBranden(g: Gebouw) { return g.staat === 'klaar' && (g.type === 'huis' ? g.stand < 3 : info(g.type).groep === 'ambacht'); }
  brandkans() { const { w } = this, s = w.stat; if (s.bewoners < 1800) return 0; return .0052 * clamp(w.lijstGebouwen.length / 500, .3, 1.4) * clamp(.5 + this.drukte * .7, .5, 1.5) * (w.seizoen === 2 ? 1.9 : w.seizoen === 0 ? .5 : 1) * (1 - .45 * (s.dekking.veiligheid ?? 0)) * (1 - .4 * (s.dekking.water ?? 0)) * (1 - .8 * this.keur) * brandbaar(w.stijl); }
  /** Op een hete dag springt het vuur van dak naar dak. */
  private wijkbrand() {
    const { w, r, rng } = this, L = w.lijstGebouwen.filter(g => this.kanBranden(g)); if (L.length < 60) return; let bron = L[0], bn: Gebouw[] = []; for (let k = 0; k < 6; k++) { const g = L[Math.floor(rng.next() * L.length)], N = w.gebouwenBij(g.x, g.z, 74).filter(q => this.kanBranden(q)); if (N.length > bn.length) { bron = g; bn = N; } } const wind = rng.next() * 6.2832, n = Math.round(clamp(12 + rng.next() * 22 + w.drukte * 8, 10, 40)), P = bn.map(g => ({ g, d: Math.hypot(g.x - bron.x, g.z - bron.z) * (1 - .45 * Math.cos(Math.atan2(g.x - bron.x, g.z - bron.z) - wind)) })).sort((a, b) => a.d - b.d).slice(0, n); if (P.length < 8) return;
    for (const { g, d } of P) { g.staat = 'brand'; g.vuur = clamp(.75 - d / 160, .3, .75); g.conditie = Math.max(.15, g.conditie - .25); } w.versie++; w.gebeurtenissen.push({ soort: 'brand', id: bron.id }); this.brand = { m: w.maandNr + 2, x: bron.x, z: bron.z, n: P.length, klaar: false }; w.meld('gevaar', 'vuur', 'Een hele wijk staat in brand', `Het begon bij een ${bron.type === 'huis' ? 'haard' : info(bron.type).naam.toLowerCase()} en de wind deed de rest. ${P.length} gebouwen branden.`, { x: bron.x, z: bron.z }); r.gh.feit('vuur', `Een wijk van ${r.thuis.naam} brandt af`, r.thuis.id, 2);
  }
  private herbouw(B: NonNullable<Stadslot['brand']>): Gebeurtenis { const { w, r } = this, steen = Math.round(clamp(w.inkomen * 1.7, 300, 26000) / 10) * 10, breed = Math.round(clamp(w.inkomen * .6, 120, 9000) / 10) * 10, K: Gebeurtenis['keuzes'] = []; if (this.keur < 1) K.push({ tekst: 'Voortaan alleen steen en pannen', gevolg: `−${steen} goud, branden worden zeldzaam en de stad kan meer mensen dragen`, kan: q => q.heeft(steen), doe: () => { w.betaal('Brandkeur', steen); this.keur = 1; r.gh.feit('steen', `${r.thuis.naam} verbiedt rieten daken`, r.thuis.id, 1); this.zet(); } }); if (this.keur < .5) K.push({ tekst: 'Maak de straten breder, als brandgang', gevolg: `−${breed} goud, het vuur springt minder ver`, kan: q => q.heeft(breed), doe: () => { w.betaal('Brandgangen', breed); this.keur = .5; this.zet(); } }); K.push({ tekst: 'Laat iedereen weer bouwen zoals het was', gevolg: 'Kost niets, en volgende keer brandt het net zo hard', doe: () => { r.sd.feit('burgers', 'We mochten zelf bouwen', 4, 24); } }); return { id: 'herbouw', icoon: 'vuur', titel: 'As tot aan de enkels', tekst: `De wijk rookt nog na. Ongeveer ${B.n} gebouwen brandden, en de mensen trekken met touwtjes al de grenzen van hun oude erf. De bouwmeester vraagt hoe het deze keer moet.`, als: () => true, keuzes: K }; }

  // ─── Slechte tijden ───
  private crisisThuis(): Gebeurtenis { const { w, r } = this, kost = Math.round(clamp(w.haarden * .035, 30, 1400) / 10) * 10; return { id: 'crisisthuis', icoon: 'markt', titel: 'Werkplaatsen gaan dicht', tekst: `${r.cj.crisis?.tekst ?? 'Kooplui kopen minder'}. Nu hangt er ook in onze stad een lap voor de ramen van de wevers. Op de markt staan elke ochtend meer mannen met hun handen in hun zakken.`, als: () => true, keuzes: [{ tekst: 'Zet ze aan het werk aan wegen en muren', gevolg: `−${kost} goud per maand, twee jaar lang. Er gaat snel gebouwd worden`, doe: () => { this.werk = { tot: w.maandNr + 24, kost }; r.tl.zet({ id: 'werkverschaffing', naam: 'Werkverschaffing', icoon: 'bouw', tot: w.maandNr + 24, m: { bouw: .25 }, goed: true }); this.zet(); } }, { tekst: 'Verlaag de lasten van de gilden', gevolg: 'Twee jaar belasting −12%, burgers tevreden', doe: () => { r.tl.zet({ id: 'gildelast', naam: 'Lagere lasten voor de gilden', icoon: 'markt', tot: w.maandNr + 24, m: { belasting: -.12, ambacht: .1 }, goed: false }); r.sd.feit('burgers', 'De kroon hielp in slechte tijden', 10, 48); } }, { tekst: 'Slechte tijden gaan vanzelf voorbij', gevolg: 'Burgers en boeren mopperen', doe: () => { r.sd.feit('burgers', 'De kroon keek toe bij de crisis', -9, 36); r.sd.feit('boeren', 'De kroon keek toe bij de crisis', -6, 36); } }] }; }
  /** Het weer maakt geen verschil tussen onze akkers en die van een ander. */
  private oogst() { const { r, w } = this, o = r.lv.oogst(r.thuis.id); if (o < .86) { w.oogstJaar = Math.min(w.oogstJaar, Math.max(.5, o)); this.mager = w.maandNr + 1; } }
  private duurBrood(): Gebeurtenis { const { w, r } = this, n = Math.round(clamp(w.haarden * .22, 40, 6000) / 10) * 10, kost = Math.round(n * w.mk.prijs('graan', true) * 1.15 / 10) * 10; return { id: 'duurbrood', icoon: 'voedsel', titel: 'Het brood wordt duur', tekst: 'Het graan staat dun en grijs op het veld. Bakkers bakken kleinere broden voor hetzelfde geld en zeggen dat het altijd zo was.', als: () => true, keuzes: [{ tekst: 'Koop graan in het buitenland', gevolg: `−${kost} goud, +${n} graan`, kan: q => q.heeft(kost), doe: () => { w.betaal('Graan van overzee', kost); w.stop('graan', n); r.sd.feit('boeren', 'De kroon haalde graan', 6, 24); } }, { tekst: 'Stel een vaste prijs in voor brood', gevolg: 'Burgers en boeren verdienen minder, de armen eten', doe: () => { r.tl.zet({ id: 'broodprijs', naam: 'Vaste broodprijs', icoon: 'brood', tot: w.maandNr + 12, m: { tevreden: .03, belasting: -.06 }, goed: true }); r.sd.feit('burgers', 'De broodprijs werd opgelegd', -6, 24); } }, { tekst: 'Onze schuren zijn vol genoeg', gevolg: `Er is voor ${w.stat.voedselMnd.toFixed(1).replace('.', ',')} maanden eten`, doe: () => { w.aanzien += 1; } }] }; }

  maand() {
    const { r, w, rng } = this, h = this.havens(), L = r.lv.l[r.thuis.id]; if (!this.draag) this.begin(); this.draag += (this.doel() - this.draag) * (w.maandNr < 9 ? .4 : .04); if (h) this.slib = Math.min(1, this.slib + (.0021 + .0012 * clamp(r.lv.verkeer(r.thuis), 0, 2)) * (this.geul ? .28 : 1)); else this.slib = 0;
    /* hoe het ons vergaat, in dezelfde maat als bij de andere steden */ if (L) L.bloei = clamp(L.bloei + (clamp((.95 - this.drukte) * 1.4 + L.tij * .5 + (w.stat.tevreden - .7) - r.tf.moe * .006 - (r.cj.crisis ? .25 : 0) - r.lv.l[r.thuis.id].schade, -1, 1) - L.bloei) * .03, -1, 1); if (rng.next() < .0032 && w.stat.bewoners > 1200) r.lv.keerThuis();
    if (w.maand === 6) this.oogst(); if (w.stat.bewoners > 1800 && !this.brand && rng.next() < this.brandkans()) this.wijkbrand(); if (this.brand?.klaar && w.maandNr > this.brand.m + 60) this.brand = null;
    if (this.werk) { if (w.maandNr >= this.werk.tot || w.goud < this.werk.kost) { const op = w.goud < this.werk.kost; this.werk = null; if (op) { r.tl.lopend = r.tl.lopend.filter(q => q.id !== 'werkverschaffing'); w.meld('let', 'bouw', 'De werkverschaffing stopt', 'Er is geen goud meer om de mannen te betalen.'); } } else w.betaal('Werkverschaffing', this.werk.kost); }
    this.zet(); const weg = this.ontslag(); if (weg > w.stat.werkenden * .02 && weg > 20) w.meld('let', 'werk', `${weg} mensen verliezen hun werk`, w.zeedicht ? 'De haven is dicht, dus de sjouwers en vissers zitten thuis.' : 'Er wordt minder verkocht, dus er zijn minder handen nodig.');
    if (r.keuze) return; const C = r.cj.crisis; if (C && C.sinds !== this.crisis && w.stat.bewoners > 1500) { this.crisis = C.sinds; r.stel(this.crisisThuis()); } else if (this.brand && !this.brand.klaar && w.maandNr >= this.brand.m) { this.brand.klaar = true; if (this.keur < 1) r.stel(this.herbouw(this.brand)); } else if (this.mager && w.maandNr >= this.mager) { this.mager = 0; if (w.stat.bewoners > 400) r.stel(this.duurBrood()); } else if (h) { const s = this.klacht; if (s < KLACHT.length && this.slib > KLACHT[s]) { this.klacht = s + 1; r.stel(this.verzand(s)); } }
  }
  /** Waarom er minder mensen bijkomen, in één zin, of null. */
  rem(): string | null { const d = this.drukte; if (d < KRAP) return null; const op = [!this.havens() ? 'een haven' : this.slib > .3 ? 'baggeren' : '', (this.w.stat.dekking.water ?? 0) < .9 ? 'meer putten' : '', 'meer akkers', this.r.tijdperk < 5 ? 'een volgend tijdperk' : '', 'nieuwe provincies'].filter(Boolean).slice(0, 3); return `${d > VOL ? 'De stad kan niet meer mensen dragen.' : 'Er komt nog maar weinig volk bij.'} Wat helpt: ${op.join(', ')}.`; }
  naarJson() { return { draag: Math.round(this.draag), slib: +this.slib.toFixed(4), geul: this.geul, klacht: this.klacht, keur: this.keur, brand: this.brand, werk: this.werk, crisis: this.crisis, mager: this.mager, rng: this.rng.staat }; }
  vanJson(j?: ReturnType<Stadslot['naarJson']>) { if (!j) { this.begin(); return; } const { rng, ...q } = j; Object.assign(this, q); this.rng.staat = rng; this.zet(); }
}


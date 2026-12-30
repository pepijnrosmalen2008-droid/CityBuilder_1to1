import { Lijn, maakLijn } from '../core/continent';
import { GOEDEREN, Goed, VERRE } from '../core/goederen';
import { V2, clamp, dist2, lerp } from '../core/math';
import { Rng } from '../core/rng';
import type { Gebeurtenis } from './gebeurtenissen';
import type { Konvooi } from './handel';
import { aankomstVraag, onderwegVraag, postVraag, KWAAD } from './reisverhalen';
import type { Huis, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import { MAAND, Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// VERRE REIZEN: voorbij de rand van de kaart
// Je rust schepen uit, kiest een kapitein en een lading, en stuurt ze de zee op. Dichtbij varen ze echt: ze gaan van
// de kade naar open zee, en wie daar vijandelijke schepen heeft liggen, kan ze nemen. Daarna hoor je maanden niets,
// behalve als er iets misgaat. Bevalt het ergens, dan bouw je er een post die zelf waren naar huis stuurt. Andere
// huizen doen hetzelfde, op dezelfde kusten. De mensen die er wonen onthouden hoe je je gedroeg.
// ════════════════════════════════════════════════════════════════════════════════════
export type Kust = 'barnsteen' | 'banken' | 'zonnekust' | 'eilanden' | 'suiker' | 'zilver' | 'delta' | 'thee' | 'zuidland';
export interface Bestemming { naam: string; eeuw: number; icoon: string; /** Wat er te halen valt; null is goud. */ g: Goed | null; /** Stuks per plek in het ruim; 1 als het er niet staat. */ per?: number; /** Maanden varen buiten het beeld, enkele reis. */ ver: number; gevaar: number; /** Wie er wonen; leeg als er niemand woont. */ volk: string; vorst: string; tekst: string; /** Hoe goed ze zich kunnen verdedigen, in schepen met kanonnen. */ macht: number; /** Plek op de zeekaart, honderd breed en zestig hoog. */ op: [number, number]; roep: string }
export const KUSTEN: Record<Kust, Bestemming> = {
  barnsteen: { naam: 'Barnsteenkust', eeuw: 0, icoon: 'barnsteen', g: null, ver: 1, gevaar: .15, volk: 'de Suuri', vorst: 'De oudste van de Suuri', macht: 1.2, op: [70, 9], tekst: 'Lage duinen, donkere bossen, en na elke storm ligt er goud van hars op het strand.', roep: 'Een schipper uit het noorden betaalt zijn bier met een klomp barnsteen. Hij wil wel zeggen waar die vandaan komt.' },
  banken: { naam: 'Kabeljauwbanken', eeuw: 0, icoon: 'vis', g: 'vis', per: 3, ver: 1, gevaar: .2, volk: '', vorst: '', macht: 0, op: [52, 17], tekst: 'Mist, kou en zo veel vis dat de riemen erin blijven steken.', roep: 'Vissers uit de baai vertellen over een ondiepte waar je de vis met een emmer schept. Ze waren niet dronken, zeggen ze.' },
  zonnekust: { naam: 'Zonnekust', eeuw: 1, icoon: 'zon', g: 'specerijen', ver: 2, gevaar: .25, volk: 'de kooplieden van Qasr', vorst: 'De havenmeester van Qasr', macht: 2.6, op: [64, 41], tekst: 'Witte muren, blauwe deuren, en een markt waar je voor alles moet afdingen, ook voor de weg terug.', roep: 'Een pelgrim is terug uit het zuiden, bruin en mager, en ruikt nog naar peper.' },
  eilanden: { naam: 'Nageleilanden', eeuw: 2, icoon: 'specerijen', g: 'specerijen', ver: 4, gevaar: .4, volk: 'de eilanders van Tamu', vorst: 'De raad van Tamu', macht: 1.8, op: [31, 47], tekst: 'Vijf groene eilanden met een vuurberg. Je ruikt ze een dag voor je ze ziet.', roep: 'Op een oude kaart staan vijf stippen met één woord erbij: kruidnagel.' },
  suiker: { naam: 'Rieteilanden', eeuw: 2, icoon: 'suiker', g: 'suiker', ver: 3, gevaar: .35, volk: 'de Arawé', vorst: 'De oudsten van de Arawé', macht: 1.4, op: [16, 31], tekst: 'Riet zo hoog als een huis, en sap dat vanzelf zoet wordt als je het laat koken.', roep: 'Een bakker heeft een brood van wit poeder gekocht. Het kostte een koe, en hij heeft er geen spijt van.' },
  zilver: { naam: 'Zilverbergen', eeuw: 3, icoon: 'bergen', g: null, ver: 4, gevaar: .45, volk: 'het rijk van Tiwa', vorst: 'De zonnevorst van Tiwa', macht: 4, op: [9, 48], tekst: 'Achter de kust liggen bergen, en in de bergen een rijk dat zijn borden van zilver maakt omdat hout er schaars is.', roep: 'Een matroos verkoopt een lepel op de markt. De goudsmid weegt hem drie keer en doet dan de deur op slot.' },
  delta: { naam: 'Witte Delta', eeuw: 4, icoon: 'katoen', g: 'katoen', ver: 4, gevaar: .35, volk: 'de wevers van Bhor', vorst: 'De vorst van Bhor', macht: 4, op: [40, 55], tekst: 'Velden vol witte pluis. De stof die ze ervan weven is zo dun dat je er een brief doorheen kunt lezen.', roep: 'Aan het hof draagt iemand een hemd dat niet kriebelt. Binnen een week wil iedereen er een.' },
  thee: { naam: 'Theeheuvels', eeuw: 4, icoon: 'thee', g: 'thee', ver: 6, gevaar: .4, volk: 'het hof van Long Shan', vorst: 'De keizerlijke havenklerk', macht: 6, op: [24, 57], tekst: 'Terrassen in de ochtendmist. Er wonen meer mensen dan in alle landen die wij kennen samen, en ze vinden ons wat klein.', roep: 'Een kapitein heeft een kist bladeren meegebracht. Je giet er heet water op, en dan ben je de hele middag wakker en beleefd.' },
  zuidland: { naam: 'Het Zuidland', eeuw: 5, icoon: 'zuidland', g: 'wol', per: 7, ver: 7, gevaar: .5, volk: 'de Yuwari', vorst: 'De ouderen van de Yuwari', macht: 1.6, op: [7, 58], tekst: 'Alles staat er andersom: de seizoenen, de sterren, en er springt iets rond met een buidel. Gras zover je kijkt.', roep: 'Op elke kaart staat onderaan een witte vlek. Een jonge officier wil hem inkleuren.' },
};
export const KUSTLIJST = Object.keys(KUSTEN) as Kust[];
/** Goud per plek in het ruim, voor kusten waar het om goud gaat. */ const GOUDWAARDE: Partial<Record<Kust, number>> = { barnsteen: 7, zilver: 10 };

export type Vracht = 'ruil' | 'geschenk' | 'kanon';
export const VRACHTEN: Record<Vracht, { naam: string; icoon: string; tekst: string }> = { ruil: { naam: 'Ruilwaar', icoon: 'laken', tekst: 'Laken en gereedschap. Het meeste terug.' }, geschenk: { naam: 'Geschenken', icoon: 'beker', tekst: 'Minder handel, wel een warme ontvangst. Goed voor wie een post wil.' }, kanon: { naam: 'Kanonnen', icoon: 'kanon', tekst: 'Veilig tegen kapers, en je kunt iets afdwingen. Weinig ruimte voor handel.' } };
export type Aard = 'stuurman' | 'koopman' | 'geliefd' | 'vechter' | 'geleerde' | 'taai' | 'gulzig' | 'driftig';
export const AARDEN: Record<Aard, { naam: string; tekst: string; goed: boolean }> = { stuurman: { naam: 'Leest de wind', tekst: 'Sneller, en minder last van storm', goed: true }, koopman: { naam: 'Koopmanshart', tekst: '15% meer handel', goed: true }, geliefd: { naam: 'Geliefd', tekst: 'De bemanning houdt het langer vol', goed: true }, vechter: { naam: 'Oude kaper', tekst: 'Sterk in een gevecht', goed: true }, geleerde: { naam: 'Tekent alles op', tekst: 'Meer kennis van elke reis', goed: true }, taai: { naam: 'Kent geen haast', tekst: 'Minder zieken aan boord', goed: true }, gulzig: { naam: 'Lange vingers', tekst: 'Een tiende van de winst raakt zoek', goed: false }, driftig: { naam: 'Kort lontje', tekst: 'Maakt snel ruzie op een vreemde kust', goed: false } };
export interface Kapitein { id: number; naam: string; /** 1 tot 5. */ kunde: number; aard: Aard; reizen: number }
const KAPITEINS = ['Joost van der Kaai', 'Merel Dieperink', 'Cornelis Zwart', 'Aafke Roos', 'Olivier Brandaris', 'Wende Storm', 'Pier Langbeen', 'Geertje Kiel', 'Sander Noordwater', 'Isabeau Vlamink', 'Tobias Reef', 'Machteld Grote', 'Lucas Eb', 'Janna Kompas', 'Wolf Tamboer', 'Dieuwertje Zand', 'Bram Kabeljauw', 'Lijsbeth Overzee'];
const SCHEPEN = ['De Vergulde Ekster', 'De Zeven Zorgen', 'De Blauwe Haan', 'De Stille Wil', 'De Natte Voet', 'Het Tweede Idee', 'De Lange Adem', 'De Vrouwe Adelheid', 'Het Goed Humeur', 'De Drie Neven', 'De Koperen Pot', 'De Witte Reiger', 'De Halve Belofte', 'De Vrolijke Weduwe', 'De Oude Dame', 'Het Geduld van Arvandor'];

/** Iets waar de vorst over moet beslissen; genoeg om er na het laden weer dezelfde vraag van te maken. */
export interface Vraag { soort: string; n?: number; h?: number }
export type Fase = 'uit' | 'heen' | 'terug' | 'binnen';
export interface Reis { id: number; schip: string; kust: Kust; schepen: number; kapitein: Kapitein; vracht: Vracht; fase: Fase; konvooi: number | null; /** Tel waarop dit deel van de reis klaar is, en waarop er iets gebeurt. */ tot: number; ev: number | null; /** Ruimte per schip. */ ruim: number; /** Hoe de bemanning eraan toe is, 0 tot 1. */ moed: number; g: Goed | null; n: number; goud: number; kennis: number; vraag: Vraag | null; sinds: number; logboek: [number, string][] }
export interface Post { kust: Kust; huis: number; sinds: number; stand: number; fort: number; /** 0 knijpen, 1 eerlijk, 2 gul. */ beleid: number; band: number; voorraad: number; /** Maandnummer van de laatste retourvloot. */ weg: number; laag: number; vraag: Vraag | null; feiten: { tekst: string; n: number; van: number; duur: number }[]; naam: string }
export interface Plan { kust: Kust; schepen: number; kapitein: number; vracht: Vracht }
export const BELEIDEN = [['Knijpen', 'Zo weinig mogelijk betalen: +35% opbrengst, en ze gaan je haten'], ['Eerlijk', 'Een gewone prijs voor gewone waren'], ['Gul', 'Ruim betalen: −20% opbrengst, en ze vechten voor je']] as const;
/** De stroken zee die je nog kunt zien: na zoveel meter is een schip achter de horizon. */
export const HORIZON = 1900;
const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const POSTNAMEN = ['Fort', 'Huis', 'Nieuw'];

export class Verreis {
  /** 0 onbekend, 1 een gerucht, 2 bezocht en op de kaart. */ weet: Partial<Record<Kust, number>> = {}; reizen: Reis[] = []; posten: Post[] = []; vreemd: Post[] = []; kapiteins: Kapitein[] = []; /** Goede reizen tot nu toe, en verloren schepen. */ gevaren = 0; vergaan = 0;
  /** Hoe de mensen aan elke kust over ons denken, ook zonder post. */ band: Partial<Record<Kust, number>> = {}; /** Tel van het laatste bezoek: wat gisteren geplukt is, groeit morgen niet terug. */ laatst: Partial<Record<Kust, number>> = {}; opbrengst = 0; versie = 0;
  private volg = 1; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x6d41); }
  private get w() { return this.r.w; }
  gok() { return this.rng.next(); }

  // ─── Begin ───
  /** Wie later in de tijd begint, vindt al schepen van anderen op zee. */
  begin(start: number, stad: boolean) {
    if (start > 1) for (const k of KUSTLIJST) if (KUSTEN[k].eeuw < start) this.weet[k] = KUSTEN[k].eeuw < start - 1 ? 2 : 1; /* een stad met een haven kent zijn buren over zee */ if (start === 1 && (stad || this.havens())) { this.weet.barnsteen = 2; this.weet.banken = 1; } for (let i = 0; i < start * 5; i++) this.vreemdMaand(true, start); if (stad && start > 2) { const k: Kust = start > 4 ? 'thee' : start > 3 ? 'eilanden' : 'zonnekust'; this.weet[k] = 2; this.sticht(k, 0, 56, true); const p = this.posten[0]; p.stand = 2; p.sinds = this.w.maandNr - 90; } if (this.havens()) this.werf(false);
  }

  // ─── Rekenen ───
  havens() { let n = 0; for (const g of this.w.gebouwen.values()) if (g.type === 'haven' && g.staat === 'klaar') n++; return n; }
  private heeftGebouw(t: string) { for (const g of this.w.gebouwen.values()) if (g.type === t && g.staat === 'klaar') return true; return false; }
  /** Grotere steden bouwen grotere schepen. */ maat() { return clamp(Math.sqrt(this.w.haarden / 1500), .7, 4); }
  ruim() { return Math.round((55 + this.r.tijdperk * 20) * this.maat() * (this.r.koers.heeft('oosten') ? 1.15 : 1) / 5) * 5; }
  kosten(p: Pick<Plan, 'schepen' | 'vracht'>): { goud: number; mat: Partial<Record<Goed, number>> } { const n = p.schepen, m = this.maat(), e = this.r.tijdperk; return { goud: Math.round(n * m * (110 + e * 90 + (p.vracht === 'geschenk' ? 90 + e * 40 : 0)) / 10) * 10, mat: { hout: Math.round(n * 34 * m), ...(p.vracht === 'ruil' ? { laken: Math.round(n * (3 + e * 2) * m), gereedschap: Math.round(n * 4 * m) } : p.vracht === 'kanon' ? { wapens: Math.round(n * 9 * m) } : {}) } }; }
  /** Hoeveel reizen tegelijk. */ plekken() { return Math.min(3, Math.ceil(this.havens() / 2)) + (this.heeftGebouw('compagnie') ? 1 : 0); }
  /** Hoeveel posten we kunnen onderhouden. */ postplekken() { return 2 + (this.heeftGebouw('compagnie') ? 2 : 0) + (this.r.koers.heeft('oosten') || this.r.koers.heeft('compagnie') || this.r.koers.heeft('vloot') ? 1 : 0); }
  /** Maanden buiten beeld, enkele reis; betere schepen zijn sneller, en een onbekende weg duurt langer. */
  verweg(k: Kust, q?: Kapitein) { return Math.max(1, Math.round(KUSTEN[k].ver * (1 - .06 * this.r.tijdperk) * (q?.aard === 'stuurman' ? .8 : 1) + (this.weet[k] === 2 ? 0 : 1))); }
  /** Hele reis, van kade tot kade. */ duur(k: Kust, q?: Kapitein) { return this.verweg(k, q) * 2 + Math.round(HORIZON / 16 * 20 / MAAND) + 1; }
  /** Hoe vol het land nog staat: na een bezoek is het een jaar rustig. */ rust(k: Kust) { const t = this.laatst[k]; return t === undefined ? 1 : clamp(.45 + (this.w.tel - t) / (MAAND * 14) * .55, .45, 1); }
  /** Wat één plek in het ruim waard is. */ stuk(k: Kust) { const g = KUSTEN[k].g; return g ? GOEDEREN[g].prijs * (KUSTEN[k].per ?? 1) : GOUDWAARDE[k] ?? 6; }
  /** Verwachte lading van een reis, in stuks of goud: van slecht tot goed. */
  verwacht(p: Plan): [number, number] { const q = this.kapiteins.find(o => o.id === p.kapitein) ?? this.kapiteins[0], v = this.vangst({ kust: p.kust, schepen: p.schepen, ruim: this.ruim(), vracht: p.vracht, kapitein: q, moed: .8 }); const f = KUSTEN[p.kust].g ? KUSTEN[p.kust].per ?? 1 : this.stuk(p.kust); return [v * .8 * f, v * 1.15 * f]; }
  private vangst(o: Pick<Reis, 'kust' | 'schepen' | 'ruim' | 'vracht' | 'kapitein' | 'moed'>) { const K = KUSTEN[o.kust], b = K.volk ? lerp(.55, 1.15, (this.band[o.kust] ?? 45) / 100) : .95; return o.schepen * o.ruim * b * this.rust(o.kust) * (o.vracht === 'ruil' ? 1 : o.vracht === 'geschenk' ? .7 : .5) * (1 + ((o.kapitein?.kunde ?? 2) - 3) * .06) * (o.kapitein?.aard === 'koopman' ? 1.15 : 1) * lerp(.8, 1.05, o.moed) * (this.r.sd.heeft('alleenhandel') ? 1.2 : 1); }

  /** Hoe ver een reis is: 0 aan onze kade, 1 aan de verre kust. */
  waar(o: Reis) { if (o.fase === 'uit') return .04; if (o.fase === 'binnen') return .06; const t = clamp(1 - (o.tot - this.w.tel) / (this.verweg(o.kust, o.kapitein) * MAAND), 0, 1); return o.fase === 'heen' ? .08 + t * .92 : 1 - t * .92; }
  /** Maanden tot het eind van dit deel van de reis. */ nog(o: Reis) { return Math.max(1, Math.ceil((o.tot - this.w.tel) / MAAND)); }
  /** Maandnummer als jaartal, zoals een kapitein het opschrijft. */ datum(m: number) { return `${MND[((m % 12) + 12) % 12]} ${this.w.begin + Math.floor(m / 12)}`; }

  // ─── Uitvaren ───
  magVaren(p: Plan): string | null {
    if (!this.havens()) return 'Bouw eerst een handelshaven'; if (!this.weet[p.kust]) return 'Niemand weet waar dat ligt'; if (KUSTEN[p.kust].eeuw > this.r.tijdperk) return 'Onze schepen komen nog niet zo ver'; if (this.r.o.blokkade) return 'De haven is geblokkeerd'; if (this.reizen.length >= this.plekken()) return this.plekken() > 1 ? `Al ${this.reizen.length} reizen onderweg` : 'Er is al een reis onderweg. Met drie havens kunnen er twee tegelijk'; if (this.reizen.some(q => q.kust === p.kust)) return 'Daar is al een reis naartoe onderweg'; if (!this.kapiteins.some(q => q.id === p.kapitein)) return 'Kies eerst een kapitein'; const k = this.kosten(p); return this.w.heeft(k.goud, k.mat);
  }
  vaar(p: Plan): string | null {
    const f = this.magVaren(p); if (f) return f; const { w, r } = this, k = this.kosten(p), q = this.kapiteins.find(o => o.id === p.kapitein)!; w.betaal('Verre reizen', k.goud); for (const g in k.mat) w.stop(g as Goed, -k.mat[g as Goed]!); this.kapiteins = this.kapiteins.filter(o => o !== q);
    const schip = SCHEPEN[Math.floor(this.rng.next() * SCHEPEN.length)], o: Reis = { id: this.volg++, schip, kust: p.kust, schepen: p.schepen, kapitein: q, vracht: p.vracht, fase: 'uit', konvooi: null, tot: 0, ev: null, ruim: this.ruim(), moed: .78 + (q.aard === 'geliefd' ? .16 : 0) + q.kunde * .01, g: null, n: 0, goud: 0, kennis: 0, vraag: null, sinds: w.maandNr, logboek: [] }; o.konvooi = r.h.zee({ huis: 0, van: r.thuis.id, terug: false, g: null, n: 0, goud: 0, schepen: p.schepen }); if (o.konvooi === null) { this.opZee(o); } this.reizen.push(o);
    this.schrijf(o, `Uitgevaren met ${p.schepen === 1 ? 'één schip' : `${p.schepen} schepen`}.`); w.meld('goed', 'e-karveel', `${schip} kiest zee`, `${q.naam} vaart naar ${this.weet[p.kust] === 2 ? dekust(p.kust) : 'een kust die nog niemand kent'}. Over ongeveer ${this.duur(p.kust, q)} maanden horen we hoe het was.`); w.gebeurtenissen.push({ soort: 'reis' }); r.versie++; this.versie++; return null;
  }
  schrijf(o: Reis, t: string) { o.logboek.push([this.w.maandNr, t]); if (o.logboek.length > 9) o.logboek.splice(1, 1); this.versie++; }
  /** Voorbij de horizon: vanaf hier rekenen we alleen nog. */
  private opZee(o: Reis) { const mnd = this.verweg(o.kust, o.kapitein); o.fase = 'heen'; o.konvooi = null; o.tot = this.w.tel + mnd * MAAND; this.kans(o, mnd, .5 + KUSTEN[o.kust].gevaar * .6); }
  private kans(o: Reis, mnd: number, p: number) { o.ev = this.rng.next() < p ? this.w.tel + Math.round((.25 + this.rng.next() * .6) * mnd * MAAND) : null; }
  /** Een schip komt aan het eind van zijn zichtbare weg: op open zee, of thuis aan de kade. */
  aan(k: Konvooi) {
    const o = this.reizen.find(q => q.konvooi === k.id); if (o) { if (o.fase === 'uit') this.opZee(o); else this.thuis(o); return; } const { w, r } = this; if (!k.terug) return; if (k.huis === 0) { if (k.goud) { w.ontvang('Posten overzee', k.goud); this.opbrengst += k.goud; } if (k.g && k.n) { w.voorraad[k.g] += k.n; this.opbrengst += k.n * GOEDEREN[k.g].prijs; } w.meld('goed', 'e-karveel', 'Een retourvloot is binnen', `Aan boord: ${r.h.lading(k.goud, k.n, k.g)}.`, r.h.plek(k)); } else { const h = r.huizen[k.huis]; if (h) h.goud = Math.min(2600, (h.goud ?? 0) + r.h.waarde(k) * .35); }
  }
  private thuis(o: Reis) {
    const { w, r } = this, q = o.kapitein; this.reizen = this.reizen.filter(p => p !== o); this.gevaren++; const leeg = !o.goud && !o.n; if (o.goud) w.ontvang('Verre reizen', o.goud); if (o.g && o.n) w.voorraad[o.g] += o.n; if (o.kennis) w.kennis += o.kennis; this.opbrengst += o.goud + (o.g ? o.n * GOEDEREN[o.g].prijs : 0); w.aanzien += leeg ? 1 : 3; r.sd.feit('burgers', leeg ? 'Schepen met een leeg ruim' : 'Volle schepen aan de kade', leeg ? -3 : 7, 30); q.kunde = Math.min(5, q.kunde + 1); q.reizen++; this.kapiteins.unshift(q); if (this.kapiteins.length > 5) this.kapiteins.pop();
    w.meld(leeg ? 'let' : 'goed', 'e-karveel', `${o.schip} is terug`, `${q.naam} brengt ${r.h.lading(o.goud, o.n, o.g)} uit ${dekust(o.kust)}${o.kennis ? `, en ${o.kennis} kennis` : ''}.`); w.gebeurtenissen.push({ soort: 'doel' }); r.versie++; this.versie++;
  }
  /** De reis loopt slecht af. */
  verloren(o: Reis, tekst: string) { this.reizen = this.reizen.filter(q => q !== o); this.vergaan += o.schepen; this.r.sd.feit('burgers', 'Een vloot verloren', -9, 40); this.w.meld('gevaar', 'e-karveel', `Niemand hoorde meer van ${o.schip}`, tekst); this.r.versie++; this.versie++; }
  schipKwijt(o: Reis, tekst: string) { o.schepen--; this.vergaan++; o.n = Math.round(o.n * o.schepen / (o.schepen + 1)); o.goud = Math.round(o.goud * o.schepen / (o.schepen + 1)); if (o.schepen < 1) { o.schepen = 1; this.verloren(o, tekst); } else this.schrijf(o, tekst); }

  // ─── Aan de overkant ───
  /** De eerste keer, bij kwaad volk of met kanonnen aan boord moet de vorst kiezen; anders wordt er gewoon gehandeld. */
  private aangekomen(o: Reis) { const eerst = this.weet[o.kust] !== 2, B = this.band[o.kust] ?? 45, K = KUSTEN[o.kust]; this.band[o.kust] ??= 45; if (eerst) { this.weet[o.kust] = 2; const e = K.eeuw, n = Math.round((30 + e * e * 22 + e * 30) * (o.kapitein.aard === 'geleerde' ? 1.6 : 1)); o.kennis += n; this.w.aanzien += 5 + e * 2; this.schrijf(o, `Land in zicht: ${K.naam.toLowerCase().startsWith('het') ? K.naam : `de ${K.naam}`}.`); } if (o.vracht === 'geschenk') this.band[o.kust] = Math.min(100, B + 14); if (o.kapitein.aard === 'driftig' && K.volk) this.band[o.kust] = Math.max(0, this.band[o.kust]! - 6); if (eerst || B < KWAAD || o.vracht === 'kanon' || this.magPost(o.kust) === null) o.vraag = { soort: 'aankomst', n: eerst ? 1 : 0 }; else this.handel(o); }
  /** Gewone handel: het ruim vol en terug. */
  handel(o: Reis, f = 1, band = 5) { const K = KUSTEN[o.kust], n = this.vangst(o) * f * (.88 + this.rng.next() * .24) * (o.kapitein.aard === 'gulzig' ? .9 : 1); this.laatst[o.kust] = this.w.tel; if (K.g) { o.g = K.g; o.n = Math.round(n * (K.per ?? 1)); } else o.goud += Math.round(n * this.stuk(o.kust) / 10) * 10; if (K.volk) this.band[o.kust] = clamp((this.band[o.kust] ?? 45) + band, 0, 100); if (o.kapitein.aard === 'geleerde') o.kennis += 10 + this.r.tijdperk * 12; this.schrijf(o, `Geladen: ${this.r.h.lading(o.goud, o.n, o.g)}.`); this.keerOm(o); }
  keerOm(o: Reis) { const mnd = this.verweg(o.kust, o.kapitein); o.fase = 'terug'; o.vraag = null; o.tot = this.w.tel + mnd * MAAND; this.kans(o, mnd, .22 + KUSTEN[o.kust].gevaar * .45); this.versie++; }
  /** Alles antwoordt hierop: de vraag is klaar, de reis gaat verder. */
  verder(o: Reis, tekst: string, mnd = 0) { o.vraag = null; o.tot = Math.max(o.tot, this.w.tel + 10) + mnd * MAAND; this.schrijf(o, tekst); }
  /** Vechtkracht van een reis: schepen, lading en kapitein. */
  kracht(o: Reis) { return o.schepen * (o.vracht === 'kanon' ? 1.5 : .55) * (1 + o.kapitein.kunde * .08) * (o.kapitein.aard === 'vechter' ? 1.35 : 1) * lerp(.7, 1.05, o.moed); }

  // ─── Posten ───
  op(k: Kust, huis = 0) { return (huis ? this.vreemd : this.posten).find(p => p.kust === k && p.huis === huis) ?? null; }
  buren(k: Kust) { return this.vreemd.filter(p => p.kust === k); }
  postKosten(k: Kust, stand = 1) { const m = this.maat(), e = Math.max(KUSTEN[k].eeuw, this.r.tijdperk - 1); return { goud: Math.round((260 + e * 240) * m * (stand === 1 ? 1 : .3 + stand * .62) / 10) * 10, mat: stand > 1 ? { hout: Math.round(60 * m), steen: Math.round(40 * m) } as Partial<Record<Goed, number>> : {} }; }
  magPost(k: Kust): string | null { if (this.op(k)) return 'Hier staat al een post van ons'; if (this.posten.length >= this.postplekken()) return `Niet meer dan ${this.postplekken()} posten. Een handelscompagnie kan er meer aan`; if (KUSTEN[k].volk && (this.band[k] ?? 45) < 40) return 'Eerst moeten ze ons beter kennen'; return this.w.heeft(this.postKosten(k).goud); }
  sticht(k: Kust, huis: number, band: number, stil = false) { const h = this.r.huizen[huis], p: Post = { kust: k, huis, sinds: this.w.maandNr, stand: 1, fort: 0, beleid: 1, band, voorraad: 0, weg: this.w.maandNr, laag: 0, vraag: null, feiten: [], naam: `${POSTNAMEN[(this.volg + huis) % 3]} ${huis ? h.naam : this.w.vorst}` }; (huis ? this.vreemd : this.posten).push(p); if (!stil && !huis) { this.w.betaal('Verre reizen', this.postKosten(k).goud); this.w.aanzien += 6; this.r.sd.feit('burgers', 'Een nieuwe post overzee', 6, 40); this.w.meld('goed', 'post', `${p.naam} is gesticht`, `Onze eerste muren op ${dekust(k)}. Elk jaar komt er een vloot met waren terug.`); } this.versie++; return p; }
  /** Wat een post per maand klaarlegt, in stuks of goud. */
  levert(p: Post) { const e = this.r.tijdperk, goud = (28 + e * 18) * p.stand ** .85 * lerp(.35, 1.15, p.band / 100) * [1.35, 1, .8][p.beleid] / (1 + this.buren(p.kust).length * .22) * (p.huis ? 1 : this.maat()) * (!p.huis && this.r.sd.heeft('alleenhandel') ? 1.2 : 1) * (this.r.koers.heeft('compagnie', p.huis) ? 1.2 : 1); return goud / this.stuk(p.kust) * (KUSTEN[p.kust].per ?? 1); }
  kostPm(p: Post) { return Math.round((5 + this.r.tijdperk * 3) * this.maat() * (p.stand + p.fort * .8)); }
  /** Waarom de mensen daar zo over ons denken. */
  bandRedenen(p: Post): Reden[] { const R: Reden[] = [], z = (tekst: string, n: number) => { if (Math.abs(n) >= 1) R.push({ tekst, n: Math.round(n) }); }; if (!KUSTEN[p.kust].volk) { z('Alleen meeuwen, en die klagen altijd', 20); return R; } z(['We betalen te weinig', 'Eerlijke prijzen', 'We betalen ruim'][p.beleid], [-24, 8, 22][p.beleid]); z('Een fort met de lopen landinwaarts', -7 * p.fort); z('We zijn er al jaren', Math.min(12, (this.w.maandNr - p.sinds) / 12 * 1.5)); z('Een drukke post neemt veel plaats in', -4 * (p.stand - 1)); for (const b of this.buren(p.kust)) z(`${this.r.huizen[b.huis].naam} stookt`, -5); for (const f of p.feiten) z(f.tekst, f.n * clamp(1 - (this.w.maandNr - f.van) / f.duur, 0, 1)); return R; }
  bandDoel(p: Post) { return clamp(45 + this.bandRedenen(p).reduce((s, q) => s + q.n, 0), 0, 100); }
  feit(p: Post, tekst: string, n: number, duur = 40) { p.feiten = p.feiten.filter(f => f.tekst !== tekst); p.feiten.push({ tekst, n, van: this.w.maandNr, duur }); p.band = clamp(p.band + n * .5, 0, 100); this.versie++; }
  beleid(k: Kust, n: number) { const p = this.op(k); if (p) { p.beleid = clamp(n, 0, 2); this.versie++; } }
  breidUit(k: Kust, wat: 'stand' | 'fort'): string | null { const p = this.op(k); if (!p) return 'Hier staat geen post'; if (p[wat] >= (wat === 'stand' ? 3 : 2)) return 'Groter kan niet'; const q = this.postKosten(k, p[wat] + (wat === 'stand' ? 1 : 2)), f = this.w.heeft(q.goud, q.mat); if (f) return f; this.w.betaal('Verre reizen', q.goud); for (const g in q.mat) this.w.stop(g as Goed, -q.mat[g as Goed]!); p[wat]++; this.w.meld('goed', 'post', wat === 'stand' ? `${p.naam} groeit` : `Kanonnen op ${p.naam}`, wat === 'stand' ? 'Nieuwe pakhuizen, een langere steiger en een kok die kan koken.' : 'Niemand neemt de post nu nog zomaar in. Het volk aan land kijkt wel anders.'); this.r.versie++; this.versie++; return null; }
  verlaat(k: Kust, stil = false) { const p = this.op(k); if (!p) return; this.posten = this.posten.filter(q => q !== p); this.band[k] = clamp(p.band, 0, 100); if (!stil) this.w.meld('let', 'post', `${p.naam} is verlaten`, 'De vlag ging mee naar huis. De kat bleef.'); this.r.versie++; this.versie++; }
  /** Verdediging van een post, vergeleken met een vloot van drie schepen. */ sterk(p: Post) { return .6 + p.fort * 1.5 + p.stand * .35 + (p.band - 45) / 100; }

  // ─── De anderen ───
  private vloot(h: Huis) { return this.r.landen(h.id).filter(p => p.buren.some(b => this.r.prov[b].zee)); }
  /** Andere huizen stichten posten, in hun eigen tempo. */
  private vreemdMaand(stil = false, eeuw?: number) {
    const { r, w } = this; for (const h of r.vorsten()) { if (h.opstand || !r.landen(h.id).length) continue; const e = eeuw ?? r.b.eeuw(h.id), mijn = this.vreemd.filter(p => p.huis === h.id), wil = e < 2 ? 0 : 1 + (h.aard === 'handelsgeest' ? 1 : 0) + (e > 3 ? 1 : 0); if (mijn.length < wil && this.vloot(h).length && this.rng.next() < (stil ? .16 : .018)) { const L = KUSTLIJST.filter(k => KUSTEN[k].eeuw <= e && KUSTEN[k].volk && !mijn.some(p => p.kust === k) && this.buren(k).length < 2); if (L.length) { const k = L[Math.floor(this.rng.next() * L.length)], p = this.sticht(k, h.id, 50, true); p.fort = h.aard === 'krijgshaftig' ? 1 : 0; if (!stil && (this.weet[k] ?? 0) > 1) w.meld('let', 'post', `${h.naam} bouwt een post`, `Op ${dekust(k)}${this.op(k) ? ', naast die van ons. Ze bieden hogere prijzen' : ''}.`); if (!stil && !this.weet[k]) { this.weet[k] = 1; w.meld('info', 'e-karveel', `Schepen van ${h.naam} vonden ${dekust(k)}`, KUSTEN[k].tekst); } } }
      for (const p of mijn) { p.voorraad += this.levert(p); if (p.stand < 3 && this.rng.next() < .008) p.stand++; if (p.fort < 2 && this.rng.next() < .005) p.fort++; if (!stil && w.maandNr - p.weg > 13) { const van = this.vloot(h); if (van.length) { const u = van.find(q => q.id === h.hoofd) ?? van[0], K = KUSTEN[p.kust]; r.h.zee({ huis: h.id, van: u.id, terug: true, g: K.g, n: K.g ? Math.round(p.voorraad) : 0, goud: K.g ? 0 : Math.round(p.voorraad * this.stuk(p.kust)), schepen: Math.min(3, p.stand) }); } p.voorraad = 0; p.weg = w.maandNr; } } }
    this.vreemd = this.vreemd.filter(p => r.landen(p.huis).length && !r.huizen[p.huis].opstand);
  }

  // ─── Tijd ───
  /** Elke seconde: schepen die iets meemaken of ergens aankomen. */
  stap(dt: number) {
    const t = this.w.tel; for (const o of [...this.reizen]) { if (o.vraag) { o.tot += dt; if (o.ev !== null) o.ev += dt; continue; } if (o.konvooi !== null) { if (!this.r.h.konvooien.some(k => k.id === o.konvooi)) { this.verloren(o, `${o.kapitein.naam} en de lading vielen in vreemde handen.`); } continue; } if (o.ev !== null && t >= o.ev) { o.ev = null; const v = onderwegVraag(this, this.r, o); if (v) { o.vraag = v; continue; } } if (t < o.tot) continue; if (o.fase === 'heen') this.aangekomen(o); else if (o.fase === 'terug') { o.fase = 'binnen'; o.konvooi = this.r.h.zee({ huis: 0, van: this.r.thuis.id, terug: true, g: o.g, n: o.n, goud: o.goud, schepen: o.schepen }); if (o.konvooi === null) this.thuis(o); else this.w.meld('goed', 'e-karveel', `${o.schip} komt eraan`, 'De torenwachter zag zeilen aan de horizon.', this.r.h.plek(this.r.h.konvooien.find(k => k.id === o.konvooi)!)); } }
    this.weelde(dt / MAAND);
  }
  /** De rijke huizen kopen verre waren voor aan tafel. Daar verdient de kroon aan, en het maakt de stad vrolijker. */
  vraagPm() { return 8 * this.maat() ** 1.6 * (1 + this.r.tijdperk * .3) * (this.w.hh.koopkracht || 1); }
  private weelde(f: number) { const w = this.w, V = w.voorraad, L = VERRE.filter(g => g !== 'katoen'), n = this.vraagPm() * f; let gevuld = 0; for (const g of L) { const d = Math.min(V[g], n); if (d > 0) { w.stop(g, -d); w.ontvang('Verre waren', d * GOEDEREN[g].prijs * .8 * clamp(w.mk.koers[g], .7, 1.4)); } gevuld += n > 0 ? d / n : 0; } w.stat.weelde = lerp(w.stat.weelde ?? 0, Math.min(1, gevuld / 1.6), 1 - Math.exp(-f * .7)); }
  stad(m: Wereld['mult']) { m.tevreden += (this.w.stat.weelde ?? 0) * .03; }
  /** Kapiteins die in de haven op werk wachten: altijd een paar, en elk jaar een nieuw gezicht. */
  private werf(wissel: boolean) { const vrij = KAPITEINS.filter(n => !this.kapiteins.some(q => q.naam === n) && !this.reizen.some(o => o.kapitein.naam === n)); if (wissel) { const i = this.kapiteins.findIndex(q => !q.reizen); if (i >= 0) this.kapiteins.splice(i, 1); } while (this.kapiteins.length < 3 && vrij.length) { const A = Object.keys(AARDEN) as Aard[]; this.kapiteins.push({ id: this.volg++, naam: vrij.splice(Math.floor(this.rng.next() * vrij.length), 1)[0], kunde: 1 + Math.floor(this.rng.next() * (this.r.tijdperk > 1 ? 4 : 3)), aard: A[Math.floor(this.rng.next() * A.length)], reizen: 0 }); } this.versie++; }
  maand() {
    const { w, r } = this, nu = w.maandNr; this.vreemdMaand(); for (const o of this.reizen) if (o.fase !== 'uit' && o.fase !== 'binnen') o.moed = Math.max(.1, o.moed - (o.kapitein.aard === 'geliefd' ? .012 : .024));
    if (this.havens()) { if (this.kapiteins.length < 3 || nu % 12 === 0) this.werf(nu % 12 === 0);
      const k = KUSTLIJST.find(q => !this.weet[q] && KUSTEN[q].eeuw <= r.tijdperk); if (k && this.rng.next() < .16) this.hoor(k); }
    for (const p of [...this.posten]) this.postMaand(p);
  }
  /** De eerstvolgende kust waar nog niemand van gehoord heeft, een tijdperk vooruit mag ook. */
  onbekend() { return KUSTLIJST.find(q => !this.weet[q] && KUSTEN[q].eeuw <= this.r.tijdperk + 1) ?? null; }
  /** Iemand vertelt over een kust die nog niet op de kaart staat. */
  hoor(k: Kust) { if (this.weet[k]) return; this.weet[k] = 1; this.w.meld('info', KUSTEN[k].icoon, 'Een verhaal uit de haven', KUSTEN[k].roep); this.r.versie++; this.versie++; }
  private postMaand(p: Post) {
    const { w, r } = this, nu = w.maandNr, K = KUSTEN[p.kust]; p.feiten = p.feiten.filter(f => nu - f.van < f.duur); p.band = lerp(p.band, this.bandDoel(p), .07); this.band[p.kust] = p.band; w.betaal('Posten overzee', this.kostPm(p)); if (!p.vraag) p.voorraad += this.levert(p); const s = this.stuk(p.kust);
    if (nu - p.weg >= 11 && !p.vraag) { p.weg = nu; const n = Math.round(p.voorraad); p.voorraad = 0; if (n > 0) { const id = r.h.zee({ huis: 0, van: r.thuis.id, terug: true, g: K.g, n: K.g ? n : 0, goud: K.g ? 0 : Math.round(n * s), schepen: Math.min(3, p.stand) }); if (id === null && K.g) w.voorraad[K.g] += n; } }
    p.laag = p.band < KWAAD ? p.laag + 1 : 0; if (p.vraag) return; if (p.laag === 3) w.meld('let', 'post', `Onrust rond ${p.naam}`, `${K.vorst || 'Het volk'} is klaar met ons. Betaal eerlijker, of versterk de post.`); if (p.laag > 6 && this.rng.next() < .16) { p.vraag = { soort: 'opstand' }; return; }
    const vij = r.vorsten().filter(h => h.band === 'oorlog' && r.landen(h.id).length && this.vloot(h).length && r.b.eeuw(h.id) > 1); if (vij.length && this.rng.next() < .03) { p.vraag = { soort: 'aanval', h: vij[Math.floor(this.rng.next() * vij.length)].id, n: +(1.4 + this.rng.next() * 2.2).toFixed(2) }; return; } if (nu - p.sinds > 8 && this.rng.next() < .022) p.vraag = postVraag(this, p);
  }

  // ─── Aan het hof ───
  hof(): Gebeurtenis | null { for (const o of this.reizen) if (o.vraag) return aankomstVraag(this, this.r, o); for (const p of this.posten) if (p.vraag) return aankomstVraag(this, this.r, p); return null; }
  /** Punten op de ranglijst. */ punten(h: number) { return (h ? this.vreemd : this.posten).filter(p => p.huis === h).reduce((s, p) => s + 25 + p.stand * 15, 0) + (h ? 0 : Object.values(this.weet).filter(v => v === 2).length * 12); }
  naarJson() { return { weet: this.weet, reizen: this.reizen, posten: this.posten, vreemd: this.vreemd.map(p => ({ ...p, voorraad: Math.round(p.voorraad) })), kapiteins: this.kapiteins, gevaren: this.gevaren, vergaan: this.vergaan, band: this.band, laatst: this.laatst, opbrengst: Math.round(this.opbrengst), volg: this.volg }; }
  vanJson(j?: ReturnType<Verreis['naarJson']>) { this.rng = new Rng(this.w.seed ^ 0x6d41 ^ this.w.tel); if (!j) { this.vreemd = []; this.posten = []; this.begin(this.r.tijdperk, false); return; } this.weet = j.weet; this.reizen = j.reizen; this.posten = j.posten; this.vreemd = j.vreemd; this.kapiteins = j.kapiteins; this.gevaren = j.gevaren; this.vergaan = j.vergaan; this.band = j.band; this.laatst = j.laatst; this.opbrengst = j.opbrengst; this.volg = j.volg; }
}
/** Met lidwoord, midden in een zin. */ export const dekust = (k: Kust) => k === 'zuidland' ? 'het Zuidland' : `de ${KUSTEN[k].naam}`;
/** De zichtbare weg van een schip dat ver gaat: van de kade tot aan de horizon. */
export function zeegat(l: Lijn): Lijn { const p: V2[] = []; let L = 0; for (let i = 0; i < l.pts.length; i++) { const q = l.pts[i]; if (i) { const v = l.pts[i - 1], d = dist2(q, v); if (L + d > HORIZON) { const f = (HORIZON - L) / d; p.push({ x: lerp(v.x, q.x, f), z: lerp(v.z, q.z, f) }); break; } L += d; } p.push({ x: q.x, z: q.z }); } return maakLijn(p.length > 1 ? p : [...p, { x: (p[0]?.x ?? 0) + 1, z: p[0]?.z ?? 0 }]); }

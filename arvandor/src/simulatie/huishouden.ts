import { DEKKINGEN, DEK_LIJST, DICHT, Beurs, Gebouw, GebouwType, STANDEN, heeftDek, info } from '../core/gebouwen';
import { clamp, lerp } from '../core/math';
import { achternaam, voornaam } from '../core/namen';
import { hash01 } from '../core/rng';
import { LESGELD, NAARHUIS, ROUW } from './dienst';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// HUISHOUDEN: werk, loon, ziekte, huur en humeur hangen aan elkaar
// Onder één dak wonen een paar gezinnen die samen één beurs hebben. Werk levert loon op, ziekte kost werk en loon, en van het loon
// gaan eten, brandhout, belasting en huur af. Wie tekortkomt teert in, krijgt achterstand en raakt op het laatst
// zijn huis kwijt. Dat alles stuurt het humeur en de gezondheid, en die sturen weer het werk.
// Bedragen op dit niveau zijn penningen: driehonderd penning is één goud. De kroon krijgt wat er echt betaald is.
// ════════════════════════════════════════════════════════════════════════════════════
export const PENNING = 100 * DICHT;
/** Loon per maand voor een geoefende volwassene. Wie thuis een ambacht heeft verdient naar de stand van het huis. */
const LOON: Partial<Record<GebouwType, number>> = { boerderij: 68, schaapskooi: 64, visserij: 76, molen: 92, graanschuur: 70, houthakker: 74, steengroeve: 88, ijzermijn: 104, zilvermijn: 112, pakhuis: 78, haven: 98, bakkerij: 90, brouwerij: 90, weverij: 88, smidse: 108, timmerwerf: 102, markt: 112, herberg: 84, kapel: 86, kerk: 98, kathedraal: 124, school: 122, hospitaal: 112, raadhuis: 152, universiteit: 178, kasteel: 116, wachttoren: 80, kazerne: 94, schietbaan: 90, stal: 84, werkplaats: 104, scheepswerf: 108, drukkerij: 128, sterrenwacht: 184, compagnie: 142, spinnerij: 82, hoogoven: 118, munthuis: 126, toernooiveld: 88, koopmanshof: 118, jachtslot: 86, ordehuis: 92, bergsmederij: 116 };
const THUISLOON = [61, 82, 111, 184];
/** Kans per maand dat iemand op dit werk gewond raakt. Hoe zwaarder, hoe meer het ook op het humeur drukt. */
export const GEVAAR: Partial<Record<GebouwType, number>> = { bergsmederij: .014, jachtslot: .011, toernooiveld: .013, ijzermijn: .023, zilvermijn: .024, hoogoven: .021, spinnerij: .017, steengroeve: .019, houthakker: .015, scheepswerf: .012, smidse: .013, werkplaats: .013, timmerwerf: .011, visserij: .012, stal: .01, kazerne: .009, haven: .008, molen: .006 };
/** Kennis telt mee in het loon, bij het ene beroep meer dan bij het andere. */
const GELEERD: Partial<Record<GebouwType, number>> = { universiteit: .5, sterrenwacht: .5, drukkerij: .3, compagnie: .4, raadhuis: .45, school: .45, hospitaal: .35, kathedraal: .3, markt: .25, kasteel: .2, munthuis: .35, koopmanshof: .35, ordehuis: .4 };
export const BEROEP: Partial<Record<GebouwType, string>> = { boerderij: 'Boer', schaapskooi: 'Schaapherder', visserij: 'Visser', molen: 'Molenaar', graanschuur: 'Graanmeter', houthakker: 'Houthakker', steengroeve: 'Steenhouwer', ijzermijn: 'Mijnwerker', zilvermijn: 'Zilverdelver', pakhuis: 'Sjouwer', haven: 'Havenwerker', bakkerij: 'Bakker', brouwerij: 'Brouwer', weverij: 'Wever', smidse: 'Smid', timmerwerf: 'Timmerman', markt: 'Kramer', herberg: 'Waard', kapel: 'Kapelaan', kerk: 'Koster', kathedraal: 'Kanunnik', school: 'Leermeester', hospitaal: 'Verpleger', raadhuis: 'Schrijver', universiteit: 'Geleerde', kasteel: 'Hofdienaar', wachttoren: 'Wachter', kazerne: 'Wapenknecht', schietbaan: 'Boogmaker', stal: 'Stalknecht', werkplaats: 'Tuigmaker', scheepswerf: 'Scheepstimmerman', drukkerij: 'Drukker', sterrenwacht: 'Sterrenkundige', compagnie: 'Klerk', spinnerij: 'Spinner', hoogoven: 'Smelter', munthuis: 'Muntmeester', toernooiveld: 'Schildknaap', koopmanshof: 'Tolk', jachtslot: 'Jager', ordehuis: 'Broeder', bergsmederij: 'Ovenknecht' };
const THUISWERK = ['Dagloner aan huis', 'Ambachtsman aan huis', 'Meester aan huis', 'Koopman aan huis'];

/** Ziekten: duur in vijfden van een maand, hoe zwaar ze drukken, en de kans per maand om eraan te sterven. */
export const KWALEN = [
  { naam: 'Gezond', wat: '', duur: [0, 0], zwaar: 0, dood: 0 }, { naam: 'Koorts', wat: 'gaat van huis tot huis', duur: [3, 8], zwaar: 16, dood: .003 }, { naam: 'Buikloop', wat: 'komt van vuil water', duur: [3, 7], zwaar: 20, dood: .007 },
  { naam: 'Longziekte', wat: 'komt van kou en rook in de winter', duur: [6, 13], zwaar: 24, dood: .011 }, { naam: 'Gewond', wat: 'ongeluk op het werk', duur: [6, 15], zwaar: 15, dood: .004 }, { naam: 'De pest', wat: 'springt over in de buurt', duur: [4, 8], zwaar: 46, dood: .1 }, { naam: 'Uitgeput', wat: 'te weinig te eten', duur: [3, 7], zwaar: 20, dood: .008 },
] as const;
export const KOORTS = 1, BUIKLOOP = 2, LONGEN = 3, GEWOND = 4, PEST = 5, HONGER = 6;

/** Huur per huis en belasting per hoofd, per stand. */
const HUUR = [28, 70, 116, 190].map(n => n * DICHT), TIENDE = [5.6, 6.2, 7.2, 12.5];
/** Kleren, kaarsen, meubels: wat een gezin van deze stand per hoofd uitgeeft. */
const SPULLEN = [2, 5.5, 10, 25]; const ETEN = 12, THUIS = 9;
/** Losse klussen van wie geen werk heeft, per seizoen: in de oogsttijd is er het meest te doen. */
const KLUS = [25, 32, 42, 35];
/** Zoveel maanden huur kost een eigen huis. Daarna rest alleen de grondrente. */
export const KOOPSOM = 16; const GRONDRENTE = .35;
export const KLASSEN = ['In nood', 'Krap', 'Kan rondkomen', 'Welgesteld'] as const;
export const HULP = ['Geen', 'Brood', 'Brood en huur'], GEDULD = ['Kwijtschelden', 'Geduld', 'Streng'];
/** Na zoveel maanden achterstand moet een gezin weg: nooit, na zeven of na vier. */
export const GRENS = [Infinity, 7, 4];
/** Hoeveel een doorsnee inwoner per maand overhoudt voor bier, laken en vlees; de maat voor de koopkracht. */
const WEELDE = 5;

export interface Begroting { /** Wat wie in dienst is naar huis stuurt. */ soldij: number; loon: number; ziekengeld: number; klussen: number; thuis: number; eten: number; stook: number; spullen: number; dokter: number; belasting: number; huur: number; inn: number; nodig: number; uit: number }
/** Eén reden achter een humeur. */
export type Reden = [groep: Groep, tekst: string, n: number];
export type Groep = 'huis' | 'voorziening' | 'eten' | 'werk' | 'geld' | 'gezond' | 'beleid' | 'ramp';
export const GROEPNAAM: Record<Groep, string> = { huis: 'Huis en buurt', voorziening: 'Voorzieningen', eten: 'Eten', werk: 'Werk en loon', geld: 'Geld en huur', gezond: 'Ziekte in huis', beleid: 'Besluiten van de kroon', ramp: 'Onheil' };
export interface Maandcijfer { gezinnen: number; klas: number[]; loon: number; lonen: number; huur: number; gemist: number; schuld: number; hulp: number; geholpen: number; uitgezet: number; verhuisd: number; gekocht: number; eigen: number; last: number; weelde: number; mensen: number }
const leegCijfer = (): Maandcijfer => ({ gezinnen: 0, klas: [0, 0, 0, 0], loon: 0, lonen: 0, huur: 0, gemist: 0, schuld: 0, hulp: 0, geholpen: 0, uitgezet: 0, verhuisd: 0, gekocht: 0, eigen: 0, last: 0, weelde: 0, mensen: 0 });

export class Huishouden {
  /** De afrekening van de lopende en van de vorige maand. */
  nu = leegCijfer(); vorig = leegCijfer(); /** Wat mensen te besteden hebben; 1 is gewoon. Markt en herberg merken dat. */ koopkracht = 1;
  /** Nieuwe zieken per kwaal, deze en vorige maand. */ zieken = [0, 0, 0, 0, 0, 0, 0]; vorigZieken = [0, 0, 0, 0, 0, 0, 0];
  constructor(private w: Wereld) {}

  // ─── Loon ───
  /** Wat deze inwoner bij dat bedrijf per maand zou verdienen, in penningen. */
  loonBij(i: number, o: Gebouw): number {
    const B = this.w.burgers, thuis = o.type === 'huis', basis = thuis ? THUISLOON[o.stand] * (B.huis[i] === o.id ? 1 : .8) : (LOON[o.type] ?? 80) * (1 + (GELEERD[o.type] ?? .1) * (B.geleerd[i] / 100 - .3)), j = B.jaren(i);
    /* In het ene huis wonen meesters met een vaste plek, in het andere losse knechten. */ const plek = thuis ? 1 : .76 + .48 * hash01(B.huis[i], 79);
    return basis * plek * (j < 18 ? .55 : j < 24 ? .85 : j > 58 ? .9 : 1.06) * (thuis ? 1 : .62 + .4 * clamp(o.rendement, 0, 1)) * this.w.beleid.dagen * (this.w.technieken.has('gilden') ? 1.04 : 1);
  }
  loon(i: number) { const B = this.w.burgers, o = B.werk[i] ? this.w.gebouwen.get(B.werk[i]) : null; return o && !B.ziek[i] ? this.loonBij(i, o) : 0; }
  /** Uit de gildebus: wie ziek ligt krijgt half loon door. */
  ziekengeld(i: number) { const B = this.w.burgers, o = B.werk[i] ? this.w.gebouwen.get(B.werk[i]) : null; return o && B.ziek[i] && this.w.technieken.has('gilden') ? this.loonBij(i, o) * .5 : 0; }
  naam(i: number) { const w = this.w; return `${voornaam(i, w.seed)} ${achternaam(w.burgers.stam[i], w.seed)}`; }
  beroep(i: number): string { const w = this.w, B = w.burgers, o = B.werk[i] ? w.gebouwen.get(B.werk[i]) : null, j = B.jaren(i); if (o) return o.type === 'huis' ? o.id === B.huis[i] ? THUISWERK[o.stand] : `In dienst bij familie ${achternaam(B.familie(o.id), w.seed)}` : BEROEP[o.type] ?? info(o.type).naam; return B.les[i] ? `Leert voor ${w.lessen.get(B.les[i])?.naam ?? 'soldaat'}` : j < 6 ? 'Klein kind' : j < 14 ? heeftDek(w.gebouwen.get(B.huis[i])!, 'onderwijs') ? 'Gaat naar school' : 'Helpt thuis' : j >= 66 ? 'Rust uit' : B.kanWerken(i) ? 'Zoekt werk' : 'Doet het huishouden'; }

  // ─── Begroting ───
  /** De prijs van eten stijgt als de schuren leegraken. */
  get broodprijs() { return clamp(1.75 - this.w.stat.voedselMnd * .4, 1, 1.75); }
  /** Een klein gezin in een groot huis huurt alleen een deel van de kamers. */
  huur(g: Gebouw) { return HUUR[g.stand] * clamp(.35 + .65 * (this.w.burgers.leden.get(g.id)?.length ?? 0) / (STANDEN[g.stand].bewoners * .75), .4, 1) * (.62 + .7 * g.waarde) * this.w.beleid.huur * (g.beurs?.eigen ? GRONDRENTE : 1); }
  /** De maand van een gezin op papier. Dezelfde som voor de simulatie en voor het paneel. */
  begroting(g: Gebouw): Begroting {
    const w = this.w, B = w.burgers, L = B.leden.get(g.id) ?? [], b: Begroting = { soldij: (w.dienst.get(g.id) ?? 0) * NAARHUIS, loon: 0, ziekengeld: 0, klussen: 0, thuis: 0, eten: 0, stook: 0, spullen: 0, dokter: 0, belasting: 0, huur: 0, inn: 0, nodig: 0, uit: 0 }, zorg = heeftDek(g, 'zorg'), kou = [4.5, 1.6, .5, 1.6][w.seizoen] * (w.voorraad.hout < 10 ? 1.7 : 1); let mond = 0;
    for (const i of L) { const j = B.maand[i] / 12, ziek = B.ziek[i] > 0; mond += j < 8 ? .6 : 1; if (B.les[i]) b.loon += LESGELD; else if (B.werk[i]) { if (ziek) b.ziekengeld += this.ziekengeld(i); else b.loon += this.loon(i); } else if (!ziek) { if (j >= 14 && B.kanWerken(i)) b.klussen += KLUS[w.seizoen] * w.beleid.dagen; else if (j >= 9) b.thuis += j < 14 ? 3 : THUIS; } if (ziek && !zorg) b.dokter += 7; }
    b.eten = mond * ETEN * this.broodprijs * w.beleid.rantsoen; b.stook = L.length * kou; b.spullen = L.length * SPULLEN[g.stand]; b.belasting = L.length * TIENDE[g.stand] * w.beleid.belasting; b.huur = this.huur(g);
    b.inn = b.soldij + b.loon + b.ziekengeld + b.klussen + b.thuis; b.nodig = b.eten + b.stook + b.dokter; b.uit = b.nodig + b.spullen + b.belasting + b.huur; return b;
  }
  /** Beurs waarmee een gezin begint: de een heeft gespaard, de ander net niet. */
  beurs(g: Gebouw): Beurs { return g.beurs ??= { kas: (.4 + hash01(g.id, 77) * 2.8) * (this.w.burgers.leden.get(g.id)?.length ?? 5) * [24, 33, 42, 72][g.stand], achter: 0, buffer: 1.5, last: .3, weelde: WEELDE, honger: 0, mis: 0, klas: 2, eigen: hash01(g.id, 78) < [0, .03, .1, .35][g.stand] }; }
  /** Maandafrekening van één gezin: eerst eten en vuur, dan belasting, dan de huur. */
  maand(g: Gebouw) {
    const w = this.w, B = w.burgers, L = B.leden.get(g.id), n = L?.length ?? 0, C = this.nu; if (!n) { if (g.beurs && !g.beurs.eigen) g.beurs = undefined; else if (g.beurs) g.beurs.achter = 0; return; }
    const q = this.beurs(g), b = this.begroting(g), hulp = w.beleid.hulp, vast = b.belasting + b.huur; let pot = q.kas + b.inn, tekort = Math.max(0, b.nodig - pot); pot = Math.max(0, pot - b.nodig);
    const aalmoes = (p: number) => { w.betaal('Armenzorg', p * 1.2 / PENNING); C.hulp += p; }; let geholpen = false; if (hulp > 0 && (tekort > .5 || q.klas === 0 || q.buffer < .7 || q.achter > vast * .5)) { /* De broodtafel: wie krap zit houdt zo geld over voor de huur. */ const brood = Math.max(tekort, b.eten * .6); aalmoes(brood); pot += brood - tekort; tekort = 0; geholpen = true; } else if (tekort > 0 && heeftDek(g, 'geloof')) tekort = Math.max(0, tekort - b.nodig * .25);
    q.honger = lerp(q.honger, b.nodig ? tekort / b.nodig : 0, .6);
    const zuinig = clamp((pot - vast) / Math.max(1, b.spullen), .35, 1), spul = Math.min(pot, b.spullen * zuinig); let geld = Math.max(0, pot - spul); /* Wie weet dat zijn schuld wordt kwijtgescholden houdt eerst wat achter de hand. */ const houd = w.beleid.geduld === 0 ? Math.min(geld, b.nodig * .5) : 0; geld -= houd; const tiende = Math.min(geld, b.belasting); geld -= tiende; const huur = Math.min(geld, b.huur); geld += houd - huur; let mis = b.belasting - tiende + b.huur - huur;
    if (mis > .5 && hulp > 1) { aalmoes(mis); w.ontvang('Huur', mis / PENNING); mis = 0; geholpen = true; } if (geholpen) C.geholpen++;
    q.achter += mis; q.mis = mis > .5 ? q.mis + 1 : 0; const f = w.mult.belasting * this.raad; w.ontvang('Belasting', tiende * f / PENNING); C.gemist += mis; C.huur += huur;
    // Achterstand inlopen zodra er iets over is; daarna sparen, en wat ruim is gaat op aan bier, laken en vlees.
    let los = 0; if (q.achter > 0 && geld > b.nodig * .4) { los = Math.min(q.achter, (geld - b.nodig * .4) * .6); q.achter -= los; geld -= los; } if (w.beleid.geduld === 0) q.achter = Math.min(q.achter, vast * 2); w.ontvang('Huur', (huur + los) * f / PENNING);
    const doel = 3 * (b.nodig + vast), ruim = geld > doel ? (geld - doel) * (q.eigen || !g.stand ? .3 : .2) : 0; geld -= ruim; q.weelde = lerp(q.weelde, ruim / n, .35); q.kas = geld; q.buffer = geld / Math.max(1, b.nodig + vast); q.last = b.inn > 1 ? Math.min(1.5, vast / b.inn) : 1.5;
    if (!q.eigen && !q.achter && g.stand > 0) { const som = b.huur * KOOPSOM; if (geld > som + doel * .4) { q.eigen = true; q.kas -= som; w.ontvang('Huizen verkocht', som / PENNING); C.gekocht++; } } else if (q.eigen && this.mnd(g, vast) > 3) { q.eigen = false; q.kas += HUUR[g.stand] * KOOPSOM * .5; }
    // Onder één dak zit altijd wel een gezin dat het minder heeft: is het huis door zijn geld heen, dan is dat gezin al in nood.
    q.klas = q.achter > vast * .75 || q.honger > .1 || (q.buffer < .1 && !geholpen) ? 0 : q.buffer < 1.2 ? 1 : q.buffer < 3.5 ? 2 : 3;
    C.gezinnen++; C.klas[q.klas]++; C.schuld += q.achter; C.last += Math.min(1, q.last); C.weelde += q.weelde * n; C.mensen += n; if (q.eigen) C.eigen++; for (const i of L!) if (B.werk[i] && !B.ziek[i]) { C.loon += this.loon(i); C.lonen++; }
    if (this.mnd(g, vast) > GRENS[w.beleid.geduld]) this.uitzetten(g);
  }
  /** Maanden achterstand, gemeten aan wat het gezin per maand aan de kroon hoort te betalen. */
  mnd(g: Gebouw, vast = this.huur(g) + (this.w.burgers.leden.get(g.id)?.length ?? 0) * TIENDE[g.stand] * this.w.beleid.belasting) { return g.beurs && vast > 0 ? g.beurs.achter / vast : 0; }
  private raadV = -1; private raadN = 1; /** Een raadhuis int zorgvuldiger. */ private get raad() { if (this.raadV !== this.w.versie) { this.raadV = this.w.versie; this.raadN = this.w.lijstGebouwen.some(g => g.type === 'raadhuis' && g.staat === 'klaar') ? 1.12 : 1; } return this.raadN; }

  // ─── Verhuizen ───
  /** Wie te lang achterloopt moet eruit. Liefst ruilen met een gezin dat een groter huis kan betalen; anders trekt men in bij familie of verlaat men de stad. */
  private uitzetten(g: Gebouw) {
    const w = this.w, B = w.burgers, L = w.lijstGebouwen, C = this.nu; C.uitgezet++; let ruil: Gebouw | null = null, best = 0;
    if (g.stand > 0) for (let k = 0; k < 60; k++) { const o = L[Math.floor(w.rng.next() * L.length)], q = o.beurs; if (o.type !== 'huis' || o.staat !== 'klaar' || o.stand >= g.stand || !q || q.eigen || q.achter > 0 || q.buffer < 1.6) continue; const n = B.leden.get(o.id)?.length ?? 0, s = q.buffer - Math.abs(n - (B.leden.get(g.id)?.length ?? 0)) * .1 - (g.stand - o.stand - 1) * .8; if (n && s > best) { best = s; ruil = o; } }
    const weg = [...(B.leden.get(g.id) ?? [])], q = g.beurs!; q.achter = 0; q.kas = 0; q.mis = 0; q.klas = 1; q.eigen = false; q.honger = 0;
    if (ruil) { const op = [...(B.leden.get(ruil.id) ?? [])], max = STANDEN[ruil.stand].bewoners + 1; for (const i of op) B.verhuis(i, g.id); weg.forEach((i, k) => { if (k < max) { B.verhuis(i, ruil!.id); B.humeur[i] = Math.max(0, B.humeur[i] - 14); } else this.onderdak(i); }); const t = ruil.beurs!; g.beurs = { ...t, buffer: 1.2 }; ruil.beurs = { ...q }; C.verhuisd++; } else for (const i of weg) this.onderdak(i);
  }
  /** Een plek bij een ander gezin, of anders de poort uit. */
  /** Iedereen eruit omdat het huis moet wijken: naar een leeg bed elders in de stad, of de poort uit. */
  maakLeeg(g: Gebouw) { for (const i of [...(this.w.burgers.leden.get(g.id) ?? [])]) this.onderdak(i); }
  private onderdak(i: number) { const w = this.w, B = w.burgers, L = w.lijstGebouwen.length ? w.lijstGebouwen : [...w.gebouwen.values()]; /* vóór de eerste stap is de lijst nog leeg */ for (let k = 0; k < 30; k++) { const o = L[Math.floor(w.rng.next() * L.length)]; if (o.type === 'huis' && o.staat === 'klaar' && (o.knoop || o.langs) && o.stand < 3 && o.id !== B.huis[i] && (B.leden.get(o.id)?.length ?? 0) < STANDEN[o.stand].bewoners) { B.verhuis(i, o.id); B.humeur[i] = Math.max(0, B.humeur[i] - 14); return; } } B.weg(i); w.stat.vertrokken++; }

  // ─── Werk zoeken ───
  /** Kiest uit een handvol vrije plekken: goed loon trekt, een lange weg stoot af. Wie al werk heeft stapt alleen over als het echt beter is. */
  zoekWerk(i: number, g: Gebouw, V: number[]) {
    const w = this.w, B = w.burgers, vrij = (o: Gebouw) => (B.ploeg.get(o.id)?.length ?? 0) < w.plekken(o); let best = 0, bs = B.werk[i] ? this.waardeVan(i, g, w.gebouwen.get(B.werk[i])!) + 10 : 0; if (g.id !== B.werk[i] && vrij(g)) { const s = this.waardeVan(i, g, g); if (s > bs) { bs = s; best = g.id; } }
    for (let k = 0; k < 7 && V.length; k++) { const o = w.gebouwen.get(V[Math.floor(w.rng.next() * V.length)]); if (!o || o.id === B.werk[i] || !vrij(o)) continue; const d = Math.hypot(o.x - g.x, o.z - g.z) * (info(o.type).groep === 'voedsel' ? .45 : 1); if (d > 1500) continue; const s = this.waardeVan(i, g, o); if (s > bs) { bs = s; best = o.id; } } if (best) B.neemAan(i, best); return best > 0;
  }
  /** Eten gaat voor: zolang de schuren niet vol zijn trekken boeren, molenaars en bakkers extra volk. */
  private waardeVan(i: number, g: Gebouw, o: Gebouw) { const voedsel = info(o.type).groep === 'voedsel' || o.type === 'bakkerij', d = Math.hypot(o.x - g.x, o.z - g.z) * (voedsel ? .45 : 1); return 40 + this.loonBij(i, o) - d * .025 - (GEVAAR[o.type] ?? 0) * 380 + (voedsel ? clamp(5 - this.w.stat.voedselMnd, 0, 3) * 18 : 0) + (o.voorrang ?? 0) * 46; }

  // ─── Ziekte ───
  /** Eén beurt (een vijfde maand) van een inwoner: ziek worden, uitzieken, beter worden. Geeft de extra kans om te sterven. */
  ziekte(i: number, g: Gebouw, j: number): number {
    const w = this.w, B = w.burgers, r = w.rng, q = g.beurs, zorg = heeftDek(g, 'zorg');
    if (B.ziek[i]) { const K = KWALEN[B.kwaal[i]] ?? KWALEN[1], stap = 1 + (zorg && r.next() < .55 ? 1 : 0); if (B.ziek[i] <= stap) { B.ziek[i] = B.kwaal[i] = 0; return 0; } B.ziek[i] -= stap; return K.dood / 5 * (zorg ? .45 : 1) * (j < 5 || j > 55 ? 2 : 1) * (1.6 - B.gezond[i] / 100); }
    const water = heeftDek(g, 'water'), arm = q ? q.klas === 0 ? 1.45 : q.klas === 1 ? 1.12 : 1 : 1, vol = (g.bewoners > STANDEN[g.stand].bewoners ? 1.3 : 1), zwak = 1 + Math.max(0, 62 - B.gezond[i]) / 50, basis = .0062 * arm * vol * zwak * (j < 6 || j > 55 ? 1.35 : 1) * (1 - Math.min(.5, w.mult.gezondheid)) * (B.humeur[i] < 35 ? 1.2 : 1) * w.beleid.dagen ** 3 * (1 + Math.max(0, w.drukte - .88) * 1.3);
    const koorts = basis * .5 * (1 + .45 * Math.min(4, (g.ziek ?? 0) / DICHT)), buik = basis * (water ? .12 : .62) * (w.seizoen === 2 ? 1.6 : 1), long = basis * [.95, .35, .1, .4][w.seizoen], hon = q && q.honger > .1 ? q.honger * .05 : 0, pest = w.pest * .028 * (zorg ? .7 : 1), o = B.werk[i] ? w.gebouwen.get(B.werk[i]) : null, val = o ? (GEVAAR[o.type] ?? .0015) * (o.diep ? w.gr.gevaar(o) : 1) / 5 * w.beleid.dagen ** 4 : 0;
    let x = r.next(); const kans = [0, koorts, buik, long, val, pest, hon]; for (let k = 1; k < kans.length; k++) { if (x < kans[k]) { this.maakZiek(i, k); return 0; } x -= kans[k]; } return 0;
  }
  maakZiek(i: number, k: number) { const B = this.w.burgers, D = KWALEN[k].duur; B.kwaal[i] = k; B.ziek[i] = D[0] + Math.floor(this.w.rng.next() * (D[1] - D[0] + 1)); this.zieken[k]++; }

  // ─── Ingrepen van het hof ───
  /** Alle achterstand weg. */ schoneLei() { for (const g of this.w.lijstGebouwen) if (g.beurs) { g.beurs.achter = 0; g.beurs.mis = 0; if (!g.beurs.klas) g.beurs.klas = 1; } }
  /** Laat een deel van de schuld ophalen; geeft de opbrengst in goud. */ haalOp(deel: number) { let n = 0; for (const g of this.w.lijstGebouwen) if (g.beurs?.achter) { const p = g.beurs.achter * deel; g.beurs.achter -= p; g.beurs.kas *= .5; n += p * .6; } return n / PENNING; }
  /** Een deel van de zieken knapt meteen op. */ genees(deel: number) { const B = this.w.burgers; for (let i = 1; i <= B.top; i++) if (B.huis[i] && B.ziek[i] && B.kwaal[i] !== GEWOND && this.w.rng.next() < deel) B.ziek[i] = B.kwaal[i] = 0; }
  besmet(deel: number) { const B = this.w.burgers; for (let i = 1; i <= B.top; i++) if (B.huis[i] && !B.ziek[i] && this.w.rng.next() < deel) this.maakZiek(i, KOORTS); }
  steunZieken(p: number) { for (const g of this.w.lijstGebouwen) if (g.beurs && g.ziek) g.beurs.kas += p; }

  // ─── Humeur ───
  private huisN = new Map<number, number>(); private huisT = -1;
  /** Waar het humeur naartoe trekt (0-100). Met R erbij noteert hij elke reden; paneel en simulatie rekenen dus hetzelfde. */
  humeur(i: number, g: Gebouw, R?: Reden[]): number {
    // Wat voor het hele huis geldt wordt per ronde langs de burgers één keer uitgerekend.
    let h: number; if (R) h = this.vanHuis(g, R); else { const t = Math.floor(this.w.tel / 60); if (t !== this.huisT) { this.huisT = t; this.huisN.clear(); } const oud = this.huisN.get(g.id); if (oud === undefined) this.huisN.set(g.id, h = this.vanHuis(g)); else h = oud; } return clamp(h + this.vanZelf(i, g, R), 0, 100);
  }
  private vanHuis(g: Gebouw, R?: Reden[]): number {
    const w = this.w, b = w.beleid, q = g.beurs, s = w.stat, L = STANDEN[g.stand]; let h = 33; const bij = (gr: Groep, t: string, n: number) => { h += n; if (R && Math.abs(n) >= .4) R.push([gr, t, n]); };
    if (g.stand) bij('huis', R ? `Woont in een ${L.naam.toLowerCase()}` : '', g.stand * 2); bij('huis', g.waarde > .4 ? 'Fijne buurt' : 'Slechte buurt', (g.waarde - .4) * 12); if (g.bewoners > L.bewoners + 1) bij('huis', 'Te vol in huis', -3);
    for (const d of DEK_LIJST) if (heeftDek(g, d)) bij('voorziening', DEKKINGEN[d].naam, GEWICHT[d]); else bij('voorziening', DEKKINGEN[d].mist, -GEWICHT[d] * .35 * (g.stand > 0 || d === 'water' || d === 'markt' ? 1 : .4));
    if (!q || q.honger <= .05 || s.voedselMnd <= .3) bij('eten', s.voedselMnd > 2 ? 'Volle schuren' : s.voedselMnd > .3 ? 'Genoeg te eten' : 'De schuren zijn leeg', s.voedselMnd > 2 ? 9 : s.voedselMnd > .3 ? 2 : -26); if (b.rantsoen !== 1) bij('eten', b.rantsoen > 1 ? 'Royale porties' : 'Karige porties', (b.rantsoen - 1) * 14);
    if (q) {
      const m = q.achter > 0 ? this.mnd(g) : 0; if (m > .3) { bij('geld', R ? `${m < 1.5 ? 'Achter' : `${Math.round(m)} maanden achter`} met de huur` : '', -(3 + 2.6 * Math.min(6, m)) * (b.geduld ? 1 : .5)); if (b.geduld === 2) bij('geld', 'Bang om op straat te staan', -4); } else if (q.klas === 1) bij('geld', 'Het is krap thuis', -3); else if (q.klas === 3) bij('geld', 'Spaargeld in de kist', 4); if (q.klas === 0 && q.buffer < .1) bij('geld', 'Het geld is op', -5); if (q.last > .42) bij('geld', 'Huur en belasting te hoog', -Math.min(8, (q.last - .42) * 22)); if (q.eigen) bij('geld', 'Een eigen huis', 4); if (q.weelde > 1) bij('geld', 'Geld over voor bier', Math.min(4, q.weelde * .4)); if (q.honger > .05) bij('eten', 'Met honger naar bed', -Math.min(18, q.honger * 60));
      if (b.hulp && q.klas < 2) bij('beleid', 'Hulp van de armenzorg', b.hulp * 2);
    }
    if (b.belasting !== 1) bij('beleid', b.belasting > 1 ? 'Hoge belasting' : 'Lage belasting', -(b.belasting - 1) * 11); if (b.huur !== 1) bij('beleid', b.huur > 1 ? 'Hoge huren' : 'Lage huren', -(b.huur - 1) * 9); if (b.dagen !== 1) bij('beleid', b.dagen > 1 ? 'Werken op heiligendagen' : 'Vrij op heiligendagen', -(b.dagen - 1) * 78); if (b.feest) bij('beleid', 'Feesten in de stad', b.feest * 6); if (w.mult.tevreden) bij('beleid', 'Ontdekkingen', w.mult.tevreden * 100);
    const D = w.dienst.get(g.id) ?? 0, ro = w.rouw.get(g.id); if (D) bij('huis', R ? D > 1 ? `${D} uit dit huis dienen de kroon` : 'Eén uit dit huis dient de kroon' : '', Math.min(4, 1 + D)); if (ro !== undefined) bij('ramp', 'Rouwt om wie sneuvelde', -14 * Math.max(0, 1 - (w.tel - ro) / ROUW)); if (g.staat === 'brand') bij('ramp', 'Het huis staat in brand', -30); else if (g.staat === 'puin') bij('ramp', 'Ons huis ligt in puin', -26); else if (g.conditie < .8) bij('ramp', 'Gaten in het dak', -7); if (w.pest > 0) bij('ramp', 'De pest waart rond', -w.pest * 22); if (w.opDeMuur) bij('beleid', 'Mannen en vrouwen op de muur', -Math.min(9, 1.5 + w.opDeMuurMnd * .55)); if (w.oorlogsmoe > 3) bij('ramp', 'Moe van de oorlog', -w.oorlogsmoe * .2); if (w.drukte > .94) bij('huis', 'De stad is overvol', -Math.min(9, (w.drukte - .94) * 42)); if (w.alarm) bij('ramp', 'De stormklok luidt', -(5 + Math.min(20, w.alarmMnd * 7))); return h;
  }
  private vanZelf(i: number, g: Gebouw, R?: Reden[]): number {
    const w = this.w, B = w.burgers, o = B.werk[i] ? w.gebouwen.get(B.werk[i]) : null, ziek = B.ziek[i] > 0; let h = 0; const bij = (gr: Groep, t: string, n: number) => { h += n; if (R && Math.abs(n) >= .4) R.push([gr, t, n]); };
    if (o) { const l = this.loonBij(i, o), dx = o.x - g.x, dz = o.z - g.z, d = o === g ? 0 : Math.sqrt(dx * dx + dz * dz), z = GEVAAR[o.type] ?? 0; bij('werk', 'Heeft werk', 6); bij('werk', l > 78 ? 'Goed loon' : 'Laag loon', clamp((l - 78) / 11, -4, 5)); if (z > .008) bij('werk', 'Zwaar en gevaarlijk werk', -z * 160); if (d > 520) bij('werk', 'Lange weg naar het werk', -Math.min(4, (d - 520) / 160)); } else if (B.les[i]) bij('werk', 'Leert een vak bij de kroon', 6); else if (B.kanWerken(i)) bij('werk', 'Zoekt werk', -9); else bij('huis', B.maand[i] < 168 ? 'Speelt met de buurkinderen' : 'Rust in huis', 3);
    if (ziek) bij('gezond', KWALEN[B.kwaal[i]]?.naam ?? 'Ziek', -8 - (KWALEN[B.kwaal[i]]?.zwaar ?? 10) * .2); else if (B.gezond[i] < 45) bij('gezond', 'Voelt zich zwak', -4); const mee = Math.max(0, (g.ziek ?? 0) - (ziek ? 1 : 0)); if (mee) bij('gezond', mee > 1 ? R ? `${mee} zieken in huis` : '' : 'Een zieke in huis', -Math.min(6, mee * 2 / DICHT)); return h;
  }

  // ─── Maandwissel ───
  wissel() {
    const w = this.w, C = this.vorig = this.nu; this.nu = leegCijfer(); this.vorigZieken = this.zieken; this.zieken = [0, 0, 0, 0, 0, 0, 0]; if (C.mensen) this.koopkracht = lerp(this.koopkracht, clamp(.55 + .45 * C.weelde / C.mensen / WEELDE, .55, 1.3), .4); if (C.gezinnen < 12) return;
    const nood = C.klas[0] / C.gezinnen, ziek = w.stat.ziek / Math.max(1, w.stat.bewoners); if (nood > .16) w.meld('let', 'huis', 'Gezinnen kunnen de huur niet betalen', `${C.klas[0]} gezinnen zijn in nood. Kijk bij Bevolking onder Wonen wat je kunt doen.`); if (ziek > .1) w.meld('let', 'gezond', 'Ziekte in de straten', `${w.stat.ziek} mensen liggen op bed en verdienen niets. Schoon water en een hospitaal helpen.`); if (C.uitgezet > Math.max(2, C.gezinnen * .008)) w.meld('let', 'vlucht', 'Gezinnen op straat gezet', `${C.uitgezet} gezinnen raakten deze maand hun huis kwijt.`);
  }
  naarJson() { return { nu: this.nu, vorig: this.vorig, koopkracht: this.koopkracht, zieken: this.zieken, vorigZieken: this.vorigZieken }; }
  vanJson(j: ReturnType<Huishouden['naarJson']> | undefined) { if (!j) return; this.nu = { ...leegCijfer(), ...j.nu }; this.vorig = { ...leegCijfer(), ...j.vorig }; this.koopkracht = j.koopkracht; this.zieken = j.zieken; this.vorigZieken = j.vorigZieken; }

  // ─── Overzichten voor de panelen ───
  /** Waar de mensen werken: plekken, bezetting, loon, zieken en humeur per soort werk. */
  beroepen() {
    const w = this.w, B = w.burgers, M = new Map<string, { naam: string; icoon: string; plekken: number; werkers: number; ziek: number; loon: number; humeur: number; gevaar: number; id: number }>();
    for (const g of w.lijstGebouwen) { const p = w.plekken(g), P = B.ploeg.get(g.id); if (!p && !P?.length) continue; const thuis = g.type === 'huis', k = thuis ? 'huis' : g.type; let m = M.get(k); if (!m) M.set(k, m = { naam: thuis ? 'Ambacht aan huis' : info(g.type).naam, icoon: thuis ? 'huis' : g.type, plekken: 0, werkers: 0, ziek: 0, loon: 0, humeur: 0, gevaar: GEVAAR[g.type] ?? 0, id: g.id }); m.plekken += p; for (const i of P ?? []) { m.werkers++; if (B.ziek[i]) m.ziek++; m.loon += this.loonBij(i, g); m.humeur += B.humeur[i]; } }
    return [...M.values()].map(m => ({ ...m, loon: m.werkers ? m.loon / m.werkers : 0, humeur: m.werkers ? m.humeur / m.werkers / 100 : 0 })).sort((a, b) => b.werkers - a.werkers);
  }
  /** Zieken per kwaal, en wie er het vaakst ziek zijn. */
  kwalen() { const B = this.w.burgers, n = KWALEN.map(() => 0); let kind = 0, arm = 0, armN = 0, werk = 0; for (let i = 1; i <= B.top; i++) { if (!B.huis[i]) continue; const klas = this.w.gebouwen.get(B.huis[i])?.beurs?.klas ?? 2; if (klas < 2) armN++; if (!B.ziek[i]) continue; n[B.kwaal[i]]++; if (B.maand[i] < 168) kind++; if (B.werk[i]) werk++; if (klas < 2) arm++; } return { n, kind, werk, arm: armN ? arm / armN : 0 }; }
  /** Gemiddelde redenen achter het humeur, uit een steekproef van de inwoners. */
  stemming(max = 700) {
    const w = this.w, B = w.burgers, S = {} as Record<Groep, number>, T = new Map<string, { gr: Groep; n: number; m: number }>(); let n = 0; const stap = Math.max(1, Math.floor(B.top / max)); for (let i = 1 + w.maandNr % stap; i <= B.top; i += stap) { const g = B.huis[i] ? w.gebouwen.get(B.huis[i]) : null; if (!g) continue; const R: Reden[] = []; this.humeur(i, g, R); n++; for (const [gr, t0, v] of R) { const t = t0.replace(/^\d+ maanden achter/, 'Achter').replace(/^\d+ zieken/, 'Zieken'); S[gr] = (S[gr] ?? 0) + v; const q = T.get(t) ?? { gr, n: 0, m: 0 }; q.n += v; q.m++; T.set(t, q); } } n ||= 1;
    return { groepen: (Object.keys(GROEPNAAM) as Groep[]).map(g => [g, (S[g] ?? 0) / n] as [Groep, number]), redenen: [...T].map(([t, q]) => ({ t, gr: q.gr, n: q.n / n, deel: q.m / n })).sort((a, b) => Math.abs(b.n) - Math.abs(a.n)) };
  }
  /** Waarom een heel gezin zich zo voelt: het gemiddelde over de bewoners. */
  redenen(g: Gebouw): { t: string; gr: Groep; n: number }[] { const L = this.w.burgers.leden.get(g.id) ?? [], T = new Map<string, { t: string; gr: Groep; n: number }>(); for (const i of L) { const R: Reden[] = []; this.humeur(i, g, R); for (const [gr, t, n] of R) { const q = T.get(t); if (q) q.n += n / L.length; else T.set(t, { t, gr, n: n / L.length }); } } return [...T.values()].sort((a, b) => Math.abs(b.n) - Math.abs(a.n)); }
  /** Per stand: gezinnen, huur, lasten en hoe ze ervoor staan. */
  wonen() { const S = STANDEN.map(() => ({ n: 0, huur: 0, last: 0, achter: 0, eigen: 0, buffer: 0, klas: [0, 0, 0, 0] })); for (const g of this.w.lijstGebouwen) { const q = g.beurs; if (g.type !== 'huis' || !q || !g.bewoners) continue; const s = S[g.stand]; s.n++; s.huur += this.huur(g); s.last += Math.min(1, q.last); s.buffer += q.buffer; if (q.achter > 1) s.achter++; if (q.eigen) s.eigen++; s.klas[q.klas]++; } return S; }
  /** Welk deel van de volwassenen in dit huis werk heeft en niet ziek is. */
  aanHetWerk(g: Gebouw) { const B = this.w.burgers; let kan = 0, n = 0; for (const i of B.leden.get(g.id) ?? []) if (B.kanWerken(i)) { kan++; if (B.werk[i] && !B.ziek[i]) n++; } return kan ? n / kan : .5; }
  /** Gezinnen op volgorde: wie heeft het zwaarst, wie is het rijkst, waar is het meest ziekte? */
  gezinnen(hoe: 'nood' | 'rijk' | 'ziek' | 'somber', max = 8) {
    const L = this.w.lijstGebouwen.filter(g => g.type === 'huis' && g.bewoners > 0 && g.beurs), s = (g: Gebouw) => hoe === 'nood' ? this.mnd(g) * 10 + g.beurs!.honger * 40 - g.beurs!.buffer : hoe === 'rijk' ? g.beurs!.kas : hoe === 'ziek' ? (g.ziek ?? 0) + (g.ziek ?? 0) / g.bewoners : -g.tevreden; const met = L.map(g => ({ g, s: s(g) })).sort((a, b) => b.s - a.s).slice(0, max); return (hoe === 'nood' ? met.filter(q => q.g.beurs!.klas < 2) : hoe === 'ziek' ? met.filter(q => q.s > 0) : met).map(q => q.g);
  }
}
const GEWICHT = { water: 9, markt: 9, geloof: 8, vermaak: 6, zorg: 6, onderwijs: 5, veiligheid: 6 } as const;

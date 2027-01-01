import { clamp, lerp } from '../core/math';
import { Rng } from '../core/rng';
import type { Gebeurtenis, Keuze } from './gebeurtenissen';
import type { Weg } from './koers';
import type { Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// DE STANDEN: adel, kerk, burgers en boeren regeren mee
// Samen met de kroon verdelen ze de macht in het land. Die macht volgt uit hoe het rijk eruitziet: provincies en
// soldaten maken de adel groot, kerken de geestelijkheid, markten en havens de burgers. Hoe een stand over de kroon
// denkt is de som van redenen, net als onrust en banden. Wie tevreden is helpt, wie kwaad is werkt tegen, en hoe
// machtiger, hoe harder dat aankomt. Om de vier jaar komt de landdag bijeen en wil iedereen iets beloofd hebben.
// ════════════════════════════════════════════════════════════════════════════════════
export type Stand = 'adel' | 'kerk' | 'burgers' | 'boeren';
export type Macht = Stand | 'kroon';
export interface StandInfo { naam: string; icoon: string; kleur: string; tekst: string; /** Wat een tevreden stand oplevert, en een kwade kost. */ helpt: string; vraag: { naam: string; icoon: string; tekst: string } }
export const STANDINFO: Record<Stand, StandInfo> = {
  adel: { naam: 'Adel', icoon: 'e-ridder', kleur: '#9c3b34', tekst: 'Land, paarden en een lang geheugen.', helpt: 'Leger en opleiden', vraag: { naam: 'Roep de leenmannen op', icoon: 'trom', tekst: 'Acht maanden lang: leger +10%, opleiden twee keer zo snel' } },
  kerk: { naam: 'Kerk', icoon: 'geloof', kleur: '#7a5ea6', tekst: 'Bidt voor iedereen, en houdt bij wie er niet was.', helpt: 'Tevredenheid en rust in de provincies', vraag: { naam: 'Vraag een bijdrage', icoon: 'goud', tekst: 'De kerk geeft goud uit haar eigen kist' } },
  burgers: { naam: 'Burgers', icoon: 'economie', kleur: '#94661b', tekst: 'Kooplui en meesters. Ze rekenen alles na.', helpt: 'Handel en ambacht', vraag: { naam: 'Vraag een lening', icoon: 'bank', tekst: 'Nu goud, in twee jaar terug met rente' } },
  boeren: { naam: 'Boeren', icoon: 'graan', kleur: '#4d7a2c', tekst: 'Met velen, en ze staan vroeg op.', helpt: 'Oogst en bouwen', vraag: { naam: 'Vraag herendiensten', icoon: 'bouw', tekst: 'Een halfjaar lang: bouwen +50%, winning +20%, oogst −8%' } },
};
export const STANDLIJST = Object.keys(STANDINFO) as Stand[];
export const KROONKLEUR = '#2f5596';

type M = Wereld['mult'];
export interface Recht { stand: Stand; naam: string; icoon: string; tekst: string; plus: string; min: string; /** Wie dit niet leuk vindt. */ boos?: Stand; doe: (m: M, r: Rijk) => void }
export const RECHTEN = {
  tol: { stand: 'adel', naam: 'Eigen tolhekken', icoon: 'wegen', tekst: 'Edelen heffen tol op de wegen door hun land.', plus: 'Leger +6%', min: 'Belasting −6%', boos: 'burgers', doe: (m, r) => { r.legerMult += .06; m.belasting -= .06; } },
  jacht: { stand: 'adel', naam: 'Jachtrecht', icoon: 'hert', tekst: 'De bossen zijn van wie een paard en een hond heeft.', plus: 'Opleiden +20%', min: 'Winning −7%', boos: 'boeren', doe: m => { m.les += .2; m.winning -= .07; } },
  hoogambt: { stand: 'adel', naam: 'Hoge ambten', icoon: 'aanzien', tekst: 'Alleen wie van adel is, zit aan de raadstafel.', plus: 'Provincies rustiger, −5 onrust', min: 'Onderzoek −8%', doe: m => { m.kennis -= .08; } },
  tienden: { stand: 'kerk', naam: 'Eigen tienden', icoon: 'kerk', tekst: 'Een tiende van de oogst gaat naar de kerk, en die zorgt voor de zieken.', plus: 'Gezondheid +5%, tevredenheid +2%', min: 'Belasting −6%', boos: 'boeren', doe: m => { m.gezondheid += .05; m.tevreden += .02; m.belasting -= .06; } },
  scholen: { stand: 'kerk', naam: 'Toezicht op de scholen', icoon: 'boek', tekst: 'Priesters bepalen wat er in de les gebeurt.', plus: 'Onderzoek +10%', min: 'Ambacht −5%', doe: m => { m.kennis += .1; m.ambacht -= .05; } },
  gericht: { stand: 'kerk', naam: 'Kerkelijke rechtbank', icoon: 'brief', tekst: 'Over ziel en zonde oordeelt de bisschop zelf.', plus: 'Provincies rustiger, −6 onrust', min: 'Handel −5%', boos: 'burgers', doe: m => { m.handel -= .05; } },
  stadsrecht: { stand: 'burgers', naam: 'Stadsrechten', icoon: 'raadhuis', tekst: 'Een eigen rechtbank, een eigen zegel en een eigen mening.', plus: 'Handel +12%', min: 'Provincies onrustiger, +4 onrust', boos: 'adel', doe: m => { m.handel += .12; } },
  gildedwang: { stand: 'burgers', naam: 'Gildedwang', icoon: 'ambacht', tekst: 'Geen lid, geen werk.', plus: 'Ambacht +12%', min: 'Bouwen −10%', doe: m => { m.ambacht += .12; m.bouw -= .1; } },
  alleenhandel: { stand: 'burgers', naam: 'Alleenhandel overzee', icoon: 'compagnie', tekst: 'Eén groep kooplui mag varen, en deelt de winst met zichzelf.', plus: 'Verre reizen en posten brengen 20% meer op', min: 'Tevredenheid −2%', boos: 'boeren', doe: m => { m.tevreden -= .02; } },
  vrij: { stand: 'boeren', naam: 'Vrije boeren', icoon: 'ploeg', tekst: 'Wie zijn akker ploegt, mag hem ook verkopen.', plus: 'Oogst +10%', min: 'Opleiden −12%', boos: 'adel', doe: m => { m.voedsel += .1; m.les -= .12; } },
  gemeen: { stand: 'boeren', naam: 'Gemene gronden', icoon: 'schaapskooi', tekst: 'De weide is van iedereen, dus ook van de schapen van iedereen.', plus: 'Tevredenheid +3%', min: 'Winning −7%', doe: m => { m.tevreden += .03; m.winning -= .07; } },
  dienst: { stand: 'boeren', naam: 'Geen herendiensten', icoon: 'werk', tekst: 'Wie werkt, wordt betaald. Ook door de kroon.', plus: 'Tevredenheid +2%, −3 onrust', min: 'Bouwen −14%', boos: 'adel', doe: m => { m.tevreden += .02; m.bouw -= .14; } },
} satisfies Record<string, Recht>;
export type RechtId = keyof typeof RECHTEN;
export const RECHTLIJST = Object.keys(RECHTEN) as RechtId[];
export const recht = (k: RechtId): Recht => RECHTEN[k];
export const rechtenVan = (s: Stand) => RECHTLIJST.filter(k => RECHTEN[k].stand === s);

/** Hoe elke stand over de gekozen wegen denkt. */
const OVERWEG: Partial<Record<Weg, Partial<Record<Stand, number>>>> = {
  gilden: { burgers: 10, adel: -7 }, ridders: { adel: 11, burgers: -4, boeren: -5 }, abdijen: { kerk: 10, burgers: -5, boeren: 4 }, oosten: { burgers: 6, adel: 2 }, leger: { adel: -5, boeren: -3 }, steden: { burgers: 11, adel: -6 }, compagnie: { burgers: 10, kerk: -3 }, geloof: { kerk: 12, burgers: -3 },
  vorst: { adel: -10, burgers: -5, boeren: -4 }, rede: { kerk: -11, burgers: 5 }, vloot: { burgers: 5, adel: 3 }, volk: { boeren: 12, adel: -11, kerk: -2 }, stoom: { burgers: 6, boeren: -8 }, kanalen: { burgers: 7, boeren: 3 }, natie: { adel: 3, boeren: -5 },
};
const WEGTEKST: Partial<Record<Weg, string>> = { gilden: 'De gilden zitten in de raad', ridders: 'Land voor wie vecht', abdijen: 'De abdijen staan voorop', oosten: 'De blik op verre markten', leger: 'Een leger dat alleen naar de kroon luistert', steden: 'Rechten voor de steden', compagnie: 'De compagnie krijgt de ruimte', geloof: 'Eén geloof in het hele land', vorst: 'De vorst beslist alles zelf', rede: 'Geleerden mogen aan alles twijfelen', vloot: 'Alles voor de vloot', volk: 'Het volk stemt mee', stoom: 'Machines nemen het werk over', kanalen: 'Kanalen door het hele land', natie: 'Dienen onder één vlag' };
/** Mijlpalen uit de tijdlijn die nog doorwerken. */
const OVERTIJD: Record<string, Partial<Record<Stand, number>>> = { 'De nieuwe leer': { kerk: -15, burgers: 5 }, 'Het oude geloof': { kerk: 10 }, 'Vrije drukpers': { kerk: -5, burgers: 5 }, 'Verbod op drukken': { kerk: 6, burgers: -6 }, 'De grondwet': { burgers: 8, boeren: 8, adel: -8 }, 'Steden in de raad': { burgers: 8 }, 'Accijns op koffie': { burgers: -4 }, 'Stoom in de mijnen': { boeren: -4 } };

/** Iets dat gebeurd is en langzaam vergeten wordt. */
export interface Feit { s: Stand; tekst: string; n: number; van: number; duur: number }
/** Wat de kroon op de landdag beloofde. */
export interface Belofte { s: Stand; id: string; /** Stand van zaken toen. */ v: number; doel: number; sinds: number; tot: number }
interface Wens { id: string; s: Stand; icoon: string; titel: string; /** Wat de spreker zegt. */ tekst: string; mnd: number; als: (r: Rijk) => boolean; /** Meetpunt nu; de belofte onthoudt waar het begon. */ nu: (r: Rijk) => number; /** Hoeveel er vanaf het begin bij moet, of het vaste doel. */ doel: (r: Rijk) => number; vast?: boolean }
const tel = (r: Rijk, ...t: string[]) => { let n = 0; for (const g of r.w.gebouwen.values()) if (g.staat === 'klaar' && t.includes(g.type)) n++; return n; };
const verdragen = (r: Rijk) => r.vorsten().filter(h => h.band === 'handel' || h.band === 'verbond').length;
/** Uit elke stand een handvol wensen; welke er klinkt hangt af van hoe het land ervoor staat. */
export const WENSEN: Wens[] = [
  { id: 'land', s: 'adel', icoon: 'vlag', titel: 'Een nieuwe provincie', tekst: 'Mijn zoons zijn volwassen en er is geen kasteel meer vrij.', mnd: 48, als: r => r.w.soldaten > 60, nu: r => r.landen(0).length, doel: () => 1 },
  { id: 'burcht', s: 'adel', icoon: 'kasteel', titel: 'Een grotere burcht', tekst: 'Bij mijn neef drinken ze uit zilver. Hier trekt het.', mnd: 42, als: r => { const b = burchtstand(r); return b >= 0 && b < 2; }, nu: burchtstand, doel: () => 1 },
  { id: 'leger', s: 'adel', icoon: 'e-zwaard', titel: 'Een sterker leger', tekst: 'Er staan meer schapen op de muur dan soldaten.', mnd: 30, als: r => r.w.stat.soldatenCap > r.w.soldaten + 40, nu: r => Math.round(r.w.soldaten), doel: r => Math.max(24, Math.round(r.w.soldaten * .3 / 5) * 5) },
  { id: 'huwelijk', s: 'adel', icoon: 'ring', titel: 'Een huwelijk met een ander hof', tekst: 'Een bruiloft kost minder dan een oorlog, en er is taart.', mnd: 36, als: r => r.vorsten().some(h => !h.huwelijk && r.landen(h.id).length > 0), nu: r => r.vorsten().filter(h => h.huwelijk).length, doel: () => 1 },
  { id: 'kerk', s: 'kerk', icoon: 'kerk', titel: 'Een nieuw godshuis', tekst: 'Zondags staan ze tot op straat. Dat is mooi, behalve als het regent.', mnd: 36, als: r => (r.w.stat.dekking.geloof ?? 0) < .97, nu: r => tel(r, 'kapel', 'kerk', 'kathedraal'), doel: () => 1 },
  { id: 'kathedraal', s: 'kerk', icoon: 'kathedraal', titel: 'Een kathedraal', tekst: 'We hebben al een steen uitgezocht. Hij is groot.', mnd: 60, als: r => r.w.technieken.has('gotiek') && !tel(r, 'kathedraal'), nu: r => tel(r, 'kathedraal'), doel: () => 1 },
  { id: 'zieken', s: 'kerk', icoon: 'hospitaal', titel: 'Een hospitaal erbij', tekst: 'De broeders verzorgen er nu twee per bed.', mnd: 36, als: r => (r.w.stat.dekking.zorg ?? 0) < .9, nu: r => tel(r, 'hospitaal'), doel: () => 1 },
  { id: 'armen', s: 'kerk', icoon: 'duif', titel: 'Twee jaar brood voor de armen', tekst: 'Er staat iets over in het boek. Op bijna elke bladzijde.', mnd: 40, als: r => r.w.beleid.hulp < 1, nu: r => r.sd.duur.hulp, doel: () => 24 },
  { id: 'rust', s: 'kerk', icoon: 'geloof', titel: 'Twee jaar zonder oorlog', tekst: 'Laat de mensen eens een zomer thuis zijn.', mnd: 42, als: () => true, nu: r => r.sd.duur.vrede, doel: () => 24 },
  { id: 'verdrag', s: 'burgers', icoon: 'handel', titel: 'Een nieuw handelsverdrag', tekst: 'We hebben laken genoeg. We hebben alleen te weinig mensen die het aantrekken.', mnd: 36, als: r => verdragen(r) < r.vorsten().filter(h => r.landen(h.id).length).length, nu: verdragen, doel: () => 1 },
  { id: 'haven', s: 'burgers', icoon: 'haven', titel: 'Meer plaats aan de kade', tekst: 'Mijn schip lag drie weken te wachten. De kaas heeft het niet gehaald.', mnd: 36, als: () => true, nu: r => tel(r, 'haven', 'markt', 'compagnie'), doel: () => 1 },
  { id: 'lasten', s: 'burgers', icoon: 'belasting', titel: 'Twee jaar geen hoge belasting', tekst: 'Wij klagen niet. Wij rekenen alleen voor.', mnd: 40, als: r => r.w.beleid.belasting > 1, nu: r => r.sd.duur.lasten, doel: () => 24 },
  { id: 'reis', s: 'burgers', icoon: 'e-karveel', titel: 'Een reis voorbij de horizon', tekst: 'Er is een kaart. Aan de rand staat niets, en juist dat is interessant.', mnd: 40, als: r => tel(r, 'haven') > 0, nu: r => r.vr.gevaren, doel: () => 1 },
  { id: 'school', s: 'burgers', icoon: 'school', titel: 'Een school erbij', tekst: 'De nieuwe klerk schrijft een zeven waar een één hoort. Dat scheelt nogal.', mnd: 36, als: r => (r.w.stat.dekking.onderwijs ?? 0) < .9, nu: r => tel(r, 'school', 'universiteit', 'drukkerij'), doel: () => 1 },
  { id: 'schuren', s: 'boeren', icoon: 'graanschuur', titel: 'Eten voor vijf maanden in de schuren', tekst: 'Eén natte zomer, meer is er niet nodig. Vraag het mijn grootvader maar.', mnd: 30, als: r => r.w.stat.voedselMnd < 4.2, nu: r => r.w.stat.voedselMnd, doel: () => 5, vast: true },
  { id: 'huur', s: 'boeren', icoon: 'huis', titel: 'Twee jaar geen hoge lasten', tekst: 'De huur steeg, het dak lekt nog. Vroeger lekte het voor minder.', mnd: 40, als: r => r.w.beleid.huur > 1 || r.w.beleid.belasting > 1, nu: r => Math.min(r.sd.duur.lasten, r.sd.duur.huur), doel: () => 24 },
  { id: 'water', s: 'boeren', icoon: 'put', titel: 'Drie putten erbij', tekst: 'Mijn vrouw loopt een halfuur voor een emmer. Ik ook, maar zij zegt er wat van.', mnd: 30, als: r => (r.w.stat.dekking.water ?? 0) < .96, nu: r => tel(r, 'put', 'fontein'), doel: () => 3 },
  { id: 'land2', s: 'boeren', icoon: 'boerderij', titel: 'Twee nieuwe boerderijen', tekst: 'Er is grond genoeg. Hij ligt er alleen maar.', mnd: 36, als: () => true, nu: r => tel(r, 'boerderij'), doel: () => 2 },
  { id: 'feest', s: 'boeren', icoon: 'vermaak', titel: 'Een herberg erbij', tekst: 'In het dorp verderop hebben ze er twee. We willen niet opscheppen, maar we willen er ook twee.', mnd: 30, als: r => (r.w.stat.dekking.vermaak ?? 0) < .95, nu: r => tel(r, 'herberg'), doel: () => 1 },
];
export const wens = (id: string) => WENSEN.find(q => q.id === id)!;
function burchtstand(r: Rijk) { let n = -1; for (const g of r.w.gebouwen.values()) if (g.type === 'kasteel') n = Math.max(n, g.stand); return n; }

/** Zoveel mensen voor de standen zich ermee gaan bemoeien. */ export const MONDIG = 1500;
/** Maanden tussen twee landdagen. */ export const LANDDAG = 48;
const BOOS = 27, HOOG = 58, LAAG = 42;
export interface Schuld { rest: number; mnd: number }

export class Standen {
  /** Doen de standen al mee? Een gehucht heeft geen landdag. */ actief = false;
  gunst: Record<Stand, number> = { adel: 50, kerk: 50, burgers: 50, boeren: 50 };
  /** Aandeel in de macht, samen 100. */ macht: Record<Macht, number> = { kroon: 40, adel: 18, kerk: 14, burgers: 12, boeren: 16 };
  rechten: RechtId[] = []; feiten: Feit[] = []; belofte: Belofte | null = null; volgende = 0; schuld: Schuld | null = null;
  /** Maandnummer waarop een stand weer iets gevraagd kan worden. */ klaar: Partial<Record<Stand, number>> = {};
  /** Hoeveel maanden op rij iets geldt; wensen meten ermee. */ duur = { hulp: 0, vrede: 0, lasten: 0, huur: 0 };
  /** Maanden op rij onder de grens. */ private laag: Partial<Record<Stand, number>> = {}; private laatst = -99; /** Wat er nog aan het hof gevraagd moet worden. */ wacht: { soort: 'landdag' } | { soort: 'verzet'; s: Stand } | null = null; private provincies = -1; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x2b63); }
  private get w() { return this.r.w; }
  heeft(k: RechtId) { return this.rechten.includes(k); }

  // ─── Macht en gunst ───
  /** Waar de verdeling van de macht naartoe beweegt. */
  machtDoel(): Record<Macht, number> {
    const { r, w } = this, s = w.stat, t = r.tijdperk, K = r.koers, L = r.landen(0).length - 1, n = (x: Stand) => this.rechten.filter(k => RECHTEN[k].stand === x).length * 6, sold = w.soldaten / Math.max(300, s.bewoners) * 100;
    const m: Record<Macht, number> = { adel: Math.max(5, 15 - t * 1.4) + Math.min(14, L * 2.2) + Math.min(8, sold * 3) + n('adel') + (K.heeft('ridders') ? 6 : 0), kerk: Math.max(4, 11 - t * .9) + (s.dekking.geloof ?? 0) * 7 + tel(r, 'kathedraal') * 4 + r.k.eigenRelieken() * 1.5 + n('kerk') + (K.heeft('abdijen') ? 5 : 0) + (K.heeft('geloof') ? 5 : 0), burgers: 5 + t * 1.8 + Math.min(12, (tel(r, 'markt') + tel(r, 'haven') * 2) * .8) + verdragen(r) * 1.2 + tel(r, 'compagnie') * 5 + r.vr.posten.length * 1.5 + n('burgers') + (K.heeft('gilden') ? 4 : 0) + (K.heeft('steden') ? 5 : 0), boeren: 13 + Math.min(6, tel(r, 'boerderij') * .3) + n('boeren') + (K.heeft('volk') ? 8 : 0),
      kroon: 20 + Math.max(0, burchtstand(r)) * 5 + Math.min(12, w.aanzien / 24) + tel(r, 'raadhuis') * 3 + (K.heeft('vorst') ? 10 : 0) + (K.heeft('leger') ? 5 : 0) - this.rechten.length * 2 - r.d.wankel(0) * 14 };
    m.kroon = Math.max(6, m.kroon); let som = 0; for (const k in m) som += m[k as Macht]; for (const k in m) m[k as Macht] = m[k as Macht] / som * 100; return m;
  }
  /** Waarom deze stand zo over ons denkt. Iedereen begint bij vijftig. */
  redenen(s: Stand): Reden[] {
    const { r, w } = this, b = w.beleid, S = w.stat, R: Reden[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 1) R.push({ tekst, n: Math.round(n) }); }, oorlog = r.vorsten().filter(h => h.band === 'oorlog' && r.landen(h.id).length).length;
    const last = b.belasting - 1; zet(last > 0 ? 'Hoge belasting' : 'Lage belasting', -last * ({ adel: 16, kerk: 6, burgers: 24, boeren: 18 } as const)[s]);
    if (s === 'adel') { zet(b.hof ? 'Een hof om bij te horen' : 'Dunne soep aan het hof', [-9, 0, 9][b.hof]); zet('Land om te besturen', Math.min(10, (r.landen(0).length - 1) * 1.6)); zet('Een burcht om trots op te zijn', Math.max(0, burchtstand(r)) * 2.5); zet('Een vorst die zich nog moet bewijzen', -14 * r.d.wankel(0)); if (w.goud < 0) zet('De soldij blijft uit', -12); }
    if (s === 'kerk') { zet((S.dekking.geloof ?? 0) > .6 ? 'Een kerk in elke wijk' : 'Te weinig kerken', ((S.dekking.geloof ?? 0) - .6) * 22); zet('Brood voor de armen', [0, 5, 9][b.hulp] ?? 0); zet(b.dagen > 1 ? 'Er wordt op zondag gewerkt' : 'Heiligendagen zijn heilig', b.dagen > 1 ? -9 : b.dagen < 1 ? 5 : 0); zet('Relikwieën in onze hoede', Math.min(10, r.k.eigenRelieken() * 4)); zet('De kathedraal', tel(r, 'kathedraal') ? 6 : 0); if (r.tijdperk > 3) zet('Een eeuw van twijfel', -5); }
    if (s === 'burgers') { zet('Verdragen met andere landen', Math.min(8, verdragen(r) * 2)); zet((S.dekking.markt ?? 0) > .6 ? 'Een markt om de hoek' : 'Te weinig markten', ((S.dekking.markt ?? 0) - .6) * 13); zet('Oorlog is slecht voor de zaken', -oorlog * 5); if (r.o.blokkade) zet('De haven is geblokkeerd', -12); zet('Een raadhuis', tel(r, 'raadhuis') ? 5 : 0); if (b.hof > 1) zet('Een duur hof', -5); if (!b.hof) zet('Een zuinig hof', 3); zet('Posten overzee', Math.min(6, r.vr.posten.length * 2)); zet('Verre waren op tafel', w.stat.weelde * 4); }
    if (s === 'boeren') { zet(S.voedselMnd < 1.2 ? 'Honger' : 'Volle schuren', S.voedselMnd < 1.2 ? -(1.2 - S.voedselMnd) * 22 : S.voedselMnd > 3 ? 6 : 0); zet(b.huur > 1 ? 'Hoge huren' : 'Lage huren', -(b.huur - 1) * 16); zet(b.rantsoen > 1 ? 'Ruime rantsoenen' : 'Krappe rantsoenen', (b.rantsoen - 1) * 22); zet(b.dagen > 1 ? 'Geen dag rust' : 'Vrije dagen', b.dagen > 1 ? -11 : b.dagen < 1 ? 6 : 0); zet('Feesten in het dorp', b.feest * 4); zet('Zoons in het leger', -Math.min(12, Math.max(0, w.soldaten / Math.max(300, S.bewoners) - .008) * 420)); zet('Oorlog in het land', -oorlog * 3); const g = w.hh.vorig; if (g.gezinnen) zet('Gezinnen in nood', -Math.min(14, g.klas[0] / g.gezinnen * 60)); }
    /* aan een keuze van lang geleden is iedereen gewend */ const weg = r.koers.van(0); weg.forEach((k, i) => zet(WEGTEKST[k] ?? k, (OVERWEG[k]?.[s] ?? 0) * .62 ** (weg.length - 1 - i))); for (const l of r.tl.lopend) zet(l.naam, OVERTIJD[l.naam]?.[s] ?? 0);
    for (const k of this.rechten) { const q = recht(k); if (q.stand === s) zet(q.naam, 13); else if (q.boos === s) zet(`${q.naam} voor de ${STANDINFO[q.stand].naam.toLowerCase()}`, -7); }
    /* wie machtig wordt, wil dat ook op papier */ if (!this.rechten.some(k => RECHTEN[k].stand === s)) zet('Veel macht, geen enkel voorrecht', -Math.min(16, Math.max(0, this.macht[s] - 19) * 1.7));
    const nu = w.maandNr; for (const f of this.feiten) if (f.s === s) zet(f.tekst, f.n * clamp(1 - (nu - f.van) / f.duur, 0, 1)); return R.sort((x, y) => Math.abs(y.n) - Math.abs(x.n));
  }
  gunstDoel(s: Stand) { return clamp(50 + this.redenen(s).reduce((t, q) => t + q.n, 0), 0, 100); }
  /** Onthoud iets: `n` punten, dat over `duur` maanden wegzakt. */
  feit(s: Stand, tekst: string, n: number, duur = 36) { this.feiten = this.feiten.filter(f => f.s !== s || f.tekst !== tekst); this.feiten.push({ s, tekst, n, van: this.w.maandNr, duur }); if (this.actief) this.gunst[s] = clamp(this.gunst[s] + n * .5, 0, 100); }
  /** Eén woord voor hoe het ervoor staat. */
  stemming(s: Stand) { const g = this.gunst[s]; return g >= 75 ? 'Trouw' : g >= HOOG ? 'Tevreden' : g > LAAG ? 'Afwachtend' : g > BOOS ? 'Ontevreden' : 'Woedend'; }
  /** Wat de houding nu doet: −1 werkt tegen, +1 helpt, zwaarder naarmate de stand meer te zeggen heeft. */
  kracht(s: Stand) { if (!this.actief) return 0; const g = this.gunst[s], d = g > HOOG ? (g - HOOG) / (100 - HOOG) : g < LAAG ? (g - LAAG) / LAAG : 0; return d * clamp(this.macht[s] / 20, .5, 1.7); }
  /** Wat het gezag van de kroon doet met de belasting. */
  gezag() { return this.actief ? clamp((this.macht.kroon - 26) * .006, -.1, .12) : 0; }

  stad(m: M) {
    for (const k of this.rechten) recht(k).doe(m, this.r); if (!this.actief) return; const a = this.kracht('adel'), k = this.kracht('kerk'), b = this.kracht('burgers'), g = this.kracht('boeren');
    this.r.legerMult += a * .08; m.les += a * .14; m.tevreden += k * .025; m.handel += b * .14; m.ambacht += b * .07; m.voedsel += g * .1; m.bouw += g * .07; m.belasting += this.gezag();
  }
  /** De regels die het paneel laat zien: wat deze stand nu oplevert of kost. */
  effect(s: Stand): string { const k = this.kracht(s), p = (f: number, t: string) => { const n = Math.round(k * f * 100); return n ? `${t} ${n > 0 ? '+' : '−'}${Math.abs(n)}%` : ''; }; return (s === 'adel' ? [p(.08, 'Leger'), p(.14, 'opleiden')] : s === 'kerk' ? [p(.025, 'Tevredenheid'), Math.round(k * 5) ? `onrust ${k > 0 ? '−' : '+'}${Math.abs(Math.round(k * 5))}` : ''] : s === 'burgers' ? [p(.14, 'Handel'), p(.07, 'ambacht')] : [p(.1, 'Oogst'), p(.07, 'bouwen')]).filter(Boolean).join(', ') || 'Houdt zich op de vlakte'; }
  onrust(h: number): Reden[] { if (h) return []; const R: Reden[] = [], k = Math.round(this.kracht('kerk') * 5); if (k) R.push({ tekst: k > 0 ? 'De kerk preekt voor de kroon' : 'De kerk preekt tegen de kroon', n: -k }); if (this.heeft('hoogambt')) R.push({ tekst: 'De adel bestuurt mee', n: -5 }); if (this.heeft('gericht')) R.push({ tekst: 'De bisschop spreekt recht', n: -6 }); if (this.heeft('stadsrecht')) R.push({ tekst: 'Steden met een eigen mening', n: 4 }); if (this.heeft('dienst')) R.push({ tekst: 'Niemand hoeft gratis te werken', n: -3 }); return R; }

  // ─── Voorrechten ───
  magGeven(k: RechtId): string | null { if (!this.actief) return 'De standen doen nog niet mee'; if (this.heeft(k)) return 'Dit recht hebben ze al'; if (this.rechten.filter(q => RECHTEN[q].stand === RECHTEN[k].stand).length > 1) return 'Niet meer dan twee voorrechten per stand'; return null; }
  geef(k: RechtId): string | null { const f = this.magGeven(k); if (f) return f; const q = recht(k), I = STANDINFO[q.stand]; this.rechten.push(k); this.gunst[q.stand] = Math.min(100, this.gunst[q.stand] + 9); if (q.boos) this.gunst[q.boos] = Math.max(0, this.gunst[q.boos] - 4); this.w.meld('info', q.icoon, `${q.naam} voor de ${I.naam.toLowerCase()}`, `${q.plus}. ${q.min}.`); this.r.herreken(); this.r.versie++; return null; }
  magNemen(k: RechtId): string | null { if (!this.heeft(k)) return 'Dit recht is niet gegeven'; if (this.macht.kroon < this.macht[RECHTEN[k].stand]) return `De ${STANDINFO[RECHTEN[k].stand].naam.toLowerCase()} ${RECHTEN[k].stand === 'burgers' || RECHTEN[k].stand === 'boeren' ? 'zijn' : 'is'} machtiger dan de kroon`; return null; }
  neem(k: RechtId): string | null { const f = this.magNemen(k); if (f) return f; const q = recht(k); this.rechten = this.rechten.filter(o => o !== k); this.feit(q.stand, `${q.naam} afgepakt`, -28, 48); this.w.aanzien = Math.max(0, this.w.aanzien - 2); this.w.meld('let', q.icoon, `${q.naam} ingetrokken`, `De ${STANDINFO[q.stand].naam.toLowerCase()} ${q.stand === 'burgers' || q.stand === 'boeren' ? 'vergeten' : 'vergeet'} dit niet snel.`); this.r.herreken(); this.r.versie++; return null; }

  // ─── Iets vragen ───
  bijdrage() { return Math.round((this.macht.kerk * 9 + this.w.haarden * .055) * (1 + this.r.tijdperk * .35) / 10) * 10; }
  lening() { return Math.round(clamp(Math.max(this.w.inkomen * 2.4, this.w.haarden * .16), 300, 60000) / 50) * 50; }
  magVragen(s: Stand): string | null { if (!this.actief) return 'De standen doen nog niet mee'; const n = (this.klaar[s] ?? 0) - this.w.maandNr; if (n > 0) return `Weer mogelijk over ${n} ${n === 1 ? 'maand' : 'maanden'}`; if (this.gunst[s] < 45) return `Gunst van minstens 45 nodig, nu ${Math.round(this.gunst[s])}`; if (s === 'burgers' && this.schuld) return 'Betaal eerst de vorige lening af'; return null; }
  vraag(s: Stand): string | null {
    const f = this.magVragen(s); if (f) return f; const { r, w } = this; this.klaar[s] = w.maandNr + 30;
    if (s === 'adel') { r.tl.zet({ id: 'leenmannen', naam: 'De leenmannen zijn opgeroepen', icoon: 'trom', tot: w.maandNr + 8, m: { les: 1 }, leger: .1, goed: true }); w.meld('goed', 'trom', 'De leenmannen komen', 'Van elk kasteel komt een ruiter met drie knechten en een mening.'); }
    if (s === 'kerk') { const n = this.bijdrage(); w.ontvang('Bijdrage van de kerk', n); w.meld('goed', 'geloof', 'De kerk geeft', `${n} goud, geteld door zes monniken.`); }
    if (s === 'burgers') { const n = this.lening(); w.ontvang('Lening', n); this.schuld = { rest: Math.round(n * 1.15), mnd: 24 }; w.meld('goed', 'bank', 'De lening is rond', `${n} goud nu, ${Math.round(n * 1.15)} terug in twee jaar.`); }
    if (s === 'boeren') { r.tl.zet({ id: 'herendienst', naam: 'Herendiensten', icoon: 'bouw', tot: w.maandNr + 6, m: { bouw: .5, winning: .2, voedsel: -.08 }, goed: true }); w.meld('goed', 'bouw', 'De boeren komen helpen', 'Met schep, os en eigen brood. Een halfjaar lang gaat bouwen sneller.'); }
    this.feit(s, 'We vroegen om hulp', -13, 30); r.herreken(); r.versie++; return null;
  }

  // ─── De landdag ───
  /** De wens die elke stand nu op tafel legt. */
  wensVan(s: Stand): Wens | null { const L = WENSEN.filter(q => q.s === s && q.als(this.r)); return L.length ? L[Math.floor(this.w.maandNr / LANDDAG * 7 + s.length + (this.w.seed & 15)) % L.length] : null; }
  private landdag(): Gebeurtenis {
    const K: Keuze[] = []; for (const s of STANDLIJST) { const q = this.wensVan(s); if (!q) continue; const d = q.doel(this.r); K.push({ tekst: `${STANDINFO[s].naam}: ${q.titel.toLowerCase()}`, gevolg: `"${q.tekst}"<br>Binnen ${duurTekst(q.mnd)}${d > 1 && q.id === 'leger' ? `, ${d} man erbij` : ''}`, doe: () => this.beloof(q) }); }
    K.push({ tekst: 'Beloof niemand iets', gevolg: 'Alle standen −7 gunst, het gezag van de kroon groeit: +6 aanzien', doe: w => { w.aanzien += 6; for (const s of STANDLIJST) this.feit(s, 'De landdag liep op niets uit', -7, 30); } });
    return { id: 'landdag', titel: 'De landdag is bijeen', icoon: 'landdag', als: () => true, tekst: `Vier jaar lang spaarden ze hun klachten op, en nu zit de grote zaal vol. Alle standen willen iets anders. Aan een van hen kun je een belofte doen. Houd je die, dan vergeten ze dat niet. Houd je die niet, dan ook niet.`, keuzes: K };
  }
  beloof(q: Wens) { const v = q.nu(this.r), d = q.doel(this.r); this.belofte = { s: q.s, id: q.id, v: q.vast ? 0 : v, doel: q.vast ? d : v + d, sinds: this.w.maandNr, tot: this.w.maandNr + q.mnd }; this.feit(q.s, 'De kroon luistert', 7, 24); for (const s of STANDLIJST) if (s !== q.s) this.feit(s, 'Onze wens bleef liggen', -3, 24); this.w.meld('info', q.icoon, `Beloofd: ${q.titel.toLowerCase()}`, `De ${STANDINFO[q.s].naam.toLowerCase()} rekent erop, binnen ${duurTekst(q.mnd)}.`); this.r.versie++; }
  /** Hoe ver de belofte is: nu, doel, en maanden over. */
  voortgang(): { q: Wens; nu: number; doel: number; mnd: number } | null { const b = this.belofte; if (!b) return null; const q = wens(b.id), n = q.nu(this.r); return { q, nu: clamp(n - b.v, 0, b.doel - b.v), doel: b.doel - b.v, mnd: b.tot - this.w.maandNr }; }
  private belofteMaand() {
    const b = this.belofte; if (!b) return; const { w, r } = this, q = wens(b.id), I = STANDINFO[b.s], de = `De ${I.naam.toLowerCase()}`; if (b.id === 'land' && r.landen(0).length > b.v && b.doel > b.v + 1) b.doel = b.v + 1;
    if (q.nu(r) >= b.doel) { this.belofte = null; this.feit(b.s, 'De kroon hield woord', 24, 60); w.aanzien += 8; let gift = ''; if (b.s === 'adel') { r.tl.zet({ id: 'dankadel', naam: 'Dank van de adel', icoon: 'e-ridder', tot: w.maandNr + 24, m: { les: .2 }, leger: .05, goed: true }); gift = 'Twee jaar lang is het leger 5% sterker.'; } else if (b.s === 'kerk') { r.tl.zet({ id: 'dankkerk', naam: 'Dank van de kerk', icoon: 'geloof', tot: w.maandNr + 24, m: { tevreden: .03 }, goed: true }); gift = 'Twee jaar lang zijn de mensen tevredener.'; } else if (b.s === 'burgers') { const g = Math.round(clamp(w.inkomen * .8, 150, 20000) / 10) * 10; w.ontvang('Geschenken', g); gift = `Er staat een kist op tafel met ${g} goud.`; } else { const g = Math.round(clamp(w.haarden * .22, 60, 9000) / 10) * 10; w.stop('graan', g); gift = `Voor de poort staan karren met ${g} graan.`; } w.meld('goed', q.icoon, 'Belofte gehouden', `${q.titel}. ${de} ${b.s === 'burgers' || b.s === 'boeren' ? 'zijn' : 'is'} ons dankbaar. ${gift}`); w.gebeurtenissen.push({ soort: 'doel' }); r.versie++; }
    else if (w.maandNr >= b.tot) { this.belofte = null; this.feit(b.s, 'De kroon brak haar woord', -26, 60); w.aanzien = Math.max(0, w.aanzien - 6); w.meld('gevaar', q.icoon, 'Belofte gebroken', `${q.titel}: het kwam er niet van. ${de} ${b.s === 'burgers' || b.s === 'boeren' ? 'onthouden' : 'onthoudt'} het.`); r.versie++; }
    else if (b.tot - w.maandNr === 9) w.meld('let', q.icoon, 'De tijd dringt', `Nog negen maanden om onze belofte aan de ${I.naam.toLowerCase()} te houden: ${q.titel.toLowerCase()}.`);
  }

  // ─── Verzet ───
  private onrustigst(): Provincie | null { return this.r.landen(0).filter(p => p.id !== this.r.thuis.id && !this.r.h.h[p.id]?.opstand).sort((a, b) => b.onrust - a.onrust)[0] ?? null; }
  private verzet(s: Stand): Gebeurtenis {
    const { w, r } = this, prijs = Math.round(clamp(w.inkomen * .75 * clamp(this.macht[s] / 20, .6, 1.6), 200, 40000) / 10) * 10, vrij = rechtenVan(s).find(k => !this.magGeven(k)), mnd = (n: number) => w.maandNr + n, p = this.onrustigst(), sust = () => { this.feit(s, 'Er werd geluisterd', 20, 36); }, K: Keuze[] = [];
    if (vrij) { const q = recht(vrij); K.push({ tekst: `Geef ze ${q.naam.toLowerCase()}`, gevolg: `${q.plus}. ${q.min}`, doe: () => { this.geef(vrij); this.feit(s, 'Er werd geluisterd', 10, 30); } }); }
    if (s === 'adel') return { id: 'verzet-adel', icoon: 'e-ridder', als: () => true, titel: 'De adel zegt de trouw op', tekst: 'Zeven zegels onder één brief, en geen ervan is van ons. Ze komen niet meer aan het hof, ze sturen geen soldaten, en in de kastelen worden de poorten gesloten.', keuzes: [...K, { tekst: 'Koop hun trouw terug', gevolg: `−${prijs} goud`, kan: q => q.heeft(prijs), doe: q => { q.betaal('Geschenken', prijs); sust(); } }, { tekst: 'Laat ze maar komen', gevolg: p ? `Opstand in ${p.naam}, 8 maanden leger −12%` : '10 maanden leger −15%, opleiden veel trager', doe: () => { r.tl.zet({ id: 'verzet', naam: 'Muitende edelen', icoon: 'e-ridder', tot: mnd(p ? 8 : 10), m: { les: -.4 }, leger: p ? -.12 : -.15, goed: false }); if (p) { p.onrust = Math.max(p.onrust, 70); r.st.opstand(p); } this.feit(s, 'De kroon boog niet', 12, 24); } }] };
    if (s === 'kerk') return { id: 'verzet-kerk', icoon: 'geloof', als: () => true, titel: 'De kerken blijven dicht', tekst: 'Geen klokken, geen mis en geen begrafenissen. De bisschop laat weten dat dat aan ons ligt. De mensen staan voor een dichte deur en kijken naar de burcht.', keuzes: [...K, { tekst: 'Doe een grote schenking', gevolg: `−${prijs} goud`, kan: q => q.heeft(prijs), doe: q => { q.betaal('Geschenken', prijs); sust(); } }, { tekst: 'Dan maar zonder mis', gevolg: '10 maanden tevredenheid −6%, provincies onrust +12', doe: () => { for (const q of r.landen(0)) if (q.id !== r.thuis.id) q.onrust = Math.min(90, q.onrust + 12); r.tl.zet({ id: 'verzet', naam: 'Dichte kerkdeuren', icoon: 'geloof', tot: mnd(10), m: { tevreden: -.06 }, goed: false }); this.feit(s, 'De kroon boog niet', 12, 24); } }] };
    if (s === 'burgers') return { id: 'verzet-burgers', icoon: 'economie', als: () => true, titel: 'De luiken gaan dicht', tekst: 'Op de markt staat geen kraam. De gilden hebben besloten dat er niets verkocht wordt tot er met ze gepraat is, en ze hebben brood voor weken.', keuzes: [...K, { tekst: 'Verlaag de belasting', gevolg: w.beleid.belasting > .85 ? 'Belasting gaat een stap omlaag' : 'De belasting is al laag', kan: q => q.beleid.belasting > .85 ? null : 'De belasting is al laag', doe: q => { q.beleid.belasting = Math.max(.7, q.beleid.belasting > 1 ? 1 : .8); sust(); } }, { tekst: 'Breek de staking', gevolg: '7 maanden handel −40%, ambacht −20%', doe: () => { r.tl.zet({ id: 'verzet', naam: 'Dichte luiken', icoon: 'economie', tot: mnd(7), m: { handel: -.4, ambacht: -.2 }, goed: false }); this.feit(s, 'De kroon boog niet', 12, 24); } }] };
    const graan = Math.round(clamp(w.haarden * .3, 60, 12000) / 10) * 10; return { id: 'verzet-boeren', icoon: 'ploeg', als: () => true, titel: 'De zeisen blijven hangen', tekst: 'Het graan staat rijp en niemand gaat het land op. Op de dorpspomp hangt een briefje met drie eisen en elf spelfouten. De bedoeling is duidelijk.', keuzes: [...K, { tekst: 'Deel graan uit', gevolg: `−${graan} graan`, kan: q => q.heeft(0, { graan }), doe: q => { q.stop('graan', -graan); sust(); } }, { tekst: 'Stuur soldaten', gevolg: '6 maanden oogst −30%, tevredenheid −3%', doe: () => { r.tl.zet({ id: 'verzet', naam: 'Stakende boeren', icoon: 'ploeg', tot: mnd(6), m: { voedsel: -.3, tevreden: -.03 }, goed: false }); this.feit(s, 'De kroon boog niet', 12, 24); } }] };
  }
  /** Wat er aan het hof op antwoord wacht. */
  hof(): Gebeurtenis | null { const q = this.wacht; if (!q) return null; if (q.soort === 'verzet' && this.gunst[q.s] >= LAAG) { this.wacht = null; return null; } const g = q.soort === 'landdag' ? this.landdag() : this.verzet(q.s); return { ...g, keuzes: g.keuzes.map(k => ({ ...k, doe: (a, b) => { this.wacht = null; k.doe(a, b); } })) }; }

  // ─── Maand ───
  /** Vanaf nu praten de standen mee. */
  private begin(nog: number) { this.actief = true; this.volgende = this.w.maandNr + nog; Object.assign(this.macht, this.machtDoel()); for (const s of STANDLIJST) this.gunst[s] = clamp(this.gunstDoel(s), 40, 64); this.provincies = this.r.landen(0).length; }
  /** Een stad die er al staat, heeft allang een landdag. */ start() { if (this.w.stat.bewoners >= MONDIG) this.begin(14); }
  maand() {
    const { r, w } = this, nu = w.maandNr, b = w.beleid, vrede = !r.vorsten().some(h => h.band === 'oorlog' && r.landen(h.id).length); if (!this.actief) { if (w.stat.bewoners < MONDIG) return; this.begin(8); w.meld('info', 'landdag', 'De standen willen meepraten', 'Adel, kerk, burgers en boeren letten voortaan op wat de kroon doet. Kijk bij Rijk, Standen.'); r.versie++; return; }
    this.duur.hulp = b.hulp ? this.duur.hulp + 1 : 0; this.duur.vrede = vrede ? this.duur.vrede + 1 : 0; this.duur.lasten = b.belasting <= 1 ? this.duur.lasten + 1 : 0; this.duur.huur = b.huur <= 1 ? this.duur.huur + 1 : 0;
    this.feiten = this.feiten.filter(f => nu - f.van < f.duur); const L = r.landen(0).length; if (this.provincies >= 0 && L > this.provincies) { this.feit('adel', 'Nieuw land veroverd', 12, 60); this.feit('boeren', 'Weer een veldtocht', -3, 18); } else if (L < this.provincies) this.feit('adel', 'Land verloren', -14, 60); this.provincies = L;
    const D = this.machtDoel(); for (const k in D) this.macht[k as Macht] = lerp(this.macht[k as Macht], D[k as Macht], .12); for (const s of STANDLIJST) this.gunst[s] = clamp(lerp(this.gunst[s], this.gunstDoel(s), .09), 0, 100);
    if (this.schuld) { const q = this.schuld, n = Math.min(q.rest, Math.ceil(q.rest / Math.max(1, q.mnd))); w.betaal('Aflossing', n); q.rest -= n; q.mnd--; if (q.rest <= 0) { this.schuld = null; this.feit('burgers', 'De kroon betaalt haar schulden', 8, 36); w.meld('goed', 'bank', 'De lening is afgelost', 'De burgers hebben het laatste goud drie keer geteld. Het klopte.'); } }
    this.belofteMaand(); if (nu >= this.volgende && !this.belofte) { this.volgende = nu + LANDDAG; this.wacht = { soort: 'landdag' }; }
    for (const s of STANDLIJST) { this.laag[s] = this.gunst[s] < BOOS ? (this.laag[s] ?? 0) + 1 : 0; if (this.laag[s] === 2) w.meld('let', STANDINFO[s].icoon, `De ${STANDINFO[s].naam.toLowerCase()} ${s === 'burgers' || s === 'boeren' ? 'zijn' : 'is'} woedend`, `${this.kern(s)} Dit loopt uit op verzet.`); if (this.laag[s]! > 4 && nu - this.laatst > 20 && !this.wacht && this.rng.next() < .2) { this.laatst = nu; this.wacht = { soort: 'verzet', s }; } }
  }
  /** De zwaarste grief in één zin. */
  kern(s: Stand) { const q = this.redenen(s).filter(o => o.n < -2).slice(0, 2).map(o => o.tekst.toLowerCase()); return q.length ? `De grootste grieven: ${q.join(' en ')}.` : 'Er is geen groot verwijt.'; }
  naarJson() { const f = <T extends string>(o: Record<T, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v as number).toFixed(2)])) as Record<T, number>; return { actief: this.actief, gunst: f(this.gunst), macht: f(this.macht), rechten: this.rechten, feiten: this.feiten, belofte: this.belofte, volgende: this.volgende, schuld: this.schuld, klaar: this.klaar, duur: this.duur, laag: this.laag, laatst: this.laatst, wacht: this.wacht, provincies: this.provincies }; }
  vanJson(j?: ReturnType<Standen['naarJson']>) { this.rng = new Rng(this.w.seed ^ 0x2b63 ^ this.w.tel); if (!j) return; Object.assign(this, { actief: j.actief, gunst: { ...this.gunst, ...j.gunst }, macht: { ...this.macht, ...j.macht }, rechten: j.rechten.filter(k => k in RECHTEN), feiten: j.feiten, belofte: j.belofte && WENSEN.some(q => q.id === j.belofte!.id) ? j.belofte : null, volgende: j.volgende, schuld: j.schuld, klaar: j.klaar, duur: { ...this.duur, ...j.duur }, laag: j.laag, laatst: j.laatst, wacht: j.wacht, provincies: j.provincies }); }
}
export const duurTekst = (m: number) => m % 12 === 0 ? `${m / 12} jaar` : m > 24 ? `${Math.floor(m / 12)}½ jaar` : `${m} maanden`;

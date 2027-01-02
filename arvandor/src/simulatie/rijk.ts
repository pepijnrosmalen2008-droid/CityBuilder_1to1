import { STIJLDOEL, STIJLSTAP, verbouw } from '../core/stijl';
import { info } from '../core/gebouwen';
import type { Goed } from '../core/goederen';
import { Continent } from '../core/continent';
import { kiesThuis, maakLandkaart, Vlak } from '../core/landkaart';
import { lerp } from '../core/math';
import { deel, troepLijst, troepTel } from '../core/eenheden';
import { hash01, hash32, Rng } from '../core/rng';
import { TIJDPERKEN, eeuwVan } from '../core/tijdperken';
import { GEBEURTENISSEN, Gebeurtenis } from './gebeurtenissen';
import { Handel, TOL } from './handel';
import { Ambten } from './ambten';
import { Huurlingen } from './huurlingen';
import { Speurders } from './speurders';
import { Zicht } from './zicht';
import { Afkomst } from './afkomst';
import { Forten } from './forten';
import { Geheugen } from './geheugen';
import { Levensloop } from './levensloop';
import { Veldgrond } from './veldgrond';
import { Conjunctuur } from './conjunctuur';
import { Landweer } from './landweer';
import { Stadslot } from './stadslot';
import { Brandschat } from './brandschat';
import { Torens } from './torens';
import { Thuisfront } from './thuisfront';
import type { Groei } from './nederzetting';
import { Kroon } from './kroon';
import { Leerplaats } from './leerplaats';
import { Belegering } from './beleg';
import { Oorlog, ZEENAMEN } from './oorlog';
import { Proviand } from './proviand';
import { Plan, Raad, LEEG } from './raad';
import { Dynastie } from './dynastie';
import type { Telg } from './dynastie';
import { Koers } from './koers';
import { Standen } from './standen';
import { VOORVALLEN } from './voorvallen';
import { Verreis } from './verreis';
import { Tijdlijn } from './tijdlijn';
import { AARDBAND, Staatkunde, VRIJLANDERS } from './staatkunde';
import type { Aanpak, Rol, Werk } from './bouwplan';
import { Stadsbouw } from './stadsbouw';
import { Veldtocht } from './veldtocht';
import { toestandThuis, type Viering } from './tafereel';
import { MAAND, Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// HET RIJK: provincies, buurvorsten, legers, techniek en doelen
// Loopt mee op dezelfde klok als de stad en grijpt via w.mult, soldaten en voorraad op haar in.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Provincie extends Vlak { naam: string; eigenaar: number; bevolking: number; welvaart: number; garnizoen: number; fort: number; goed: Goed; onrust: number; bezetTot: number; /** Alles wat er in het stadje gebouwd is, op volgorde. */ bouw?: string; /** Alle bouwplaatsen van nu, op volgorde van beginnen. */ werken?: Werk[]; /** Plattegrond van de stad (stadsvormen.ts); steden uit oude spellen hebben er geen. */ plat?: string; /** Waar deze stad voor dient. */ rol?: Rol; /** Bouwstijl van het stadje, 0 tot 3 (core/stijl.ts). */ stijl?: number; /** Hoe de stad haar grond vult. */ groei?: Groei }
export type Band = 'vrede' | 'handel' | 'verbond' | 'oorlog';
export interface Huis { /** Nieuwe ideeën sinds de vorige tijd: bij 1 is het huis klaar voor de volgende. */ vooruit?: number; id: number; naam: string; vorst: string; titel: string; kleur: string; teken: string; aard: 'krijgshaftig' | 'handelsgeest' | 'vroom' | 'sluw' | 'eigen'; relatie: number; band: Band; huwelijk: boolean; bestandTot: number; oorlogsstand: number; hoofd: number; /** Hoe deze vorst zijn rijk opbouwt, en tot welke maand. */ aanpak?: Aanpak; aanpakTot?: number; /** Eigen moeilijkheid, als die afwijkt van de rest: bouwkunst en strijdlust. */ opbouw?: number; fel?: number; /** Schatkist en tijdperk van een ander huis. */ goud?: number; eeuw?: number; /** Wij laten hun kooplui niet meer toe. */ embargo?: boolean; /** Geen vorstenhuis maar boeren in opstand. */ opstand?: boolean; /** Wat dit huis wil en hoe ver het daarmee is. */ plan?: Plan; /** Leenheer: aan wie het trouw heeft gezworen. */ /** Maand van de eed aan de leenheer. */ eed?: number; leen?: number; /** Maanden gebouwd aan een wonder, en maanden dat het staat. */ werf?: number; wonder?: number; /** Maanden met alle relikwieën. */ reliek?: number; sindsOorlog?: number; /** Laatste vredesaanbod (maandnummer), en tot wanneer ze niet willen praten. */ aanbod?: number; /** Hoe vaak wij hun vredesbode wegstuurden. */ nee?: number; praatTot?: number }
export interface Techniek { id: string; naam: string; tijdperk: number; kosten: number; eist: string[]; tekst: string; icoon: string; doe: (m: Wereld['mult'], r: Rijk) => void }
export { EIND, JAREN, LAATSTE, TIJDPERKEN } from '../core/tijdperken';
export const TECHNIEKEN: Techniek[] = [
  { id: 'drieslag', naam: 'Drieslagstelsel', tijdperk: 0, kosten: 22, eist: [], tekst: 'Voedsel +15%', icoon: 'graan', doe: m => { m.voedsel += .15; } },
  { id: 'gilden', naam: 'Gilden', tijdperk: 0, kosten: 26, eist: [], tekst: 'Ambacht +20%', icoon: 'ambacht', doe: m => { m.ambacht += .2; } },
  { id: 'steenbouw', naam: 'Steenhouwerij', tijdperk: 0, kosten: 30, eist: [], tekst: 'Winning +20%, bouwen +10%', icoon: 'steen', doe: m => { m.winning += .2; m.bouw += .1; } },
  { id: 'malien', naam: 'Maliënkolder', tijdperk: 0, kosten: 34, eist: [], tekst: 'Opent de koninklijke garde, leger +8%', icoon: 'schild', doe: (_, r) => { r.legerMult += .08; } },
  { id: 'stijgbeugel', naam: 'Stijgbeugel en lans', tijdperk: 0, kosten: 38, eist: [], tekst: 'Opent ridders en bogenruiters', icoon: 'e-ridder', doe: () => {} },
  { id: 'scheepsbouw', naam: 'Scheepsbouw', tijdperk: 0, kosten: 36, eist: [], tekst: 'Opent de scheepswerf: galei, kogge, transport en brander', icoon: 'e-kogge', doe: () => {} },
  { id: 'ploeg', naam: 'Zware ploeg', tijdperk: 0, kosten: 48, eist: ['drieslag'], tekst: 'Voedsel +15%', icoon: 'ploeg', doe: m => { m.voedsel += .15; } },
  { id: 'rentmeester', naam: 'Rentmeesters', tijdperk: 0, kosten: 52, eist: ['gilden'], tekst: 'Belasting +10%', icoon: 'goud', doe: m => { m.belasting += .1; } },
  { id: 'gotiek', naam: 'Gotische bouwkunst', tijdperk: 1, kosten: 145, eist: ['steenbouw'], tekst: 'Opent de kathedraal, bouwen +15%', icoon: 'kathedraal', doe: m => { m.bouw += .15; } },
  { id: 'scholastiek', naam: 'Scholastiek', tijdperk: 1, kosten: 170, eist: ['rentmeester'], tekst: 'Opent de universiteit, kennis +20%', icoon: 'boek', doe: m => { m.kennis += .2; } },
  { id: 'hanze', naam: 'Hanzeverbond', tijdperk: 1, kosten: 180, eist: ['gilden'], tekst: 'Handel +35%', icoon: 'schip', doe: m => { m.handel += .35; } },
  { id: 'kruisboog', naam: 'Kruisboog', tijdperk: 1, kosten: 180, eist: ['malien'], tekst: 'Opent kruisboogschutters, muren sterker', icoon: 'e-kruisboog', doe: (_, r) => { r.muurMult += .25; } },
  { id: 'piekenhaag', naam: 'Piekenhaag', tijdperk: 1, kosten: 155, eist: ['malien'], tekst: 'Opent piekeniers, leger +5%', icoon: 'e-piek', doe: (_, r) => { r.legerMult += .05; } },
  { id: 'belegering', naam: 'Belegeringskunst', tijdperk: 1, kosten: 190, eist: ['steenbouw'], tekst: 'Opent de katapult en de blijde', icoon: 'e-blijde', doe: () => {} },
  { id: 'geneeskunst', naam: 'Geneeskunst', tijdperk: 1, kosten: 230, eist: ['scholastiek'], tekst: 'Gezondheid +12%, pest minder dodelijk', icoon: 'zorg', doe: m => { m.gezondheid += .12; } },
  { id: 'wissel', naam: 'Wisselbrieven', tijdperk: 1, kosten: 250, eist: ['hanze'], tekst: 'Belasting +10%, handel +15%', icoon: 'brief', doe: m => { m.belasting += .1; m.handel += .15; } },
  { id: 'boekdruk', naam: 'Boekdrukkunst', tijdperk: 2, kosten: 380, eist: ['scholastiek'], tekst: 'Opent de drukkerij, kennis +40%', icoon: 'boek', doe: m => { m.kennis += .4; } },
  { id: 'buskruit', naam: 'Buskruit', tijdperk: 2, kosten: 440, eist: ['kruisboog'], tekst: 'Opent haakbusschutters en de bombarde, leger +8%', icoon: 'e-bombarde', doe: (_, r) => { r.legerMult += .08; } },
  { id: 'karveel', naam: 'Karveel', tijdperk: 2, kosten: 420, eist: ['wissel'], tekst: 'Handel +40%, opent het oorlogskarveel', icoon: 'e-karveel', doe: m => { m.handel += .4; } },
  { id: 'kraak', naam: 'Kraak', tijdperk: 2, kosten: 545, eist: ['karveel', 'buskruit'], tekst: 'Opent de kraak, een drijvende vesting', icoon: 'e-kraak', doe: () => {} },
  { id: 'kunst', naam: 'Schone kunsten', tijdperk: 2, kosten: 525, eist: ['boekdruk'], tekst: 'Tevredenheid +6%, aanzien +25', icoon: 'kunst', doe: m => { m.tevreden += .06; } },
  { id: 'kompas', naam: 'Zeekaarten en kompas', tijdperk: 3, kosten: 715, eist: ['karveel'], tekst: 'Handel +25%', icoon: 'schip', doe: m => { m.handel += .25; } },
  { id: 'musket', naam: 'Musket', tijdperk: 3, kosten: 750, eist: ['buskruit'], tekst: 'Opent musketiers, leger +6%', icoon: 'e-musket', doe: (_, r) => { r.legerMult += .06; } },
  { id: 'polder', naam: 'Droogmakerijen', tijdperk: 3, kosten: 780, eist: ['ploeg'], tekst: 'Voedsel +20%', icoon: 'water', doe: m => { m.voedsel += .2; } },
  { id: 'bastion', naam: 'Vestingbouw', tijdperk: 3, kosten: 815, eist: ['buskruit', 'steenbouw'], tekst: 'Lage wallen met punten: muren veel sterker', icoon: 'muur', doe: (_, r) => { r.muurMult += .35; } },
  { id: 'veldgeschut', naam: 'Veldgeschut', tijdperk: 3, kosten: 885, eist: ['musket'], tekst: 'Opent het veldkanon', icoon: 'e-veldkanon', doe: () => {} },
  { id: 'compagnieen', naam: 'Compagnieën', tijdperk: 3, kosten: 920, eist: ['kompas'], tekst: 'Opent de handelscompagnie, handel +10%', icoon: 'compagnie', doe: m => { m.handel += .1; } },
  { id: 'wisselbank', naam: 'Wisselbank', tijdperk: 3, kosten: 950, eist: ['wissel'], tekst: 'Belasting +12%', icoon: 'bank', doe: m => { m.belasting += .12; } },
  { id: 'wetenschap', naam: 'De proef op de som', tijdperk: 4, kosten: 1290, eist: ['boekdruk'], tekst: 'Opent de sterrenwacht, kennis +35%', icoon: 'sterrenwacht', doe: m => { m.kennis += .35; } },
  { id: 'bajonet', naam: 'Bajonet', tijdperk: 4, kosten: 1345, eist: ['musket'], tekst: 'Opent dragonders, leger +8%', icoon: 'e-dragonder', doe: (_, r) => { r.legerMult += .08; } },
  { id: 'vierslag', naam: 'Vierslagstelsel', tijdperk: 4, kosten: 1400, eist: ['polder'], tekst: 'Klaver en rapen op rust: voedsel +25%', icoon: 'graan', doe: m => { m.voedsel += .25; } },
  { id: 'inenting', naam: 'Inenting', tijdperk: 4, kosten: 1455, eist: ['geneeskunst'], tekst: 'Gezondheid +14%', icoon: 'zorg', doe: m => { m.gezondheid += .14; } },
  { id: 'linieschip', naam: 'Linieschip', tijdperk: 4, kosten: 1570, eist: ['kraak'], tekst: 'Opent het linieschip met drie dekken geschut', icoon: 'e-linie', doe: () => {} },
  { id: 'staatsbank', naam: 'Staatsbank', tijdperk: 4, kosten: 1680, eist: ['wisselbank'], tekst: 'Belasting +10%, handel +15%', icoon: 'economie', doe: m => { m.belasting += .1; m.handel += .15; } },
  { id: 'cokes', naam: 'IJzer uit cokes', tijdperk: 5, kosten: 1825, eist: ['wetenschap'], tekst: 'Opent de hoogoven, bouwen +15%', icoon: 'hoogoven', doe: m => { m.bouw += .15; } },
  { id: 'stoom', naam: 'Stoommachine', tijdperk: 5, kosten: 1970, eist: ['wetenschap'], tekst: 'Winning +30%, ambacht +15%', icoon: 'stoom', doe: m => { m.winning += .3; m.ambacht += .15; } },
  { id: 'kanalen', naam: 'Kanalen en straatwegen', tijdperk: 5, kosten: 1970, eist: ['staatsbank'], tekst: 'Handel +35%, bouwen +10%', icoon: 'wegen', doe: m => { m.handel += .35; m.bouw += .1; } },
  { id: 'exercitie', naam: 'Exercitie', tijdperk: 5, kosten: 2065, eist: ['bajonet'], tekst: 'Drie salvo\'s per minuut: leger +12%', icoon: 'e-musket', doe: (_, r) => { r.legerMult += .12; } },
  { id: 'spinmachine', naam: 'Spinmachine', tijdperk: 5, kosten: 2160, eist: ['stoom'], tekst: 'Opent de spinnerij, ambacht +20%', icoon: 'spinnerij', doe: m => { m.ambacht += .2; } },
  { id: 'rechten', naam: 'Rechten van de burger', tijdperk: 5, kosten: 2255, eist: ['wetenschap'], tekst: 'Tevredenheid +6%, belasting +6%', icoon: 'brief', doe: m => { m.tevreden += .06; m.belasting += .06; } },
];
export interface Doel { id: string; titel: string; uitleg: string; meet: (w: Wereld, r: Rijk) => [number, number]; beloning: { goud?: number; aanzien?: number; hout?: number; steen?: number } }
const tel = (w: Wereld, t: string, klaar = true) => { let n = 0; for (const g of w.gebouwen.values()) if (g.type === t && (!klaar || g.staat === 'klaar')) n++; return n; };
/** Stap voor stap de eerste jaren door (nieuw rijk). */
export const LEERDOELEN: Doel[] = [
  { id: 'l1', titel: 'Leg een weg aan', uitleg: 'Kies Wegen en teken een nieuwe straat vanaf het dorp.', meet: (w, r) => [Math.max(0, w.net.wegen.size - r.beginWegen), 4], beloning: { goud: 60 } },
  { id: 'l2', titel: 'Wijs woonkavels aan', uitleg: 'Kies Kavels en schilder langs de weg. Huizen groeien daar vanzelf.', meet: (w, r) => [Math.max(0, tel(w, 'huis', false) - r.beginHuizen), 5], beloning: { hout: 60 } },
  { id: 'l3', titel: 'Bouw een tweede boerderij', uitleg: 'Vruchtbare grond kleurt groen als je de boerderij kiest.', meet: w => [tel(w, 'boerderij'), 2], beloning: { goud: 120 } },
  { id: 'l4', titel: 'Van graan tot brood', uitleg: 'Bouw een molen en wijs een ambachtskavel aan voor een bakkerij.', meet: w => [Math.min(1, tel(w, 'molen')) + Math.min(1, tel(w, 'bakkerij')), 2], beloning: { goud: 150 } },
  { id: 'l5', titel: 'Geef het dorp een kapel', uitleg: 'Geloof maakt inwoners tevreden en laat huizen doorgroeien.', meet: w => [tel(w, 'kapel') + tel(w, 'kerk'), 1], beloning: { steen: 60 } },
  { id: 'l6', titel: '1.000 inwoners', uitleg: 'Meer woonkavels, werk en genoeg eten.', meet: w => [w.stat.bewoners, 1000], beloning: { goud: 300, aanzien: 3 } },
  { id: 'l7', titel: 'Win steen', uitleg: 'Zoek rotsige heuvels voor een steengroeve.', meet: w => [tel(w, 'steengroeve'), 1], beloning: { goud: 150 } },
  { id: 'l8', titel: 'Tien ambachtshuizen', uitleg: 'Water en een markt dichtbij laten hutten uitgroeien.', meet: w => [w.stat.huizen[1] + w.stat.huizen[2] + w.stat.huizen[3], 10], beloning: { goud: 250 } },
  { id: 'l9', titel: 'Een muur om je stad', uitleg: 'Kies Verdediging, dan Palissade (goedkoop) of Stadsmuur, en sluit de ring.', meet: w => [w.muren.some(m => m.dicht) ? 1 : 0, 1], beloning: { goud: 300, aanzien: 4 } },
  { id: 'l10', titel: 'Stenen burcht', uitleg: 'Klik je burcht aan en breid haar uit.', meet: w => [Math.min(1, Math.max(0, ...[...w.gebouwen.values()].filter(g => g.type === 'kasteel').map(g => g.stand))), 1], beloning: { goud: 500, aanzien: 8 } },
  { id: 'l12', titel: 'Vijftig man onder de wapenen', uitleg: 'Klik je burcht aan en leid speerdragers op. Het zijn je eigen inwoners: kijk of er genoeg handen overblijven.', meet: (_, r) => [Math.round(r.w.soldaten), 50], beloning: { goud: 300, aanzien: 3 } },
  { id: 'l11', titel: '4.000 inwoners', uitleg: 'Je dorp wordt een stad.', meet: w => [w.stat.bewoners, 4000], beloning: { goud: 700, aanzien: 6 } },
];
export const GROTE_DOELEN: Doel[] = [
  { id: 'g1', titel: 'Bouw een universiteit', uitleg: 'Ontdek eerst de scholastiek.', meet: w => [tel(w, 'universiteit'), 1], beloning: { goud: 1500, aanzien: 15 } },
  { id: 'g2', titel: 'Groei naar 50.000 inwoners', uitleg: 'Nieuwe wijken, werk en voldoende voedsel.', meet: w => [w.stat.bewoners, 50000], beloning: { goud: 4000, aanzien: 25 } },
  { id: 'g3', titel: 'Bouw 3 handelshavens', uitleg: 'Aan diep water, met een weg erheen.', meet: w => [tel(w, 'haven'), 3], beloning: { goud: 1200, aanzien: 8 } },
  { id: 'g4', titel: 'Verover of verbind alle buren', uitleg: 'Sluit een verbond met elk vorstenhuis of neem hun land in.', meet: (_, r) => { const h = r.vorsten(); return [h.filter(q => q.band === 'verbond' || !r.landen(q.id).length).length, h.length]; }, beloning: { goud: 6000, aanzien: 60 } },
  { id: 'g5', titel: 'Voltooi de kathedraal', uitleg: 'Een bouwwerk van generaties. Vraagt gotische bouwkunst.', meet: w => [tel(w, 'kathedraal'), 1], beloning: { goud: 1500, aanzien: 20 } },
  { id: 'g7', titel: 'Heers op zee', uitleg: 'Bouw een scheepswerf en breng tien schepen in de vaart.', meet: (_, r) => [r.schepen(), 10], beloning: { goud: 2000, aanzien: 15 } },
  { id: 'g8', titel: 'Win acht provincies', uitleg: 'Verover ze te land of vanaf zee.', meet: (_, r) => [r.landen(0).length, 8], beloning: { goud: 3000, aanzien: 30 } },
  { id: 'g6', titel: 'Bereik de renaissance', uitleg: 'Ga in je burcht het volgende tijdperk in, na vijf ontdekkingen.', meet: (_, r) => [r.tijdperk, 2], beloning: { goud: 2500, aanzien: 25 } },
  { id: 'g9', titel: 'Sticht een handelscompagnie', uitleg: 'Ga de tijd van ontdekkingen in en ontdek de compagnieën.', meet: w => [tel(w, 'compagnie'), 1], beloning: { goud: 4000, aanzien: 30 } },
  { id: 'g10', titel: 'Bouw een sterrenwacht', uitleg: 'Vraagt de proef op de som, uit de verlichting.', meet: w => [tel(w, 'sterrenwacht'), 1], beloning: { goud: 5000, aanzien: 30 } },
  { id: 'g11', titel: 'Laat de eerste fabriek draaien', uitleg: 'Een spinnerij of hoogoven, in de vroege industrie.', meet: w => [Math.min(1, tel(w, 'spinnerij') + tel(w, 'hoogoven')), 1], beloning: { goud: 8000, aanzien: 40 } },
];

const NAMEN = ['Steenpoort', 'Goudveste', 'Ravenmoer', 'Zilverdal', 'Eikenrode', 'Wolfsheide', 'Hoogmark', 'Kraaienbos', 'Zoutmonde', 'IJzerberg', 'Lindehof', 'Vossendaal', 'Grauwburg', 'Roodenstein', 'Meerwijk', 'Doornveld', 'Adelaar', 'Koudemere', 'Zonnedal', 'Broekland', 'Hertenkamp', 'Winterveen', 'Strandhoek', 'Molenrade'];
export const HUIZEN: Omit<Huis, 'id' | 'relatie' | 'band' | 'huwelijk' | 'bestandTot' | 'oorlogsstand' | 'hoofd'>[] = [
  { naam: 'Arvandor', vorst: 'Reinoud', titel: 'Koning', kleur: '#2f5596', teken: 'leeuw', aard: 'eigen' },
  { naam: 'Valmeren', vorst: 'Isabeau', titel: 'Hertogin', kleur: '#8f2f2b', teken: 'draak', aard: 'krijgshaftig' },
  { naam: 'Lysoord', vorst: 'Matteo', titel: 'Doge', kleur: '#2f8478', teken: 'schip', aard: 'handelsgeest' },
  { naam: 'Doornwoud', vorst: 'Hroald', titel: 'Graaf', kleur: '#4c7434', teken: 'hert', aard: 'sluw' },
  { naam: 'Oostmark', vorst: 'Adelheid', titel: 'Keizerin', kleur: '#6a4788', teken: 'adelaar', aard: 'vroom' },
  { naam: 'Haldaan', vorst: 'Sigmar', titel: 'Vorst', kleur: '#b5752a', teken: 'beer', aard: 'krijgshaftig' },
];
const BASIS = AARDBAND;

/** Laat lege vakjes aan het eind weg uit een opgeslagen rij; bij het laden zijn ze dan gewoon leeg. */
const kort = <T,>(q: T[]) => { let n = q.length; while (n && q[n - 1] == null) n--; return q.slice(0, n); };
export class Rijk {
  /** Pas waar als alles staat: een spel dat geladen wordt, viert zijn tijdperk niet nog een keer. */ private wakker = false; prov: Provincie[] = []; huizen: Huis[] = []; o: Oorlog; /** Muren breken, burchten slopen, steden uithongeren. */ bl: Belegering; /** Legers die huizen slopen en verbranden. */ bs: Brandschat; /** Torens die terugschieten. */ tw: Torens; k: Kroon; /** Hoe de steden van het rijk groeien. */ b: Stadsbouw; /** Voorraden, karavanen en koopvaarders. */ h: Handel; /** Trouw, onrust en relaties. */ st: Staatkunde; /** Waar de legers van eten. */ pv: Proviand; /** Opleiden: per gebouw, met echte inwoners. */ l: Leerplaats; /** Priesters, geleerden, gezanten en aanvoerders. */ a: Ambten; /** De vorstenfamilies. */ d: Dynastie; /** De weg die elk rijk gekozen heeft. */ koers: Koers; /** Mijlpalen op vaste jaren, en de kroniek. */ tl: Tijdlijn; /** Adel, kerk, burgers en boeren. */ sd: Standen; /** Schepen voorbij de horizon, en de posten daar. */ vr: Verreis; /** Plannen van de andere vorsten en de onderhandelingen. */ raad: Raad; /** Vrije compagnieën die werk zoeken. */ hu: Huurlingen; /** Wie wat ziet, en wat we van de rest nog weten. */ z: Zicht; /** Wat de andere vorsten van ons weten, en hun ruiters die gaan kijken. */ sp: Speurders; /** Forten in het veld, van ons en van de anderen. */ f: Forten; /** Van welk volk elk rijk is, en wat dat doet. */ af: Afkomst; /** Waarom steden groeien en leeglopen, en wat pest en misoogst doen. */ lv: Levensloop; /** Wat steden en huizen generaties lang onthouden. */ gh: Geheugen; /** Heuvels, rivieren en bos in het gevecht, en hoe moe een leger is. */ vg: Veldgrond; /** Vertrouwen van kooplui, schulden, bankroet en werk. */ cj: Conjunctuur; /** Burgers op de muur. */ lw: Landweer; /** Hoe moe ons volk van de oorlog is, en wat dat doet. */ tf: Thuisfront; /** Hoe groot onze stad kan worden, en wat haar overkomt. */ sl: Stadslot; /** Waar legers, vloten en steden staan in de wereld. */ v!: Veldtocht; onderzoek: string | null = 'drieslag'; stand: Record<string, number> = {}; legerMult = 1; muurMult = 1; doelen: string[] = []; behaald = new Set<string>(); leer = true; beginWegen = 0; beginHuizen = 0; keuze: { g: Gebeurtenis; provincie?: number; /** Een zaak van de familie: gaat niet verloren als er iets dringends tussen komt. */ hof?: boolean; /** Van welk huis de gezant komt. */ huis?: number } | null = null; private laatsteKeuze = 0; gehad: string[] = []; /** Voorvallen die nog een staartje krijgen. */ vervolg: { id: string; m: number }[] = []; rng: Rng; versie = 0; inkomsten = { provincies: 0, verdragen: 0 }; tijdperk = 0;
  /** Wat er in een stad gevierd of betreurd wordt; verandert niets, maar je ziet het op straat (tafereel.ts). */ private vieringen: Viering[] = [];
  vier(soort: Viering['soort'], reden: string, prov = this.thuis.id, maanden = 4) { if (!this.wakker) return; const nu = this.w.tel; this.vieringen = this.vieringen.filter(v => v.tot > nu && v.prov !== prov); this.vieringen.push({ soort, reden, prov, tot: nu + maanden * MAAND }); }
  viert(prov: number): Viering | null { for (const v of this.vieringen) if (v.prov === prov && v.tot > this.w.tel) return v; return null; }
  /** Vijand die voor de poorten ligt (voor beeld en paneel). */
  get beleg(): { huis: number; sterkte: number; dagen: number } | null { const t = this.huizen[0]?.hoofd, B = this.o.legers.filter(l => l.beleg && l.prov === t && l.huis); return B.length ? { huis: B[0].huis, sterkte: B.reduce((s, l) => s + troepTel(l.troep), 0), dagen: Math.floor(B[0].beleg!.dagen) } : null; }
  constructor(readonly w: Wereld, readonly showcase: boolean, /** Tijdperk waarin dit spel begint. */ readonly start = showcase ? 1 : 0) {
    this.o = new Oorlog(this); this.bl = new Belegering(this); this.k = new Kroon(this); this.b = new Stadsbouw(this); this.h = new Handel(this); this.st = new Staatkunde(this); this.pv = new Proviand(this); this.l = new Leerplaats(this); this.a = new Ambten(this); this.d = new Dynastie(this); this.koers = new Koers(this); this.tl = new Tijdlijn(this); this.sd = new Standen(this); this.vr = new Verreis(this); this.raad = new Raad(this); this.hu = new Huurlingen(this); this.z = new Zicht(this); this.sp = new Speurders(this); this.f = new Forten(this); this.af = new Afkomst(this); this.lv = new Levensloop(this); this.gh = new Geheugen(this); this.vg = new Veldgrond(this); this.cj = new Conjunctuur(this); this.lw = new Landweer(this); this.tf = new Thuisfront(this); this.sl = new Stadslot(this); this.bs = new Brandschat(this); this.tw = new Torens(this); w.vreemdVolk = v => this.af.mag(v); this.rng = new Rng(w.seed ^ 0x9d3); const V = maakLandkaart(w.seed), land = V.filter(v => !v.zee), r = this.rng; this.prov = V.map(v => ({ ...v, naam: '', eigenaar: -1, bevolking: 0, welvaart: .5, garnizoen: 0, fort: 0, goed: 'graan', onrust: 0, bezetTot: 0 })); const nm = [...NAMEN]; for (const v of land) { const p = this.prov[v.id]; p.naam = nm.splice(Math.floor(r.next() * nm.length), 1)[0] ?? 'Grensland'; p.goed = p.aard === 'gebergte' ? (r.next() < .5 ? 'ijzer' : 'steen') : p.aard === 'woud' ? 'hout' : p.aard === 'kust' ? 'vis' : r.next() < .6 ? 'graan' : 'wol'; r.next(); p.welvaart = .35 + r.next() * .4; p.fort = r.next() < .3 ? 2 : r.next() < .6 ? 1 : 0; p.garnizoen = Math.round(70 + r.next() * 60 + p.fort * 55); } const zn = [...ZEENAMEN]; for (const p of this.prov) if (p.zee) p.naam = zn.shift() ?? 'Open zee';
    // De hoofdstad ligt centraal aan de kust; de andere huizen verspreid eromheen.
    const mid = kiesThuis(V, w.kaart.land), zetels = [mid]; for (let h = 1; h < HUIZEN.length; h++) { const k = land.filter(v => !zetels.includes(v)).sort((a, b) => Math.min(...zetels.map(z => Math.hypot(z.x - b.x, z.y - b.y))) - Math.min(...zetels.map(z => Math.hypot(z.x - a.x, z.y - a.y)))); zetels.push(k[Math.min(k.length - 1, h > 3 ? 1 : 0)]); }
    this.huizen = HUIZEN.map((h, i) => ({ ...h, id: i, relatie: i ? Math.round(BASIS[h.aard] + (r.next() - .5) * 16) : 100, band: 'vrede' as Band, huwelijk: false, bestandTot: 0, oorlogsstand: 0, hoofd: zetels[i].id })); zetels.forEach((z, i) => { const p = this.prov[z.id]; p.eigenaar = i; p.fort = 3; p.garnizoen = 330; }); this.prov[mid.id].naam = 'Arvandor'; for (let ronde = 0; ronde < 40; ronde++) for (let h = 0; h < 6; h++) { if (h === 0 && this.landen(0).length >= (showcase ? 4 : 1)) continue; if (h && this.landen(h).length >= 5) continue; const rand = this.landen(h).flatMap(p => p.buren).filter(b => !V[b].zee && this.prov[b].eigenaar < 0); if (rand.length) this.prov[rand[Math.floor(r.next() * rand.length)]].eigenaar = h; } for (const v of land) if (this.prov[v.id].eigenaar < 0) this.prov[v.id].eigenaar = 1 + hash32(v.id, w.seed) % 5; this.af.eerst = this.prov.map(p => p.eigenaar);
    this.w.technieken.add('basis'); if (!w.kaart.wijd) w.kaart.wijd = new Continent(w.kaart, V, mid.id); this.b.begin(showcase, start); this.v = new Veldtocht(this, w.kaart.wijd);
    if (showcase) { this.leer = false; this.huizen[2].band = 'handel'; this.huizen[2].relatie = 42; this.huizen[1].relatie = -30; for (const t of ['drieslag', 'gilden', 'steenbouw', 'malien', 'stijgbeugel', 'scheepsbouw', 'belegering']) w.technieken.add(t); this.onderzoek = 'rentmeester'; w.kennis = 8; w.vrijOntgrendeld = false; } /* wie later begint, kent alles uit de tijd daarvoor */ if (start > +showcase) { for (const t of TECHNIEKEN) if (t.tijdperk < start) w.technieken.add(t.id); this.onderzoek = null; w.goud += start * 1500; } this.tijdperk = start; this.o.begin(showcase, start); if (showcase) this.k.smid = { wapens: Math.min(3, start), pijlen: Math.min(3, start - 1), pantser: Math.min(3, start - 1), tuig: Math.min(3, start - 1) }; else if (start) this.k.smid = { wapens: Math.min(3, start - 1), pijlen: Math.min(3, start - 1), pantser: Math.min(3, start - 1), tuig: Math.min(3, start - 1) }; this.k.begin(); this.tl.begin(); this.vrijlanders(); this.h.begin(showcase); this.d.begin(); this.koers.begin(showcase, start); this.vr.begin(start, showcase); this.sd.start(); this.zilver(showcase); w.gr.eeuw = this.tijdperk; this.f.begin(showcase); this.z.begin(showcase); this.sp.begin(showcase); this.lv.begin(); this.gh.begin();
    this.gevels(9); w.cijfers(); this.sl.begin(); this.beginWegen = w.net.wegen.size; this.beginHuizen = tel(w, 'huis', false); this.o.tel(); this.herreken(); if (showcase) for (const d of GROTE_DOELEN) { const [n, m] = d.meet(w, this); if (n >= m) this.behaald.add(d.id); } /* wat er al stond is geen verdienste */ this.kiesDoelen(); this.wakker = true;
  }
  /** De andere vorstenhuizen, zonder de opstandelingen. */
  vorsten() { return this.huizen.filter(h => h.id && !h.opstand); }
  /** De opstandelingen horen er altijd bij, ook als er nog geen opstand is. */
  private vrijlanders() { if (!this.huizen.some(h => h.opstand)) this.huizen.push({ ...VRIJLANDERS, id: this.huizen.length, hoofd: this.huizen[0].hoofd }); this.o.vergroot(this.huizen.length); }
  get thuis() { return this.prov[this.huizen[0].hoofd]; }
  /** Economisch gewicht van een provincie. Een stad met tweemaal zoveel mensen maakt niet tweemaal zoveel: een deel werkt voor elkaar. */ gewicht(p: Provincie) { return p.id === this.thuis.id && !p.eigenaar ? this.w.haarden : 5000 * Math.pow(Math.max(1, p.bevolking) / 700, .6); }
  landen(h: number) { return this.prov.filter(p => p.eigenaar === h && !p.zee); }
  techniek(id: string) { return TECHNIEKEN.find(t => t.id === id) ?? null; }
  /** Alle schepen van de kroon, in de haven en op zee. */
  schepen() { let n = 0; for (const t of [this.o.garnizoen, ...this.o.eigen().map(l => l.troep)]) for (const [, k] of troepLijst(deel(t, true))) n += k; return n; }
  buurhuizen() { const s = new Set<number>(); for (const p of this.landen(0)) for (const b of p.buren) if (!this.prov[b].zee && this.prov[b].eigenaar > 0 && !this.huizen[this.prov[b].eigenaar].opstand) s.add(this.prov[b].eigenaar); return s; }

  // ─── Techniek ───
  /** Welk deel van een ontdekking we van een ander kunnen afkijken: huizen die dat tijdperk al achter zich hebben, en meer als er kooplui heen en weer gaan. */
  bekend(t: Techniek): { deel: number; van: Huis[] } { const L = this.vorsten().filter(h => this.landen(h.id).length && this.b.eeuw(h.id) > t.tijdperk); return { van: L, deel: Math.min(.5, L.reduce((s, h) => s + (h.band === 'handel' || h.band === 'verbond' ? .14 : h.band === 'oorlog' ? .03 : .08), 0)) }; }
  /** Wat een ontdekking ons nu kost. */
  prijsVan(t: Techniek) { return Math.round(t.kosten * (1 - this.bekend(t).deel)); }
  kan(t: Techniek) { return !this.w.technieken.has(t.id) && t.tijdperk <= this.tijdperk && t.eist.every(e => this.w.technieken.has(e)); }
  get huidig() { return TECHNIEKEN.find(t => t.id === this.onderzoek) ?? null; }
  herreken() { const m = this.w.mult; Object.assign(m, { voedsel: 1, winning: 1, ambacht: 1, bouw: 1, belasting: 1, handel: 1, gezondheid: 0, tevreden: 0, kennis: 1, onderhoud: 1, les: 1 }); this.legerMult = this.muurMult = 1; for (const t of TECHNIEKEN) if (this.w.technieken.has(t.id)) t.doe(m, this); this.a.stad(m); this.d.stad(m); this.koers.stad(m); this.af.stad(m); this.tl.stad(m); this.sd.stad(m); this.vr.stad(m); this.tf.stad(m); if (tel(this.w, 'compagnie')) m.handel += .25; m.handel += this.huizen.filter(h => h.id && (h.band === 'handel' || h.band === 'verbond')).length * .12; if (this.o.blokkade) m.handel *= .35; if (this.beleg) m.handel *= .6 - .45 * this.w.omsingeld; /* wie niet zelf kiest, wordt op den duur door de tijd ingehaald */ const jaar = eeuwVan(this.w.jaar); if (this.wakker && jaar > this.tijdperk) this.naarTijdperk(jaar); }
  /** Aantal ontdekkingen uit een tijdperk. */
  ontdekt(e: number) { return TECHNIEKEN.filter(t => t.tijdperk === e && this.w.technieken.has(t.id)).length; }
  naarTijdperk(n: number) { if (n <= this.tijdperk) return; this.tijdperk = n; this.k.opweg = 0; if (this.w.tel > 1) { this.w.aanzien += 20; this.w.meld('goed', 'kroon', `Een nieuw tijdperk: ${TIJDPERKEN[n]}`, 'Nieuwe technieken, troepen en gebouwen liggen binnen bereik.'); this.k.feest = { soort: 'tijdperk' }; this.vier('feest', `een nieuw tijdperk, ${TIJDPERKEN[n].toLowerCase()}`, undefined, 5); this.gevels(.16, false); /* wie rijk is, begint meteen te bouwen */ } this.versie++; }
  /** De bouwstijl van elke stad schuift op naar die van haar tijd. `stap` 9 zet alles meteen goed, zoals na een sprong in de tijd. */
  gevels(stap = STIJLSTAP, overal = true) {
    const w = this.w, naar = (van: number, doel: number) => van < doel ? Math.min(doel, van + stap) : van; w.stijlDoel = STIJLDOEL[this.tijdperk]; if (verbouw(w, naar(w.stijl, w.stijlDoel))) w.versie++; if (stap > 1) w.eg.rondAf(); if (overal) for (const p of this.prov) { if (p.zee || p.id === this.thuis.id) continue; const doel = STIJLDOEL[this.b.eeuw(p.eigenaar)]; p.stijl = naar(p.stijl ?? doel, doel); this.v.kleed(p.id); }
  }
  private leerStap() { const w = this.w, t = this.huidig; if (!t) { if (w.kennis > 5) { const k = TECHNIEKEN.find(q => this.kan(q)); if (k) this.onderzoek = k.id; } return; } const k = this.prijsVan(t), n = Math.max(0, Math.min(w.kennis, k - (this.stand[t.id] ?? 0))); w.kennis -= n; this.stand[t.id] = (this.stand[t.id] ?? 0) + n; if (this.stand[t.id] >= k - .01) { w.technieken.add(t.id); this.onderzoek = null; if (t.id === 'kunst') w.aanzien += 25; w.meld('goed', 'boek', `Ontdekt: ${t.naam}`, t.tekst); this.herreken(); this.versie++; } }

  // ─── Oorlog raakt de stad ───
  /** De hoofdstad valt niet weg, maar wordt leeggeroofd. */
  plunder(huis: number) { const w = this.w, H = this.huizen, buit = Math.round(Math.max(0, w.goud) * .35); w.betaal('Plundering', buit); let n = 0; for (const g of w.gebouwen.values()) if (g.type === 'huis' && g.staat === 'klaar' && g.stand < 3 && hash01(g.id, w.tel) < .025 && n < 26 && w.br.steek(g, .4, 'vijand')) n++; w.versie++; w.aanzien = Math.max(0, w.aanzien - 12); this.tf.verlies = Math.min(3, this.tf.verlies + 1.2); w.meld('gevaar', 'vuur', 'De stad is geplunderd', `${H[huis].naam} nam ${buit} goud mee en trok zich terug. De oorlog is voorbij, tegen een hoge prijs.`); }

  /** Met de buit binnen heeft de vijand zijn doel bereikt: de oorlog is voorbij, twee jaar lang. */
  vredeNaPlundering(huis: number) { const h = this.huizen[huis]; h.band = 'vrede'; h.relatie = Math.max(h.relatie, -40); h.oorlogsstand = 0; h.bestandTot = this.w.tel + MAAND * 24; this.o.vrede(0, huis); this.raad.bestand(0, huis, 24); this.herreken(); }

  // ─── Diplomatie ───
  actie(h: Huis, a: 'geschenk' | 'handel' | 'verbond' | 'huwelijk' | 'oorlog' | 'vrede' | 'embargo', /** Wie van onze familie trouwt. */ wie?: number): string | null {
    const w = this.w; if (h.opstand) return 'Met boeren in opstand praat je per provincie'; switch (a) {
      case 'embargo': if (h.embargo) { h.embargo = false; h.relatie += 4; w.meld('goed', 'schip', `De markt is weer open voor ${h.naam}`, 'Hun kooplui zijn welkom.'); break; } if (h.band === 'verbond') return 'Niet tegen een bondgenoot'; h.embargo = true; h.relatie = Math.max(-100, h.relatie - 14); if (h.band === 'handel') h.band = 'vrede'; w.meld('let', 'schip', `Embargo tegen ${h.naam}`, `Hun wagens en schepen komen er niet meer in. ${this.h.aandeel(h.id, 0) > .25 ? 'Dat gaan ze voelen.' : 'Ze doen vooral elders zaken.'}`); break;
      case 'geschenk': { const k = 150 + Math.max(0, h.relatie) * 5, f = w.heeft(k); if (f) return f; w.betaal('Geschenken', k); h.relatie = Math.min(100, h.relatie + 12); break; }
      case 'handel': if (h.band === 'oorlog') return 'Jullie zijn in oorlog'; if (h.embargo) return 'Hef eerst het embargo op'; if (h.relatie < 10) return 'Band van minstens 10 nodig'; h.band = 'handel'; h.relatie += 5; w.meld('goed', 'schip', `Handel met ${h.naam}`, 'De karavanen en koggen gaan op weg.'); break;
      case 'verbond': if (h.relatie < 50) return 'Band van minstens 50 nodig'; h.band = 'verbond'; h.relatie += 6; w.aanzien += 6; w.meld('goed', 'schild', `Verbond met ${h.naam}`, 'Een aanval op de een is een aanval op allebei.'); break;
      case 'huwelijk': { if (h.band === 'oorlog') return 'Jullie zijn in oorlog'; if (h.relatie < 25) return 'Band van minstens 25 nodig'; const D = this.d, t = wie === undefined ? null : D.zoek(wie), P = t ? D.vrijers(0).includes(t) ? D.paar(h.id, t) : null : D.paar(h.id); if (!P) return t ? `${h.naam} heeft geen passende partner voor ${t.naam}` : D.waaromGeenPaar(h.id); const f = w.heeft(400); if (f) return f; w.betaal('Huwelijk', 400); this.trouw(h, P); break; }
      case 'oorlog': if (h.band === 'oorlog') return 'Jullie zijn al in oorlog'; if (h.leen === 0) return 'Laat ze eerst vrij als leenman'; if (this.w.tel < h.bestandTot) return 'Het bestand geldt nog'; for (const o of this.vorsten()) if (o !== h) o.relatie -= h.band === 'verbond' ? 25 : 7; h.band = 'oorlog'; h.relatie = Math.min(h.relatie - 45, -55); h.oorlogsstand = 0; h.sindsOorlog = w.tel; this.raad.schattingen = this.raad.schattingen.filter(s => !((s.van === h.id && !s.aan) || (s.aan === h.id && !s.van))); this.o.oorlogMet(h.id); w.meld('gevaar', 'zwaard', `Oorlog met ${h.naam}`, `${h.titel} ${h.vorst} roept de banieren op.`); break;
      case 'vrede': { if (h.band !== 'oorlog') return 'Jullie zijn niet in oorlog'; const v = LEEG(), nu = this.raad.weeg(h, v).ruimte; if (nu < 0) v.goud = -Math.ceil(-nu * Math.max(70, w.goud * .006)); const f = this.raad.stelVoor(h, v); if (f) return v.goud ? `${h.naam} eist ${-v.goud} goud. ${f}` : f; break; }
    } this.herreken(); this.versie++; return null;
  }
  /** Een huwelijk tussen ons en een ander huis: band, aanzien, en wie waar gaat wonen. */
  trouw(h: Huis, p: { ons: Telg; hun: Telg }) { const { blijft, gaat } = this.d.huw(p.ons, p.hun), w = this.w; h.relatie = Math.min(100, h.relatie + (h.huwelijk ? 14 : 25)); h.huwelijk = true; w.aanzien += 4; w.meld('goed', 'ring', `${p.ons.naam} trouwt met ${p.hun.naam} van ${h.naam}`, blijft.huis ? `${gaat.naam} vertrekt naar het hof van ${h.naam}. Hun kinderen dragen ons bloed.` : `${gaat.naam} komt bij ons wonen. Hun kinderen hebben familie aan twee hoven.`); this.vier('feest', `${p.ons.naam} trouwt met ${p.hun.naam} van ${h.naam}`); this.vier('feest', `${p.hun.naam} trouwt met ${p.ons.naam} van Arvandor`, h.hoofd); this.versie++; }
  private maandHuizen() {
    /* wie oorlog wil, bereidt dat voor in de raad (raad.ts); hier kruipt alleen de band naar zijn redenen */
    for (const h of this.vorsten()) if (this.landen(h.id).length) { if (h.band === 'oorlog') h.oorlogsstand += h.oorlogsstand > 0 ? -.3 : .3; else h.relatie = lerp(h.relatie, this.st.bandDoel(h), .025) + (this.rng.next() - .5) * .8; }
  }

  // ─── Maand ───
  /** Zilver ligt maar in een paar streken: één ader in ons eigen land, en bij de buren hier en daar. Een reden om verder te kijken dan de eigen grens. */
  private zilver(bekend: boolean) {
    const C = this.v.C, K = C.kaart, w = this.w; if (w.gr.vondsten.some(q => q.soort === 'zilver')) return; for (const p of this.prov) { if (p.zee) continue; const thuis = p.id === this.thuis.id, z = thuis ? { ...K.burcht, r: 330 } : this.v.zetel(p.id); if (!z || (!thuis && hash01(p.id, w.seed, 77) > .42)) continue; let b: { x: number; z: number } | null = null, bs = -1e9; for (let i = 0; i < 90; i++) { const a = hash01(p.id, i, w.seed) * 6.2832, d = z.r + 240 + hash01(i, p.id, w.seed + 5) * 620, x = z.x + Math.sin(a) * d, y = z.z + Math.cos(a) * d, h = K.hoogte(x, y); if (C.provincie(x, y) !== p.id || h < 5 || K.helling(x, y) > .28 || w.botst({ x, z: y, rot: 0, b: 34, d: 28 }) || !w.kavels.wegVrij({ x, z: y, rot: 0, b: 34, d: 28 })) continue; const s = Math.min(30, h) + hash01(i, p.id, 3) * 12; if (s > bs) { bs = s; b = { x, z: y }; } } if (b) w.gr.leg('zilver', b.x, b.z, .7 + hash01(p.id, w.seed, 78) * .3, thuis && bekend); }
  }
  /** Zilver in vreemd land vult daar de schatkist, en wie er ooit was, weet ervan. */
  private muntslag() { const g = this.w.gr; g.eeuw = this.tijdperk; for (const q of g.vondsten) { if (q.soort !== 'zilver') continue; const p = this.prov[this.v.C.provincie(q.x, q.z)]; if (!p || p.eigenaar <= 0) continue; if (!q.bekend && this.z.stand(p) > 0) { q.bekend = true; g.versie++; } if (q.n > .1) { q.n = Math.max(.1, q.n - .0016); this.huizen[p.eigenaar].goud = (this.huizen[p.eigenaar].goud ?? 0) + 16 * q.n * (1 + .3 * this.tijdperk); } } }
  /** Wat je op straat ziet groeien, hoor je ook: een boze menigte voor de burcht en een houtstapel die slinkt. */ private gezegd = new Map<string, number>();
  private opStraat() {
    const w = this.w, m = w.maandNr, V = w.voorraad, T = toestandThuis(w, this), b = w.lijstGebouwen.find(g => g.type === 'kasteel'), zeg = (k: string, om: number, ...a: Parameters<Wereld['meld']>) => { if (m - (this.gezegd.get(k) ?? -99) < om) return; this.gezegd.set(k, m); w.meld(...a); };
    if (T.onrust > .25) zeg('boos', 10, 'gevaar', 'vuur', 'Een menigte voor de burcht', `${T.boos || 'De mensen zijn het zat.'} Ze blijven staan tot er iets verandert.`, b ? { x: b.x, z: b.z } : undefined);
    if (w.stat.bewoners > 90) { const h = Math.round(V.hout), bron = w.lijstGebouwen.find(g => g.type === 'houthakker'), plek = bron ?? b; if (h < 12) zeg('hout', 8, 'gevaar', 'hout', 'Het hout is op', `Nieuwe huizen blijven uit en stoken kost veel meer. ${bron ? 'Je houthakkers houden het niet bij: bouw er een bij een bos, of koop hout op de markt.' : 'Er is geen enkele houthakker. Bouw er een bij een bos.'}`, plek ? { x: plek.x, z: plek.z } : undefined); else if (h < 50) zeg('houtlaag', 14, 'let', 'hout', `Nog maar ${h} hout`, 'Daar kan haast niets van gebouwd worden. Bouw een houthakker bij een bos, of koop het op de markt.', plek ? { x: plek.x, z: plek.z } : undefined); }
  }
  private maand() {
    const w = this.w; let goud = 0; for (const p of this.landen(0)) { if (p.id === this.thuis.id) { p.bevolking = w.stat.bewoners; p.welvaart = w.stat.tevreden; continue; } if (!this.o.belegeraars(p).length) p.garnizoen = Math.min(120 + p.fort * 70, p.garnizoen + 7); goud += this.gewicht(p) * .012 * p.welvaart * (1 - p.onrust / 100) * TOL[this.h.h[p.id].tol] * this.a.tol(p.id); }
    /* Wat er deze maand geheven wordt; het telt pas mee als de wagens binnen zijn. */ this.inkomsten.provincies = goud; this.inkomsten.verdragen = this.vorsten().reduce((s, h) => s + this.h.tolVan(h), 0); this.h.noteer(); this.lw.maand(); this.cj.maand(); this.lv.maand(); this.st.maand(); this.muntslag(); this.af.maand(); this.maandHuizen(); this.raad.maand(); this.hu.maand(); this.f.maand(); this.z.maand(); this.sp.maand(); this.o.maand(); this.b.maand(); this.l.maand(); this.a.maand(); this.d.maand(); this.koers.maand(); this.k.maand(); this.tl.maand(); this.sd.maand(); this.vr.maand(); this.gevels(); this.pestRonde(); this.tf.maand(); this.sl.maand(); this.bs.maand(); this.opStraat(); this.gh.maand(); this.herreken(); this.kiesDoelen();
    const klaar = this.vervolg.findIndex(q => q.m <= w.maandNr); if (klaar >= 0 && !this.keuze) { const q = VOORVALLEN.find(v => v.id === this.vervolg[klaar].id); this.vervolg.splice(klaar, 1); if (q) this.stel({ ...q.maak(w, this), id: q.id, als: () => true }); }
    if (!this.keuze && w.maandNr > 7 && w.maandNr - this.laatsteKeuze > 3 && this.rng.next() < .24) { const net = this.gehad.slice(-12), k: Gebeurtenis[] = GEBEURTENISSEN.filter(g => !net.includes(g.id) && g.als(w, this)); for (const v of VOORVALLEN) if (!v.vervolg && this.tijdperk >= v.eeuw[0] && this.tijdperk <= v.eeuw[1] && !this.gehad.slice(-30).includes(v.id) && (!v.als || v.als(w, this))) { const g = { ...v.maak(w, this), id: v.id, als: () => true }; k.push(g, g); /* wat bij de tijd hoort, komt vaker langs */ } if (k.length) { const g = k[Math.floor(this.rng.next() * k.length)]; this.gehad.push(g.id); if (this.gehad.length > 90) this.gehad.shift(); this.stel(g); } } this.versie++;
  }
  /** Wat er later nog van komt. */ straks(id: string, maanden: number) { this.vervolg.push({ id, m: this.w.maandNr + maanden }); }
  /** Leg de vorst iets voor. */ stel(g: Gebeurtenis) { this.keuze = { g }; this.laatsteKeuze = this.w.maandNr; this.w.gebeurtenissen.push({ soort: 'keuze' }); this.versie++; }
  kies(i: number) { const k = this.keuze; if (!k) return; const o = k.g.keuzes[i]; if (o.kan) { const f = o.kan(this.w, this); if (f) return; } o.doe(this.w, this); this.keuze = null; this.herreken(); this.versie++; }
  private pestRonde() { const w = this.w; if (w.pest > 0) { const z = w.stat.dekking.zorg ?? 0; w.pest = Math.max(0, w.pest - .03 - z * .05 - (w.technieken.has('geneeskunst') ? .04 : 0)); if (w.pest === 0) w.meld('goed', 'zorg', 'De pest is voorbij', 'De klokken luiden weer voor feest in plaats van rouw.'); } /* hoe hij hier komt, staat in levensloop.ts */ }

  // ─── Doelen ───
  lijstDoelen() { return this.doelen.map(id => [...LEERDOELEN, ...GROTE_DOELEN].find(d => d.id === id)!); }
  private kiesDoelen(): void { const open = (this.leer ? LEERDOELEN : GROTE_DOELEN).filter(d => !this.behaald.has(d.id)); if (this.leer && !open.length) { this.leer = false; return this.kiesDoelen(); } this.doelen = open.slice(0, this.leer ? 2 : 4).map(d => d.id); }
  private doelRonde() { for (const d of this.lijstDoelen()) { const [n, m] = d.meet(this.w, this); if (n < m) continue; this.behaald.add(d.id); const b = d.beloning; if (b.goud) this.w.ontvang('Doelen', b.goud); if (b.aanzien) this.w.aanzien += b.aanzien; if (b.hout) this.w.stop('hout', b.hout); if (b.steen) this.w.stop('steen', b.steen); this.w.meld('goed', 'doel', `Doel bereikt: ${d.titel}`, Object.entries(b).map(([k, v]) => `+${v} ${k}`).join(', ')); this.w.gebeurtenissen.push({ soort: 'doel' }); this.kiesDoelen(); this.versie++; } }

  stap() { const t = this.w.tel; if (!this.keuze || (this.keuze.huis === undefined && this.raad.dringend())) { const g = this.raad.volgendeGezant(); if (g) { if (this.keuze?.hof) this.d.rij.unshift(this.keuze.g); this.keuze = g; this.w.gebeurtenissen.push({ soort: 'keuze' }); this.versie++; } } const hof = this.keuze ? null : this.d.rij.shift() ?? this.sd.hof() ?? this.vr.hof(); if (hof) { this.keuze = { g: hof, hof: true }; this.laatsteKeuze = this.w.maandNr; this.w.gebeurtenissen.push({ soort: 'keuze' }); this.versie++; } this.o.stap(); this.f.stap(); this.z.stap(); this.sp.stap(); this.pv.stap(); this.k.stap(); if (t % 10 === 0) { this.bs.stap(); this.tw.stap(); this.leerStap(); this.b.stap(10); this.h.stap(10); this.vr.stap(10); this.bl.stap(); this.a.stap(10); } if (t % 25 === 0) this.doelRonde(); if (t % MAAND === 1 && t > 1) this.maand(); }
  overzicht() { const L = this.landen(0); return { provincies: L.length, steden: L.filter(p => p.fort > 1 || p.id === this.thuis.id).length, dorpen: L.reduce((s, p) => s + 2 + p.id % 4, 0), bevolking: L.reduce((s, p) => s + (p.id === this.thuis.id ? this.w.stat.bewoners : p.bevolking), 0), legers: this.o.eigen().filter(l => !l.vloot).length, vloot: this.schepen() }; }

  naarJson() { return { maat: 2, prov: this.prov.map(p => kort([p.naam, p.eigenaar, p.bevolking, +p.welvaart.toFixed(3), p.garnizoen, p.fort, p.goed, +p.onrust.toFixed(1), p.bouw ?? null, null, p.plat ?? null, p.rol ?? null, p.werken?.length ? p.werken.map(k => [k.s, +k.t.toFixed(1), k.duur, k.na, k.m.map(n => +n.toFixed(2)), k.tot]) : null, p.groei ?? null])), loop: this.lv.naarJson(), oud: this.gh.naarJson(), tijden: this.cj.naarJson(), landweer: this.lw.naarJson(), thuisfront: this.tf.naarJson(), stadslot: this.sl.naarJson(), brand: this.bs.naarJson(), bouw: this.b.naarJson(), huizen: this.huizen, o: this.o.naarJson(), beleg: this.bl.naarJson(), onderzoek: this.onderzoek, stand: this.stand, behaald: [...this.behaald], leer: this.leer, beginWegen: this.beginWegen, beginHuizen: this.beginHuizen, gehad: this.gehad, vervolg: this.vervolg, laatste: this.laatsteKeuze, tijdperk: this.tijdperk, kroon: this.k.naarJson(), handel: this.h.naarJson(), moe: this.st.moe, les: this.l.naarJson(), ambten: this.a.naarJson(), vier: this.vieringen.filter(v => v.tot > this.w.tel), raad: this.raad.naarJson(), huur: this.hu.naarJson(), familie: this.d.naarJson(), koers: this.koers.naarJson(), tijd: this.tl.naarJson(), standen: this.sd.naarJson(), zicht: this.z.naarJson(), speur: this.sp.naarJson(), forten: this.f.naarJson(), afkomst: this.af.naarJson(), verreis: this.vr.naarJson(), stijl: this.prov.map(p => p.stijl === undefined ? -1 : +p.stijl.toFixed(3)) }; }
  vanJson(j: ReturnType<Rijk['naarJson']>) { const zee = this.prov.map(p => p.naam); j.prov.forEach((q, i) => { const p = this.prov[i]; const [a, b, c, d, e, f, g, h, i2, k, vorm, rol, W, wijze] = q as unknown as [string, number, number, number, number, number, Goed, number, string | null | undefined, [string, number, number] | null | undefined, string | null | undefined, Rol | null | undefined, [string, number, number, number, Werk['m'], number][] | null | undefined, Groei | null | undefined]; Object.assign(p, { naam: a, eigenaar: b, bevolking: c, welvaart: d, garnizoen: e, fort: f, goed: g, onrust: h, bouw: i2 ?? undefined, plat: vorm ?? undefined, rol: rol ?? undefined, groei: wijze ?? undefined, werken: W ? W.map(([s, t, duur, na, m, tot]) => ({ s, t, duur, na, m, tot })) : k ? [{ s: k[0], t: k[1], duur: k[2], na: (i2 ?? '').length, m: [0, 0, 0], tot: 0 }] : [] }); }); for (const p of this.prov) if (p.zee && !p.naam) p.naam = zee[p.id]; this.huizen = j.huizen; this.a.vanJson(j.ambten); if (j.o) this.o.vanJson(j.o); else this.o.vanOud(j as never); this.l.vanJson(j.les, (j.o as unknown as { rijen?: [] } | undefined)?.rijen); this.onderzoek = j.onderzoek; this.stand = j.stand; this.behaald = new Set(j.behaald); this.leer = j.leer; this.beginWegen = j.beginWegen; this.beginHuizen = j.beginHuizen; this.gehad = j.gehad; this.vervolg = j.vervolg ?? []; this.vieringen = j.vier ?? []; this.laatsteKeuze = j.laatste; this.tijdperk = j.tijdperk; this.prov.forEach((p, i) => { const s = j.stijl?.[i] ?? -1; p.stijl = s < 0 ? undefined : s; }); this.w.stijlDoel = STIJLDOEL[j.tijdperk]; if (!j.stijl) this.w.stijl = this.w.stijlDoel; /* spel van voor de bouwstijlen */ this.raad.vanJson(j.raad); this.b.vanJson(j.bouw); this.b.aanvullen(true); if (!j.maat) for (const p of this.prov) if (!p.zee && p.id !== this.thuis.id) p.bevolking = Math.round(this.b.plaats(p) * .9); this.k.vanJson(j.kroon); this.k.begin(); this.vrijlanders(); this.st.moe = j.moe ?? []; this.h.vanJson(j.handel); this.raad.vanJson(j.raad); this.hu.vanJson(j.huur); this.d.vanJson(j.familie); this.tl.vanJson(j.tijd); this.sd.vanJson(j.standen); this.vr.vanJson(j.verreis); this.koers.vanJson(j.koers); this.bl.vanJson(j.beleg); this.af.vanJson(j.afkomst); this.zilver(true); this.w.gr.eeuw = this.tijdperk; this.f.vanJson(j.forten); this.z.vanJson(j.zicht); this.sp.vanJson(j.speur); this.lv.vanJson(j.loop); this.gh.vanJson(j.oud); this.cj.vanJson(j.tijden); this.lw.vanJson(j.landweer); this.tf.vanJson(j.thuisfront); this.sl.vanJson(j.stadslot); this.bs.vanJson(j.brand); this.o.tel(); this.herreken(); this.kiesDoelen(); this.versie++; }
}
export { info };

import type { Gebouw } from './gebouwen';
import { hash01 } from './rng';

// ════════════════════════════════════════════════════════════════════════════════════
// BOUWSTIJL
// Een stad ziet er in 1760 anders uit dan in 1254. Welke stijl een gebouw heeft, volgt uit het jaar:
// rijke huizen vernieuwen hun gevel het eerst, de hutten het laatst, en een enkel oud pand blijft staan.
// ════════════════════════════════════════════════════════════════════════════════════

export const STIJLEN = ['Middeleeuws', 'Renaissance', 'Classicistisch', 'Vroege industrie'];
export const STIJLTEKST = ['Hout, leem en riet of leien', 'Baksteen met trapgevels en kruisramen', 'Halsgevels en klokgevels met stenen krullen, schuiframen en luiken', 'Baksteen in elke kleur, met mansardedaken, erkers en balkons'];
/** Waar de stad per tijdperk naartoe groeit: 1,3 is voor een derde van stijl 1 naar 2. */
export const STIJLDOEL = [0, .18, 1, 1.3, 2, 3];
/** Zoveel stijl komt er per maand bij: een hele stad is in ruim twee jaar verbouwd. */
export const STIJLSTAP = .04;
/** Minder gevels dan middeleeuwse huizen, zodat er in een overgang niet te veel soorten door elkaar staan. */
const BASIS: Record<string, string> = { h1a: 'h1a', h1b: 'h1b', h1c: 'h1a', h1d: 'h1b', h2a: 'h2a', h2b: 'h2b', h2c: 'h2c', h2d: 'h2b', h2e: 'h2a', h3a: 'h3a', h3b: 'h3b', h3c: 'h3c', h3d: 'h3b', h4a: 'h4a', h4b: 'h4b' };
for (const t of ['smidse', 'bakkerij', 'weverij', 'brouwerij', 'timmerwerf', 'herberg', 'pakhuis', 'school', 'hospitaal', 'boerderij', 'graanschuur', 'stal',
  'kapel', 'kerk', 'kathedraal', 'raadhuis', 'universiteit', 'kazerne', 'wachttoren', 'wachttoren2', 'wachttoren3', 'wachttoren4', 'fort', 'haven', 'kasteel1', 'kasteel2', 'kasteel3',
  'muur', 'muurtoren1', 'muurtoren2', 'muurtoren3', 'stadspoort', 'stadspoortopen', 'muurschade', 'muurbres', 'torenbres', 'poortbres']) BASIS[t] = t;
/** Gaat dit gebouw met zijn tijd mee? Molens, mijnen en wat pas later is uitgevonden houden hun gezicht. */
export const wisselt = (g: Gebouw) => g.model in BASIS;
export const modelIn = (model: string, stijl: number) => stijl > 0 && BASIS[model] ? `${BASIS[model]}:${stijl}` : model;
/** Wat elk volk in de middeleeuwen op zijn eigen manier bouwt (bak/landstreek.ts). `volk` is de plek in VOLKLIJST; 0 is Rivierland. */
const STREEK = new Set([...Object.keys(BASIS), 'houthakker', 'visserij']); for (const t of ['muurtoren3', 'wachttoren2', 'wachttoren3', 'wachttoren4']) STREEK.delete(t);
export const volkModel = (model: string, volk: number) => volk > 0 && STREEK.has(model) ? `${model}@${volk}` : model;
/** Nummer waaronder het pakket met de gebouwen van een volk wordt opgevraagd. */ export const VOLKPAK = 10;

/** Werkplaatsen gaan ambacht voor ambacht over: zo staan er nooit twee soorten smidses, wat ook tekenwerk scheelt. */
const AMBACHT: Record<string, number> = { herberg: .14, pakhuis: .22, hospitaal: .3, school: .38, brouwerij: .46, weverij: .54, bakkerij: .62, smidse: .7, stal: .76, timmerwerf: .84, graanschuur: .9, boerderij: .95,
  /* Het grote werk: de stad begint bij haar raadhuis en eindigt bij de kathedraal. */ raadhuis: .34, kazerne: .36, fort: .58, universiteit: .44, haven: .5, kapel: .56, wachttoren: .58, wachttoren2: .58, wachttoren3: .58, wachttoren4: .58, kerk: .66, kasteel1: .8, kasteel2: .8, kasteel3: .8, kathedraal: .92 };
/** Rijke huizen het eerst (0), hutten het laatst (1). */
const rang = (g: Gebouw) => g.type === 'huis' ? (3 - Math.min(3, g.stand) + hash01(g.id, 31)) / 4 : AMBACHT[g.model] ?? .5;
/** Eén op de tien vakwerkhuizen blijft altijd staan. */
const oudPand = (g: Gebouw) => (g.model === 'h2c' || g.model === 'h3a') && hash01(g.id, 37) < .1;
/** De stijl van dit gebouw bij een stad die op `stand` staat (0 tot 3). */
export function stijlVan(g: Gebouw, stand: number): number {
  if (!wisselt(g)) return 0; if (typeof g.vast === 'number') return g.vast; const vast = Math.min(g.stijl ?? 0, 3); if (stand <= vast || (!vast && oudPand(g))) return vast; const v = Math.floor(stand); return Math.min(3, Math.max(vast, v + (rang(g) < stand - v ? 1 : 0)));
}
/** De stijl van een stuk stadsmuur. `t` is de plek in de ring (0 tot 1): de vestingbouwers werken de stad rond. */
export const muurStijl = (stand: number, t: number) => { const v = Math.floor(stand); return Math.min(3, v + (.32 + .6 * t < stand - v ? 1 : 0)); };
/** Een ring telt zestien vakken; hetzelfde rijtje betekent dat er aan de muur niets verandert. */
export const RINGVAK = 16; export const ringStijl = (stand: number) => Array.from({ length: RINGVAK }, (_, i) => muurStijl(stand, i / RINGVAK)).join('');
/** Hoe een burcht in elke stijl heet, van klein naar groot. */
export const BURCHT = [['Motte', 'Stenen burcht', 'Koningsburcht'], ['Versterkt huis', 'Slot', 'Koningsslot'], ['Landhuis', 'Paleis', 'Koninklijk paleis'], ['Buitenplaats', 'Paleis', 'Koninklijk paleis']];
/** De stijl waarin vandaag een nieuw huis gebouwd wordt. */
export const nieuweStijl = (stand: number) => Math.min(3, Math.floor(stand + .5));
/** Steen brandt slechter dan hout en riet: kans op brand en op overslaan. */
export const brandbaar = (stijl: number) => stijl > 0 ? .45 : 1;
/** Zet de stad op een nieuwe stand. Geeft terug of er een gevel door verandert. */
export function verbouw(w: { stijl: number; gebouwen: Map<number, Gebouw>; muren: unknown[] }, naar: number): boolean {
  const van = w.stijl; w.stijl = Math.min(3, Math.max(0, naar)); if (van === w.stijl) return false; if (w.muren.length && ringStijl(van) !== ringStijl(w.stijl)) return true; for (const g of w.gebouwen.values()) if (stijlVan(g, van) !== stijlVan(g, w.stijl)) return true; return false;
}
/** Staat dit huis in de steigers omdat het binnenkort een nieuwe gevel krijgt? */
export const inSteigers = (g: Gebouw, stand: number, doel: number) => stand < doel && g.staat === 'klaar' && stijlVan(g, Math.min(doel, stand + STIJLSTAP)) !== stijlVan(g, stand);

/** Kleding en vervoer gaan per soort over: het hof loopt voorop, dan de wacht, en de kar van de boer komt het laatst. */
const MODE: Record<string, number> = { edelman: .34, edelvrouw: .38, koets: .4, soldaat: .5, vrouw: .56, man: .64, kind: .7, monnik: .74, kogge: .78, kar: .84, vissersboot: .9 };
/** Gaat dit figuur, deze wagen of dit schip met de tijd mee? */
export const inDeMode = (n: string) => n in MODE;
/** De stijl waarin dit figuur rondloopt bij een stad die op `stand` staat. */
export const modeVan = (n: string, stand: number) => { const v = Math.floor(stand); return n in MODE ? Math.min(3, v + (MODE[n] < stand - v ? 1 : 0)) : 0; };

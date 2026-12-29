import type { Gebouw, GebouwType } from './gebouwen';
import type { Bundel } from './goederen';
import { clamp } from './math';
import { Rng } from './rng';

// ════════════════════════════════════════════════════════════════════════════════════
// EENHEDEN: veertien soorten te land en zes op zee
// Steen-papier-schaar: speren stuiten ruiters, ruiters rijden schutters onder de voet, schutters
// dunnen traag voetvolk uit, zwaardvechters hakken door speren. Belegeringstuig breekt muren.
// Tijd is samengedrukt: iedereen loopt op het slagveld ongeveer drie keer zo snel als in het echt.
// ════════════════════════════════════════════════════════════════════════════════════

export type Klasse = 'voet' | 'speer' | 'schut' | 'ruiter' | 'tuig' | 'schip' | 'gebouw';
export type Opleiding = 'burcht' | 'kazerne' | 'schietbaan' | 'stal' | 'werkplaats' | 'scheepswerf' | 'kerk';
export type SchotSoort = 'pijl' | 'bout' | 'kogel' | 'steen' | 'bal' | 'vuur';
export interface Schot { soort: SchotSoort; bereik: number; min?: number; /** Vluchtsnelheid in m/s. */ v: number; /** Straal waarin alles geraakt wordt. */ straal?: number; /** Afwijking per 100 m. */ mis: number; salvo?: number; /** Alleen naar opzij (kanonnen op schepen). */ breed?: boolean; /** Hoge boog over muren heen. */ hoog?: boolean }
export interface EenheidInfo {
  naam: string; klasse: Klasse; uitleg: string; sterk: string; zwak: string;
  /** Bemanning per stuk: 1 voor soldaten, meer voor tuig en schepen. */ man: number;
  gebouw: Opleiding; techniek?: string; goud: number; mat: Bundel; /** Opleidingstijd per stuk in tellen. */ duur: number;
  hp: number; val: number; /** Pantser tegen handwapens en tegen schoten. */ pantser: number; schild: number; reik: number; herlaad: number; snel: number; straal: number;
  bonus?: Partial<Record<Klasse, number>>; /** Extra kracht van de eerste klap op volle vaart. */ stoot?: number; /** Dringt door pantser heen (0-1). */ door?: number;
  schot?: Schot; zee?: boolean; /** Draaisnelheid van schepen en tuig (rad/s). */ draai?: number; /** Plaats voor soldaten aan boord. */ ruim?: number; geneest?: number; /** Zeilen: gevoelig voor wind. */ zeil?: boolean; elite?: boolean;
}
const E = (e: EenheidInfo) => e;
export const EENHEDEN = {
  // ─── Voetvolk ───
  speer: E({ naam: 'Speerdragers', klasse: 'speer', uitleg: 'Goedkoop en betrouwbaar. Een muur van speren stuit elke ruiteraanval.', sterk: 'ruiterij', zwak: 'zwaardvechters en schutters', man: 1, gebouw: 'burcht', goud: 5, mat: { gereedschap: .25 }, duur: 6, hp: 52, val: 7, pantser: 1, schild: 2, reik: 2.6, herlaad: 1.5, snel: 4.2, straal: .55, bonus: { ruiter: 3.9 } }),
  zwaard: E({ naam: 'Zwaardvechters', klasse: 'voet', uitleg: 'Zwaar bepantserd voetvolk dat speren opzij slaat en poorten bestormt.', sterk: 'speren en piekeniers', zwak: 'ridders en kruisbogen', man: 1, gebouw: 'kazerne', goud: 10, mat: { ijzer: .3, gereedschap: .2 }, duur: 9, hp: 70, val: 9, pantser: 2, schild: 3, reik: 1.6, herlaad: 1.3, snel: 4, straal: .55, bonus: { speer: 1.35, gebouw: 1.6 } }),
  piek: E({ naam: 'Piekeniers', klasse: 'speer', uitleg: 'Vijf meter lange pieken in dichte vierkanten. Niets te paard komt erdoor.', sterk: 'alle ruiterij', zwak: 'schutters en belegeringstuig', man: 1, gebouw: 'kazerne', techniek: 'piekenhaag', goud: 9, mat: { hout: .5, ijzer: .15 }, duur: 9, hp: 60, val: 8, pantser: 2, schild: 1, reik: 4.2, herlaad: 1.6, snel: 3.7, straal: .55, bonus: { ruiter: 4 } }),
  garde: E({ naam: 'Koninklijke garde', klasse: 'voet', uitleg: 'De lijfwacht van de vorst, met tweehandig zwaard. Weinigen, maar ze wijken niet.', sterk: 'al het voetvolk', zwak: 'grote aantallen schutters', man: 1, gebouw: 'burcht', techniek: 'malien', goud: 22, mat: { ijzer: .7, laken: .2 }, duur: 18, hp: 105, val: 15, pantser: 5, schild: 4, reik: 1.9, herlaad: 1.6, snel: 3.9, straal: .6, bonus: { speer: 1.4, gebouw: 1.6 }, elite: true }),
  monnik: E({ naam: 'Veldmonniken', klasse: 'voet', uitleg: 'Verzorgen gewonden en houden de moed erin.', sterk: 'herstel van eigen troepen', zwak: 'elke aanval', man: 1, gebouw: 'kerk', goud: 12, mat: { laken: .2 }, duur: 12, hp: 34, val: 2, pantser: 0, schild: 0, reik: 1.4, herlaad: 2, snel: 4.1, straal: .5, geneest: 3.2 }),
  // ─── Schutters ───
  boog: E({ naam: 'Boogschutters', klasse: 'schut', uitleg: 'Een regen van pijlen van ver. Laat ze nooit alleen staan.', sterk: 'traag voetvolk', zwak: 'ruiterij', man: 1, gebouw: 'schietbaan', goud: 7, mat: { hout: .5 }, duur: 8, hp: 38, val: 6.5, pantser: 0, schild: 0, reik: 1.4, herlaad: 2.5, snel: 4.3, straal: .5, bonus: { speer: 1.35 }, schot: { soort: 'pijl', bereik: 82, v: 46, mis: 2.3, hoog: true } }),
  kruisboog: E({ naam: 'Kruisboogschutters', klasse: 'schut', uitleg: 'Bouten slaan door maliën heen, maar herladen kost tijd.', sterk: 'zwaar bepantserd voetvolk', zwak: 'ruiterij', man: 1, gebouw: 'schietbaan', techniek: 'kruisboog', goud: 11, mat: { hout: .4, ijzer: .15 }, duur: 10, hp: 46, val: 15, pantser: 1, schild: 2, reik: 1.4, herlaad: 4.2, snel: 4, straal: .5, bonus: { voet: 1.55, ruiter: 1.15 }, door: .7, schot: { soort: 'bout', bereik: 76, v: 64, mis: 1.5 } }),
  haakbus: E({ naam: 'Haakbusschutters', klasse: 'schut', uitleg: 'Donder en rook. Hun kogels en hun lawaai breken elke linie.', sterk: 'alles met pantser', zwak: 'snelle ruiterij, kort bereik', man: 1, gebouw: 'schietbaan', techniek: 'buskruit', goud: 14, mat: { ijzer: .5, hout: .2 }, duur: 12, hp: 42, val: 42, pantser: 1, schild: 1, reik: 1.4, herlaad: 6.4, snel: 3.9, straal: .5, door: 1, schot: { soort: 'kogel', bereik: 70, v: 170, mis: 2.8 } }),
  // ─── Ruiterij ───
  verkenner: E({ naam: 'Lichte ruiterij', klasse: 'ruiter', uitleg: 'Snel en wendbaar. Jaagt op schutters, tuig en vluchtelingen.', sterk: 'schutters en belegeringstuig', zwak: 'speren en piekeniers', man: 1, gebouw: 'stal', goud: 13, mat: { ijzer: .2, graan: 2 }, duur: 11, hp: 66, val: 8, pantser: 1, schild: 2, reik: 2.4, herlaad: 1.4, snel: 9.6, straal: 1, bonus: { schut: 1.7, tuig: 2.6 }, stoot: 1.6 }),
  ridder: E({ naam: 'Ridders', klasse: 'ruiter', uitleg: 'Bepantserde ruiters met lans. Een stormloop in de flank beslist een slag.', sterk: 'zwaardvechters en schutters', zwak: 'speren en piekeniers', man: 1, gebouw: 'stal', techniek: 'stijgbeugel', goud: 25, mat: { ijzer: .8, graan: 3 }, duur: 18, hp: 150, val: 12, pantser: 5, schild: 4, reik: 2.8, herlaad: 1.6, snel: 8.2, straal: 1.05, bonus: { schut: 1.3, voet: 1.25, tuig: 1.6 }, stoot: 2.6 }),
  boogruiter: E({ naam: 'Bogenruiters', klasse: 'ruiter', uitleg: 'Schieten in galop en zijn weg voor je ze raakt.', sterk: 'traag voetvolk en piekeniers', zwak: 'boogschutters en lichte ruiterij', man: 1, gebouw: 'stal', techniek: 'stijgbeugel', goud: 19, mat: { hout: .3, graan: 2 }, duur: 14, hp: 58, val: 6.5, pantser: 0, schild: 1, reik: 1.8, herlaad: 2.6, snel: 9, straal: 1, bonus: { speer: 1.3 }, schot: { soort: 'pijl', bereik: 62, v: 46, mis: 2.8, hoog: true } }),
  // ─── Belegering ───
  ram: E({ naam: 'Stormram', klasse: 'tuig', uitleg: 'Een balk onder een dak van huiden. Pijlen deren hem niet; poorten wel.', sterk: 'poorten en muren', zwak: 'zwaardvechters en ruiterij', man: 8, gebouw: 'werkplaats', goud: 70, mat: { hout: 40, ijzer: 4 }, duur: 60, hp: 420, val: 15, pantser: 2, schild: 30, reik: 4.6, herlaad: 2.6, snel: 2.9, straal: 2.4, bonus: { gebouw: 11 }, draai: 1 }),
  katapult: E({ naam: 'Katapult', klasse: 'tuig', uitleg: 'Slingert stenen in dichte rijen vijanden.', sterk: 'dichte formaties en ander tuig', zwak: 'ruiterij', man: 6, gebouw: 'werkplaats', techniek: 'belegering', goud: 110, mat: { hout: 50, ijzer: 6 }, duur: 80, hp: 120, val: 34, pantser: 0, schild: 5, reik: 0, herlaad: 7.5, snel: 2.7, straal: 1.9, bonus: { gebouw: 2.6, tuig: 1.6, schip: 1.8 }, draai: .9, schot: { soort: 'steen', bereik: 165, min: 30, v: 42, straal: 4.4, mis: 3.4, hoog: true } }),
  blijde: E({ naam: 'Blijde', klasse: 'tuig', uitleg: 'De grote slinger. Breekt muren van buiten het bereik van de torens.', sterk: 'muren, torens en poorten', zwak: 'alles wat dichtbij komt', man: 12, gebouw: 'werkplaats', techniek: 'belegering', goud: 190, mat: { hout: 90, ijzer: 10 }, duur: 120, hp: 150, val: 62, pantser: 0, schild: 5, reik: 0, herlaad: 11, snel: 1.9, straal: 3, bonus: { gebouw: 5.2 }, draai: .5, schot: { soort: 'steen', bereik: 250, min: 55, v: 48, straal: 4.2, mis: 2.2, hoog: true } }),
  bombarde: E({ naam: 'Bombarde', klasse: 'tuig', uitleg: 'Het eerste zware geschut. Geen muur is er nog tegen bestand.', sterk: 'muren, schepen en dichte rijen', zwak: 'alles wat dichtbij komt', man: 8, gebouw: 'werkplaats', techniek: 'buskruit', goud: 260, mat: { ijzer: 45, hout: 25 }, duur: 130, hp: 160, val: 85, pantser: 1, schild: 6, reik: 0, herlaad: 10.5, snel: 2.2, straal: 2, bonus: { gebouw: 4.6, schip: 2.2 }, draai: .7, schot: { soort: 'bal', bereik: 205, min: 14, v: 120, straal: 3, mis: 1.6 } }),
  // ─── Vloot ───
  galei: E({ naam: 'Galei', klasse: 'schip', uitleg: 'Roeiers maken haar snel, ook tegen de wind in. Ramt met de boeg.', sterk: 'transportschepen en koggen in windstilte', zwak: 'karvelen en branders', man: 40, gebouw: 'scheepswerf', techniek: 'scheepsbouw', goud: 170, mat: { hout: 110, laken: 4 }, duur: 110, hp: 520, val: 6, pantser: 1, schild: 3, reik: 9, herlaad: 3, snel: 9.4, straal: 8, stoot: 95, zee: true, draai: .62, bonus: { schip: 1.7 }, schot: { soort: 'pijl', bereik: 84, v: 46, mis: 4, salvo: 6, hoog: true } }),
  kogge: E({ naam: 'Oorlogskogge', klasse: 'schip', uitleg: 'Hoge boorden met torens vol schutters. Het werkpaard van elke vloot.', sterk: 'galeien van dichtbij', zwak: 'kanonnen', man: 30, gebouw: 'scheepswerf', techniek: 'scheepsbouw', goud: 210, mat: { hout: 150, laken: 8, ijzer: 6 }, duur: 130, hp: 700, val: 7, pantser: 2, schild: 4, reik: 8, herlaad: 3, snel: 6.8, straal: 9, zee: true, draai: .42, zeil: true, ruim: 20, bonus: { schip: 1.9 }, schot: { soort: 'pijl', bereik: 96, v: 48, mis: 4, salvo: 9, hoog: true } }),
  transport: E({ naam: 'Transportschip', klasse: 'schip', uitleg: 'Brengt tachtig man, paarden of tuig over zee en zet ze op het strand.', sterk: 'landingen', zwak: 'elk oorlogsschip', man: 16, gebouw: 'scheepswerf', techniek: 'scheepsbouw', goud: 120, mat: { hout: 110, laken: 6 }, duur: 90, hp: 560, val: 2, pantser: 1, schild: 3, reik: 6, herlaad: 4, snel: 6.4, straal: 9, zee: true, draai: .42, zeil: true, ruim: 80 }),
  brander: E({ naam: 'Brander', klasse: 'schip', uitleg: 'Een boot vol pek en stro. Stuur hem een vijandelijke vloot in en steek hem aan.', sterk: 'grote schepen op een kluitje', zwak: 'pijlen, voor hij aankomt', man: 6, gebouw: 'scheepswerf', techniek: 'scheepsbouw', goud: 80, mat: { hout: 45, laken: 3 }, duur: 60, hp: 320, val: 460, pantser: 0, schild: 2, reik: 9, herlaad: 1, snel: 9.8, straal: 5, zee: true, draai: .8, zeil: true }),
  karveel: E({ naam: 'Oorlogskarveel', klasse: 'schip', uitleg: 'Scherp aan de wind en met kanonnen in de zij.', sterk: 'koggen en galeien op afstand', zwak: 'enteren door galeien', man: 40, gebouw: 'scheepswerf', techniek: 'karveel', goud: 380, mat: { hout: 190, laken: 14, ijzer: 40 }, duur: 170, hp: 820, val: 42, pantser: 2, schild: 5, reik: 8, herlaad: 7, snel: 7.8, straal: 9, zee: true, draai: .5, zeil: true, bonus: { schip: 1.5, gebouw: 2.4 }, schot: { soort: 'bal', bereik: 140, v: 110, straal: 1.6, mis: 4.5, salvo: 4, breed: true } }),
  kraak: E({ naam: 'Kraak', klasse: 'schip', uitleg: 'Een drijvende vesting met twee dekken geschut. De trots van het rijk.', sterk: 'alles op zee', zwak: 'branders en wendbare schepen', man: 90, gebouw: 'scheepswerf', techniek: 'kraak', goud: 760, mat: { hout: 380, laken: 26, ijzer: 95 }, duur: 300, hp: 1650, val: 44, pantser: 3, schild: 6, reik: 9, herlaad: 7.5, snel: 5.8, straal: 12, zee: true, draai: .3, zeil: true, ruim: 60, bonus: { schip: 1.5, gebouw: 2.4 }, schot: { soort: 'bal', bereik: 155, v: 115, straal: 1.8, mis: 4.5, salvo: 8, breed: true } }),
} satisfies Record<string, EenheidInfo>;
export type Eenheid = keyof typeof EENHEDEN;
export const eenheid = (e: Eenheid): EenheidInfo => EENHEDEN[e] as EenheidInfo;
export const EENHEID_LIJST = Object.keys(EENHEDEN) as Eenheid[];
export const LAND = EENHEID_LIJST.filter(e => !eenheid(e).zee), VLOOT = EENHEID_LIJST.filter(e => eenheid(e).zee);
/** Soldaten vormen vendels van meer man; tuig en schepen staan per stuk op het veld. */
export const isStuk = (e: Eenheid) => eenheid(e).man > 1;
export const OPLEIDING: Record<Opleiding, { naam: string; icoon: string; /** Gebouwen waar dit geleerd wordt. */ in: GebouwType[] }> = { burcht: { naam: 'Burcht', icoon: 'kasteel', in: ['kasteel'] }, kazerne: { naam: 'Kazerne', icoon: 'kazerne', in: ['kazerne'] }, schietbaan: { naam: 'Schietbaan', icoon: 'schietbaan', in: ['schietbaan'] }, stal: { naam: 'Koninklijke stallen', icoon: 'stal', in: ['stal'] }, werkplaats: { naam: 'Belegeringswerkplaats', icoon: 'werkplaats', in: ['werkplaats'] }, scheepswerf: { naam: 'Scheepswerf', icoon: 'scheepswerf', in: ['scheepswerf'] }, kerk: { naam: 'Kapel of kerk', icoon: 'geloof', in: ['kapel', 'kerk', 'kathedraal'] } };
export const OPLEIDINGEN = Object.keys(OPLEIDING) as Opleiding[];
/** Welke opleiding in dit gebouw thuishoort, of null. */
export const opleidingVan = (t: GebouwType): Opleiding | null => OPLEIDINGEN.find(o => OPLEIDING[o].in.includes(t)) ?? null;
/** Hoe snel dit ene gebouw opleidt: groter en beter bezet gaat vlotter. */
export const lesTempo = (g: Gebouw) => (g.type === 'kasteel' ? 1 + g.stand * .3 : g.type === 'kapel' ? .7 : g.type === 'kathedraal' ? 1.5 : 1) * (.6 + .4 * Math.min(1, g.rendement));

// ─── Troepen: aantal man per soort (tuig en schepen per stuk) ───
export type Troepen = Partial<Record<Eenheid, number>>;
export const troepLijst = (t: Troepen) => EENHEID_LIJST.filter(e => (t[e] ?? 0) > .01).map(e => [e, t[e]!] as [Eenheid, number]);
/** Soldij per stuk per maand. Een boer met een speer kost weinig; een ridder, een kanon of een schip eet je kas leeg. */
export const soldij = (e: Eenheid) => { const E = eenheid(e); return Math.round(Math.max(.5 * E.man, E.goud * .22 - .6) * 20) / 20; };
export const troepSoldij = (t: Troepen) => troepLijst(t).reduce((s, [e, n]) => s + n * soldij(e), 0);
/** Aantal koppen, met bemanning van tuig en schepen. */
export const troepTel = (t: Troepen) => { let n = 0; for (const e in t) n += (t[e as Eenheid] ?? 0) * eenheid(e as Eenheid).man; return n; };
export const troepBij = (a: Troepen, b: Troepen, f = 1) => { for (const e in b) a[e as Eenheid] = (a[e as Eenheid] ?? 0) + (b[e as Eenheid] ?? 0) * f; return a; };
export const troepMaal = (t: Troepen, f: number): Troepen => { const u: Troepen = {}; for (const [e, n] of troepLijst(t)) { const v = isStuk(e) ? Math.round(n * f) : Math.floor(n * f); if (v > 0) u[e] = v; } return u; };
export const troepNet = (t: Troepen) => { for (const e in t) { const v = Math.round(t[e as Eenheid] ?? 0); if (v > 0) t[e as Eenheid] = v; else delete t[e as Eenheid]; } return t; };
export const deel = (t: Troepen, zee: boolean): Troepen => { const u: Troepen = {}; for (const [e, n] of troepLijst(t)) if (!!eenheid(e).zee === zee) u[e] = n; return u; };
/** Plaats die troepen in een scheepsruim innemen: ruiters en tuig tellen zwaarder. */
export const ruimNodig = (t: Troepen) => { let n = 0; for (const [e, k] of troepLijst(t)) { const i = eenheid(e); if (!i.zee) n += k * (i.klasse === 'ruiter' ? 2 : i.klasse === 'tuig' ? 14 : 1); } return n; };
export const ruimVan = (t: Troepen) => { let n = 0; for (const [e, k] of troepLijst(t)) n += k * (eenheid(e).ruim ?? 0); return n; };

/** Schade per klap van a op b, na bonus en pantser (zonder toeval). */
export function klap(a: EenheidInfo, b: EenheidInfo, schot = !!a.schot, mult = 1): number { const p = (schot ? b.schild : b.pantser) * (1 - (a.door ?? 0)); return Math.max(a.val * .14, a.val * mult * (a.bonus?.[b.klasse] ?? 1) - p); }
/** Hoeveel een man van soort a per seconde van soort b uitschakelt, voor de snelle berekening. */
function dodelijk(a: EenheidInfo, b: EenheidInfo) { const s = a.schot; let d = klap(a, b) / a.herlaad * (s ? .72 * (s.salvo ?? 1) : 1); if (s?.straal && a.klasse === 'tuig') d *= b.klasse === 'gebouw' ? 1 : b.klasse === 'schip' ? 1.1 : 5; if (a.stoot && a.klasse === 'ruiter') d *= b.klasse === 'speer' ? 1 : 1 + a.stoot * .14; if (a.klasse === 'schip' && a.stoot) d += a.stoot * .1; if (a.klasse === 'schut' && s?.soort === 'kogel') d *= 1.2; if (a.zee && a.val >= 300) d = 58; else if (a.zee && s?.breed) d *= 1.75; if (a.klasse === 'tuig' && !s) d *= .3; if (b.zee && !a.zee) d *= .5; return d * (b.zee ? .58 : .74) / b.hp; }
/** Verbeteringen uit de smederij: kracht per klasse en hoeveel schade het pantser opvangt. */
export interface Smeedwerk { val: Partial<Record<Klasse, number>>; dek: number }
export interface SlagKracht { troep: Troepen; moreel: number; mult: number; smid?: Smeedwerk; /** Dekking van muren en terrein: schade die binnenkomt wordt hierdoor gedeeld. */ dek: number }
export interface Afloop { winnaar: 0 | 1; rest: [Troepen, Troepen]; /** Verhouding van de kracht die overblijft (0,5 = gelijk op). */ kans: number }
/**
 * Snelle uitslag zonder slagveld: dezelfde getallen en dezelfde steen-papier-schaar, in korte rondes.
 * Wie minder dan een derde overhoudt of de moed verliest, slaat op de vlucht.
 */
export function berekenSlag(a: SlagKracht, b: SlagKracht, rng: Rng | null): Afloop {
  const K = [a, b].map(k => ({ ...k, l: troepLijst(k.troep).map(([e, n]) => ({ e, i: eenheid(e), n, n0: n })) })), kop = (k: typeof K[0]) => k.l.reduce((s, q) => s + q.n * q.i.man * waarde(q.i), 0), start = K.map(kop); let w: number = start[0] <= 0 ? 1 : start[1] <= 0 ? 0 : -1;
  // Zo lang duurt het voor handgemeen begint: wie schutters tegenover zich heeft, loopt eerst door de pijlen.
  const wacht = K.map((_, s) => { const v = K[1 - s].l, t = v.reduce((q, r) => q + r.n, 0) || 1; return 2 + 15 * v.reduce((q, r) => q + (r.i.schot && !r.i.zee ? r.n : 0), 0) / t; }); for (let ronde = 0; ronde < 400 && w < 0; ronde++) { const dood = K.map((k, s) => { const v = K[1 - s], tot = v.l.reduce((q, r) => q + r.n * r.i.man, 0) || 1, u = new Array(v.l.length).fill(0) as number[], eigen = k.l.reduce((q, r) => q + (r.i.schot ? 0 : r.n * r.i.man), 0) || 1, front = clamp((tot / eigen) ** .5, .5, 1); /* wie met velen is, krijgt niet iedereen in de voorste rij */ for (const x of k.l) { if (x.n <= 0) continue; const ver = x.i.schot ? ronde < wacht[s] ? 1 : .7 : ronde < wacht[s] * 4.2 / x.i.snel && !x.i.zee ? 0 : x.i.zee ? .82 : .82 * front; v.l.forEach((y, j) => { if (y.n > 0) u[j] += x.n * y.n * y.i.man / tot * dodelijk(x.i, y.i) * ver * k.mult * (k.smid?.val[x.i.klasse] ?? 1) * (.6 + k.moreel / 200) / (v.dek * (v.smid?.dek ?? 1)) * (rng ? .75 + rng.next() * .5 : 1); }); } return u; }); dood.forEach((u, s) => K[1 - s].l.forEach((y, j) => { y.n = Math.max(0, y.n - u[j]); if (y.i.zee && y.i.val >= 300) y.n *= .9; })); /* een brander brandt maar een keer */ const r = K.map((k, s) => kop(k) / start[s]), grens = K.map(k => .36 - clamp(k.moreel, 0, 100) * .0016); if (r[0] < grens[0] || r[1] < grens[1]) w = r[0] / grens[0] < r[1] / grens[1] ? 1 : 0; }
  if (w < 0) w = 1; const over = K.map((k, s) => kop(k) / Math.max(1, start[s])), rest = K.map((k, s) => { const u: Troepen = {}; for (const q of k.l) { const terug = s === w ? .22 : .06, n = q.n + (q.n0 - q.n) * (isStuk(q.e) ? 0 : terug), v = Math.round(n); if (v > 0) u[q.e] = v; } return u; }) as [Troepen, Troepen]; const kr = start[0] * over[0] / a.dek * .0001 + over[0], kv = start[1] * over[1] / b.dek * .0001 + over[1]; return { winnaar: w as 0 | 1, rest, kans: clamp(.5 + (kr - kv) * .62, .02, .98) };
}
/** Gewicht van een man in de kracht van een leger. */
export const waarde = (i: EenheidInfo) => Math.sqrt(i.hp * i.val * (i.schot?.salvo ?? 1) / i.herlaad * (i.schot ? 1.5 : 1)) / (i.man > 1 ? i.man : 1) / 14;
export const sterkte = (t: Troepen) => { let s = 0; for (const [e, n] of troepLijst(t)) s += n * eenheid(e).man * waarde(eenheid(e)); return s; };

// ─── Samenstelling van vreemde legers ───
export type Aard = 'krijgshaftig' | 'handelsgeest' | 'vroom' | 'sluw' | 'eigen';
const MENGSEL: Record<Aard, Partial<Record<Eenheid, number>>> = {
  eigen: { speer: 30, zwaard: 20, boog: 24, verkenner: 10, ridder: 10, piek: 8, kruisboog: 10, haakbus: 9, boogruiter: 3, monnik: 2, garde: 3 },
  krijgshaftig: { speer: 26, zwaard: 24, boog: 16, verkenner: 10, ridder: 20, piek: 12, kruisboog: 6, haakbus: 8, garde: 4 },
  handelsgeest: { speer: 26, zwaard: 14, boog: 18, kruisboog: 26, piek: 14, verkenner: 10, haakbus: 16, ridder: 5, monnik: 1 },
  vroom: { speer: 28, zwaard: 26, boog: 20, kruisboog: 8, verkenner: 8, ridder: 14, piek: 10, haakbus: 6, monnik: 5, garde: 3 },
  sluw: { speer: 24, zwaard: 12, boog: 32, verkenner: 18, boogruiter: 18, piek: 6, kruisboog: 6, haakbus: 5, ridder: 4 },
};
const EIS: Partial<Record<Eenheid, number>> = { piek: 1, kruisboog: 1, haakbus: 2, katapult: 1, blijde: 1, bombarde: 2, karveel: 2, kraak: 2 };
/** Verdeelt n man over soorten zoals dit huis graag vecht, passend bij het tijdperk. */
export function samenstel(n: number, aard: Aard, tijdperk: number, o: { garnizoen?: boolean; tuig?: number } = {}): Troepen { const M = MENGSEL[aard], u: Troepen = {}; let s = 0; const g = (e: Eenheid) => (EIS[e] ?? 0) > tijdperk ? 0 : (M[e] ?? 0) * (o.garnizoen ? eenheid(e).klasse === 'ruiter' ? .25 : eenheid(e).klasse === 'schut' ? 1.6 : 1 : 1); for (const e of LAND) s += g(e); for (const e of LAND) { const v = Math.round(n * g(e) / s); if (v > 0) u[e] = v; } if (o.tuig) { const t = o.tuig; u.ram = Math.max(1, Math.round(t * .4)); if (tijdperk > 0) { u.katapult = Math.round(t * .3); u.blijde = Math.max(1, Math.round(t * .4)); } if (tijdperk > 1) { u.bombarde = Math.max(1, Math.round(t * .5)); delete u.blijde; } } return troepNet(u); }
/** Een vloot van ongeveer n schepen. */
export function samenstelVloot(n: number, aard: Aard, tijdperk: number, landing = false): Troepen { const u: Troepen = {}, k = (e: Eenheid, f: number) => { const v = Math.round(n * f); if (v > 0) u[e] = v; }; if (tijdperk > 1) { k('kraak', aard === 'handelsgeest' ? .2 : .12); k('karveel', .4); k('galei', .16); k('kogge', .16); k('brander', aard === 'sluw' ? .24 : .1); } else { k('galei', aard === 'handelsgeest' || aard === 'krijgshaftig' ? .42 : .3); k('kogge', aard === 'vroom' ? .55 : .42); k('brander', aard === 'sluw' ? .28 : .12); } if (!troepTel(u)) u.kogge = Math.max(1, Math.round(n)); if (landing) u.transport = Math.max(2, Math.round(n * .5)); return u; }

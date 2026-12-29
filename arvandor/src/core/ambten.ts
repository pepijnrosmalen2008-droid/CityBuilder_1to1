import type { GebouwType } from './gebouwen';
import type { Bundel } from './goederen';

// ════════════════════════════════════════════════════════════════════════════════════
// AMBTEN: mensen met een naam die je in een bepaald gebouw opleidt en daarna ergens neerzet
// Een priester komt uit de kerk, een geleerde uit de school, een aanvoerder uit de burcht. Wat zo iemand doet
// hangt af van waar hij staat: in de stad, in een streek, aan een vreemd hof of bij een leger.
// ════════════════════════════════════════════════════════════════════════════════════
export type Ambt = 'priester' | 'heelmeester' | 'geleerde' | 'koopman' | 'rentmeester' | 'gezant' | 'bouwmeester' | 'aanvoerder';
/** Plek waar iemand zijn ambt uitoefent: thuis, in een eigen streek, in den vreemde, of bij een leger of vloot. */
export type Post = 'stad' | 'streek' | 'vreemd' | 'leger';
export interface AmbtInfo {
  naam: string; meer: string; icoon: string; uitleg: string; /** Hoeveel mensen elk gebouw in dit ambt kan hebben. */ plaats: Partial<Record<GebouwType, number>>;
  goud: number; mat: Bundel; /** Opleidingstijd in tellen. */ duur: number; /** Goud per maand. */ loon: number; /** Zo geleerd (0-100) moet iemand minstens zijn. */ kennis: number;
  /** Wat iemand per soort plek doet; ontbreekt een plek, dan kan hij daar niet heen. */ doet: Partial<Record<Post, string>>;
}
export const AMBTEN: Record<Ambt, AmbtInfo> = {
  priester: { naam: 'Priester', meer: 'Priesters', icoon: 'geloof', uitleg: 'Brengt rust waar hij preekt, en twijfel waar een ander regeert.', plaats: { kapel: 1, kerk: 3, kathedraal: 6 }, goud: 45, mat: { laken: 1 }, duur: 300, loon: 4, kennis: 0, doet: { stad: 'Mensen zijn tevredener', streek: 'Minder onrust', vreemd: 'Het volk keert zich van zijn vorst af en kiest eerder voor ons', leger: 'Moreel stijgt en zakt minder' } },
  heelmeester: { naam: 'Heelmeester', meer: 'Heelmeesters', icoon: 'gezond', uitleg: 'Houdt mensen in leven, thuis en te velde.', plaats: { hospitaal: 3, universiteit: 1 }, goud: 70, mat: { laken: 2 }, duur: 420, loon: 6, kennis: 20, doet: { stad: 'Minder ziekte en sterfte', streek: 'Bevolking groeit sneller', leger: 'Na een slag komt een deel van de gewonden terug' } },
  geleerde: { naam: 'Geleerde', meer: 'Geleerden', icoon: 'kennis', uitleg: 'Zoekt uit hoe het beter kan, en leert van wat anderen al weten.', plaats: { school: 1, universiteit: 4 }, goud: 80, mat: { laken: 1 }, duur: 480, loon: 6, kennis: 35, doet: { stad: 'Meer onderzoek', streek: 'Welvaart groeit', vreemd: 'Brengt kennis van dat hof mee naar huis' } },
  koopman: { naam: 'Koopman', meer: 'Kooplui', icoon: 'drukte', uitleg: 'Verdient meer naarmate zijn handelspost verder weg ligt.', plaats: { markt: 1, haven: 2 }, goud: 90, mat: { laken: 3 }, duur: 300, loon: 3, kennis: 0, doet: { stad: 'Betere prijzen op de markt', streek: 'Welvaart groeit', vreemd: 'Handelspost: goud per maand, meer als het ver weg is' } },
  rentmeester: { naam: 'Rentmeester', meer: 'Rentmeesters', icoon: 'belasting', uitleg: 'Zorgt dat de belasting klopt en de boeren dat ook vinden.', plaats: { raadhuis: 3 }, goud: 75, mat: {}, duur: 360, loon: 6, kennis: 20, doet: { stad: 'Meer belasting komt echt binnen', streek: 'Meer belasting en minder onrust' } },
  gezant: { naam: 'Gezant', meer: 'Gezanten', icoon: 'diplomatie', uitleg: 'Spreekt namens de kroon aan een vreemd hof.', plaats: { raadhuis: 2 }, goud: 85, mat: { laken: 2 }, duur: 300, loon: 7, kennis: 20, doet: { vreemd: 'De band met dit huis wordt beter en ze vallen minder snel aan' } },
  bouwmeester: { naam: 'Bouwmeester', meer: 'Bouwmeesters', icoon: 'bouw', uitleg: 'Bouwt sneller, en breekt sneller af.', plaats: { timmerwerf: 1, werkplaats: 1 }, goud: 80, mat: { gereedschap: 4 }, duur: 420, loon: 6, kennis: 0, doet: { stad: 'Alle bouw gaat sneller', streek: 'Stad en vesting groeien sneller', leger: 'Een beleg duurt korter' } },
  aanvoerder: { naam: 'Aanvoerder', meer: 'Aanvoerders', icoon: 'leger', uitleg: 'Een leger met een aanvoerder vecht beter en leert sneller.', plaats: { kasteel: 2, kazerne: 1 }, goud: 110, mat: { ijzer: 4 }, duur: 480, loon: 8, kennis: 0, doet: { stad: 'Alle opleidingen gaan sneller', streek: 'Het garnizoen groeit', leger: 'Meer kracht, sneller ervaren, snellere mars' } },
};
export const AMBT_LIJST = Object.keys(AMBTEN) as Ambt[];
/** Welke ambten in dit gebouw geleerd worden. */
export const ambtenVan = (t: GebouwType) => AMBT_LIJST.filter(a => AMBTEN[a].plaats[t]);

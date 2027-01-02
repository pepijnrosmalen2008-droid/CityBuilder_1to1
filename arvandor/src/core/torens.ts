import { STANDEN, info } from './gebouwen';
import type { Gebouw } from './gebouwen';
import type { Bundel } from './goederen';

// ════════════════════════════════════════════════════════════════════════════════════
// TORENS: vier standen, van houten uitkijk op een stenen voet tot een toren met geschut
// Elke stand schiet verder en vaker, ziet verder, houdt een grotere wijk veilig en valt minder snel om.
// ════════════════════════════════════════════════════════════════════════════════════

export interface TorenStand {
  naam: string; uitleg: string; goud: number; mat: Bundel; /** Vanaf dit tijdperk. */ tijd: number; bouwtijd: number; onderhoud: number;
  /** Zo ver schiet hij, in meters. */ bereik: number; /** Man die een volle toren per dag neerhaalt. */ raak: number; /** Meters extra zicht. */ zicht: number; /** Hoe lang hij het uithoudt. */ hp: number; /** Keer zoveel bereik en mensen voor de wacht. */ ver: number; veel: number; /** Kanonnen kunnen ook belegeringstuig breken. */ kanon?: true;
}
export const TORENS: TorenStand[] = [
  { naam: 'Wachttoren', uitleg: 'Een uitkijk met een paar boogschutters.', goud: 0, mat: {}, tijd: 0, bouwtijd: 18, onderhoud: 0, bereik: 95, raak: .5, zicht: 0, hp: 420, ver: 1, veel: 1 },
  { naam: 'Versterkte toren', uitleg: 'Hoger, met een houten gaanderij vanwaar je recht naar beneden schiet.', goud: 190, mat: { steen: 60, hout: 30 }, tijd: 0, bouwtijd: 26, onderhoud: 3, bereik: 118, raak: 1.1, zicht: 160, hp: 800, ver: 1.1, veel: 1.25 },
  { naam: 'Donjon', uitleg: 'Een woontoren met dikke muren en kruisboogschutters op elke verdieping.', goud: 440, mat: { steen: 150, hout: 40, ijzer: 12 }, tijd: 1, bouwtijd: 40, onderhoud: 7, bereik: 142, raak: 2, zicht: 320, hp: 1400, ver: 1.2, veel: 1.5 },
  { naam: 'Geschuttoren', uitleg: 'Kanonnen achter schietgaten. Haalt een legerkamp voor de muur en breekt belegeringstuig.', goud: 920, mat: { steen: 190, hout: 60, ijzer: 60 }, tijd: 3, bouwtijd: 56, onderhoud: 14, bereik: 225, raak: 3.4, zicht: 420, hp: 2200, ver: 1.3, veel: 1.8, kanon: true },
];
export const toren = (stand: number) => TORENS[Math.max(0, Math.min(TORENS.length - 1, stand))];
/** Hoe lang een gebouw erover doet, in seconden met één volle ploeg. */
export const bouwduur = (g: Gebouw) => g.type === 'wachttoren' ? toren(g.stand).bouwtijd : info(g.type).bouwtijd * (g.type === 'huis' ? 1 + g.stand * .4 : 1);
/** Hoe dit gebouw heet; een toren krijgt bij elke stand een andere naam. */
export const naamVan = (g: Gebouw) => g.type === 'wachttoren' ? toren(g.stand).naam : g.type === 'huis' ? STANDEN[g.stand].naam : info(g.type).naam;
const HET = new Set<Gebouw['type']>(['hospitaal', 'raadhuis', 'pakhuis', 'houthakker', 'markt', 'toernooiveld', 'jachtslot', 'ordehuis', 'fort', 'wegkruis', 'munthuis']);
/** Met lidwoord, midden in een zin. */
export const deNaam = (g: Gebouw) => g.type === 'huis' ? 'dit huis' : `${HET.has(g.type) && info(g.type).naam !== 'Rijksmunt' ? 'het' : 'de'} ${naamVan(g).toLowerCase()}`;

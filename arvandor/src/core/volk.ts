import type { Eenheid } from './eenheden';
import type { GebouwType } from './gebouwen';

// ════════════════════════════════════════════════════════════════════════════════════
// VOLKEN: waar een rijk vandaan komt
// Elk volk heeft twee dingen die het beter kan, één soort soldaat die niemand anders heeft en één eigen gebouw.
// Je kiest er een bij het begin. Wie de hoofdstad van een ander volk inneemt, leert hun soldaten en hun gebouw erbij.
// ════════════════════════════════════════════════════════════════════════════════════
export type Volk = 'rivier' | 'ridder' | 'kust' | 'woud' | 'orde' | 'berg';
export interface VolkInfo { naam: string; /** Zo heten de mensen. */ mensen: string; icoon: string; tekst: string; plus: [string, string]; eenheid: Eenheid; gebouw: GebouwType; /** Letter in het bouwrijtje van een stadje. */ stap: string }
export const VOLKEN: Record<Volk, VolkInfo> = {
  rivier: { naam: 'Rivierland', mensen: 'Rivierlanders', icoon: 'water', tekst: 'Dijken, kades en geduld. Wie met water leeft, leert bouwen.', plus: ['Bouwen gaat 20% sneller', 'Belasting +6%'], eenheid: 'leeuwenwacht', gebouw: 'munthuis', stap: '1' },
  ridder: { naam: 'Ridderland', mensen: 'Ridderlanders', icoon: 'e-ridder', tekst: 'Kinderen leren hier rijden voor ze leren lopen. Lezen komt later, of niet.', plus: ['Opleiden gaat 20% sneller', 'Leger +5%'], eenheid: 'drakenridder', gebouw: 'toernooiveld', stap: '2' },
  kust: { naam: 'Kustland', mensen: 'Kustlanders', icoon: 'schip', tekst: 'Alles is te koop, ook een goed gesprek.', plus: ['Handel +18%', 'Schepen 15% goedkoper'], eenheid: 'zeesoldaat', gebouw: 'koopmanshof', stap: '3' },
  woud: { naam: 'Woudland', mensen: 'Woudlanders', icoon: 'boom', tekst: 'Je ziet ze niet. Dat is precies de bedoeling.', plus: ['Hinderlagen slaan harder toe', 'Legers en torens zien 20% verder'], eenheid: 'langboog', gebouw: 'jachtslot', stap: '4' },
  orde: { naam: 'Ordeland', mensen: 'Ordelanders', icoon: 'geloof', tekst: 'Bidden bij zonsopgang, muren bouwen tot zonsondergang.', plus: ['Onderzoek +12%', 'Muren en forten 15% sterker'], eenheid: 'ordebroeder', gebouw: 'ordehuis', stap: '5' },
  berg: { naam: 'Bergland', mensen: 'Berglanders', icoon: 'bergen', tekst: 'Onder de grond is het warm, zeggen ze. Boven de grond zeggen ze weinig.', plus: ['Winning +20%', 'Aders gaan 30% langer mee'], eenheid: 'bijlman', gebouw: 'bergsmederij', stap: '6' },
};
export const VOLKLIJST = Object.keys(VOLKEN) as Volk[];
/** Van welk volk elk huis is; het eerste is dat van de speler, tot die iets anders kiest. */
export const HUISVOLK: Volk[] = ['rivier', 'ridder', 'kust', 'woud', 'orde', 'berg'];

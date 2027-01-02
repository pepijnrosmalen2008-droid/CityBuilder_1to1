import type { Eenheid } from './eenheden';
import type { Bundel, Goed } from './goederen';
import type { Volk } from './volk';

// ════════════════════════════════════════════════════════════════════════════════════
// GEBOUWEN: wat ze doen, kosten en nodig hebben
// Woonhuizen en werkplaatsen groeien vanzelf op bestemde kavels; de rest plaatst de vorst zelf.
// ════════════════════════════════════════════════════════════════════════════════════

export type Dekking = 'water' | 'markt' | 'geloof' | 'vermaak' | 'zorg' | 'onderwijs' | 'veiligheid';
export const DEKKINGEN: Record<Dekking, { naam: string; mist: string }> = {
  water: { naam: 'Water', mist: 'geen waterput in de buurt' }, markt: { naam: 'Markt', mist: 'markt te ver lopen' }, geloof: { naam: 'Geloof', mist: 'geen kerk op loopafstand' },
  vermaak: { naam: 'Vermaak', mist: 'geen herberg in de buurt' }, zorg: { naam: 'Zorg', mist: 'geen hospitaal in de buurt' }, onderwijs: { naam: 'Onderwijs', mist: 'geen school in de buurt' }, veiligheid: { naam: 'Veiligheid', mist: 'wacht komt hier nauwelijks' },
};
export const DEK_LIJST = Object.keys(DEKKINGEN) as Dekking[];
export type Groep = 'wonen' | 'ambacht' | 'voedsel' | 'grondstof' | 'voorziening' | 'handel' | 'verdediging' | 'burcht' | 'sier';
export type GebouwType = keyof typeof TYPEN;
export interface TypeInfo {
  naam: string; groep: Groep; uitleg: string; b: number; d: number;
  goud: number; mat?: Bundel; onderhoud: number; bouwtijd: number;
  werk?: number; wonen?: number; modellen: string[];
  maakt?: Bundel; vraagt?: Bundel; /** Per maand bij volle bezetting en goede ligging. */ /** Kennis per maand. */ kennis?: number;
  dekt?: { soort: Dekking; bereik: number; cap: number };
  aanzien?: number; tijdperk?: number; techniek?: string; uniek?: boolean;
  plek?: 'oever' | 'bos' | 'steen' | 'erts' | 'zilver' | 'vrucht'; plekUitleg?: string; akkers?: number; pakhuis?: number; soldaten?: number; hoog?: boolean; /** Alleen dit volk bouwt het. */ volk?: Volk;
}
const T = (t: TypeInfo) => t;
export const TYPEN = {
  // Groeit op kavels.
  huis: T({ naam: 'Woonhuis', groep: 'wonen', uitleg: 'Groeit van hut tot patriciërshuis.', b: 7, d: 9, goud: 0, mat: { hout: 6 }, onderhoud: 0, bouwtijd: 14, wonen: 6, werk: 1, modellen: [] }),
  smidse: T({ naam: 'Smederij', groep: 'ambacht', uitleg: 'Maakt gereedschap of wapens van ijzer en hout. Wat van de twee bepaal je bij Economie.', b: 9, d: 11, goud: 0, mat: { hout: 8, steen: 4 }, onderhoud: 2, bouwtijd: 18, werk: 7, modellen: ['smidse'], vraagt: { ijzer: 9, hout: 6 }, maakt: { gereedschap: 9 } }),
  bakkerij: T({ naam: 'Bakkerij', groep: 'ambacht', uitleg: 'Bakt brood van meel.', b: 9, d: 10, goud: 0, mat: { hout: 8, steen: 4 }, onderhoud: 2, bouwtijd: 18, werk: 6, modellen: ['bakkerij'], vraagt: { meel: 110, hout: 5 }, maakt: { brood: 130 } }),
  weverij: T({ naam: 'Weverij', groep: 'ambacht', uitleg: 'Weeft laken van wol.', b: 11, d: 11, goud: 0, mat: { hout: 10 }, onderhoud: 2, bouwtijd: 18, werk: 10, modellen: ['weverij'], vraagt: { wol: 34 }, maakt: { laken: 24 } }),
  brouwerij: T({ naam: 'Brouwerij', groep: 'ambacht', uitleg: 'Brouwt bier van graan.', b: 10, d: 11, goud: 0, mat: { hout: 10, steen: 5 }, onderhoud: 2, bouwtijd: 18, werk: 7, modellen: ['brouwerij'], vraagt: { graan: 40, hout: 3 }, maakt: { bier: 46 } }),
  timmerwerf: T({ naam: 'Timmerwerf', groep: 'ambacht', uitleg: 'Versnelt alle bouw in het rijk.', b: 10, d: 11, goud: 0, mat: { hout: 8 }, onderhoud: 2, bouwtijd: 14, werk: 8, modellen: ['timmerwerf'], vraagt: { hout: 5 }, maakt: {} }),
  // Voedsel.
  boerderij: T({ naam: 'Boerderij', groep: 'voedsel', uitleg: 'Verbouwt graan op de eigen akkers. Hoe meer land, hoe meer graan. Oogst in de zomer en vroege herfst.', b: 28, d: 22, goud: 90, mat: { hout: 30 }, onderhoud: 4, bouwtijd: 20, werk: 22, modellen: ['boerderij'], maakt: { graan: 175 }, akkers: 3, plek: 'vrucht', plekUitleg: 'Vruchtbare, vlakke grond' }),
  molen: T({ naam: 'Windmolen', groep: 'voedsel', uitleg: 'Maalt graan tot meel.', b: 11, d: 11, goud: 140, mat: { hout: 25, steen: 20 }, onderhoud: 4, bouwtijd: 24, werk: 6, modellen: ['molen'], vraagt: { graan: 330 }, maakt: { meel: 330 } }),
  visserij: T({ naam: 'Visserij', groep: 'voedsel', uitleg: 'Vissersboten op de rivier.', b: 9, d: 11, goud: 60, mat: { hout: 18 }, onderhoud: 2, bouwtijd: 14, werk: 10, modellen: ['visserij'], maakt: { vis: 62 }, plek: 'oever', plekUitleg: 'Aan de oever' }),
  schaapskooi: T({ naam: 'Schaapskooi', groep: 'voedsel', uitleg: 'Schapen voor wol en vlees.', b: 16, d: 12, goud: 80, mat: { hout: 22 }, onderhoud: 3, bouwtijd: 16, werk: 9, modellen: ['schaapskooi'], akkers: 1, maakt: { wol: 34, vlees: 26 }, plek: 'vrucht', plekUitleg: 'Open weidegrond' }),
  graanschuur: T({ naam: 'Graanschuur', groep: 'voedsel', uitleg: 'Bewaart voedsel voor de winter (+900).', b: 14, d: 11, goud: 110, mat: { hout: 35 }, onderhoud: 3, bouwtijd: 18, werk: 4, modellen: ['graanschuur'], pakhuis: 900 }),
  // Grondstoffen.
  houthakker: T({ naam: 'Houthakkerskamp', groep: 'grondstof', uitleg: 'Kapt hout; het bos eromheen dunt uit en groeit langzaam terug.', b: 14, d: 11, goud: 50, onderhoud: 2, bouwtijd: 10, werk: 10, modellen: ['houthakker'], maakt: { hout: 58 }, plek: 'bos', plekUitleg: 'In of naast bos' }),
  steengroeve: T({ naam: 'Steengroeve', groep: 'grondstof', uitleg: 'Hakt bouwsteen uit de heuvels.', b: 22, d: 24, goud: 120, mat: { hout: 20 }, onderhoud: 4, bouwtijd: 18, werk: 16, modellen: ['steengroeve'], maakt: { steen: 46 }, plek: 'steen', plekUitleg: 'Op rotsige grond' }),
  ijzermijn: T({ naam: 'IJzermijn', groep: 'grondstof', uitleg: 'Delft erts en smelt ijzer.', b: 24, d: 16, goud: 220, mat: { hout: 40, steen: 15 }, onderhoud: 6, bouwtijd: 24, werk: 18, modellen: ['ijzermijn'], maakt: { ijzer: 30 }, plek: 'erts', plekUitleg: 'Op een ertsader' }),
  zilvermijn: T({ naam: 'Zilvermijn', groep: 'grondstof', uitleg: 'Zilver voor de munt: elke maand goud, tot de ader op is. Ligt maar op een paar plekken.', b: 24, d: 16, goud: 420, mat: { hout: 60, steen: 30, gereedschap: 10 }, onderhoud: 10, bouwtijd: 30, werk: 20, modellen: ['ijzermijn'], plek: 'zilver', plekUitleg: 'Op een zilverader' }),
  // Voorzieningen.
  put: T({ naam: 'Waterput', groep: 'voorziening', uitleg: 'Schoon water en bluswater.', b: 4, d: 4, goud: 15, mat: { steen: 6 }, onderhoud: .5, bouwtijd: 5, modellen: ['put'], dekt: { soort: 'water', bereik: 190, cap: 900 } }),
  markt: T({ naam: 'Marktplein', groep: 'voorziening', uitleg: 'Kramen met voedsel en waren; brengt een wijk tot leven.', b: 28, d: 24, goud: 120, mat: { hout: 20, steen: 12 }, onderhoud: 4, bouwtijd: 12, werk: 18, modellen: ['markt'], dekt: { soort: 'markt', bereik: 420, cap: 3600 }, aanzien: 1 }),
  kapel: T({ naam: 'Kapel', groep: 'voorziening', uitleg: 'Klein godshuis voor een buurt.', b: 9, d: 14, goud: 130, mat: { steen: 35, hout: 10 }, onderhoud: 4, bouwtijd: 20, werk: 3, modellen: ['kapel'], dekt: { soort: 'geloof', bereik: 280, cap: 1500 }, aanzien: 1 }),
  kerk: T({ naam: 'Stadskerk', groep: 'voorziening', uitleg: 'Stenen kerk met hoge toren.', b: 18, d: 36, goud: 480, mat: { steen: 160, hout: 40 }, onderhoud: 10, bouwtijd: 50, werk: 9, modellen: ['kerk'], dekt: { soort: 'geloof', bereik: 520, cap: 5200 }, aanzien: 4 }),
  kathedraal: T({ naam: 'Kathedraal', groep: 'voorziening', uitleg: 'Het trotse hart van het bisdom.', b: 44, d: 66, goud: 2600, mat: { steen: 900, hout: 160, ijzer: 60 }, onderhoud: 30, bouwtijd: 160, werk: 30, modellen: ['kathedraal'], dekt: { soort: 'geloof', bereik: 1100, cap: 20000 }, aanzien: 14, techniek: 'gotiek', uniek: true }),
  herberg: T({ naam: 'Herberg', groep: 'voorziening', uitleg: 'Bier, muziek en nieuws.', b: 20, d: 12, goud: 150, mat: { hout: 35, steen: 10 }, onderhoud: 4, bouwtijd: 18, werk: 10, modellen: ['herberg'], vraagt: { bier: 16 }, dekt: { soort: 'vermaak', bereik: 360, cap: 2600 }, aanzien: 1 }),
  hospitaal: T({ naam: 'Hospitaal', groep: 'voorziening', uitleg: 'Monniken verzorgen zieken. Remt epidemieën.', b: 17, d: 24, goud: 320, mat: { steen: 70, hout: 30 }, onderhoud: 9, bouwtijd: 32, werk: 14, modellen: ['hospitaal'], dekt: { soort: 'zorg', bereik: 560, cap: 5000 }, aanzien: 2 }),
  school: T({ naam: 'Kloosterschool', groep: 'voorziening', uitleg: 'Leert kinderen lezen en rekenen; levert kennis.', b: 12, d: 10, goud: 210, mat: { hout: 25, steen: 30 }, onderhoud: 6, bouwtijd: 24, werk: 7, modellen: ['school'], dekt: { soort: 'onderwijs', bereik: 460, cap: 2600 }, aanzien: 1, kennis: 3 }),
  universiteit: T({ naam: 'Universiteit', groep: 'voorziening', uitleg: 'Geleerden uit heel het land; veel kennis.', b: 44, d: 44, goud: 1900, mat: { steen: 460, hout: 160, ijzer: 30 }, onderhoud: 24, bouwtijd: 120, werk: 40, modellen: ['universiteit'], dekt: { soort: 'onderwijs', bereik: 1200, cap: 14000 }, aanzien: 9, techniek: 'scholastiek', uniek: true, kennis: 18 }),
  drukkerij: T({ naam: 'Drukkerij', groep: 'voorziening', uitleg: 'Boeken, pamfletten en af en toe een schandaal. Levert kennis; een tweede levert de helft.', b: 12, d: 14, goud: 640, mat: { hout: 70, steen: 60, ijzer: 15 }, onderhoud: 9, bouwtijd: 34, werk: 12, modellen: ['drukkerij'], aanzien: 2, techniek: 'boekdruk', kennis: 14 }),
  sterrenwacht: T({ naam: 'Sterrenwacht', groep: 'voorziening', uitleg: 'Geleerden die \'s nachts werken en overdag gelijk hebben. Levert veel kennis.', b: 20, d: 14, goud: 2800, mat: { steen: 360, hout: 90, ijzer: 70 }, onderhoud: 20, bouwtijd: 90, werk: 14, modellen: ['sterrenwacht'], aanzien: 10, techniek: 'wetenschap', uniek: true, kennis: 30 }),
  raadhuis: T({ naam: 'Raadhuis', groep: 'voorziening', uitleg: 'Bestuur en belastingkantoor: +12% belasting.', b: 18, d: 16, goud: 620, mat: { steen: 140, hout: 60 }, onderhoud: 10, bouwtijd: 50, werk: 22, modellen: ['raadhuis'], aanzien: 5, uniek: true }),
  // Handel.
  pakhuis: T({ naam: 'Pakhuis', groep: 'handel', uitleg: 'Opslag voor hout, steen, ijzer en waren (+700).', b: 11, d: 18, goud: 160, mat: { hout: 45, steen: 15 }, onderhoud: 4, bouwtijd: 20, werk: 8, modellen: ['pakhuis'], pakhuis: 700 }),
  haven: T({ naam: 'Handelshaven', groep: 'handel', uitleg: 'Koggen brengen handel; opent zeeroutes.', b: 28, d: 26, goud: 520, mat: { hout: 130, steen: 50 }, onderhoud: 10, bouwtijd: 40, werk: 34, modellen: ['haven'], plek: 'oever', plekUitleg: 'Aan diep water', aanzien: 3 }),
  compagnie: T({ naam: 'Handelscompagnie', groep: 'handel', uitleg: 'Aandelen, kaarten en een zaal vol heren die nooit gevaren hebben. Handel +25%, plaats voor drie karavanen en opslag (+900).', b: 29, d: 23, goud: 3200, mat: { steen: 380, hout: 260, laken: 60 }, onderhoud: 26, bouwtijd: 100, werk: 44, modellen: ['compagnie'], pakhuis: 900, aanzien: 10, techniek: 'compagnieen', uniek: true }),
  // Fabrieken.
  spinnerij: T({ naam: 'Spinnerij', groep: 'ambacht', uitleg: 'Vijf verdiepingen spillen op stoom. Maakt laken van wol, zoveel als zes weverijen, en veel lawaai.', b: 29, d: 29, goud: 4600, mat: { steen: 420, hout: 220, ijzer: 170 }, onderhoud: 34, bouwtijd: 110, werk: 46, modellen: ['spinnerij'], vraagt: { wol: 190, hout: 14 }, maakt: { laken: 155 }, techniek: 'spinmachine' }),
  hoogoven: T({ naam: 'Hoogoven', groep: 'grondstof', uitleg: 'Smelt ijzer met cokes, dag en nacht. Een hoogoven levert zoveel als vier mijnen.', b: 35, d: 27, goud: 4200, mat: { steen: 520, ijzer: 120, hout: 80 }, onderhoud: 32, bouwtijd: 100, werk: 40, modellen: ['hoogoven'], vraagt: { hout: 26 }, maakt: { ijzer: 124 }, techniek: 'cokes' }),
  // Verdediging.
  wachttoren: T({ naam: 'Wachttoren', groep: 'verdediging', uitleg: 'Houdt de wijk veilig, ziet brand vroeg en schiet op vijanden die te dichtbij komen. Drie keer uit te bouwen.', b: 7, d: 7, goud: 120, mat: { steen: 45, hout: 10 }, onderhoud: 4, bouwtijd: 18, werk: 6, modellen: ['wachttoren', 'wachttoren2', 'wachttoren3', 'wachttoren4'], dekt: { soort: 'veiligheid', bereik: 420, cap: 4200 }, hoog: true }),
  fort: T({ naam: 'Fort', groep: 'verdediging', uitleg: 'Een sterke plek in het open veld. Houdt elk vijandelijk leger tegen dat langs wil, ziet ver en geeft het seinvuur door.', b: 32, d: 32, goud: 380, mat: { steen: 110, hout: 60 }, onderhoud: 14, bouwtijd: 40, modellen: ['fort'], hoog: true }),
  kazerne: T({ naam: 'Kazerne', groep: 'verdediging', uitleg: 'Leidt soldaten op en houdt de orde (+150 plaatsen).', b: 24, d: 20, goud: 420, mat: { steen: 90, hout: 60 }, onderhoud: 12, bouwtijd: 36, werk: 20, modellen: ['kazerne'], dekt: { soort: 'veiligheid', bereik: 620, cap: 7000 }, soldaten: 150 }),
  // Eigen gebouwen: elk volk heeft er een.
  munthuis: T({ naam: 'Rijksmunt', groep: 'voorziening', uitleg: 'Hier wordt geld gemaakt, letterlijk. Belasting +8%, en elke zilvermijn levert 40% meer op.', b: 22, d: 18, goud: 780, mat: { steen: 190, hout: 50, ijzer: 20 }, onderhoud: 9, bouwtijd: 50, werk: 14, modellen: ['munthuis'], aanzien: 5, uniek: true, volk: 'rivier' }),
  toernooiveld: T({ naam: 'Toernooiveld', groep: 'verdediging', uitleg: 'Een zandbaan, twee tribunes en veel gebroken lansen. Opleiden gaat 20% sneller, leger +3%, en heel de stad komt kijken.', b: 46, d: 28, goud: 560, mat: { hout: 170, steen: 30 }, onderhoud: 9, bouwtijd: 36, werk: 10, modellen: ['toernooiveld'], dekt: { soort: 'vermaak', bereik: 620, cap: 5200 }, aanzien: 5, soldaten: 60, uniek: true, volk: 'ridder' }),
  koopmanshof: T({ naam: 'Koopmanshof', groep: 'handel', uitleg: 'Slaapzalen, pakhuizen en een binnenplaats waar zeven talen tegelijk klinken. Handel +20% en opslag (+500).', b: 28, d: 26, goud: 840, mat: { steen: 160, hout: 150, laken: 10 }, onderhoud: 10, bouwtijd: 48, werk: 20, modellen: ['koopmanshof'], pakhuis: 500, aanzien: 5, uniek: true, volk: 'kust' }),
  jachtslot: T({ naam: 'Jachtslot', groep: 'voedsel', uitleg: 'Geweien aan de muur en wild op tafel. De jagers kennen elk pad: legers en torens zien 12% verder.', b: 26, d: 22, goud: 560, mat: { hout: 130, steen: 80 }, onderhoud: 7, bouwtijd: 38, werk: 12, modellen: ['jachtslot'], maakt: { vlees: 70 }, aanzien: 6, uniek: true, volk: 'woud' }),
  ordehuis: T({ naam: 'Ordehuis', groep: 'voorziening', uitleg: 'Klooster, ziekenzaal en wapenkamer onder één dak. Onderzoek +8%, tevredener volk, en hier leer je monniken en ordebroeders op.', b: 34, d: 30, goud: 900, mat: { steen: 270, hout: 70 }, onderhoud: 11, bouwtijd: 60, werk: 14, modellen: ['ordehuis'], dekt: { soort: 'geloof', bereik: 640, cap: 6200 }, kennis: 5, aanzien: 6, uniek: true, volk: 'orde' }),
  bergsmederij: T({ naam: 'Bergsmederij', groep: 'ambacht', uitleg: 'Vier ovens in een rij, dag en nacht. Maakt wapens en gereedschap van ijzer, en verbeteringen bij de smid kosten 30% minder.', b: 26, d: 20, goud: 720, mat: { steen: 170, hout: 60, ijzer: 30 }, onderhoud: 9, bouwtijd: 46, werk: 20, modellen: ['bergsmederij'], vraagt: { ijzer: 22, hout: 14 }, maakt: { gereedschap: 13, wapens: 14 }, aanzien: 4, uniek: true, volk: 'berg' }),
  // Burcht.
  schietbaan: T({ naam: 'Schietbaan', groep: 'verdediging', uitleg: 'Leidt schutters op, van handboog tot musket (+90 plaatsen).', b: 24, d: 21, goud: 300, mat: { hout: 90, steen: 20 }, onderhoud: 7, bouwtijd: 26, werk: 10, modellen: ['schietbaan'], soldaten: 90 }),
  stal: T({ naam: 'Koninklijke stallen', groep: 'verdediging', uitleg: 'Fokt paarden op graan en leidt alle ruiters op, van verkenner tot dragonder (+80 plaatsen).', b: 25, d: 20, goud: 460, mat: { hout: 110, steen: 40 }, onderhoud: 12, bouwtijd: 32, werk: 14, modellen: ['stal'], vraagt: { graan: 24 }, maakt: { paarden: 5 }, soldaten: 80 }),
  werkplaats: T({ naam: 'Belegeringswerkplaats', groep: 'verdediging', uitleg: 'Bouwt stormrammen, katapulten, blijden en geschut (+60 plaatsen).', b: 25, d: 19, goud: 520, mat: { hout: 140, ijzer: 15 }, onderhoud: 12, bouwtijd: 36, werk: 18, modellen: ['werkplaats'], soldaten: 60 }),
  scheepswerf: T({ naam: 'Scheepswerf', groep: 'verdediging', uitleg: 'Bouwt oorlogsschepen en transporten (+260 plaatsen voor bemanning).', b: 28, d: 28, goud: 620, mat: { hout: 200, steen: 40 }, onderhoud: 14, bouwtijd: 44, werk: 26, modellen: ['scheepswerf'], plek: 'oever', plekUitleg: 'Aan diep water', techniek: 'scheepsbouw', soldaten: 260 }),
  kasteel: T({ naam: 'Burcht', groep: 'burcht', uitleg: 'Zetel van de vorst. Breid uit van motte tot koningsburcht.', b: 100, d: 92, goud: 0, onderhoud: 20, bouwtijd: 60, werk: 60, modellen: ['kasteel1', 'kasteel2', 'kasteel3'], dekt: { soort: 'veiligheid', bereik: 500, cap: 6000 }, aanzien: 8, uniek: true, soldaten: 80 }),
  // Sier.
  fontein: T({ naam: 'Fontein', groep: 'sier', uitleg: 'Verhoogt de grondwaarde.', b: 7, d: 7, goud: 90, mat: { steen: 25 }, onderhoud: 1, bouwtijd: 8, modellen: ['fontein'], dekt: { soort: 'water', bereik: 220, cap: 1200 }, aanzien: 2 }),
  plantsoen: T({ naam: 'Boomgaard', groep: 'sier', uitleg: 'Groen in de stad; verhoogt de grondwaarde.', b: 16, d: 16, goud: 45, onderhoud: 1, bouwtijd: 5, modellen: ['plantsoen'], aanzien: 1 }),
  wegkruis: T({ naam: 'Wegkruis', groep: 'sier', uitleg: 'Klein teken van geloof langs de weg.', b: 2, d: 2, goud: 10, mat: { steen: 4 }, onderhoud: .1, bouwtijd: 3, modellen: ['wegkruis'], dekt: { soort: 'geloof', bereik: 90, cap: 250 } }),
} satisfies Record<string, TypeInfo>;
export const info = (t: GebouwType): TypeInfo => TYPEN[t] as TypeInfo;
/** Gebouwen met de voorkant naar het water; de weg komt achterlangs. */
export const opKade = (t: GebouwType) => t === 'haven' || t === 'scheepswerf';

/** Een huis telt meer gezinnen onder één dak. Werk, voorzieningen en verbruik zijn per haardstede van drie mensen
 *  opgegeven, zoals schatmeesters vroeger telden; hier komt dat om te rekenen naar hoofden. */
export const DICHT = 3;
for (const t of Object.values(TYPEN) as TypeInfo[]) { if (t.werk) t.werk *= DICHT; if (t.dekt) t.dekt.cap *= DICHT; }
/** Standen van het woonhuis. */
export const STANDEN = [
  { naam: 'Hut', bewoners: 21, belasting: .2, modellen: ['h1a', 'h1b', 'h1c', 'h1d'], eist: [] as Dekking[] },
  { naam: 'Ambachtshuis', bewoners: 39, belasting: .34, modellen: ['h2a', 'h2b', 'h2c', 'h2d', 'h2e'], eist: ['water', 'markt'] as Dekking[] },
  { naam: 'Burgerhuis', bewoners: 60, belasting: .52, modellen: ['h3a', 'h3b', 'h3c', 'h3d'], eist: ['water', 'markt', 'geloof', 'vermaak'] as Dekking[] },
  { naam: 'Patriciërshuis', bewoners: 48, belasting: 1.15, modellen: ['h4a', 'h4b'], eist: ['water', 'markt', 'geloof', 'vermaak', 'zorg', 'onderwijs', 'veiligheid'] as Dekking[] },
];
export type Bestemming = 'vrij' | 'wonen' | 'ambacht';
export const AMBACHTEN: GebouwType[] = ['bakkerij', 'smidse', 'weverij', 'brouwerij', 'timmerwerf'];

export type Staat = 'bouw' | 'klaar' | 'brand' | 'leeg' | /** De vijand heeft de provincie: het ligt stil. */ 'bezet' | /** Afgebrand of gesloopt; de bewoners ruimen op en bouwen het weer op (simulatie/brand.ts). */ 'puin';
/** De beurs van een gezin, in penningen: spaargeld, achterstand bij de kroon, en hoe het ervoor staat. */
export interface Beurs { kas: number; achter: number; /** Maanden die ze zonder loon vooruit kunnen. */ buffer: number; /** Deel van het inkomen dat naar huur en belasting gaat. */ last: number; /** Per hoofd over voor iets extra's. */ weelde: number; honger: number; /** Maanden op rij te weinig betaald. */ mis: number; /** 0 in nood, 1 krap, 2 rondkomen, 3 welgesteld. */ klas: number; /** Huis gekocht: geen huur meer. */ eigen: boolean }
export interface Gebouw {
  id: number; type: GebouwType; x: number; z: number; y: number; rot: number; model: string; schuur: string | null;
  stand: number; staat: Staat; voortgang: number; kavel: number; knoop: number; /** Ligt aan een rijksweg of een straat van een stadje. */ langs?: boolean; jaar: number; /** Bouwstijl waarin het is neergezet; de stad kan het later nog vernieuwen (core/stijl.ts). */ stijl?: number;
  /** Beschermd: het blijft in deze stijl (simulatie/erfgoed.ts). */ vast?: number; /** De speler wees het zelf aan; een besluit voor de hele stad verandert er niets aan. */ hand?: boolean; /** Wat er aan de gevel gaat gebeuren. */ klus?: { naar: number | null; klaar: number; goud: number };
  bewoners: number; werkers: number; /** 0-1: hoe goed draait het (werkers, aanvoer, ligging). */ rendement: number;
  waarde: number; tevreden: number; conditie: number; vuur: number; /** Wat een belegeraar er al van gesloopt heeft, 0 tot 1. */ schade?: number; /** Hoe zwart het is, 0 tot 1. */ roet?: number; /** Wat er over is, en hoe ver het opruimen is. */ puin?: { ruim: number; door: 'vuur' | 'vijand' | 'tuig'; weer: boolean; op: number; eerst?: boolean; mist?: boolean }; /** Wordt herbouwd: het stond er al eens. */ weer?: boolean; /** Wie het aanstak. */ stichter?: 'vuur' | 'vijand' | 'tuig'; /** Wat er nog in de grond zit, en hoeveel het was (simulatie/grond.ts). */ ader?: [number, number]; /** Hoe vaak er dieper gegraven is. */ diep?: number; /** Tot wanneer er gegraven wordt. */ graaft?: number; dek: number; /** Bitmasker van dekkingen. */
  plek: number; aanvoer: number; akkers: { x: number; z: number; rot: number; b: number; d: number; gewas: number }[] | null; leegMnd: number;
  /** Alleen bij een woonhuis. */ beurs?: Beurs; /** Zieken onder de bewoners of onder de werkers. */ ziek?: number;
  /** Verzamelpunt voor wie hier wordt opgeleid: een plek in de wereld of het nummer van een leger. */ punt?: [number, number] | number; /** De groep die daar als laatste heen ging. */ groep?: number; /** Leidt deze soort op zolang er geld en plaats is. */ door?: Eenheid; /** Wie krijgt het eerst werkvolk: 1 eerst, -1 laatst. */ voorrang?: 1 | -1;
}
export const heeftDek = (g: Gebouw, d: Dekking) => (g.dek & (1 << DEK_LIJST.indexOf(d))) !== 0;
export const maakt = (t: GebouwType, goed: Goed) => (info(t).maakt?.[goed] ?? 0) > 0;

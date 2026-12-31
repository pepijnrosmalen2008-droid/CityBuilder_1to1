// Volgorde van de textuurlagen; gelijk aan LAGEN in bak/texturen.py. Gedeeld door de bak en het spel.
export const LAGEN = ['leien', 'pannen', 'rood', 'lei', 'riet', 'breuk', 'blok', 'veld', 'baksteen', 'pleister', 'balk', 'plank', 'plankgrijs', 'schors', 'ramen', 'stof', 'gras', 'weide', 'bos', 'aarde', 'rots', 'kassei', 'akker', 'grind', 'vakwerk', 'ver', 'kiezel'] as const;
export type Laag = typeof LAGEN[number];
export const laagNr = (l: Laag) => LAGEN.indexOf(l);
/** Meters per textuurherhaling. */
export const MAAT: Record<Laag, number> = {
  leien: 3.2, pannen: 3, rood: 2.4, lei: 3.8, riet: 3, breuk: 2.6, blok: 3.2, veld: 2.6, baksteen: 1.55, pleister: 3.4, balk: 1.4, plank: 1.7, plankgrijs: 1.6, schors: 1.6,
  ramen: 1, stof: 1, gras: 3.5, weide: 6, bos: 5, aarde: 4, rots: 7, kassei: 2.6, akker: 3.5, grind: 4, vakwerk: 1, ver: 1, kiezel: 2.2,
};
/** Vakken in de ramen-atlas (kolom, rij). */
export const RAAM = {
  ruitjes: [0, 0], kruis: [1, 0], luikenOpen: [2, 0], luikenDicht: [3, 0], gotisch: [0, 1], roos: [1, 1], schietgat: [2, 1], winkel: [3, 1],
  plankdeur: [0, 2], beslagdeur: [1, 2], poort: [2, 2], valhek: [3, 2], bord: [0, 3], krat: [1, 3], wiel: [2, 3], hek: [3, 3],
} as const;
/** Effen kleuren in de stof-atlas: vak = 16 + index (8 per rij, vanaf rij 2). */
export const STOF = {
  huidLicht: 0, huidMidden: 1, huidDonker: 2, haarDonker: 3, haarBlond: 4, haarGrijs: 5, linnen: 6, wit: 7,
  tint: 8, tint2: 9, grijsLicht: 10, grijs: 11, grijsDonker: 12, leisteen: 13, zwartgrijs: 14, zwart: 15,
  rood: 16, blauw: 17, goud: 18, groen: 19, paars: 20, oranje: 21, petrol: 22, bruin: 23,
  staal: 24, zilver: 25, staalDonker: 26, brons: 27, stro: 28, hooi: 29, blad: 30, bladDonker: 31,
  roestrood: 32, terracotta: 33, bruinrood: 34, zand: 35, zeil: 36, leer: 37, pompoen: 38, appelgroen: 39,
  creme: 40, donkerhout: 41, hout: 42, lichthout: 43, nacht: 44, leiblauw: 45, vuur: 46, vlam: 47,
} as const;
/** Vlaggen zijn blauw gebakken. De stofkleuren van de zes huizen liggen op één rij in het palet, dus een ander huis is een paar vakjes opzij: van ons, Valmeren, Lysoord, Doornwoud, Oostmark en Haldaan. */
export const VLAG = [0, STOF.rood, STOF.petrol, STOF.groen, STOF.paars, STOF.oranje].map((k, i) => i ? k - STOF.blauw : 0);
/** Bouwstand van een gebouw dat af is; wat erbovenop komt zegt van welk huis de vlag is. */
export const AF = 999, vlagVan = (huis: number) => AF + (VLAG[huis] ?? 0);
/** Bewegende onderdelen in de shader. */
export const DEEL = { vast: 0, wiek: 1, doek: 2, beenL: 3, beenR: 4, armL: 5, armR: 6,
  // Vanaf hier mensen: knieën en ellebogen buigen, het lijf draait mee, de rok volgt de benen (zie `beweeg` in bieb.ts).
  nek: 7, dek: 8, lijf: 9, beenLm: 10, beenRm: 11, armLm: 12, armRm: 13, handL: 14, handR: 15, hoofd: 16, rok: 17, mantel: 18, /* Wapen en schild in de hand; een ruiter gebruikt al deze nummers plus RUITER. */ dingR: 19, dingL: 20 } as const;

/** Onderdelen van tuig en schepen (zie `tuigBeweeg`): slingerarm, wiel, riemen, stormbalk. */
export const TUIG = { doek: 2, arm: 3, wiel: 4, riem: 5, balk: 6 } as const;
export const RUITER = 20, ZADEL = .56;

export interface NivInfo { is: number; ic: number }
export interface ModelInfo { niv: NivInfo[]; r: number; h: number; b: number; d: number; y0: number; /** Hoe ver het model achter zijn midden uitsteekt op manshoogte, met aanbouw. */ a?: number }
export interface Bibliotheek { schaal: number; vc: number; ic: number; modellen: Record<string, ModelInfo> }

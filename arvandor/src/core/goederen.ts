// Goederen van het rijk. 'eten' telt mee als voedsel; 'prijs' is de basisprijs per eenheid (goud).
export const GOEDEREN = {
  graan: { naam: 'Graan', prijs: .8, eten: 0 }, meel: { naam: 'Meel', prijs: 1.3, eten: 0 }, brood: { naam: 'Brood', prijs: 2.2, eten: 1 },
  vis: { naam: 'Vis', prijs: 2, eten: 1 }, vlees: { naam: 'Vlees', prijs: 3, eten: 1 },
  hout: { naam: 'Hout', prijs: 1.4, eten: 0 }, steen: { naam: 'Steen', prijs: 2, eten: 0 }, ijzer: { naam: 'IJzer', prijs: 4.2, eten: 0 },
  wol: { naam: 'Wol', prijs: 1.8, eten: 0 }, laken: { naam: 'Laken', prijs: 5.5, eten: 0 }, bier: { naam: 'Bier', prijs: 2.6, eten: 0 }, gereedschap: { naam: 'Gereedschap', prijs: 7, eten: 0 },
  wapens: { naam: 'Wapens', prijs: 10, eten: 0 }, paarden: { naam: 'Paarden', prijs: 18, eten: 0 },
} as const;
export type Goed = keyof typeof GOEDEREN;
export const GOED_LIJST = Object.keys(GOEDEREN) as Goed[];
export type Bundel = Partial<Record<Goed, number>>;
export const ETEN = GOED_LIJST.filter(g => GOEDEREN[g].eten);

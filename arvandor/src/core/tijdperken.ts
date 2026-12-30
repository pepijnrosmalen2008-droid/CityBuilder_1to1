/** De zes tijdperken van het spel en het jaar waarin de geschiedenis ze laat beginnen. */
export const TIJDPERKEN = ['Hoge middeleeuwen', 'Late middeleeuwen', 'Renaissance', 'Tijd van ontdekkingen', 'Verlichting', 'Vroege industrie'];
export const JAREN = [1254, 1350, 1450, 1540, 1660, 1760];
/** Hier houdt de tijdlijn op: het rijk staat aan het begin van de industriële revolutie. */
export const EIND = 1830;
export const LAATSTE = TIJDPERKEN.length - 1;
/** Het tijdperk dat bij een jaar hoort. */
export const eeuwVan = (jaar: number) => { let n = 0; while (n < LAATSTE && jaar >= JAREN[n + 1]) n++; return n; };
/** Waar een nieuw spel kan beginnen. De late middeleeuwen beginnen na de grote pest, zodat die niet meteen toeslaat. */
export const STARTJAREN: { t: number; jaar: number; tekst: string }[] = [
  { t: 0, jaar: 1254, tekst: 'Speren, akkers en een houten burcht. Het hele verhaal ligt nog voor je.' },
  { t: 1, jaar: 1360, tekst: 'De pest is voorbij. Kathedralen, kruisbogen en de Hanze.' },
  { t: 2, jaar: 1450, tekst: 'Boekdruk en buskruit. Oude muren zijn niet meer veilig.' },
  { t: 3, jaar: 1540, tekst: 'Schepen varen de kaart af. Musketten nemen het over van de boog.' },
  { t: 4, jaar: 1660, tekst: 'Sterrenwachten, staatsbanken en linieschepen.' },
  { t: 5, jaar: 1760, tekst: 'De eerste stoommachine staat te sissen. Volk en vorst kijken elkaar aan.' },
];

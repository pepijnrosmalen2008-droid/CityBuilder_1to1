import { Gebouw, GebouwType, STANDEN, heeftDek, info } from '../core/gebouwen';
import { clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { stijlVan } from '../core/stijl';
import { bouwduur, toren } from '../core/torens';
import { MAAND, OPHOUT } from './wereld';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// BRAND: gebouwen raken beschadigd, branden af en worden door de bewoners weer opgebouwd
// Vuur groeit uit zichzelf en vreet het gebouw op: eerst vlammen uit het dak, dan zakt het in, dan blijft er een
// zwarte ruïne over die nog een tijd nasmeult. Water, een wacht in de buurt en veel handen houden het klein, maar
// met een vijand in de straat blust er niemand. Daarna ruimen de mensen zelf het puin, halen hout en steen uit
// de schuur en zetten hun huis weer op. Zo werkt het in onze stad én in elke andere stad op de kaart.
// ════════════════════════════════════════════════════════════════════════════════════

export type Door = 'vuur' | 'vijand' | 'tuig';
/** Wat er over is van een gebouw dat verloren ging, en hoe ver de bewoners zijn. */
export interface Puin { /** 0 tot 1: hoeveel er al geruimd is. */ ruim: number; door: Door; /** Het was al eens af; wie herbouwt krijgt er geen tweede keer eer voor. */ weer: boolean; /** Tel waarop het instortte. */ op: number; /** De speler wil dit het eerst terug. */ eerst?: boolean; /** Er is te weinig hout of steen. */ mist?: boolean }
/** Wie het herstel doet en waarvan. In de hoofdstad is dat de voorraad van de kroon, elders de schuur van de streek. */
export interface Herstel { ploegen(): number; heeft(hout: number, steen: number, goud: number): boolean; neem(hout: number, steen: number, goud: number): void; /** Hoe goed er geblust wordt, 0 tot 1. */ blus(): number; /** Er ging hier een gebouw verloren. */ gevallen(g: Gebouw, door: Door): void }

/** Hier begint uit zichzelf geen brand; een leger krijgt de meeste wel klein. */
export const VUURVAST = new Set<GebouwType>(['put', 'fontein', 'plantsoen', 'wegkruis', 'wachttoren', 'fort', 'kasteel', 'kerk', 'kathedraal', 'kapel', 'steengroeve', 'ijzermijn', 'zilvermijn', 'markt', 'raadhuis', 'universiteit', 'hospitaal', 'kazerne', 'schietbaan', 'sterrenwacht', 'hoogoven', 'compagnie', 'munthuis', 'ordehuis', 'toernooiveld']);
/** Hier valt niets aan te branden of te slopen dat de moeite waard is; burcht en fort hebben hun eigen beleg. */
const HEILIG = new Set<GebouwType>(['put', 'fontein', 'plantsoen', 'wegkruis', 'kasteel', 'fort']);
/** Van steen, maar met een houten dak, zolder en vloeren. */
const KAP = new Set<GebouwType>(['kerk', 'kathedraal', 'kapel', 'raadhuis', 'universiteit', 'hospitaal', 'kazerne', 'sterrenwacht', 'hoogoven', 'compagnie', 'munthuis', 'ordehuis', 'wachttoren', 'steengroeve', 'spinnerij', 'bergsmederij']);
/** Zoveel gebouwen branden er hooguit tegelijk. */ const VOL = 44;
/** Deel van de bouwstof dat herbouw kost: fundering en een deel van de muren staan er nog. */ const HERBOUW = .45;

export class Brand {
  private bezig = new Set<number>(); /** Wat er in een andere stad weer wordt opgebouwd. */ private weer = new Set<number>(); private rng: Rng; private klok = 0; private gezocht = false; private raakt: { n: number; huizen: number; x: number; z: number; door: Door; naam: string; t: number } | null = null;
  /** Staat er hier een vijand? Dan blust er niemand en wordt er niets hersteld. */ vijand: ((x: number, z: number) => boolean) | null = null;
  /** Leeg in de hoofdstad. */ bron: Herstel | null = null;
  /** Gebouwen waar nu ploegen aan het werk zijn. */ werf: Gebouw[] = [];
  /** Hoe het ervoor staat; `plaats` zijn de bewoners die nu geen dak hebben. */ tel = { brandt: 0, puin: 0, stuk: 0, huizen: 0, plaats: 0, mist: 0, /** Boerderijen en schuren. */ boeren: 0, /** Groeven, mijnen en houthakkers. */ winning: 0 }; private telV = -1;
  constructor(private w: Wereld) { this.rng = new Rng(w.seed ^ 0x62a1); }

  // ─── Hoe brandbaar en hoe sterk ───
  static kan(g: Gebouw) { return !HEILIG.has(g.type); }
  /** 1 voor riet en hout, minder voor steen en pannen, 0 als er niets te branden valt. */
  vlambaar(g: Gebouw) { if (HEILIG.has(g.type)) return 0; if (KAP.has(g.type)) return .34; if (g.type === 'huis' && g.stand > 2) return .4; return stijlVan(g, this.w.stijl) > 0 ? .5 : 1; }
  /** Hoe laag de ruïne wordt: van een hut blijft haast niets staan, van een kerk de muren. */
  private eind(g: Gebouw) { const v = this.vlambaar(g); return v > .9 ? .93 : v > .45 ? .84 : .74; }
  /** Hoeveel werk het is om dit met bijlen, balken en haken neer te halen. */
  static taai(g: Gebouw) { if (g.type === 'huis') return [70, 130, 230, 420][g.stand] ?? 420; if (g.type === 'wachttoren') return toren(g.stand).hp; const T = info(g.type); return KAP.has(g.type) ? 260 + T.goud * .45 : 110 + T.goud * .25; }
  /** Het dak zakt in als het vuur of de sloop de helft gehad heeft. */
  private gat(g: Gebouw) { const c = g.conditie, e = this.eind(g); return c >= .62 ? 0 : Math.round(e * Math.pow((.62 - Math.max(0, c)) / .62, .8) * 50) / 50; }

  // ─── Schade ───
  private zie(g: Gebouw) { const s = this.gat(g) || undefined; if (s !== g.schade) { g.schade = s; this.w.breukV++; } }
  /** Steek het aan. Geeft terug of er echt iets ging branden. */
  steek(g: Gebouw, vuur = .3, door: Door = 'vuur'): boolean {
    if (g.staat === 'puin' || g.staat === 'bezet' || !this.vlambaar(g)) return false; if (g.staat === 'brand') { g.vuur = Math.max(g.vuur, vuur); g.stichter = door === 'vuur' ? g.stichter : door; return true; }
    if (g.staat === 'bouw') g.conditie = Math.min(g.conditie, Math.max(.15, g.voortgang)); g.staat = 'brand'; g.vuur = Math.max(.12, vuur); g.stichter = door; this.bezig.add(g.id); this.w.versie++; this.telV = -1; return true;
  }
  /** Sloopwerk of een inslag: `d` is het deel van het gebouw dat eraan gaat. Geeft terug of het instortte. */
  raak(g: Gebouw, d: number, door: Door = 'tuig'): boolean {
    if (g.staat === 'puin' || g.staat === 'bezet' || HEILIG.has(g.type)) return false; if (g.staat === 'bouw' && g.conditie > g.voortgang) g.conditie = Math.max(.05, g.voortgang); g.conditie -= d; this.bezig.add(g.id); this.telV = -1; if (g.conditie > 0) { this.zie(g); return false; } this.stort(g, door); return true;
  }
  /** Het gebouw stort in. De plek blijft van de mensen die er woonden. */
  private stort(g: Gebouw, door: Door) {
    const w = this.w, B = w.burgers, vuur = door !== 'tuig' && this.vlambaar(g) > 0, L = [...(B.leden.get(g.id) ?? [])], kans = door === 'vuur' ? .012 : .035; g.puin = { ruim: 0, door, weer: g.weer || g.voortgang >= 1, op: w.tel }; g.staat = 'puin'; g.conditie = 0; g.vuur = vuur ? .5 : 0; g.roet = vuur ? 1 : .25; g.schade = this.eind(g); g.klus = undefined; g.weer = undefined; g.stichter = undefined;
    for (const i of L) if (this.rng.next() < kans) { B.weg(i); w.stat.gestorven++; } else B.humeur[i] = Math.max(0, B.humeur[i] - 16); for (const i of [...(B.ploeg.get(g.id) ?? [])]) B.ontsla(i); g.werkers = 0; g.rendement = 0;
    w.versie++; w.breukV++; this.telV = -1; w.gebeurtenissen.push({ soort: 'stort', id: g.id, x: g.x, z: g.z }); if (this.bron) this.bron.gevallen(g, door); else { const q = this.raakt ??= { n: 0, huizen: 0, x: g.x, z: g.z, door, naam: '', t: 8 }; q.n++; if (g.type === 'huis') q.huizen++; else q.naam ||= info(g.type).naam; if (door !== 'vuur') q.door = door; }
  }
  /** Eén bericht voor alles wat er kort na elkaar verloren ging. */
  private bericht(s: number) {
    const q = this.raakt; if (!q || (q.t -= s) > 0) return; this.raakt = null; const rest = q.n - q.huizen, wat = q.n === 1 ? (q.naam ? `${q.naam} ligt in puin` : 'Een huis ligt in puin') : q.huizen && rest ? `${q.huizen} ${q.huizen > 1 ? 'huizen' : 'huis'} en ${rest > 1 ? `${rest} andere gebouwen` : q.naam.toLowerCase()} in puin` : q.huizen ? `${q.huizen} huizen in puin` : `${q.n} gebouwen in puin`;
    this.w.meld(q.door === 'vuur' ? 'let' : 'gevaar', 'vuur', wat, q.door === 'vuur' ? 'Afgebrand tot op de fundering. De bewoners ruimen op en bouwen het weer op zodra er hout en steen is.' : 'De vijand liet weinig heel. Zodra het veilig is beginnen de mensen met ruimen.', { x: q.x, z: q.z });
  }

  // ─── Elke seconde ───
  /** Zoek op wat er kapot is, bijvoorbeeld na het laden. */
  zoek() { this.gezocht = true; this.bezig.clear(); if (this.bron) for (const g of this.w.gebouwen.values()) if (g.staat === 'bouw' && g.weer) this.weer.add(g.id); for (const g of this.w.gebouwen.values()) if (g.type !== 'kasteel' && g.type !== 'fort' && g.staat !== 'bezet' && (g.staat === 'brand' || g.staat === 'puin' || g.conditie < .995)) this.bezig.add(g.id); this.telV = -1; }
  /** Alles wat brandt, in puin ligt of nog stuk is. */ get kapot(): Iterable<number> { return this.bezig; }
  get druk() { return this.bezig.size + this.weer.size > 0; }
  /** `dt` in tellen. */
  tik(dt: number) {
    const w = this.w, s = dt / 10; if (!this.gezocht) this.zoek(); this.bericht(s); if (this.weer.size) this.bouwMee(s); if (!this.bezig.size) { if (this.werf.length) this.werf = []; return; } let brandt = 0;
    for (const id of this.bezig) { const g = w.gebouwen.get(id); if (!g || (g.staat !== 'brand' && g.staat !== 'puin' && g.conditie >= .995)) { if (g && g.staat !== 'bouw') this.heel(g); this.bezig.delete(id); this.telV = -1; continue; } if (g.staat === 'brand') { brandt++; this.vlam(g, s); } else if (g.staat === 'puin' && g.vuur > 0) { const v = g.vuur; g.vuur = Math.max(0, v - .016 * s * (w.seizoen === 0 ? 1.4 : 1)); if (Math.ceil(v * 5) !== Math.ceil(g.vuur * 5)) w.breukV++; } }
    this.tel.brandt = brandt; if ((this.klok -= s) <= 0) { this.klok = 3; this.verdeel(); } for (const g of this.werf) this.werk(g, s);
  }
  private vlam(g: Gebouw, s: number) {
    const w = this.w, v = this.vlambaar(g), R = this.rng, vrij = !this.vijand?.(g.x, g.z), water = this.bron ? this.bron.blus() : heeftDek(g, 'water') ? 1 : .12, wacht = this.bron ? .5 * this.bron.blus() : heeftDek(g, 'veiligheid') ? 1 : 0;
    /* de ene brand wordt op tijd gezien, de andere niet; en branden er te veel tegelijk, dan zijn er niet genoeg emmers */ const geluk = .55 + hash01(g.id, w.maandNr, 17) * .95, emmers = Math.min(1, (2 + this.ploegen() * 2) / Math.max(1, this.tel.brandt)), blus = ((.062 * water + .036 * wacht) * (1 - .25 * v) * geluk * emmers * (1 - .6 * g.vuur) * (g.stichter === 'vijand' ? .6 : 1)) * (vrij ? 1 : .08) + (w.seizoen === 0 ? .006 : 0), oud = Math.round(g.vuur * 5); g.vuur = clamp(g.vuur + (.016 + .036 * v - blus) * s, 0, Math.min(1, .3 + g.conditie * 2.4)); g.conditie -= g.vuur * (.011 + .01 * v) * s; g.roet = Math.max(g.roet ?? 0, Math.round(clamp(1.15 - g.conditie, 0, 1) * 5) / 5); if (Math.round(g.vuur * 5) !== oud) w.breukV++; this.zie(g);
    /* het springt over naar wat ernaast staat */ if (g.vuur > .55 && this.tel.brandt < VOL && R.next() < .024 * s * (w.seizoen === 2 ? 1.4 : 1)) { const N = w.gebouwenBij(g.x, g.z, 15).filter(b => b !== g && (b.staat === 'klaar' || b.staat === 'bouw') && !VUURVAST.has(b.type) && this.vlambaar(b) > 0), o = N[Math.floor(R.next() * N.length)]; if (o && R.next() < this.vlambaar(o) * (1 - .6 * w.brandkeur)) { this.steek(o, .18, g.stichter ?? 'vuur'); w.gebeurtenissen.push({ soort: 'brand', id: o.id }); } }
    if (g.conditie <= 0) this.stort(g, g.stichter ?? 'vuur'); else if (g.vuur <= 0) { g.staat = g.voortgang < 1 ? 'bouw' : 'klaar'; g.stichter = undefined; w.versie++; this.telV = -1; }
  }
  /** Alles is weer zoals het was. */
  private heel(g: Gebouw) { g.conditie = 1; g.vuur = 0; if (g.schade !== undefined || g.roet !== undefined) this.w.breukV++; g.schade = g.roet = g.puin = undefined; }

  // ─── Herstel ───
  /** Wat herbouwen aan hout en steen kost, en aan goud als de kroon het neerzette. */
  kost(g: Gebouw): { hout: number; steen: number; goud: number } { if (g.type === 'huis') { let h = 0, s = 0; for (let i = 0; i <= g.stand; i++) { h += OPHOUT[i].hout; s += OPHOUT[i].steen; } return { hout: Math.ceil(h * HERBOUW), steen: Math.ceil(s * HERBOUW), goud: 0 }; } const T = info(g.type); return { hout: Math.ceil((T.mat?.hout ?? 4) * HERBOUW), steen: Math.ceil((T.mat?.steen ?? 0) * HERBOUW), goud: g.kavel ? 0 : Math.round(T.goud * .2) }; }
  /** Zoveel ploegen zijn er: buren, timmerlieden en iedereen met een kruiwagen. Wie op de muur staat kan niet metselen. */
  ploegen() { if (this.bron) return this.bron.ploegen(); const w = this.w; return w.stat.bewoners < 9 ? 0 : Math.round((2 + w.haarden / 110) * (.7 + .3 * w.bouwtempo) * (1 - .8 * w.opDeMuur)); }
  /** Mag hier gewerkt worden? */
  rustig(g: Gebouw) { const w = this.w; return !(this.vijand?.(g.x, g.z)) && !(w.omsingeld > .05 && !w.binnenMuur(g)); }
  private gewicht(g: Gebouw) { const T = info(g.type), v = this.w.voorraad, arm = !this.bron && this.w.stat.voedselMnd < 2.5; return (g.puin?.eerst ? 100 : 0) + (g.staat === 'klaar' ? 2.5 : 0) + (g.type === 'huis' ? 3 + (this.w.burgers.leden.get(g.id)?.length ? 2 : 0) : T.groep === 'voedsel' ? arm ? 12 : 6 : g.type === 'houthakker' ? v.hout < 60 ? 11 : 5.5 : T.dekt ? 6.5 : 4.6) + hash01(g.id, 61); }
  private verdeel() { const n = this.ploegen(), K: { g: Gebouw; n: number }[] = []; if (n > 0) for (const id of this.bezig) { const g = this.w.gebouwen.get(id); if (!g || (g.staat !== 'puin' && g.staat !== 'klaar') || g.vuur > .12 || !this.rustig(g)) continue; K.push({ g, n: this.gewicht(g) }); } K.sort((a, b) => b.n - a.n || a.g.id - b.g.id); this.werf = K.slice(0, n).map(k => k.g); }
  private heeft(h: number, s: number, g: number) { const w = this.w; return this.bron ? this.bron.heeft(h, s, g) : w.voorraad.hout >= h && w.voorraad.steen >= s && (g <= 0 || w.goud >= g); }
  private neem(h: number, s: number, g: number) { const w = this.w; if (this.bron) { this.bron.neem(h, s, g); return; } if (h) w.stop('hout', -h); if (s) w.stop('steen', -s); if (g) w.betaal('Herstel', g); }
  /** Hoe snel er geruimd wordt: een schuur is zo weg, een kerk kost weken. */
  private maat(g: Gebouw) { const m = this.w.maten(g.type, g.model); return Math.max(1, Math.sqrt(m.b * m.d) / 9); }
  private werk(g: Gebouw, s: number) {
    const k = this.kost(g); if (g.staat === 'klaar' && g.conditie < 1) { const d = Math.min(1 - g.conditie, .03 * s / this.maat(g)); if (!this.heeft(k.hout * d, k.steen * d, 0)) return; this.neem(k.hout * d, k.steen * d, 0); g.conditie += d; if (g.roet !== undefined) { const r = Math.round(clamp(1.15 - g.conditie, 0, g.roet) * 5) / 5; if (r !== g.roet) { g.roet = r || undefined; this.w.breukV++; } } this.zie(g); return; }
    const q = g.puin; if (g.staat !== 'puin' || !q) return; const oud = Math.floor(q.ruim * 5); q.ruim = Math.min(1, q.ruim + s / 13 / this.maat(g)); if (Math.floor(q.ruim * 5) !== oud) this.w.breukV++; if (q.ruim < 1) return; if (!this.heeft(k.hout, k.steen, k.goud)) { if (!q.mist) { q.mist = true; this.telV = -1; } return; } this.neem(k.hout, k.steen, k.goud); this.herbouw(g);
  }
  private herbouw(g: Gebouw) { const w = this.w; g.weer = this.bron || g.puin?.weer ? true : undefined; g.staat = 'bouw'; g.voortgang = .1; g.conditie = 1; g.vuur = 0; g.schade = g.roet = g.puin = undefined; if (this.bron) this.weer.add(g.id); else w.eg.bouwt(g); this.bezig.delete(g.id); w.versie++; w.breukV++; this.telV = -1; w.gebeurtenissen.push({ soort: 'gebouw~', id: g.id }); }
  /** Een gebouw in een andere stad gaat in de steigers en komt er groter uit. */ verbouw(g: Gebouw) { g.staat = 'bouw'; g.weer = true; g.voortgang = .3; this.weer.add(g.id); this.w.versie++; }
  /** In een andere stad is er geen bouwronde; daar groeit wat herbouwd wordt hier mee. */
  private bouwMee(s: number) { const w = this.w; for (const id of this.weer) { const g = w.gebouwen.get(id); if (!g || g.staat !== 'bouw' || !g.weer) { this.weer.delete(id); continue; } const oud = Math.floor(g.voortgang * 24); g.voortgang = Math.min(1, g.voortgang + s / bouwduur(g)); if (g.voortgang >= 1) { g.staat = 'klaar'; g.weer = undefined; this.weer.delete(id); w.versie++; } else if (Math.floor(g.voortgang * 24) !== oud) w.breukV++; } }

  // ─── Wat de speler kan doen ───
  /** Dit gebouw gaat voor alles. */ eerst(g: Gebouw) { if (!g.puin) return; g.puin.eerst = g.puin.eerst ? undefined : true; this.klok = 0; }
  /** Wat het kost om er meteen mee te beginnen: ingehuurde ploegen, en zelf gekochte bouwstof. */
  spoedKost(g: Gebouw) { const k = this.kost(g), p = this.w.mk; return Math.round((18 + k.goud + (k.hout * p.prijs('hout', true) + k.steen * p.prijs('steen', true)) * 1.5 + this.maat(g) * 14) / 5) * 5; }
  magSpoed(g: Gebouw): string | null { if (!g.puin) return 'Hier ligt geen puin'; if (g.vuur > .12) return 'Het smeult nog'; if (!this.rustig(g)) return 'Niet zolang de vijand in de buurt is'; return this.w.heeft(this.spoedKost(g)); }
  spoed(g: Gebouw): string | null { const f = this.magSpoed(g); if (f) return f; this.w.betaal('Herstel', this.spoedKost(g)); this.herbouw(g); g.voortgang = .4; return null; }

  // ─── Cijfers ───
  cijfers() { if (this.telV === this.w.versie) return this.tel; this.telV = this.w.versie; const t = this.tel; t.puin = t.stuk = t.huizen = t.plaats = t.mist = t.boeren = t.winning = 0; for (const id of this.bezig) { const g = this.w.gebouwen.get(id); if (!g) continue; if (g.staat === 'puin') { t.puin++; if (g.type === 'huis') { t.huizen++; t.plaats += STANDEN[g.stand].bewoners; } else if (info(g.type).groep === 'voedsel') t.boeren++; else if (info(g.type).groep === 'grondstof') t.winning++; if (g.puin?.mist) t.mist++; } else if (g.staat === 'klaar') t.stuk++; } return t; }
  /** Bewoners zonder dak; ze slapen bij de buren of in een tent op hun eigen erf. */
  dakloos() { let n = 0; for (const id of this.bezig) { const g = this.w.gebouwen.get(id); if (g?.staat === 'puin') n += this.w.burgers.leden.get(id)?.length ?? 0; } return n; }
  /** Wie na een paar maanden nog geen dak heeft trekt weg, en een kale plek zonder mensen komt weer vrij. */
  maand() {
    const w = this.w, B = w.burgers; for (const id of [...this.bezig]) { const g = w.gebouwen.get(id); if (!g || g.staat !== 'puin' || g.type !== 'huis') continue; const m = (w.tel - (g.puin?.op ?? 0)) / MAAND, L = [...(B.leden.get(id) ?? [])]; if (L.length && m > 4) { const n = Math.ceil(L.length * .12); for (let k = 0; k < n; k++) if (this.rng.next() < .5) { B.weg(L[k]); w.stat.vertrokken++; } } else if (!L.length && m > 14 && g.kavel && !g.puin?.eerst) w.sloop(id, false); }
  }

  // ─── Bewaren ───
  /** Wat er in een andere stad kapot is, op plek: zo klopt het ook als de stad opnieuw wordt opgezet. */
  lijst(): number[][] { const U: number[][] = []; for (const g of this.w.gebouwen.values()) { if (g.type === 'kasteel' || g.type === 'fort') continue; const s = g.staat === 'brand' ? 1 : g.staat === 'puin' ? 2 : g.staat === 'bouw' && g.weer ? 3 : g.conditie < .995 ? 4 : 0; if (s) U.push([+g.x.toFixed(1), +g.z.toFixed(1), s, +g.conditie.toFixed(2), +g.vuur.toFixed(2), +(s === 3 ? g.voortgang : g.puin?.ruim ?? 0).toFixed(2), g.roet ?? 0, g.puin ? g.puin.door === 'vuur' ? 0 : g.puin.door === 'vijand' ? 1 : 2 : g.stichter === 'vijand' ? 1 : 0]); } return U; }
  leg(U: number[][]) { if (!U.length) return; const w = this.w; for (const [x, z, s, c, v, r, roet, d] of U) { let g: Gebouw | null = null, b = 4; for (const q of w.gebouwenBij(x, z, 5)) { const a = Math.hypot(q.x - x, q.z - z); if (a < b && !HEILIG.has(q.type) && (q.staat === 'klaar' || q.staat === 'bouw')) { b = a; g = q; } } if (!g) continue; const door: Door = d === 1 ? 'vijand' : d === 2 ? 'tuig' : 'vuur'; if (s === 3) { g.staat = 'bouw'; g.weer = true; g.voortgang = r; this.weer.add(g.id); continue; } g.conditie = c; g.vuur = v; g.roet = roet || undefined; if (s === 1) { g.staat = 'brand'; g.stichter = door; } else if (s === 2) { g.staat = 'puin'; g.puin = { ruim: r, door, weer: true, op: w.tel }; } g.schade = s === 2 ? this.eind(g) : this.gat(g) || undefined; } this.zoek(); w.versie++; w.breukV++; }
}

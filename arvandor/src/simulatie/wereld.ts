import { Burgers } from '../core/burgers';
import { AMBACHTEN, Bestemming, DEKKINGEN, DEK_LIJST, DICHT, Dekking, Gebouw, GebouwType, STANDEN, TYPEN, heeftDek, info, opKade } from '../core/gebouwen';
import { Bundel, ETEN, GOEDEREN, GOED_LIJST, Goed, isVerre } from '../core/goederen';
import { HALF, Kaart, VeldSoort } from '../core/kaart';
import { Blok, DIEP, Kavel, Kavels, naarWereld, overlap } from '../core/kavels';
import { V2, clamp, dist2, lerp, puntInPolygoon, puntTotLijnstuk, smoothstep, snijLijnstukken } from '../core/math';
import { straatnaam } from '../core/namen';
import type { Brug } from './bruggen';
import type { Volk } from '../core/volk';
import { Grond } from './grond';
import { Markt } from './markt';
import { Huishouden, KWALEN } from './huishouden';
import { BURCHT, brandbaar, stijlVan } from '../core/stijl';
import { hash01, hash32, Rng } from '../core/rng';
import { Erfgoed } from './erfgoed';
import { WEGEN, WegType, Wegennet } from '../core/wegen';

// ════════════════════════════════════════════════════════════════════════════════════
// WERELD: één gedeelde toestand waar alle systemen op werken
// Vaste stap van 10 tellen per seconde (los van het beeld). Een maand duurt 300 tellen. Zwaar werk
// (burgers, dekking, grondwaarde, drukte) is over de tellen verdeeld, zodat geen enkele tel piekt.
// ════════════════════════════════════════════════════════════════════════════════════

export const TEL = .1, MAAND = 300, BEGINJAAR = 1254;
export const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export const SEIZOENEN = ['Winter', 'Lente', 'Zomer', 'Herfst'] as const;
/** Oogst per maand (gemiddeld 1). */
const OOGST = [.55, .5, .5, .6, .8, 1, 1.5, 1.9, 1.8, 1.3, .85, .7];
export type Toon = 'goed' | 'info' | 'let' | 'gevaar';
export interface Melding { id: number; toon: Toon; kop: string; tekst: string; tel: number; plek?: V2; icoon: string }
export interface Muur { id: number; punten: V2[]; dicht: boolean; /** Tijdens de bouw van een stadsmuur elders: welk deel er al staat. */ klaar?: number }
/** Wat er om een stad heen ligt en de grond bezet houdt. */
export interface Omgeving { raakt(q: Blok, straat?: boolean): string | null; /** Grond die een stadje vrijhoudt voor later. */ vrij?(q: Blok): boolean; weg(p: V2, r: number): (V2 & { d: number; ri?: V2 }) | null; /** Kavels langs rijkswegen en veroverde straten klaarleggen, en weer opruimen. */ openKavels?(x: number, z: number, r: number): number; sluitKavels?(): void }
export interface MuurDelen { stukken: { a: V2; b: V2 }[]; torens: V2[]; poorten: { x: number; z: number; rot: number }[] }
export interface Beleid { belasting: number; rantsoen: number; feest: number; wacht: number; /** Hoogte van de huren. */ huur: number; /** Armenzorg: 0 geen, 1 brood, 2 ook de huur. */ hulp: number; /** Bij achterstand: 0 kwijtschelden, 1 geduld, 2 streng. */ geduld: number; /** Werkdagen: minder, gewoon of ook op heiligendagen. */ dagen: number; /** Deel van het ijzer dat de smeden tot wapens slaan. */ smeden: number; /** Hoe het hof leeft: sober, gewoon of groots. */ hof: number }
const BELEID: Beleid = { belasting: 1, rantsoen: 1, feest: 0, wacht: 1, huur: 1, hulp: 0, geduld: 1, dagen: 1, smeden: .3, hof: 1 };
export interface Opdracht { id: number; gebouw: number; naam: string }
interface Boek { in: Record<string, number>; uit: Record<string, number> }
export interface Uitslag { ok: boolean; reden?: string; id?: number }
/** Een wegtekening, nagerekend: wat er kan, wat niet, en wat het kost. */
export interface Wegplan { goed: V2[][]; mis: V2[][]; goud: number; steen: number; lengte: number; brug: number; poorten: V2[]; fout: string | null; hinder: Gebouw | null }

export class Wereld {
  readonly kaart: Kaart; readonly net: Wegennet; readonly kavels: Kavels; readonly burgers = new Burgers(); rng: Rng;
  tel = 0; uur = 9.5; dag = 1; volg = 1; naam = 'Arvandor'; vorst = 'Reinoud';
  /** Waarom wij een gebouw van dit volk niet kunnen zetten; het rijk vult dit in. */ vreemdVolk: ((v: Volk) => string | null) | null = null;
  gebouwen = new Map<number, Gebouw>(); muren: Muur[] = []; versie = 0; /** Bouwstijl van de stad, 0 (middeleeuws) tot 3 (vroege industrie), en waar ze naartoe groeit. */ stijl = 0; stijlDoel = 0; /** Welke gevels met de tijd meegaan en welke blijven. */ readonly eg = new Erfgoed(this); muurVersie = 0; /** Muurdelen die beschadigd zijn (0 = een bres), door een beleg. */ readonly breuk = new Map<string, number>(); breukV = 0; /** Hoe dicht de vijand de wegen om de stad afsluit, 0 tot 1. */ omsingeld = 0;
  goud = 900; aanzien = 0; kennis = 0;
  voorraad: Record<Goed, number> = { graan: 280, meel: 40, brood: 190, vis: 30, vlees: 20, hout: 260, steen: 140, ijzer: 20, wol: 0, laken: 0, bier: 10, gereedschap: 12, wapens: 0, paarden: 0, specerijen: 0, suiker: 0, thee: 0, katoen: 0 };
  /** Verandering per maand, voortschrijdend gemiddelde (voor de interface). */
  trend: Record<Goed, number> = Object.fromEntries(GOED_LIJST.map(g => [g, 0])) as Record<Goed, number>;
  private maandDelta: Record<Goed, number> = Object.fromEntries(GOED_LIJST.map(g => [g, 0])) as Record<Goed, number>;
  boek: Boek = { in: {}, uit: {} }; vorigeMaand: Boek = { in: {}, uit: {} }; saldo = 0;
  beleid: Beleid = { ...BELEID }; readonly hh = new Huishouden(this); /** Koersen van alle goederen. */ readonly mk = new Markt(this); /** Wat er onder de grond zit en wat er al uit is. */ readonly gr = new Grond(this);
  handel: Record<Goed, { min: number; max: number; aan: boolean }> = Object.fromEntries(GOED_LIJST.map(g => [g, { min: ['hout', 'steen', 'meel', 'graan', 'ijzer'].includes(g) ? 40 : 0, max: isVerre(g) ? 120 : 400, aan: true }])) as never;
  technieken = new Set<string>(); meldingen: Melding[] = []; gebeurtenissen: { soort: string; id?: number; x?: number; z?: number }[] = [];
  stat = { bewoners: 0, plaatsen: 0, werkplekken: 0, werkenden: 0, werklozen: 0, ziek: 0, verzuim: 0, leert: 0, tevreden: .6, gezond: .8, veilig: .5, voedselMnd: 0, vraagWonen: .5, vraagAmbacht: .2, opslag: 0, soldatenCap: 0, geleerd: 0, dekking: {} as Record<Dekking, number>, /** Mensen die er dichtbij wonen, maar voor wie geen plaats meer is. */ vol: {} as Record<Dekking, number>, groei: 0, geborenen: 0, gestorven: 0, nieuw: 0, vertrokken: 0, huizen: [0, 0, 0, 0], /** Hoeveel verre waren er bij de rijken op tafel staan, 0 tot 1. */ weelde: 0 };
  historie: { m: number; bew: number; goud: number; tev: number; voedsel: number; ziek?: number; nood?: number; loon?: number }[] = [];
  oogstJaar = 1; pest = 0; soldaten = 0; /** Soldij per maand; 0 zolang er geen rijk omheen zit. */ soldij = 0; /** De kathedraal die er bij het begin al stond. Die telt niet als wereldwonder. */ oudWonder = 0; /** Vaste inkomsten per maand, uitgemiddeld over het laatste halfjaar. */ inkomen = 0; bouwtempo = 1; toeloop = 0;
  /** Haakjes voor het rijk (handelsroutes, techniek, oorlog). */
  mult = { voedsel: 1, winning: 1, ambacht: 1, bouw: 1, belasting: 1, handel: 1, gezondheid: 0, tevreden: 0, kennis: 1, onderhoud: 1, /** Hoe snel er wordt opgeleid. */ les: 1 };
  vrijOntgrendeld = false; /** Ook lange gebouwen op een helling: de bouwers graven de grond af. */ ruig = false;
  private afst = new Map<number, { v: number; d: Map<number, number> }>(); private bCel = new Map<number, Set<number>>(); private vacatures: number[] = []; private lijst: Gebouw[] = []; private lijstV = -1; private dekI = 0; private straatN = 0;

  /** Wat er in de rest van het rijk al staat, en waar gebouwd mag worden; null in een stadje of op een los veld. */ buurland: Omgeving | null = null; /** Hoe de wegen vanaf de stadsrand naar de buren lopen; gaat mee in het spelbestand. */ uitwegen: { v: string; l: [number, number[][]][] } | null = null; /** Ophaalbruggen over de rivier, met hun stand. */ ophaal: Brug[] = [];
  constructor(readonly seed: number, veld: VeldSoort | null = null, land: 1 | 2 = 2, kaart: Kaart | null = null) { this.kaart = kaart ?? new Kaart(seed, veld, land); this.net = new Wegennet(this.kaart); this.kavels = new Kavels(this.kaart, this.net); this.rng = new Rng(seed ^ 0x5bd1); this.kavels.mag = b => !this.botst(b, 0, .6) && !this.muurRaakt(b, 3.4) && !this.poortRaakt(b) && !this.buurland?.raakt(b); }

  // ─── Tijd ───
  get maandNr() { return Math.floor(this.tel / MAAND) + 3; }
  get maand() { return this.maandNr % 12; }
  /** Jaar waarin dit spel begon, plus de jaren die zijn overgeslagen. */ begin = BEGINJAAR;
  get jaar() { return this.begin + Math.floor(this.maandNr / 12); }
  /** 0-1 door het jaar heen; voor licht, blad en sneeuw. */
  get jaarT() { return ((this.tel / MAAND + 3) / 12) % 1; }
  get seizoen() { return Math.floor(((this.maand + 1) % 12) / 3); }
  get dagInMaand() { return Math.floor((this.tel % MAAND) / MAAND * 30) + 1; }
  /** Het dagritme loopt los van de maanden: een etmaal duurt 8 minuten bij gewone snelheid. */
  dagklok(dt: number) { this.uur += dt * 24 / 480; while (this.uur >= 24) { this.uur -= 24; this.dag++; } }
  meld(toon: Toon, icoon: string, kop: string, tekst: string, plek?: V2) { for (let i = this.meldingen.length - 1; i >= 0 && this.tel - this.meldingen[i].tel < MAAND * (toon === 'gevaar' ? 3 : 8); i--) if (this.meldingen[i].kop === kop && !plek) return; this.meldingen.push({ id: this.volg++, toon, icoon, kop, tekst, tel: this.tel, plek }); if (this.meldingen.length > 60) this.meldingen.shift(); this.gebeurtenissen.push({ soort: 'melding' }); }

  // ─── Boekhouding ───
  /** Een klein dorp regelt veel onderling; hoe groter de stad, hoe meer er betaald moet worden. */
  /** Inwoners in haardsteden: de maat waarin lasten en verbruik zijn opgegeven. */ get haarden() { return this.stat.bewoners / DICHT; }
  diensten() { const n = this.haarden; return Math.max(0, n - 200) * .068 * clamp(.3 + n / 15000, 0, 1); }
  /** Hoe rijker de kroon, hoe grootser het hof: van wat er gemiddeld boven `hofvrij` per maand binnenkomt gaat een deel op aan gevolg, gasten en geschenken. */
  hofstaat() { const over = Math.max(0, this.inkomen - this.hofvrij()); return over * this.hofdeel() + this.hoflek(over); }
  /** Een kist die overloopt trekt vrienden aan: van alles boven ruim vier keer wat de stad per maand zelf nodig heeft gaat elke maand een twaalfde op aan feesten en leningen. Een klein hof heeft daar geen last van. */
  hoflek(over = Math.max(0, this.inkomen - this.hofvrij())) { return Math.max(0, this.goud - this.hofvrij() * 4.2) * .08 * clamp(over / 1500, 0, 1); }
  /** Dat deel volgt de schatkist: wie voor iets spaart wordt met rust gelaten, met een volle kist komt iedereen langs. Het besluit over de hofhouding schuift het op. */
  hofdeel() { const vol = clamp((this.goud / this.hofvrij() - 1.6) / 2.6, 0, 1); return clamp(lerp(.3, .9, vol) + HOFSTIJL[this.beleid.hof].deel, .1, .95); }
  /** Wat een stad van deze grootte nodig heeft voor zichzelf. Daarboven gaat de kroon groter leven. */
  hofvrij() { return 700 + this.haarden * .13; }
  /** Bouwstof voor de volgende burcht: die verkopen de kooplui niet vanzelf. */
  bewaard(): Bundel { const g = this.lijst.find(q => q.type === 'kasteel'); return g && g.stand < 2 ? this.burchtKosten(g.stand + 1).mat : {}; }
  heeft(goud: number, mat: Bundel = {}, f = 1): string | null { if (this.goud < goud) return `Nog ${Math.ceil(goud - this.goud)} goud nodig`; for (const g in mat) if (this.voorraad[g as Goed] < mat[g as Goed]! * f) return `Te weinig ${GOEDEREN[g as Goed].naam.toLowerCase()} (${Math.ceil(mat[g as Goed]! * f)} nodig)`; return null; }
  ontvang(post: string, n: number) { this.goud += n; this.boek.in[post] = (this.boek.in[post] ?? 0) + n; }
  betaal(post: string, n: number, mat: Bundel = {}, f = 1) { if (n) { this.goud -= n; this.boek.uit[post] = (this.boek.uit[post] ?? 0) + n; } for (const g in mat) this.stop(g as Goed, -mat[g as Goed]! * f); }
  stop(g: Goed, n: number) { const o = this.voorraad[g], v = clamp(o + n, 0, Math.max(o, this.stat.opslag)); this.voorraad[g] = v; this.maandDelta[g] += v - o; return v - o; }
  get voedsel() { return ETEN.reduce((s, g) => s + this.voorraad[g], 0) + (this.voorraad.graan + this.voorraad.meel) * .55; }

  // ─── Plaats en botsing ───
  private cel(x: number, z: number) { return (Math.floor(x / 48) + 512) * 1024 + Math.floor(z / 48) + 512; }
  gebouwenBij(x: number, z: number, r: number): Gebouw[] { const u: Gebouw[] = []; for (let i = Math.floor((x - r) / 48); i <= Math.floor((x + r) / 48); i++) for (let j = Math.floor((z - r) / 48); j <= Math.floor((z + r) / 48); j++) for (const id of this.bCel.get((i + 512) * 1024 + j + 512) ?? []) { const g = this.gebouwen.get(id)!; if (Math.hypot(g.x - x, g.z - z) <= r) u.push(g); } return u; }
  blok(g: Gebouw): Blok { const m = this.maten(g.type, g.model); return { x: g.x, z: g.z, rot: g.rot, b: m.b, d: m.d }; }
  maten(t: GebouwType, model = '') { const T = info(t); return t === 'kasteel' ? model === 'kasteel1' ? { b: 40, d: 40 } : model === 'kasteel2' ? { b: 66, d: 58 } : { b: 100, d: 90 } : { b: T.b, d: T.d }; }
  /** Staat er iets binnen r meter? Zonder lijst te maken, want het zoeken van wegen vraagt dit duizenden keren. */
  iets(x: number, z: number, r: number): boolean { const j0 = Math.floor((z - r) / 48), j1 = Math.floor((z + r) / 48); for (let i = Math.floor((x - r) / 48); i <= Math.floor((x + r) / 48); i++) for (let j = j0; j <= j1; j++) { const c = this.bCel.get((i + 512) * 1024 + j + 512); if (c) for (const id of c) { const g = this.gebouwen.get(id)!, dx = g.x - x, dz = g.z - z; if (dx * dx + dz * dz <= r * r) return true; } } return false; }
  botst(q: Blok, behalve = 0, marge = .4): Gebouw | null { for (const g of this.gebouwenBij(q.x, q.z, Math.hypot(q.b, q.d) / 2 + 62)) if (g.id !== behalve && overlap(q, this.blok(g), marge)) return g; return null; }
  muurRaakt(q: Blok, r: number) { for (const m of this.muren) for (let i = 0; i + 1 < m.punten.length + (m.dicht ? 1 : 0); i++) { const a = m.punten[i], b = m.punten[(i + 1) % m.punten.length], L = dist2(a, b); if (overlap(q, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: L + 3, d: r * 2 }, .2)) return true; } return false; }
  gebouwOp(p: V2): Gebouw | null { let best: Gebouw | null = null, bd = 1e9; for (const g of this.gebouwenBij(p.x, p.z, 72)) { const b = this.blok(g), dx = p.x - g.x, dz = p.z - g.z, c = Math.cos(g.rot), s = Math.sin(g.rot), lx = Math.abs(dx * c - dz * s) - b.b / 2, lz = Math.abs(dx * s + dz * c) - b.d / 2, d = Math.max(lx, lz); if (d < .8 && d < bd) { bd = d; best = g; } } return best; }

  // ─── Keuren en bouwen ───
  /** Hoe goed is deze plek (0-1) voor een gebouw dat van de bodem leeft? */
  plekWaarde(t: GebouwType, x: number, z: number): number {
    const k = this.kaart; switch (info(t).plek) {
      case 'bos': return clamp(k.gemiddeld(k.bos, x, z, 110) * 2.2, 0, 1); case 'steen': return this.gr.tel('steen', x, z, clamp(k.gemiddeld(k.steen, x, z, 48) * 1.8, 0, 1)); case 'erts': return this.gr.tel('erts', x, z, clamp(k.gemiddeld(k.erts, x, z, 48) * 1.8, 0, 1)); case 'zilver': return this.gr.tel('zilver', x, z, 0);
      case 'vrucht': return clamp(k.gemiddeld(k.vrucht, x, z, 80) * 1.15, 0, 1); case 'oever': { let n = 0; for (let a = 0; a < 16; a++) for (const r of [14, 24]) if (k.hoogte(x + Math.cos(a * .3927) * r, z + Math.sin(a * .3927) * r) < -.6) n++; return clamp(n / 8, 0, 1); }
      default: return 1; }
  }
  /** Zet het gebouw bij een weg tegen de rooilijn, of aan het water met de kade naar de rivier. */
  richt(t: GebouwType, p: V2, rot: number, vrij = false): { x: number; z: number; rot: number } {
    const T = info(t), m = this.maten(t, t === 'kasteel' ? 'kasteel1' : ''); if (T.plek === 'oever') { let best = 0, bh = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, h = this.kaart.hoogte(p.x + Math.sin(a) * 26, p.z + Math.cos(a) * 26) + this.kaart.hoogte(p.x + Math.sin(a) * 15, p.z + Math.cos(a) * 15); if (h < bh) { bh = h; best = a; } } return { ...p, rot: opKade(t) ? best : best + Math.PI }; }
    if (vrij || T.groep === 'burcht') return { ...p, rot }; const w = this.net.wegBij(p, m.d / 2 + 16); if (!w) return { ...p, rot }; const a = this.net.knopen.get(w.weg.a)!, b = this.net.knopen.get(w.weg.b)!, ux = (b.x - a.x) / w.weg.L, uz = (b.z - a.z) / w.weg.L, kant = (p.x - w.p.x) * -uz + (p.z - w.p.z) * ux >= 0 ? 1 : -1, nx = -uz * kant, nz = ux * kant, af = WEGEN[w.weg.type].b / 2 + 1 + m.d / 2; return { x: w.p.x + nx * af, z: w.p.z + nz * af, rot: Math.atan2(-nx, -nz) };
  }
  /** Wat er plaats moet maken voor een nieuw gebouw. Gewone huizen en werkplaatsen koopt de kroon uit; wat de vorst zelf bouwde of beschermde blijft staan. */
  uitkoop(q: Blok, behalve = 0): { weg: Gebouw[]; goud: number; mensen: number; fout: string | null } { const u = { weg: [] as Gebouw[], goud: 0, mensen: 0, fout: null as string | null }; for (const g of this.gebouwenBij(q.x, q.z, Math.hypot(q.b, q.d) / 2 + 62)) { if (g.id === behalve || !overlap(q, this.blok(g), .4)) continue; if (!g.kavel) u.fout = 'Er staat al iets'; else if (this.eg.beschermd(g)) u.fout ??= 'Dat pand is beschermd'; u.weg.push(g); u.goud += g.type === 'huis' ? UITKOOP[g.stand] : 90; u.mensen += this.burgers.leden.get(g.id)?.length ?? 0; } return u; }
  keur(t: GebouwType, x: number, z: number, rot: number, behalve = 0, /** Mogen er huizen voor wijken? */ koop = false): string | null {
    const T = info(t), m = this.maten(t, t === 'kasteel' ? 'kasteel1' : ''), q: Blok = { x, z, rot, ...m }; const gr = this.kaart.buiten(x, z, m.d / 2 + 12); if (gr) return gr; if (T.volk && !this.vrijOntgrendeld && this.vreemdVolk) { const f = this.vreemdVolk(T.volk); if (f) return f; } if (T.techniek && !this.technieken.has(T.techniek) && !this.vrijOntgrendeld) return 'Nog niet ontdekt'; if (T.uniek && [...this.gebouwen.values()].some(g => g.type === t && g.id !== behalve && g.id !== this.oudWonder)) return `Je hebt al een ${T.naam.toLowerCase()}`;
    if (t === 'fort') for (const g of this.gebouwen.values()) { const d = Math.hypot(g.x - x, g.z - z); if (g.type === 'fort' && g.id !== behalve && d < 420) return 'Te dicht bij een ander fort'; if (g.type === 'kasteel' && d < 340) return 'Een fort hoort in het veld, niet naast de burcht'; }
    const b = this.botst(q, behalve); if (b && !(b.type === 'huis' && b.staat === 'leeg')) { if (!koop || T.groep === 'burcht') return 'Er staat al iets'; const u = this.uitkoop(q, behalve); if (u.fout) return u.fout; } if (!this.kavels.wegVrij(q)) return 'Ligt op een weg'; if (this.muurRaakt(q, 1.6)) return 'Raakt de stadsmuur'; if (this.poortRaakt(q)) return 'Houd het plein bij de poort vrij'; const br = this.buurland?.raakt(q); if (br) return br;
    let lo = 1e9, hi = -1e9; for (const ex of [-1, 0, 1]) for (const ez of [-1, 0, 1]) { const p = naarWereld(q, ex * m.b / 2, ez * m.d / 2), h = this.kaart.hoogte(p.x, p.z); if (!(T.plek === 'oever' && (opKade(t) ? ez > 0 : ez < 0))) lo = Math.min(lo, h); hi = Math.max(hi, h); } if (lo < .5) return T.plek === 'oever' ? 'Iets verder op de kant' : 'Te nat'; if (hi - lo > Math.max(5, (this.ruig ? Math.max(m.b, m.d) : m.b) * .22) && T.groep !== 'burcht') return 'Te steil'; if (T.plek && this.plekWaarde(t, x, z) < .16) return `Zoek een betere plek: ${T.plekUitleg!.toLowerCase()}`; return null;
  }
  /** Bouwt een gebouw (de speler). */
  plaats(t: GebouwType, x: number, z: number, rot: number, gratis = false): Uitslag {
    const T = info(t), f = this.keur(t, x, z, rot, 0, !gratis); if (f) return { ok: false, reden: f }; const u = this.uitkoop({ x, z, rot, ...this.maten(t, t === 'kasteel' ? 'kasteel1' : '') }), k = gratis ? null : this.heeft(T.goud + u.goud, T.mat); if (k) return { ok: false, reden: k }; if (!gratis) { this.betaal('Bouw', T.goud, T.mat); if (u.weg.length) { if (u.goud) this.betaal('Uitkoop', u.goud); for (const g of u.weg) g.staat = 'leeg'; for (const g of u.weg) { this.hh.maakLeeg(g); this.sloop(g.id, false); } } } const g = this.zet(t, x, z, rot, 0, gratis ? 1 : 0); this.kavels.ruim(this.blok(g)); if (!g.knoop && !g.langs) { const p = this.padNaar(t, x, z, rot); if (p) this.legWeg(p, 'pad', true); } return { ok: true, id: g.id };
  }
  /** Ligt er geen weg bij? Dan slijt er vanzelf een pad van de deur naar de dichtstbijzijnde weg. Null als er al een weg ligt, of als er geen in de buurt is. */
  padNaar(t: GebouwType, x: number, z: number, rot: number, ver = 260): V2[] | null {
    if (info(t).groep === 'sier') return null; const m = this.maten(t, info(t).modellen[0]), kant = opKade(t) ? -1 : 1, b = { x, z, rot }, deur = naarWereld(b, 0, kant * m.d / 2); if (this.net.wegBij(deur, 34) || this.net.wegBij(b, Math.hypot(m.b, m.d) / 2 + 40) || this.buurland?.weg(deur, 34)) return null;
    const van = naarWereld(b, 0, kant * (m.d / 2 + 4)), uit = naarWereld(b, 0, kant * (m.d / 2 + 14)), D: (V2 & { d: number })[] = [], e = this.net.wegBij(uit, ver), v = this.buurland?.weg(uit, ver); if (e) D.push({ ...e.p, d: e.d }); if (v) D.push(v); for (const k of this.net.knopen.values()) { const d = dist2(k, uit); if (d < ver) D.push({ x: k.x, z: k.z, d: d + 12 }); } D.sort((p, q) => p.d - q.d);
    for (const k of D.slice(0, 10)) for (const bol of [.06, -.06, .16, -.16]) { const n = Math.max(1, Math.round(k.d / 13)), P: V2[] = [van]; for (let i = 0; i <= n; i++) { const f = i / n, s = Math.sin(f * Math.PI) * bol; P.push({ x: uit.x + (k.x - uit.x) * f + (k.z - uit.z) * s, z: uit.z + (k.z - uit.z) * f - (k.x - uit.x) * s }); } if (!this.wegPlan([P], 'pad', true).fout) return P; } return null;
  }
  zet(t: GebouwType, x: number, z: number, rot: number, kavel: number, voortgang: number, stand = 0): Gebouw {
    const T = info(t), id = this.volg++, model = t === 'huis' ? this.kiesModel(stand, id, kavel) : t === 'kasteel' ? T.modellen[stand] : T.modellen[0], m = this.maten(t, model); let y = 0, n = 0, lo = 1e9; for (const ex of [-1, 0, 1]) for (const ez of [-1, 0, 1]) { const p = naarWereld({ x, z, rot }, ex * m.b / 2, ez * m.d / 2), h = this.kaart.hoogte(p.x, p.z); if (h > .8) { y += h; n++; lo = Math.min(lo, h); } } y = n ? T.plek === 'oever' ? Math.max(1.1, Math.min(lo, 2.2)) : y / n : 2;
    const g: Gebouw = { id, type: t, x, z, y, rot, model, schuur: null, stand, staat: voortgang >= 1 ? 'klaar' : 'bouw', voortgang, kavel, knoop: 0, jaar: this.jaar, bewoners: 0, werkers: 0, rendement: .5, waarde: .3, tevreden: .6, conditie: 1, vuur: 0, dek: 0, plek: T.plek ? this.plekWaarde(t, x, z) : 1, aanvoer: 1, akkers: null, leegMnd: 0 }; this.eg.bouwt(g);
    if (T.plek === 'oever') this.kaart.egaliseer(naarWereld(g, 0, opKade(t) ? -m.d * .22 : m.d * .1).x, naarWereld(g, 0, opKade(t) ? -m.d * .22 : m.d * .1).z, rot, m.b / 2, m.d * .3, y, 7); else this.kaart.egaliseer(x, z, rot, m.b / 2, m.d / 2, y, kavel ? 3 : 7); this.kaart.zetBos(x, z, Math.hypot(m.b, m.d) / 2 + 2, () => 0);
    this.gebouwen.set(id, g); const c = this.cel(x, z); let s = this.bCel.get(c); if (!s) this.bCel.set(c, s = new Set()); s.add(id); this.versie++; this.koppel(g); if (T.akkers) this.legAkkers(g, T.akkers); if (t === 'huis' && stand > 0 && hash01(id, 7) < .55) g.schuur = 'schuur' + (1 + hash32(id, 8) % 3); this.gebeurtenissen.push({ soort: 'gebouw+', id }); return g;
  }
  private kiesModel(stand: number, id: number, kavel: number) { const m = STANDEN[stand].modellen, b = this.kavels.alle.get(kavel)?.b ?? 7; const breed: Record<string, number> = { h2d: 8.4, h3b: 9, h3d: 9.4, h4a: 10.4, h4b: 9, h1c: 9.5, h2b: 7.8 }; const pas = m.filter(n => (breed[n] ?? 6.8) <= b + 1.2); return (pas.length ? pas : m)[hash32(id, 5) % (pas.length || m.length)]; }
  private legAkkers(g: Gebouw, n: number) {
    const gevonden: NonNullable<Gebouw['akkers']> = []; for (let r = g.type === 'schaapskooi' ? 34 : 40; r < 130 && gevonden.length < n; r += 11) for (let i = 0; i < 12 && gevonden.length < n; i++) { const a = g.rot + i / 12 * 6.283 + hash01(g.id, r) * .3, x = g.x + Math.sin(a) * r, z = g.z + Math.cos(a) * r, b = 34 + hash01(g.id, i, r) * 14, d = 40 + hash01(g.id, r, i) * 20, w = this.net.wegBij({ x, z }, 50); let rot = g.rot; if (w) { const A = this.net.knopen.get(w.weg.a)!, B = this.net.knopen.get(w.weg.b)!; rot = Math.atan2(-(B.z - A.z), B.x - A.x); } const q: Blok = { x, z, rot, b, d };
      if (!this.kaart.binnen(x, z, 40) || this.kaart.helling(x, z) > .2 || !this.kavels.wegVrij(q, -1, 1.5) || this.botst(q) || this.muurRaakt(q, 3) || this.akkerRaakt(q) || this.buurland?.raakt(q)) continue; let nat = false; for (const ex of [-.5, 0, .5]) for (const ez of [-.5, 0, .5]) { const p = naarWereld(q, ex * b, ez * d); if (this.kaart.hoogte(p.x, p.z) < 1.3 || this.kaart.helling(p.x, p.z) > .26) nat = true; } if (nat || gevonden.some(o => overlap(q, o, -2))) continue; gevonden.push({ x, z, rot, b, d, gewas: g.type === 'schaapskooi' ? 4 : hash32(g.id, gevonden.length) % 4 }); }
    g.akkers = gevonden; for (const q of gevonden) { this.kavels.ruim(q); this.kaart.zetBos(q.x, q.z, Math.max(q.b, q.d) / 2 + 3, () => 0); } g.plek *= clamp(gevonden.length / n, .2, 1);
  }
  akkerRaakt(q: Blok) { for (const g of this.gebouwenBij(q.x, q.z, 190)) if (g.akkers?.some(o => overlap(q, o, 0))) return true; return false; }
  sloop(id: number, teruggave = true): boolean {
    const g = this.gebouwen.get(id); if (!g || (teruggave && g.staat === 'bezet')) return false; for (const i of [...(this.burgers.leden.get(id) ?? [])]) this.burgers.weg(i); for (const i of [...(this.burgers.ploeg.get(id) ?? [])]) this.burgers.ontsla(i); this.gebouwen.delete(id); this.bCel.get(this.cel(g.x, g.z))?.delete(id); this.afst.delete(id); this.versie++;
    this.gr.gesloopt(g); if (teruggave) { const T = info(g.type); if (T.goud) this.ontvang('Sloop', Math.round(T.goud * .25)); for (const m in T.mat) this.stop(m as Goed, T.mat[m as Goed]! * .3); } const b = this.blok(g); let vrij = false; for (const k of this.kavels.alle.values()) if (k.gebouw === id) { k.gebouw = 0; vrij = true; } if (!vrij) this.kavels.hersteld(g.x, g.z, Math.hypot(b.b, b.d) / 2 + 20); this.gebeurtenissen.push({ soort: 'gebouw-', id, x: g.x, z: g.z }); return true;
  }
  private koppel(g: Gebouw) { const m = this.maten(g.type, g.model), p = opKade(g.type) ? naarWereld(g, 0, -m.d / 2) : naarWereld(g, 0, m.d / 2), w = this.net.wegBij(p, 34) ?? this.net.wegBij(g, Math.hypot(m.b, m.d) / 2 + 40); g.knoop = w ? w.t < .5 ? w.weg.a : w.weg.b : 0; g.langs = !w && !!this.buurland?.weg(p, 34); }

  // ─── Wegen en muren ───
  /** Wat er van deze wegen gelegd kan worden, wat dat kost en wat er in de weg staat. */
  wegPlan(L: V2[][], type: WegType, gratis = false): Wegplan {
    const u: Wegplan = { goed: [], mis: [], goud: 0, steen: 0, lengte: 0, brug: 0, poorten: [], fout: null, hinder: null }; let fout: string | null = null;
    for (const l of L) { const k = this.net.keur(l, type); let f = k.fout; for (let i = 0; !f && i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], q: Blok = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: dist2(a, b), d: WEGEN[type].b }, g = this.botst(q, 0, .7); if (g) { f = `${info(g.type).naam} staat in de weg`; u.hinder ??= g; } else f = this.buurland?.raakt(q, false) ?? null; }
      const pk = f ? null : this.poortKeur(l); f ??= pk!.fout; if (f) { fout ??= f; u.mis.push(l); continue; } u.goed.push(l); u.goud += k.goud; u.steen += k.steen; u.lengte += k.lengte; u.brug += k.brug; u.poorten.push(...pk!.poorten); }
    u.fout = !u.goed.length ? fout ?? 'Te kort' : gratis ? null : this.heeft(u.goud, { steen: u.steen }); return u;
  }
  legWeg(pts: V2[], type: WegType, gratis = false): Uitslag { return this.legWegen([pts], type, gratis); }
  /** Legt een of meer wegen in één keer; wat ergens op botst wordt overgeslagen. */
  legWegen(L: V2[][], type: WegType, gratis = false): Uitslag & { wegen?: number[]; goud?: number; steen?: number } {
    const p = this.wegPlan(L, type, gratis); if (p.fout) return { ok: false, reden: p.fout }; if (!gratis) this.betaal('Wegen', p.goud, { steen: p.steen }); const wegen: number[] = [], voor = new Set(this.net.wegen.keys());
    for (const pts of p.goed) { const naam = straatnaam(this.straatN++, this.seed); for (const w of this.net.bouw(pts, type, naam)) if (!voor.has(w.id)) wegen.push(w.id); for (let i = 0; i + 1 < pts.length; i++) this.kaart.zetBos((pts[i].x + pts[i + 1].x) / 2, (pts[i].z + pts[i + 1].z) / 2, 7, () => 0); } for (const g of this.gebouwen.values()) if (g.akkers) g.akkers = g.akkers.filter(q => this.kavels.wegVrij(q, -1, .5)); this.naWegen(); if (p.poorten.length) this.poortplein(); return { ok: true, wegen, goud: p.goud, steen: p.steen };
  }
  /** Haalt een net gelegde weg weer weg en geeft het geld terug. */
  wegTerug(q: { wegen: number[]; goud: number; steen: number }): number { let L = 0, n = 0; const er = q.wegen.filter(i => this.net.wegen.has(i)); if (!er.length) return 0; for (const i of er) L += this.net.wegen.get(i)!.L; n = Math.round(q.goud * er.length / q.wegen.length); for (const i of er) this.net.verwijder(i); this.naWegen(); this.betaal('Wegen', -n, { steen: -Math.round(q.steen * er.length / q.wegen.length) }); return n; }
  /** Wat het kost om deze stukken weg een ander wegdek te geven. */
  omPrijs(ids: number[], type: WegType) { const W = WEGEN[type]; let goud = 0, steen = 0, lengte = 0; for (const i of ids) { const w = this.net.wegen.get(i); if (!w || w.type === type) continue; const O = WEGEN[w.type]; lengte += w.L; goud += w.L / 10 * Math.max(1, W.kosten - O.kosten); steen += w.L / 10 * Math.max(0, W.steen - O.steen); } return { goud: Math.round(goud), steen: Math.round(steen), lengte }; }
  bouwOm(ids: number[], type: WegType): Uitslag { const k = this.omPrijs(ids, type); if (!k.lengte) return { ok: false, reden: `Dit is al een ${WEGEN[type].naam.toLowerCase()}` }; const f = this.heeft(k.goud, { steen: k.steen }); if (f) return { ok: false, reden: f }; this.betaal('Wegen', k.goud, { steen: k.steen }); for (const i of ids) this.net.zetType(i, type); this.naWegen(); return { ok: true }; }
  sloopWeg(id: number) { this.net.verwijder(id); this.naWegen(); }
  naWegen() { this.kavels.werkBij(k => { if (k.gebouw) this.sloop(k.gebouw, false); this.kavels.weg(k.id); }); this.afst.clear(); for (const g of this.gebouwen.values()) this.koppel(g); this.muurVersie++; this.versie++; }
  legMuur(punten: V2[], dicht: boolean, gratis = false): Uitslag {
    let L = 0; const alle = dicht ? [...punten, punten[0]] : punten; for (let i = 0; i + 1 < alle.length; i++) { L += dist2(alle[i], alle[i + 1]); const a = alle[i], b = alle[i + 1], q: Blok = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: dist2(a, b), d: 3 }; const gr = this.kaart.buiten(b.x, b.z, 6); if (gr) return { ok: false, reden: gr }; const g = this.botst(q), br = this.buurland?.raakt(q); if (g || br) return { ok: false, reden: br ?? `${info(g!.type).naam} staat in de weg` }; } if (L < 12) return { ok: false, reden: 'Te kort' }; const mf = this.muurKeur(alle); if (mf) return { ok: false, reden: mf }; const k = this.muurKosten(L), f = gratis ? null : this.heeft(k.goud, { steen: k.steen }); if (f) return { ok: false, reden: f }; if (!gratis) this.betaal('Muren', k.goud, { steen: k.steen });
    this.muren.push({ id: this.volg++, punten: punten.map(p => ({ ...p })), dicht }); this.muurVersie++; for (const k2 of [...this.kavels.alle.values()]) if (!k2.gebouw && this.muurRaakt(k2, 3.2)) this.kavels.weg(k2.id); this.poortplein(); for (let i = 0; i + 1 < alle.length; i++) { const n = Math.ceil(dist2(alle[i], alle[i + 1]) / 10); for (let j = 0; j <= n; j++) this.kaart.zetBos(lerp(alle[i].x, alle[i + 1].x, j / n), lerp(alle[i].z, alle[i + 1].z, j / n), 9, () => 0); } return { ok: true };
  }
  /** Een poort past alleen in een recht stuk muur, haaks genoeg op de weg en niet pal naast een andere. */
  private kruis(a: V2, b: V2, p: V2, q: V2): { p: V2; fout: string | null } | null {
    const t = snijLijnstukken(a, b, p, q); if (t === null) return null; const L = dist2(a, b), l = dist2(p, q) || 1, haaks = Math.abs((b.x - a.x) * (q.z - p.z) - (b.z - a.z) * (q.x - p.x)) / L / l; return { p: { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }, fout: t * L < 7.5 || (1 - t) * L < 7.5 ? 'Te dicht op een hoek van de muur voor een poort' : haaks < .7 ? 'Steek de muur rechter over, dan past er een poort' : null };
  }
  /** Waar een nieuwe weg de muur kruist komt een poort. Kan dat niet, dan zegt `fout` waarom. */
  poortKeur(pts: V2[]): { poorten: V2[]; fout: string | null } {
    const uit: { poorten: V2[]; fout: string | null } = { poorten: [], fout: null }; if (!this.muren.length) return uit; const er = this.poorten;
    for (let i = 0; i + 1 < pts.length; i++) for (const m of this.muren) for (let j = 0, n = m.punten.length; j < (m.dicht ? n : n - 1); j++) { const k = this.kruis(m.punten[j], m.punten[(j + 1) % n], pts[i], pts[i + 1]); if (!k) continue; const d = Math.min(...er.map(g => dist2(g, k.p)), 1e9); if (d < 2.5) continue; if (uit.poorten.some(q => dist2(q, k.p) < 1)) continue; uit.fout ??= k.fout ?? (d < 20 || uit.poorten.some(q => dist2(q, k.p) < 20) ? 'Te dicht bij een andere poort' : null); uit.poorten.push(k.p); } return uit;
  }
  /** Past er een poort op elke weg die deze muur kruist? */
  muurKeur(punten: V2[]): string | null { const er: V2[] = []; for (let i = 0; i + 1 < punten.length; i++) for (const id of this.net.bijGebied(punten[i], punten[i + 1], 2)) { const w = this.net.wegen.get(id)!, k = this.kruis(punten[i], punten[i + 1], this.net.knopen.get(w.a)!, this.net.knopen.get(w.b)!); if (!k) continue; if (k.fout) return k.fout.startsWith('Te dicht') ? 'Een hoek van de muur valt op een weg: zet hem ernaast' : 'De muur kruist een weg te schuin voor een poort'; if (er.some(q => { const d = dist2(q, k.p); return d > 1 && d < 14; })) return 'Twee wegen kruisen hier te dicht naast elkaar'; er.push(k.p); } return null; }
  private pc: { v: string; l: { x: number; z: number; rot: number }[] } = { v: '', l: [] };
  /** Alle poorten; opnieuw geteld als muren of wegen veranderen. */
  get poorten() { const v = `${this.net.versie}|${this.muren.length}|${this.muurVersie}`; if (this.pc.v !== v) this.pc = { v, l: this.muren.flatMap(m => this.muurDelen(m).poorten) }; return this.pc.l; }
  /** Voor en achter een poort blijft een pleintje vrij, zodat karren kunnen draaien. */
  poortRaakt(q: Blok) { for (const g of this.poorten) if (Math.abs(g.x - q.x) + Math.abs(g.z - q.z) < 90 && overlap(q, { x: g.x, z: g.z, rot: g.rot, b: 19, d: 38 }, .3)) return true; return false; }
  /** Huizen die op het plein van een nieuwe poort staan maken plaats. */
  private poortplein() { for (const p of this.poorten) for (const k of this.kavels.bij(p.x, p.z, 34)) if (!k.gebouw && this.poortRaakt(k)) this.kavels.weg(k.id); for (const p of this.poorten) for (const g of this.gebouwenBij(p.x, p.z, 40)) if (g.type === 'huis' && this.poortRaakt(this.blok(g))) { const k = g.kavel; this.sloop(g.id, false); if (k) this.kavels.weg(k); } }
  /** De poorten gaan dicht bij nacht, als de stormklok luidt en als er een vijand voor de muur staat. */
  alarm = false; private alarmSinds = 0; /** Hier wordt nu geoefend (per gebouw), en deze lichtingen zijn net klaar (voor het straatbeeld). */ oefent = new Map<number, { n: number; soort: 'soldaat' | 'monnik' | 'man' }>(); oefenV = 0; rekruten: { van: number; n: number }[] = []; /** Lopende opleidingen: waar, en waartoe. */ lessen = new Map<number, { b: number; naam: string; wie: number[] }>(); /** Mensen in dienst en rouw per huis; bijgehouden door de leerplaats. */ dienst = new Map<number, number>(); rouw = new Map<number, number>();
  /** De stormklok: iedereen rent naar huis, de poorten gaan dicht en het werk ligt stil. */
  zetAlarm(aan: boolean) { if (aan === this.alarm) return; this.alarm = aan; this.alarmSinds = this.tel; this.gebeurtenissen.push({ soort: 'stormklok' }); }
  /** Bedrijven die stilstaan, met de reden. */
  stilstand(): { g: Gebouw; reden: string }[] { const uit: { g: Gebouw; reden: string }[] = []; if (this.alarm) return uit; for (const g of this.lijst) { const T = info(g.type); if (g.staat !== 'klaar' || !T.werk || g.type === 'huis' || T.groep === 'burcht') continue; const reden = !g.knoop && !g.langs ? 'Geen weg' : g.werkers < this.plekken(g) * .15 ? 'Geen werkers' : this.omsingeld > .4 && !this.binnenMuur(g) ? 'De vijand staat op het land' : T.vraagt && g.aanvoer < .2 ? `Geen ${GOEDEREN[Object.keys(T.vraagt)[0] as Goed].naam.toLowerCase()}` : ''; if (reden) uit.push({ g, reden }); } return uit; }
  get poortDicht() { return this.alarm || this.uur < 5.5 || this.uur >= 22; }
  muurKosten(L: number) { return { goud: Math.round(L * .9), steen: Math.round(L * .45) }; }
  sloopMuur(id: number) { this.muren = this.muren.filter(m => m.id !== id); this.muurVersie++; }
  /** Rechte stukken, torens op hoeken en elke ~48 m, en poorten waar een weg kruist. */
  muurDelen(m: Muur): MuurDelen {
    const uit: MuurDelen = { stukken: [], torens: [], poorten: [] }, n = m.punten.length, eind = m.dicht ? n : n - 1; if (!m.dicht) uit.torens.push(m.punten[0], m.punten[n - 1]);
    for (let i = 0; i < eind; i++) { const a = m.punten[i], b = m.punten[(i + 1) % n], L = dist2(a, b); if (L < .5) continue; if (m.dicht || i) uit.torens.push(a); const open: { t: number }[] = []; for (const id of this.net.bijGebied(a, b, 2)) { const w = this.net.wegen.get(id)!, t = snijLijnstukken(a, b, this.net.knopen.get(w.a)!, this.net.knopen.get(w.b)!); if (t !== null && t * L > 7 && (1 - t) * L > 7 && !open.some(o => Math.abs(o.t - t) * L < 14)) open.push({ t }); } open.sort((p, q) => p.t - q.t);
      for (const o of open) uit.poorten.push({ x: lerp(a.x, b.x, o.t), z: lerp(a.z, b.z, o.t), rot: Math.atan2(-(b.z - a.z), b.x - a.x) + (m.dicht ? this.muurBuiten(m, a, b) : 0) }); const g = [0, ...open.flatMap(o => [o.t - 6.4 / L, o.t + 6.4 / L]), 1]; for (let k = 0; k + 1 < g.length; k += 2) { const A = { x: lerp(a.x, b.x, g[k]), z: lerp(a.z, b.z, g[k]) }, B = { x: lerp(a.x, b.x, g[k + 1]), z: lerp(a.z, b.z, g[k + 1]) }, l = dist2(A, B); if (l > .8) uit.stukken.push({ a: A, b: B }); const nt = Math.round(l / 46); for (let t = 1; t < nt; t++) uit.torens.push({ x: lerp(A.x, B.x, t / nt), z: lerp(A.z, B.z, t / nt) }); } } if (m.klaar !== undefined && m.klaar < 1) { const deel = <T>(l: T[]) => l.slice(0, Math.floor(l.length * m.klaar!)); return { stukken: deel(uit.stukken), torens: deel(uit.torens), poorten: deel(uit.poorten) }; } return uit;
  }
  /** 0 of pi: draait de buitenkant van de muur naar buiten. */
  muurBuiten(m: Muur, a: V2, b: V2) { const L = dist2(a, b) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; return m.dicht && puntInPolygoon({ x: (a.x + b.x) / 2 + nx * 2, z: (a.z + b.z) / 2 + nz * 2 }, m.punten) ? Math.PI : 0; }
  /** Het vak om een muur heen: wie daar buiten staat, staat zeker buiten de muur. */
  private muurVak = new WeakMap<V2[], [number, number, number, number]>();
  binnenMuur(p: V2) { for (const m of this.muren) { if (!m.dicht) continue; let v = this.muurVak.get(m.punten); if (!v) { v = [1e9, 1e9, -1e9, -1e9]; for (const q of m.punten) { v[0] = Math.min(v[0], q.x); v[1] = Math.min(v[1], q.z); v[2] = Math.max(v[2], q.x); v[3] = Math.max(v[3], q.z); } this.muurVak.set(m.punten, v); } if (p.x >= v[0] && p.x <= v[2] && p.z >= v[1] && p.z <= v[3] && puntInPolygoon(p, m.punten)) return true; } return false; }

  // ─── Bestemming ───
  bestem(k: Kavel, z: Bestemming) { if (k.zone === z) return false; k.zone = z; this.kavels.versie++; return true; }

  // ─── De tel ───
  stap() {
    this.tel++; const t = this.tel; if (this.lijstV !== this.versie) { this.lijst = [...this.gebouwen.values()]; this.lijstV = this.versie; }
    this.burgerRonde(t % 60); this.gebouwRonde(t % 30); if (t % 5 === 0) this.verkeer(); if (t % 10 === 0) this.dekkingRonde(); if (t % 15 === 0) this.waardeRonde((t / 15) % 20); if (t % 20 === 0) this.groei(); if (t % 30 === 0) this.productie(.1); if (t % 50 === 0) this.vuurRonde(); if (t % 100 === 0) this.cijfers(); if (t % MAAND === 0) this.maandWissel(); this.gr.stap();
  }
  get lijstGebouwen() { return this.lijst; }

  // ─── Burgers ───
  private burgerRonde(r: number) {
    const B = this.burgers, eten = this.stat.voedselMnd, dMnd = 60 / MAAND; for (let i = r || 60; i <= B.top; i += 60) {
      const h = B.huis[i]; if (!h) continue; const g = this.gebouwen.get(h); if (!g) { B.weg(i); continue; } if (this.tel % MAAND < 60) B.maand[i]++;
      // Humeur beweegt traag naar het doel: huis, voorzieningen, werk, eten, belasting.
      const doel = this.hh.humeur(i, g); B.humeur[i] = clamp(Math.round(lerp(B.humeur[i], doel, .16) + (doel > B.humeur[i] ? .5 : -.5)), 0, 100);
      const j = B.jaren(i), extra = this.hh.ziekte(i, g, j), K = B.ziek[i] ? KWALEN[B.kwaal[i]].zwaar : 0, zorg = heeftDek(g, 'zorg') ? 14 : 0, water = heeftDek(g, 'water') ? 12 : -10, gd = clamp(59 - K - Math.min(26, (g.beurs?.honger ?? 0) * 70) - (g.beurs?.klas === 0 ? 6 : 0) + zorg + water + this.mult.gezondheid * 100 + (eten > .2 ? 12 : -34) - Math.max(0, B.jaren(i) - 45) * .7 - this.pest * (zorg ? 34 : 60) - (this.beleid.dagen - 1) * 55, 2, 100); B.gezond[i] = clamp(B.gezond[i] + Math.sign(gd - B.gezond[i]) * 2, 0, 100);
      if (j > 5 && j < 16 && !K && heeftDek(g, 'onderwijs')) B.geleerd[i] = Math.min(100, B.geleerd[i] + 1);
      const x = this.rng.next(); const sterf = (.00035 + Math.pow(Math.max(0, j - 28) / 46, 4) * .02 + (j < 2 ? .004 : 0) + Math.pow(1 - B.gezond[i] / 100, 4) * .05) * dMnd; if (x < sterf + extra) { B.weg(i); this.stat.gestorven++; continue; }
      if (B.humeur[i] < 24 && this.rng.next() < .05 * dMnd * 5) { B.weg(i); this.stat.vertrokken++; continue; } if (B.werk[i]) { if (!B.kanWerken(i) || !this.gebouwen.has(B.werk[i])) B.ontsla(i); } else if (B.les[i]) { /* leert nog: dat is zijn werk */ } else if (B.kanWerken(i) && !K && this.rng.next() < .5) this.hh.zoekWerk(i, g, this.vacatures); if (B.werk[i] && !K && this.vacatures.length && this.rng.next() < ((g.beurs?.klas ?? 2) < 2 ? .03 : .004)) this.hh.zoekWerk(i, g, this.vacatures);
      if (j > 18 && j < 41 && this.rng.next() < .0072 * dMnd * clamp(B.humeur[i] / 55, .3, 1.4)) { const max = STANDEN[g.stand].bewoners; if ((B.leden.get(h)?.length ?? 0) < max + 1) { B.nieuw(h, 0, B.stam[i]); this.stat.geborenen++; } }
    }
  }
  /** Maanden dat de stormklok al luidt. */ get alarmMnd() { return this.alarm ? (this.tel - this.alarmSinds) / MAAND : 0; }
  plekken(g: Gebouw) { if (g.staat !== 'klaar') return 0; const w = info(g.type).werk ?? 0; const vol = g.type === 'huis' ? HUISWERK[g.stand] * DICHT : g.type === 'kasteel' ? (40 + g.stand * 60) * DICHT : w; return g.voorrang === -1 ? Math.ceil(vol * .35) : vol; }

  // ─── Gebouwen ───
  private gebouwRonde(r: number) {
    const L = this.lijst; if (r === 0) { this.vacatures = []; this.stat.werkplekken = 0; for (const g of L) { const p = this.plekken(g); this.stat.werkplekken += p; const vrij = p - (this.burgers.ploeg.get(g.id)?.length ?? 0); if (vrij > 0 && (g.knoop || g.langs)) for (let k = 0; k < Math.min(4, Math.ceil(vrij / 3)) * (g.voorrang === 1 ? 4 : 1); k++) this.vacatures.push(g.id); } }
    const beurt = Math.floor(this.tel / 30) % 10; for (let i = r; i < L.length; i += 30) { const g = L[i], T = info(g.type); if (!this.gebouwen.has(g.id)) continue; g.bewoners = this.burgers.leden.get(g.id)?.length ?? 0; g.werkers = this.burgers.ploeg.get(g.id)?.length ?? 0;
      if (g.staat === 'bouw') { const snel = 30 * TEL / (T.bouwtijd * (g.type === 'huis' ? 1 + g.stand * .4 : 1)) * this.bouwtempo * this.mult.bouw * (g.knoop || g.langs || T.groep === 'burcht' ? 1 : .4); g.voortgang = Math.min(1, g.voortgang + snel); if (g.voortgang >= 1) { g.staat = 'klaar'; g.jaar = this.jaar; this.versie++; this.gebeurtenissen.push({ soort: 'klaar', id: g.id }); if (!g.kavel) { if (T.aanzien) this.aanzien += T.aanzien; this.meld('goed', 'bouw', `${T.naam} voltooid`, 'De bouwploeg is klaar.', g); } } continue; }
      if (g.staat === 'klaar' && T.werk && g.type !== 'huis') { const P = this.burgers.ploeg.get(g.id) ?? []; let ziek = 0, moed = 0; for (const b of P) { if (this.burgers.ziek[b]) ziek++; moed += this.burgers.humeur[b]; } g.ziek = ziek; /* Zieken blijven weg, en wie er zin in heeft werkt harder. */ const vol = (g.werkers - ziek) / Math.max(1, this.plekken(g)) * (P.length ? clamp(.82 + .3 * moed / P.length / 100, .8, 1.08) : 1); g.rendement = lerp(g.rendement, (this.alarm && T.groep !== 'verdediging' && T.groep !== 'burcht' ? 0 : vol) * (this.omsingeld > 0 && !this.binnenMuur(g) ? 1 - .94 * this.omsingeld : 1) * (g.knoop || g.langs ? 1 : .25) * (T.plek ? .35 + .65 * g.plek : 1) * this.gr.deel(g), .3); if (T.plek === 'bos' && this.rng.next() < .5) { const a = this.rng.next() * 6.283, d = 15 + this.rng.next() * 95; this.kaart.zetBos(g.x + Math.sin(a) * d, g.z + Math.cos(a) * d, 7, o => o * (1 - .22 * g.rendement)); if (this.rng.next() < .06) g.plek = this.plekWaarde(g.type, g.x, g.z); } }
      else if (g.staat === 'klaar' && !T.werk) g.rendement = 1; if (g.type === 'huis') { const l = this.burgers.leden.get(g.id); g.ziek = 0; if (l?.length) { let s = 0; for (const b of l) { s += this.burgers.humeur[b]; if (this.burgers.ziek[b]) g.ziek++; } g.tevreden = s / l.length / 100; g.leegMnd = 0; } else g.leegMnd += 30 / MAAND; if (g.staat === 'klaar' && g.id % 10 === beurt) this.hh.maand(g); }
    }
  }
  /** Wat een gebouw nu maakt. De smeden verdelen hun ijzer over ploegen en zwaarden, en maken geen dingen waar geen plaats meer voor is. */
  uitvoer(g: Gebouw): Bundel | undefined { const T = info(g.type); if (g.type !== 'smidse') return T.maakt; const z = this.beleid.smeden, V = this.voorraad, vol = this.stat.opslag * .995; if (z >= 1 || (z > 0 && V.gereedschap >= vol)) return { wapens: 6 }; if (z <= 0 || V.wapens >= vol) return T.maakt; return { gereedschap: T.maakt!.gereedschap! * (1 - z), wapens: 6 * z }; }
  /** Waar de kennis vandaan komt, per maand. Het paneel en de simulatie rekenen met dezelfde lijst. */
  kennisBronnen(): { tekst: string; n: number }[] {
    const m = this.mult.kennis, som = new Map<GebouwType, { n: number; k: number }>(); for (const g of this.lijst) { const K = info(g.type).kennis; if (!K || g.staat !== 'klaar') continue; /* elke volgende voegt minder toe: ze lezen dezelfde boeken */ const q = som.get(g.type) ?? { n: 0, k: 0 }; q.n++; q.k += K / Math.sqrt(q.n) / (g.type === 'school' ? 1 : Math.sqrt(q.n)) * g.rendement; som.set(g.type, q); }
    return [{ tekst: 'Wie kan lezen', n: (1.6 + Math.sqrt(this.haarden) / 14 * (.55 + 1.1 * this.stat.geleerd)) * m }, ...[...som].map(([t, q]) => ({ tekst: `${info(t).naam}${q.n > 1 ? ` (${q.n})` : ''}`, n: q.k * m }))];
  }
  get kennisPm() { return this.kennisBronnen().reduce((s, q) => s + q.n, 0); }
  /** Productie en verbruik, tien keer per maand. */
  private productie(f: number) {
    const V = this.voorraad, m = OOGST[this.maand] * this.oogstJaar; let timmer = 0; const eet = this.haarden * .1 * this.beleid.rantsoen * f; let nodig = eet, tot = ETEN.reduce((s, g) => s + V[g], 0); if (tot > 0) for (const g of ETEN) { const d = Math.min(V[g], eet * V[g] / tot); this.stop(g, -d); nodig -= d; } // Is er geen brood, dan eten de mensen pap van meel of graan.
    for (const [g, k] of [['meel', 1.2], ['graan', 1.6]] as const) if (nodig > 0) { const d = Math.min(V[g], nodig * k); this.stop(g, -d); nodig -= d / k; } this.stat.voedselMnd = this.stat.bewoners ? this.voedsel / (this.haarden * .1 * this.beleid.rantsoen) : 12; if (nodig > eet * .4 && this.stat.bewoners > 30) this.meld('gevaar', 'voedsel', 'Honger!', 'Er is te weinig voedsel. Bouw boerderijen, molens en bakkerijen.');
    const laken = Math.min(V.laken, this.haarden * .004 * f); if (laken > 0) { this.stop('laken', -laken); this.ontvang('Markt', laken * GOEDEREN.laken.prijs * .55 * this.hh.koopkracht); } const ger = Math.min(V.gereedschap, this.stat.werkenden / DICHT * .003 * f); if (ger > 0) { this.stop('gereedschap', -ger); this.ontvang('Markt', ger * GOEDEREN.gereedschap.prijs * .4 * this.hh.koopkracht); }
    for (const g of this.lijst) { const T = info(g.type); if (g.staat !== 'klaar' || g.type === 'huis') continue; if (g.type === 'zilvermijn') { const n = this.gr.zilver(g) * f * this.beleid.dagen; this.ontvang('Zilver', n); this.gr.win(g, n); continue; } if (g.type === 'timmerwerf') timmer += g.rendement; const uit = this.uitvoer(g), inn = T.vraagt; if (!uit && !inn) continue; let k = g.rendement * f * this.beleid.dagen; if (T.groep === 'voedsel' && uit?.graan) k *= m * this.mult.voedsel; else if (T.groep === 'voedsel') k *= this.mult.voedsel; else if (T.groep === 'grondstof') k *= this.mult.winning; else if (T.groep === 'ambacht') k *= this.mult.ambacht; k *= V.gereedschap > 1 ? 1.08 : .92; if (uit) for (const o in uit) if (V[o as Goed] >= this.stat.opslag * .995) k = 0; let kan = 1; if (inn && k > 0) for (const o in inn) kan = Math.min(kan, V[o as Goed] / (inn[o as Goed]! * k)); g.aanvoer = lerp(g.aanvoer, clamp(kan, 0, 1), .35); k *= clamp(kan, 0, 1); if (k <= 0) continue; /* katoen door de wol: minder wol nodig, en meer laken */ let kat = 0; if (inn?.wol && uit?.laken && V.katoen > 0) { kat = Math.min(V.katoen, inn.wol * k * .4); this.stop('katoen', -kat); } if (inn) for (const o in inn) this.stop(o as Goed, -inn[o as Goed]! * k + (o === 'wol' ? kat : 0)); if (kat) this.stop('laken', kat * .35); if (uit) for (const o in uit) { this.stop(o as Goed, uit[o as Goed]! * k); if (g.ader) this.gr.win(g, uit[o as Goed]! * k); } if (g.type === 'herberg') this.ontvang('Herbergen', 14 * k * this.hh.koopkracht); }
    for (const q of this.kennisBronnen()) this.kennis += q.n * f; this.bouwtempo = 1 + Math.min(1.5, timmer * .22);
    // Vaste inkomsten en kosten; huur en belasting komen per gezin binnen (huishouden.ts).
    this.ontvang('Kroondomein', 45 * f); let ond = 0; for (const g of this.lijst) if (g.staat === 'klaar') if (g.type === 'kasteel') this.betaal('Hofhouding', (HOF[g.stand] + this.hofstaat()) * f); else ond += info(g.type).onderhoud * 1.35; this.betaal('Onderhoud', ond * this.mult.onderhoud * f); this.betaal('Stadsdiensten', this.diensten() * f); if (this.soldaten) this.betaal('Soldij', (this.soldij || this.soldaten * .5) * f); if (this.beleid.feest) this.betaal('Feesten', this.haarden * .03 * this.beleid.feest * f); const wegL = this.net.wegen.size * .035; this.betaal('Wegen en muren', (wegL + this.muren.length * 6) * f); if (this.beleid.wacht > 1) this.betaal('Extra wacht', this.haarden * .012 * f);
    this.mk.stap(f);
  }

  // ─── Verkeer ───
  private verkeer() { for (const w of this.net.wegen.values()) if (w.druk > .01) w.druk *= .992; const B = this.burgers; for (let k = 0; k < 2; k++) { if (!B.top) return; const i = 1 + Math.floor(this.rng.next() * B.top), h = this.gebouwen.get(B.huis[i]), w = this.gebouwen.get(B.werk[i]); if (!h || !w || !h.knoop || !w.knoop) continue; const r = this.net.route(h.knoop, w.knoop, 1500); if (!r) continue; const gewicht = B.n / DICHT / 1600; for (let q = 0; q + 1 < r.length; q++) { const W = this.net.wegTussen(r[q], r[q + 1]); if (W) W.druk += gewicht; } } }

  // ─── Voorzieningen ───
  private afstanden(g: Gebouw, bereik: number) { const c = this.afst.get(g.id); if (c && c.v === this.net.versie) return c.d; const d = this.net.afstanden([g.knoop], bereik / 1.35); this.afst.set(g.id, { v: this.net.versie, d }); return d; }
  /** Eén soort voorziening per beurt: dichtstbijzijnde bewoners eerst, tot de plekken op zijn. */
  private dekkingRonde() {
    const nr = this.dekI++ % DEK_LIJST.length, soort = DEK_LIJST[nr], bit = 1 << nr, gedekt = new Set<number>(), rij = new Set<Gebouw>(); let bew = 0, wel = 0; const binnen = soort === 'veiligheid' ? this.muren.filter(m => m.dicht) : []; for (const s of this.lijst) { const D = info(s.type).dekt; if (!D || D.soort !== soort || s.staat !== 'klaar' || !(s.knoop || s.langs)) continue; const buiten = Math.max(Math.abs(s.x), Math.abs(s.z)) > HALF - 60; /* daar lopen de rijkswegen, dus telt de afstand hemelsbreed als er geen eigen straat ligt */ const rend = info(s.type).werk ? clamp(.25 + s.rendement, 0, 1) : 1, bereik = D.bereik * (.7 + .3 * rend) * (soort === 'veiligheid' ? this.beleid.wacht : 1), d = this.afstanden(s, D.bereik * 1.3); let cap = D.cap * rend; const kand: { g: Gebouw; t: number }[] = []; for (const g of this.gebouwenBij(s.x, s.z, D.bereik)) if (g.type === 'huis' && !gedekt.has(g.id)) { const t = d.get(g.knoop) ?? (buiten ? Math.hypot(g.x - s.x, g.z - s.z) * 1.12 : undefined); if (t !== undefined && t * 1.35 < bereik) kand.push({ g, t }); } kand.sort((a, b) => a.t - b.t); for (const k of kand) { if (cap <= 0) { rij.add(k.g); continue; } cap -= Math.max(3, k.g.bewoners); gedekt.add(k.g.id); } }
    for (const g of this.lijst) { if (g.type !== 'huis') continue; const ok = gedekt.has(g.id) || binnen.some(m => puntInPolygoon(g, m.punten)); g.dek = ok ? g.dek | bit : g.dek & ~bit; bew += g.bewoners; if (ok) wel += g.bewoners; } this.stat.dekking[soort] = bew ? wel / bew : gedekt.size ? 1 : 0; let vol = 0; for (const g of rij) if (!heeftDek(g, soort)) vol += g.bewoners; this.stat.vol[soort] = vol;
  }

  // ─── Grondwaarde ───
  private waardeRonde(r: number) { let i = 0; for (const k of this.kavels.alle.values()) { if (i++ % 20 !== r) continue; const doel = this.grondwaarde(k.x, k.z, k.weg, k.gebouw); k.waarde = lerp(k.waarde, doel, .3); const g = k.gebouw ? this.gebouwen.get(k.gebouw) : null; if (g) g.waarde = k.waarde; } for (let q = r; q < this.lijst.length; q += 20) { const g = this.lijst[q]; if (!g.kavel) g.waarde = this.grondwaarde(g.x, g.z, 0, g.id); } }
  grondwaarde(x: number, z: number, weg: number, eigen: number) { let v = .22; const eg = this.gebouwen.get(eigen); if (eg) for (const d of DEK_LIJST) if (heeftDek(eg, d)) v += .055; for (const g of this.gebouwenBij(x, z, 130)) { if (g.id === eigen || g.staat !== 'klaar') continue; const i = INVLOED[g.type]; if (!i) { if (g.type === 'huis') { const d = Math.hypot(g.x - x, g.z - z); if (d < 34) v += (g.stand - .8) * .012; } continue; } const d = Math.hypot(g.x - x, g.z - z); if (d < i[1]) v += i[0] * (1 - d / i[1]); } const w = this.net.wegen.get(weg); if (w) { v += w.type === 'straat' ? .07 : w.type === 'pad' ? -.04 : 0; v -= Math.min(.08, w.druk / 900); } const b = this.kaart.burcht; v += .1 * (1 - smoothstep(120, 520, Math.hypot(x - b.x, z - b.z))) * (this.lijst.some(g => g.type === 'kasteel') ? 1 : 0); v += .06 * smoothstep(8, 30, this.kaart.hoogte(x, z)); if (this.binnenMuur({ x, z })) v += .07; return clamp(v, .02, 1); }

  // ─── Groei ───
  private groei() {
    const s = this.stat, vrijW = s.plaatsen - s.bewoners, baan = clamp((s.werkplekken - s.werkenden) / Math.max(12 * DICHT, s.werkplekken * .3), 0, 1), eet = clamp(s.voedselMnd / 2.5, 0, 1); s.vraagWonen = clamp(.28 + baan * .55 + (s.tevreden - .55) * 1.1 + this.aanzien / 260 - (1 - eet) * .8 - this.pest * .7 - clamp((s.werklozen / Math.max(1, s.werkenden + s.werklozen) - .05) * 2.6, 0, .5) - clamp((s.werklozen / Math.max(1, s.werkenden + s.werklozen) - .25) * 3, 0, .5) /* waar geen werk is trekt niemand heen */ + (this.haarden < 90 ? .4 : 0) + this.toeloop, 0, 1) * clamp(s.voedselMnd / 1.2, 0, 1); s.vraagAmbacht = clamp(.15 + (s.werklozen / Math.max(20 * DICHT, s.bewoners * .5)) * 2.2 + (this.ambachtNodig() ? .25 : 0), 0, 1);
    // Nieuwe bewoners trekken in vrije huizen.
    if (vrijW > 0 && s.vraagWonen > .15) { let n = Math.min(vrijW, Math.ceil(DICHT * s.vraagWonen * (1.6 + Math.pow(this.haarden, .62) / 30))); for (let p = 0; p < 40 && n > 0; p++) { const g = this.lijst[Math.floor(this.rng.next() * this.lijst.length)]; if (!g || g.type !== 'huis' || g.staat !== 'klaar' || !(g.knoop || g.langs)) continue; const l = this.burgers.leden.get(g.id)?.length ?? 0, max = STANDEN[g.stand].bewoners; if (l >= max) continue; const k = Math.min(n, max - l, 1 + Math.floor(this.rng.next() * 5)), stam = this.burgers.nieuweStam(g.id); /* een echtpaar, vaak met een broer, knecht of grote zoon, en kleine kinderen */ for (let q = 0; q < k; q++) { const u = this.rng.next(); this.burgers.nieuw(g.id, q < 2 ? 18 + u * 22 : q < 4 && u < .5 ? 14 + u * 24 : u * 14, stam); } s.nieuw += k; n -= k; } }
    // Bouwen op bestemde kavels.
    const bouwend = this.lijst.reduce((n, g) => n + (g.staat === 'bouw' && g.kavel ? 1 : 0), 0), maxB = 3 + Math.floor(this.haarden / 220 + this.bouwtempo * 2); if (bouwend < maxB) { const vrij: Kavel[] = [], K = [...this.kavels.alle.values()], n0 = Math.floor(this.rng.next() * K.length); for (let i = 0; i < K.length && vrij.length < 14; i++) { const k = K[(n0 + i * 7) % K.length]; if (!k.gebouw && k.zone !== 'vrij' && this.kaart.binnen(k.x, k.z)) vrij.push(k); } vrij.sort((a, b) => b.waarde - a.waarde); for (const k of vrij.slice(0, 1 + (s.vraagWonen > .7 ? 1 : 0))) { if (k.zone === 'wonen' && vrijW < 10 * DICHT + s.bewoners * .06 && s.vraagWonen > .2) this.bouwOp(k, 'huis'); else if (k.zone === 'ambacht' && s.vraagAmbacht > .2) { const t = this.ambachtNodig() ?? AMBACHTEN[Math.floor(this.rng.next() * AMBACHTEN.length)]; this.bouwOp(k, t); } } }
    // Opwaarderen en verval.
    for (let p = 0; p < 3 + this.lijst.length / 120; p++) { const g = this.lijst[Math.floor(this.rng.next() * this.lijst.length)]; if (!g || g.type !== 'huis' || g.staat !== 'klaar') continue; if (g.stand < 3 && !this.heftOp(g) && bouwend < maxB + 4) { this.verhoog(g); break; } if (g.leegMnd > 7 && g.kavel) { this.sloop(g.id, false); break; } }
  }
  /** Reden waarom een huis (nog) niet doorgroeit; null = kan nu. */
  heftOp(g: Gebouw): string | null { const n = g.stand + 1, S = STANDEN[n]; if (!S) return 'Hoogste stand bereikt'; for (const d of S.eist) if (!heeftDek(g, d)) return DEKKINGEN[d].mist; if (g.waarde < DREMPEL[n]) return `grondwaarde ${Math.round(g.waarde * 100)} van ${Math.round(DREMPEL[n] * 100)}`; if (g.tevreden < .5 + n * .04) return 'bewoners zijn niet tevreden genoeg'; if (g.bewoners < STANDEN[g.stand].bewoners * .7) return 'nog niet vol bewoond'; if (g.beurs && (g.beurs.achter > 0 || g.beurs.buffer < 1)) return 'het gezin kan een duurder huis nog niet betalen'; if (n === 3 && (this.kavels.alle.get(g.kavel)?.b ?? 0) < 6.4) return 'kavel te smal'; const m = OPHOUT[n]; if (this.voorraad.hout < m.hout + 20) return 'te weinig hout'; if (this.voorraad.steen < m.steen) return 'te weinig steen'; return null; }
  verhoog(g: Gebouw) { const m = OPHOUT[g.stand + 1]; this.stop('hout', -m.hout); this.stop('steen', -m.steen); g.stand++; g.model = this.kiesModel(g.stand, g.id, g.kavel); this.eg.bouwt(g); g.staat = 'bouw'; g.voortgang = .15; if (g.stand > 0 && hash01(g.id, 7) < .7) g.schuur = 'schuur' + (1 + hash32(g.id, 8, g.stand) % 3); this.versie++; this.gebeurtenissen.push({ soort: 'gebouw~', id: g.id }); }
  private ambachtNodig(): GebouwType | null { const tel = (t: GebouwType) => this.lijst.filter(g => g.type === t).length, V = this.voorraad, bew = this.haarden; if (V.meel > 60 && tel('bakkerij') < 1 + bew / 1200) return 'bakkerij'; if (tel('timmerwerf') < 1 + bew / 2400) return 'timmerwerf'; if (V.ijzer > 15 && tel('smidse') < 1 + bew / 1700) return 'smidse'; if (V.wol > 25 && tel('weverij') < 1 + bew / 1500) return 'weverij'; if (V.graan > 200 && tel('brouwerij') < 1 + bew / 1800) return 'brouwerij'; return null; }
  bouwOp(k: Kavel, t: GebouwType, voortgang = 0, stand = 0): Gebouw | null {
    const T = info(t); let x = k.x, z = k.z, b2: Kavel | null = null; if (T.b > k.b + 1.6) { b2 = this.kavels.buur(k); if (!b2) return null; x = (k.x + b2.x) / 2; z = (k.z + b2.z) / 2; } if (!voortgang && this.voorraad.hout < (T.mat?.hout ?? 0)) return null; const kav = { x, z, rot: k.rot }, p = naarWereld(kav, 0, DIEP / 2 - T.d / 2 - .4), q: Blok = { ...p, rot: k.rot, b: t === 'huis' ? Math.min(T.b, k.b) - .6 : T.b - .4, d: T.d - .4 }; if (this.botst(q, 0, .9) || !this.kavels.wegVrij(q, k.weg) || this.muurRaakt(q, 2)) return null; if (!k.weg && this.buurland?.raakt(q)) { /* de stad heeft hier inmiddels zelf gebouwd */ this.kavels.weg(k.id); return null; } if (!voortgang) this.betaal('', 0, T.mat); const g = this.zet(t, p.x, p.z, k.rot, k.id, voortgang, stand); k.gebouw = g.id; if (b2) b2.gebouw = g.id; return g;
  }

  // ─── Brand ───
  private vuurRonde() {
    const L = this.lijst; if (!L.length) return; const g0 = L[Math.floor(this.rng.next() * L.length)]; if (g0.staat === 'klaar' && this.haarden > 50 && g0.stand < 3 && !VUURVAST.has(g0.type) && this.rng.next() < .00012 * Math.min(420, L.length) * (g0.type === 'smidse' || g0.type === 'bakkerij' ? 3 : 1) * (heeftDek(g0, 'veiligheid') ? .4 : 1) * brandbaar(stijlVan(g0, this.stijl)) * (this.seizoen === 2 ? 1.6 : 1)) { g0.vuur = .2; g0.staat = 'brand'; this.versie++; this.gebeurtenissen.push({ soort: 'brand', id: g0.id }); this.meld('gevaar', 'vuur', 'Brand!', `${info(g0.type).naam} staat in brand. Putten en wachttorens helpen bij het blussen.`, g0); }
    for (const g of L) { if (g.staat !== 'brand') continue; const blus = (heeftDek(g, 'water') ? .16 : .03) + (heeftDek(g, 'veiligheid') ? .1 : 0) + (this.seizoen === 0 ? .05 : 0); g.vuur = clamp(g.vuur + .13 - blus * (.6 + this.rng.next()), 0, 1); g.conditie -= g.vuur * .09; if (g.vuur > .55 && this.rng.next() < .16) { const o = this.gebouwenBij(g.x, g.z, 14).find(b => b.staat === 'klaar' && b.stand < 3 && !VUURVAST.has(b.type) && hash01(b.id, this.tel) < brandbaar(stijlVan(b, this.stijl))); if (o) { o.vuur = .2; o.staat = 'brand'; this.versie++; this.gebeurtenissen.push({ soort: 'brand', id: o.id }); } } if (g.conditie <= 0 && !g.kavel) { g.conditie = .2; g.vuur = 0; g.staat = 'klaar'; this.versie++; continue; } if (g.conditie <= 0) { this.meld('let', 'vuur', 'Afgebrand', `${info(g.type).naam} is verloren gegaan.`, g); this.sloop(g.id, false); } else if (g.vuur <= 0) { g.staat = 'klaar'; g.conditie = Math.min(1, g.conditie + .2); this.versie++; } } for (let q = 0; q < 4; q++) { const g = L[Math.floor(this.rng.next() * L.length)]; if (g.staat === 'klaar' && g.conditie < 1) g.conditie = Math.min(1, g.conditie + .1); }
  }

  // ─── Cijfers en maandwissel ───
  cijfers() {
    const s = this.stat, B = this.burgers; let h = 0, gz = 0, w = 0, kan = 0, le = 0, zk = 0, vz = 0, ls = 0; for (let i = 1; i <= B.top; i++) if (B.huis[i]) { h += B.humeur[i]; gz += B.gezond[i]; le += B.geleerd[i]; if (B.werk[i]) w++; if (B.ziek[i]) { zk++; if (B.werk[i]) vz++; } if (B.les[i]) ls++; else if (B.kanWerken(i)) kan++; } s.leert = ls; s.ziek = zk; s.verzuim = vz; s.bewoners = B.n; s.werkenden = w; s.werklozen = Math.max(0, kan - w); s.tevreden = B.n ? h / B.n / 100 : .6; s.gezond = B.n ? gz / B.n / 100 : .8; s.geleerd = B.n ? le / B.n / 100 : 0; s.veilig = clamp((s.dekking.veiligheid ?? 0) * .8 + Math.min(.2, this.soldaten / Math.max(1, B.n) * 4 * DICHT), 0, 1);
    s.voedselMnd = s.bewoners ? this.voedsel / (this.haarden * .1 * this.beleid.rantsoen) : 12; s.plaatsen = 0; s.opslag = 700; s.soldatenCap = 0; s.huizen = [0, 0, 0, 0]; for (const g of this.gebouwen.values()) { if (g.type === 'huis') { if (g.staat === 'klaar') s.plaatsen += STANDEN[g.stand].bewoners; s.huizen[g.stand]++; } if (g.staat !== 'klaar') continue; const T = info(g.type); s.opslag += (T.pakhuis ?? 0) + (g.type === 'boerderij' || g.type === 'molen' ? 120 : 0); s.soldatenCap += g.type === 'kasteel' ? 80 + g.stand * 160 : T.soldaten ?? 0; }
  }
  private maandWissel() {
    this.cijfers(); const s = this.stat; this.saldo = Object.values(this.boek.in).reduce((a, b) => a + b, 0) - Object.values(this.boek.uit).reduce((a, b) => a + b, 0); this.vorigeMaand = this.boek; this.boek = { in: {}, uit: {} }; this.hh.wissel(); this.mk.maand(); this.eg.maand(); const C = this.hh.vorig, vast = VAST.reduce((n, p) => n + (this.vorigeMaand.in[p] ?? 0), 0); this.inkomen = this.inkomen ? lerp(this.inkomen, vast, .25) : vast; for (const g of GOED_LIJST) { this.trend[g] = lerp(this.trend[g], this.maandDelta[g], .6); this.maandDelta[g] = 0; }
    this.historie.push({ m: this.maandNr, bew: s.bewoners, goud: Math.round(this.goud), tev: Math.round(s.tevreden * 100), voedsel: Math.round(this.voedsel), ziek: +(s.ziek / Math.max(1, s.bewoners) * 100).toFixed(1), nood: +(C.klas[0] / Math.max(1, C.gezinnen) * 100).toFixed(1), loon: Math.round(C.loon / Math.max(1, C.lonen)) }); if (this.historie.length > 600) this.historie.shift(); const vorig = this.historie[this.historie.length - 2]; s.groei = vorig ? s.bewoners - vorig.bew : 0; s.geborenen = s.gestorven = s.nieuw = s.vertrokken = 0;
    this.aanzien += HOFSTIJL[this.beleid.hof].aanzien; if (this.goud < -150) this.meld('gevaar', 'goud', 'De schatkist is leeg', 'Verhoog de belasting of schrap kosten.'); if (this.maand === 6) { this.oogstJaar = clamp(.78 + this.rng.next() * .46, .7, 1.2); if (this.oogstJaar < .88) this.meld('let', 'graan', 'Schrale oogst', 'Een nat voorjaar: dit jaar minder graan.'); else if (this.oogstJaar > 1.12) this.meld('goed', 'graan', 'Rijke oogst', 'De schuren puilen uit dit jaar.'); }
    if (s.voedselMnd < 1.2 && s.bewoners > 60) this.meld('let', 'voedsel', 'Voedsel raakt op', 'Nog voor ongeveer een maand eten in de schuren.'); this.gebeurtenissen.push({ soort: 'maand' });
    // Bos groeit langzaam terug.
    for (let q = 0; q < 300; q++) { const x = (this.rng.next() - .5) * 2900, z = (this.rng.next() - .5) * 2900, k = this.kaart.vakBij(x, z), v = this.kaart.bos[k]; if (v > 18 && v < 235) this.kaart.zetBos(x, z, 4, o => o + 22); }
  }

  // ─── Bewaren ───
  naarJson() {
    const k = this.kaart, idx: number[] = [], val: number[] = []; for (let i = 0; i < k.h.length; i++) if (Math.abs(k.h[i] - k.begin[i]) > .004) { idx.push(i); val.push(k.h[i]); }
    return { versie: 2, begin: this.begin, stijl: +this.stijl.toFixed(3), eg: this.eg.naarJson(), land: this.kaart.land, seed: this.seed, tel: this.tel, uur: this.uur, dag: this.dag, volg: this.volg, naam: this.naam, vorst: this.vorst, goud: this.goud, aanzien: this.aanzien, kennis: this.kennis, voorraad: { ...this.voorraad }, trend: { ...this.trend }, boek: this.boek, vorigeMaand: this.vorigeMaand, saldo: this.saldo, beleid: { ...this.beleid }, hh: this.hh.naarJson(), markt: this.mk.naarJson(), grond: this.gr.naarJson(), handel: this.handel, technieken: [...this.technieken], meldingen: this.meldingen.slice(-30), historie: this.historie, oogstJaar: this.oogstJaar, pest: this.pest, soldaten: this.soldaten, oudWonder: this.oudWonder, inkomen: this.inkomen, uitwegen: this.uitwegen, toeloop: this.toeloop, straatN: this.straatN, stat: this.stat, idx: new Uint32Array(idx), val: new Float32Array(val), bos: k.bos.slice(), net: this.net.naarJson(), kavels: this.kavels.naarJson(), burgers: this.burgers.naarJson(), gebouwen: [...this.gebouwen.values()].map(g => ({ ...g })), muren: this.muren };
  }
  static vanJson(j: ReturnType<Wereld['naarJson']>): Wereld {
    const w = new Wereld(j.seed, null, j.land ?? 1), k = w.kaart; for (let i = 0; i < j.idx.length; i++) k.h[j.idx[i]] = j.val[i]; k.bos.set(j.bos); for (const n of ['tel', 'uur', 'dag', 'volg', 'naam', 'vorst', 'goud', 'aanzien', 'kennis', 'boek', 'vorigeMaand', 'saldo', 'beleid', 'handel', 'meldingen', 'historie', 'oogstJaar', 'pest', 'soldaten', 'toeloop', 'straatN', 'stat', 'muren'] as const) (w as unknown as Record<string, unknown>)[n] = j[n]; Object.assign(w.voorraad, j.voorraad); Object.assign(w.trend, j.trend); w.begin = j.begin ?? BEGINJAAR; w.stijl = j.stijl ?? 0; w.eg.vanJson(j.eg); w.oudWonder = j.oudWonder ?? 0; w.inkomen = j.inkomen ?? 0; w.uitwegen = j.uitwegen ?? null; w.beleid = { ...BELEID, ...j.beleid }; for (const g of GOED_LIJST) w.handel[g] ??= { min: 0, max: isVerre(g) ? 120 : 400, aan: true }; w.hh.vanJson(j.hh); w.mk.vanJson(j.markt); w.gr.vanJson(j.grond); w.stat.ziek ??= 0; w.stat.vol ??= {} as Record<Dekking, number>; w.stat.verzuim ??= 0; w.stat.weelde ??= 0; w.technieken = new Set(j.technieken); w.net.vanJson(j.net); w.kavels.vanJson(j.kavels); w.burgers.vanJson(j.burgers); if ((j.versie as number) < 2) dichter(w, j.gebouwen);
    for (const g of j.gebouwen) { w.gebouwen.set(g.id, g); const c = w.cel(g.x, g.z); let s = w.bCel.get(c); if (!s) w.bCel.set(c, s = new Set()); s.add(g.id); } w.rng = new Rng(j.seed ^ j.tel); w.versie++; w.lijst = [...w.gebouwen.values()]; w.lijstV = w.versie; w.muurVersie++; k.haalVuil(); k.bosVuil.length = 0; w.cijfers(); return w;
  }

  /** Burcht uitbreiden. De naam past bij hoe zij eruitziet, of eruit komt te zien. */
  burchtKosten(stand: number) { const g = this.lijst.find(q => q.type === 'kasteel'), naam = BURCHT[g && g.stand === stand && g.staat !== 'bouw' ? stijlVan(g, this.stijl) : this.eg.bouwStijl(g)][stand]; return [{ goud: 0, mat: {} as Bundel, naam, tijd: 60 }, { goud: 1500, mat: { steen: 420, hout: 180, ijzer: 40 } as Bundel, naam, tijd: 110 }, { goud: 5200, mat: { steen: 1300, hout: 420, ijzer: 160 } as Bundel, naam, tijd: 200 }][stand]; }
  breidBurchtUit(): Uitslag {
    const g = [...this.gebouwen.values()].find(q => q.type === 'kasteel'); if (!g) return { ok: false, reden: 'Je hebt nog geen burcht' }; if (g.stand >= 2) return { ok: false, reden: 'De burcht is voltooid' }; if (g.staat !== 'klaar') return { ok: false, reden: 'Er wordt al gebouwd' }; const k = this.burchtKosten(g.stand + 1), f = this.heeft(k.goud, k.mat); if (f) return { ok: false, reden: f }; const m = this.maten('kasteel', info('kasteel').modellen[g.stand + 1]), q: Blok = { x: g.x, z: g.z, rot: g.rot, ...m }; const b = this.botst(q, g.id); if (b) return { ok: false, reden: `${info(b.type).naam} staat in de weg` }; if (!this.kavels.wegVrij(q)) return { ok: false, reden: 'Een weg ligt in de weg' };
    this.betaal('Bouw', k.goud, k.mat); g.stand++; g.model = info('kasteel').modellen[g.stand]; this.eg.bouwt(g); g.staat = 'bouw'; g.voortgang = .05; this.kaart.egaliseer(g.x, g.z, g.rot, m.b / 2, m.d / 2, g.y, 14); this.kaart.zetBos(g.x, g.z, m.b * .8, () => 0); this.kavels.ruim(q); this.versie++; this.aanzien += 10 * g.stand; this.gebeurtenissen.push({ soort: 'gebouw~', id: g.id }); return { ok: true };
  }
  bouwtijdOver(g: Gebouw) { return (1 - g.voortgang) * info(g.type).bouwtijd * (g.type === 'huis' ? 1 + g.stand * .4 : 1) / (this.bouwtempo * this.mult.bouw); }
}
const VUURVAST = new Set<GebouwType>(['put', 'fontein', 'plantsoen', 'wegkruis', 'wachttoren', 'fort', 'kasteel', 'kerk', 'kathedraal', 'kapel', 'steengroeve', 'ijzermijn', 'zilvermijn', 'markt', 'raadhuis', 'universiteit', 'hospitaal', 'kazerne', 'schietbaan', 'sterrenwacht', 'hoogoven', 'compagnie', 'munthuis', 'ordehuis', 'toernooiveld']);
export const DREMPEL = [0, .3, .5, .72];
export const OPHOUT = [{ hout: 6, steen: 0 }, { hout: 14, steen: 6 }, { hout: 26, steen: 22 }, { hout: 24, steen: 60 }];
/** Spellen van voor de volle huizen: bij elk gezin trekken er nog twee in, met hetzelfde werk en een eigen naam. */
function dichter(w: Wereld, G: Gebouw[]) {
  const B = w.burgers; for (const g of G) { if (g.beurs) { g.beurs.kas *= DICHT; g.beurs.achter *= DICHT; } const L = [...(B.leden.get(g.id) ?? [])]; for (let k = 1; k < DICHT; k++) { const stam = B.nieuweStam(g.id); for (const i of L) { const n = B.nieuw(g.id, 0, stam); if (!n) return; B.maand[n] = clamp(B.maand[i] + Math.round((hash01(i, k, 7) - .5) * 40), 0, 1100); B.humeur[n] = B.humeur[i]; B.gezond[n] = B.gezond[i]; B.geleerd[n] = B.geleerd[i]; if (B.werk[i]) B.neemAan(n, B.werk[i]); } } }
  for (const h of w.historie) h.bew *= DICHT;
}
/** Thuiswerkers per stand: ambacht aan huis, bedienden. */
const HUISWERK = [1, 4, 6, 6];
/** Hofhouding per maand, naar grootte van de burcht. */
/** Wat een gezin krijgt als het moet wijken: hut, ambachtshuis, burgerhuis, patriciërshuis. */
const UITKOOP = [25, 60, 130, 320];
const HOF = [8, 130, 460];
/** Vaste inkomsten waar het hof naar leeft; losse meevallers tellen niet. */
const VAST = ['Belasting', 'Huur', 'Kroondomein', 'Markt', 'Handel', 'Herbergen', 'Export', 'Handelsreizen', 'Provincies', 'Relikwieën', 'Reizigers', 'Verre waren', 'Posten overzee'];
/** Hoe het hof leeft: het deel van de ruimte dat het opmaakt, en wat het aan aanzien brengt per maand. */
export const HOFSTIJL = [{ naam: 'Sober', deel: -.2, aanzien: 0, tekst: 'Dunne soep en weinig gasten. De schatkist groeit, de adel moppert.' }, { naam: 'Gewoon', deel: 0, aanzien: .1, tekst: 'Zoals het hoort: genoeg kaarsen, en niet te veel ooms.' }, { naam: 'Groots', deel: .2, aanzien: .35, tekst: 'Muziek, jachtfeesten en pasteien. Kost goud, geeft elke maand aanzien.' }] as const;
const INVLOED: Partial<Record<GebouwType, [number, number]>> = { kerk: [.12, 110], kathedraal: [.24, 130], kapel: [.07, 70], markt: [.12, 90], fontein: [.14, 70], plantsoen: [.12, 70], universiteit: [.16, 120], raadhuis: [.16, 110], school: [.05, 60], herberg: [.05, 50], kasteel: [.16, 130], smidse: [-.1, 46], brouwerij: [-.05, 40], ijzermijn: [-.22, 120], zilvermijn: [-.18, 110], steengroeve: [-.18, 110], schaapskooi: [-.05, 50], put: [.02, 40], wachttoren: [.03, 60], kazerne: [-.05, 60], schietbaan: [-.03, 50], stal: [-.05, 60], werkplaats: [-.1, 60], scheepswerf: [-.08, 80], drukkerij: [.05, 60], sterrenwacht: [.16, 110], compagnie: [.17, 110], spinnerij: [-.2, 130], hoogoven: [-.3, 170], wegkruis: [.03, 40], munthuis: [.14, 90], toernooiveld: [.08, 110], koopmanshof: [.12, 90], jachtslot: [.06, 80], ordehuis: [.13, 110], bergsmederij: [-.11, 70] };
export { puntTotLijnstuk };
export const TYPES = TYPEN;

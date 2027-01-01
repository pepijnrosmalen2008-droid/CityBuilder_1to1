import { CSTAP, Continent, Zetel } from '../core/continent';
import { Gebouw, GebouwType, STANDEN, info } from '../core/gebouwen';
import type { Goed } from '../core/goederen';
import { Kaart } from '../core/kaart';
import { Blok, Kavel, lokaal, overlap } from '../core/kavels';
import { V2, clamp, dist2, puntInPolygoon, puntTotLijnstuk } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { VOLKEN, VOLKLIJST } from '../core/volk';
import { Wegennet } from '../core/wegen';
import { zoekPlek } from './steden';
import { Stadsplan, VORMEN, Vorm, stadsplan } from './stadsvormen';
import { Muur, Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// NEDERZETTINGEN: de stadjes van de andere provincies, in hetzelfde landschap als de hoofdstad
// Elk stadje is een kleine Wereld op dezelfde Kaart. Daardoor kan er gewoon in gevochten worden
// en tekent het beeld hem met dezelfde gebouwen, muren en straten als de eigen stad.
// Een stadje groeit in stappen: huis, straat, kazerne, muur. Wie dezelfde stappen in dezelfde volgorde
// herhaalt krijgt precies hetzelfde stadje; daarom hoeft alleen het rijtje stappen bewaard te worden.
// ════════════════════════════════════════════════════════════════════════════════════

/** Het land zoals het was voor er iemand kwam. Een stadje kiest zijn plekken daarop, zodat het na het laden precies hetzelfde staat, ook als er later vlakbij een fort of een weg in de grond is gelegd. */
const OERM = 41; export type Oer = (x: number, z: number) => number | null;
export function oergrond(C: Continent, x: number, z: number): Oer { const n = OERM * 2, i0 = Math.round((x - C.x0) / CSTAP) - OERM, j0 = Math.round((z - C.z0) / CSTAP) - OERM, h = new Float32Array(n * n), x0 = C.x0 + i0 * CSTAP, z0 = C.z0 + j0 * CSTAP; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = C.hoogte(x0 + i * CSTAP, z0 + j * CSTAP); return (px, pz) => { const fx = (px - x0) / CSTAP, fz = (pz - z0) / CSTAP, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return null; const u = fx - i, v = fz - j, k = j * n + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v; }; }
/** De grote kaart, gezien vanuit een stadje: andere burchtheuvel, eigen grenzen. De grond en het bos blijven zoals ze zijn. */
function plaatselijk(K: Kaart, x: number, z: number, r: number): Kaart { return Object.create(K, { burcht: { value: { x, z } }, buiten: { value: (px: number, pz: number, m = 0) => Math.hypot(px - x, pz - z) < r - m ? null : 'Buiten de stad' }, bewerk: { value: () => {} }, vormers: { get: () => null, set: () => {} }, zetBos: { value: (px: number, pz: number, s: number, f: (oud: number) => number) => { if (f(255) <= 0) K.wijd?.neemErf({ x: px, z: pz, b: s * 2, d: s * 2 }, 100, 0); return 0; } }, vuil: { value: null, writable: true }, bosVuil: { value: [], writable: true } }) as Kaart; }
/** Kale wereld zonder gebouwen: open zee, of een veld ver van alles. */
export const leegLand = (K: Kaart, x: number, z: number, r = 900) => new Wereld(K.seed, null, K.land, plaatselijk(K, x, z, r));

/** Aan welke kant van de weg de boerderijen liggen; aan de andere kant is plaats voor een legerkamp. */
export const boerenkant = (seed: number, prov: number) => new Rng((prov + seed) * 77).kans(.5) ? 1 : -1;
/** Gebouwen met een eigen letter die overal hetzelfde zijn. */
export const STAPGEBOUW: Record<string, GebouwType> = { h: 'huis', b: 'boerderij', M: 'markt', k: 'kerk', p: 'put', t: 'wachttoren', z: 'kazerne', y: 'schietbaan', r: 'stal', w: 'werkplaats', G: 'graanschuur', O: 'molen', H: 'hospitaal', S: 'school', I: 'herberg', P: 'pakhuis', K: 'kapel', R: 'raadhuis', U: 'universiteit', D: 'drukkerij', C: 'spinnerij', V: 'hoogoven' };
for (const v of VOLKLIJST) STAPGEBOUW[VOLKEN[v].stap] = VOLKEN[v].gebouw;
/** Zo heet een stap in gewone woorden. */
const STAPNAAM: Record<string, string> = { h: 'een woonhuis', u: 'een groter huis', s: 'een nieuwe straat', b: 'een boerderij', M: 'een marktplein', k: 'een kerk', a: 'een werkplaats voor ambachten', d: 'een bedrijf voor grondstoffen', p: 'een waterput', t: 'een wachttoren', z: 'een kazerne', y: 'een schietbaan', r: 'een stoeterij', w: 'een belegeringswerkplaats' };
export const stapNaam = (s: string, rij: string) => { if (s !== 'f') return STAPNAAM[s] ?? `een ${info(STAPGEBOUW[s] ?? 'put').naam.toLowerCase()}`; let n = 0; for (const c of rij) if (c === 'f') n++; return ['wachttorens bij de poort', 'een stadsmuur', 'een burcht'][Math.min(2, n)]; };
/** Huizen per stand, afgelezen uit het rijtje stappen: voor de markt er is bouwt men hutten, daarna ambachtshuizen. */
export function huizenIn(rij: string, groot: boolean): number[] { const n = [0, 0, 0, 0], top = groot ? 3 : 2; let markt = 0; for (const c of rij) if (c === 'h') n[markt]++; else if (c === 'M') markt = 1; else if (c === 'u') { const s = n.findIndex((k, i) => k > 0 && i < top); if (s >= 0) { n[s]--; n[s + 1]++; } } return n; }
/** Zoveel mensen kunnen er wonen: dezelfde maat per huis als in de eigen stad. */
export const plaatsIn = (rij: string, groot: boolean) => huizenIn(rij, groot).reduce((s, k, i) => s + k * STANDEN[i].bewoners, 0);
/** Meer woonhuizen passen er niet in een stadje. */
export const MAXHUIZEN = { klein: 58, groot: 84 };
/** Hoeveel huizen er binnen en vlak buiten de muur passen, per plattegrond: op een heuvel minder dan op vlakke grond. Meer kavels zijn er niet, dus daarna groeit een stad alleen nog omhoog. */
const RUIMTE: Record<Vorm, number> = { heuvel: 64, zij: 68, ring: 68, ster: 82, dwars: 98, plein: 122, dambord: 130 };
export const huizenMax = (vorm: string | undefined, groot: boolean) => { const n = RUIMTE[vorm as Vorm]; return n ? Math.round(n * (groot ? 1.2 : 1)) : MAXHUIZEN[groot ? 'groot' : 'klein']; };
const AMBACHT: GebouwType[] = ['smidse', 'bakkerij', 'weverij', 'brouwerij', 'timmerwerf']; export const GOED: Partial<Record<Goed, GebouwType>> = { hout: 'houthakker', steen: 'steengroeve', ijzer: 'ijzermijn', graan: 'graanschuur', wol: 'schaapskooi', vis: 'pakhuis' };
/** Grote gebouwen met een vaste, vrijgehouden plek. */
const VAST: [string, GebouwType, number, number, number, boolean][] = [['k', 'kerk', -60, 62, 130, true], ['M', 'markt', 30, 90, 120, true], ['z', 'kazerne', -70, 20, 130, true], ['y', 'schietbaan', 150, 178, 170, false], ['r', 'stal', 70, 30, 130, true], ['w', 'werkplaats', 110, 178, 190, false]];
const strook = (a: V2, b: V2, d: number): Blok => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: dist2(a, b), d }), stroken = (l: V2[]) => l.slice(1).map((b, i) => strook(l[i], b, 6.5));
/** Zo staat een akker in het grote land, per gewas: graan, groenten, braak, gerst. Alles boven 200 is akker. */ const VELD = [255, 228, 210, 246];
/** Waar de boerderijen komen: opzij en voor de poort uit, verspreid over de velden. */ const HOEVEN: [number, number][] = [[130, 30], [250, 30], [190, 130], [290, 190], [110, 110], [380, -60], [470, -40], [330, 90]];
/** Deze horen op het land, buiten de muur. */ const LANDELIJK: GebouwType[] = ['molen', 'graanschuur', 'spinnerij', 'hoogoven'];
/** Een huis dat pas is neergezet of opgehoogd blijft zoveel huisstappen met rust. Zo kiest een stadje na het laden precies dezelfde huizen. */ export const UTREIN = 6;
export class Stadje {
  readonly w: Wereld; /** De stappen die al gezet zijn. */ gedaan = ''; private binnen: V2[] = []; private muur: Muur | null = null; private dicht: Blok[] = []; private plek = new Map<string, { t: GebouwType; x: number; z: number; rot: number }>(); straten: V2[][] = []; /** Straten die nog komen: die grond blijft vrij. */ private komt: Blok[][] = []; /** Wat er in aanbouw is, op plaats in het rijtje stappen. */ private bezig = new Map<number, { G: Gebouw[]; van: number; muur: boolean }>(); /** Bij welke huisstap dit huis het laatst aan de beurt was. */ private beurt = new Map<number, number>(); private huisstap = 0; private rx: number; private mid: V2; private zij: 1 | -1; private rij: { v: string; l: Kavel[] } = { v: '', l: [] }; private brand_: { g: Gebouw; t: number }[] = []; /** Het plan van de stad; stadjes uit oude spellen hebben er geen en houden hun oude straten. */ readonly plan: Stadsplan | null = null; /** Midden van de bebouwing, waar de put en de kapel staan. */ private hart = { x: 34, z: 66 };
  constructor(private C: Continent, private q: Zetel, readonly groot: boolean, private goed: Goed, /** Staat daar iets van de speler? */ vreemd: (b: Blok, straat?: boolean) => string | null, readonly vorm?: Vorm, private oer?: Oer) {
    const s = q.prov + C.kaart.seed, w = this.w = new Wereld((C.kaart.seed * 131 + q.prov * 17) >>> 0, null, C.kaart.land, plaatselijk(C.kaart, q.x, q.z, 760)), P = (x: number, z: number) => C.bij(q, x, z), mz = 22, r = new Rng(s * 77); w.vrijOntgrendeld = true; w.ruig = !!vorm; this.zij = r.kans(.5) ? 1 : -1; C.leegErf(q.x, q.z, 700); w.zet('kasteel', q.x, q.z, q.rot, 0, 1, 0); const plan = this.plan = vorm ? stadsplan(vorm, s * 131 + VORMEN.indexOf(vorm), groot, this.zij, q.r + 64) : null; if (oer) this.opOer(true); this.mid = plan ? P(plan.mid.x, plan.mid.z) : P(0, mz);
    let rx = this.rx = plan ? plan.rx : groot ? 136 : 124; const rz = groot ? 118 : 108, ring = (f: number, a: number) => P(Math.sin(a) * rx * f, mz + Math.cos(a) * rz * f), boog = (f: number, van: number, tot: number, n: number) => { const p: V2[] = []; for (let i = 0; i <= n; i++) p.push(ring(f, van + (tot - van) * i / n)); return p; }, leg = (p: V2[], t: 'weg' | 'pad') => w.legWeg(p, t, true);
    if (plan) { for (const l of plan.start) leg(l.p.map(o => P(o.x, o.z)), l.t); this.straten = plan.straten.map(l => l.map(o => P(o.x, o.z))); } else { leg(Wegennet.lijn(P(0, 34), P((hash01(s, 1) - .5) * 26, 90), P(0, q.r + 64)), 'weg'); const b1 = boog(.64, -1.75, 1.75, 22); leg(b1, 'weg'); this.straten = [boog(.86, -1 - hash01(s, 2) * .4, 1 + hash01(s, 3) * .4, 14), [b1[4], ring(.84, -1.3)], [b1[18], ring(.84, 1.3)], [b1[22], ...boog(.64, 2.0, 4.28, 15), b1[0]]]; }
    // De muur wordt nu al uitgezet, zodat er later niemand in de weg staat. Hij komt pas in beeld als hij gebouwd wordt.
    for (const f of [1, .97, 1.03, .94]) { rx = this.rx * f; const m: V2[] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + .2; m.push(ring(1 + .05 * Math.sin(a * 3 + s), a)); } if (plan) m.splice(0, 16, ...plan.muur(f).map(o => P(o.x, o.z))); this.binnen = m; if (w.legMuur(m, true, true).ok) break; } this.muur = w.muren.pop() ?? null; 
    this.binnen.forEach((a, i) => this.dicht.push(strook(a, this.binnen[(i + 1) % this.binnen.length], 7))); if (this.muur) for (const g of w.muurDelen(this.muur).poorten) this.dicht.push({ x: g.x, z: g.z, rot: g.rot, b: 19, d: 38 }); this.dicht.push({ x: q.x, z: q.z, rot: q.rot, b: 69, d: 61 }); /* de burcht wordt nog groter */ w.muurVersie++;
    // Buiten de poort: een veldweg met boerderijen en een molen; aan de andere kant is plaats voor een legerkamp.
    const dw = q.r + 40, zij = this.zij; leg(this.landweg = Wegennet.lijn(P(0, dw), P(zij * 120, dw + 6 - 30 * r.next()), P(zij * 270, dw - 40 - 80 * r.next())), 'pad'); w.buurland = { raakt: (b, straat = true) => vreemd(b, straat) ?? (straat && this.vrij(b) ? 'Vrijgehouden' : null), weg: () => null, vrij: b => this.vrij(b) };
    this.komt = this.straten.map(stroken); for (const t of [false, true]) this.dicht.push(...stroken(this.veldweg(t))); /* de veldwegen die er nog komen */ if (plan) { this.hart = plan.hart; this.bewaarPlek(); } const h = this.hart; this.zet('put', plan ? h.x : 20, plan ? h.z - 8 : 72, 90, true); this.zet('kapel', plan ? h.x * .5 : 34, plan ? h.z - 16 : 60, 110, true); if (!this.zet('herberg', plan ? h.x + 26 : 44, h.z, 120, true) && plan) this.zet('herberg', zij * 60, dw, 160, false); this.hoeve(1, 1); this.zet('molen', zij * 250, dw, 160, false);
    if (!plan) this.bewaarPlek(); else if (plan.open) { const o = plan.open, b: Blok = { ...P(o.x, o.z), rot: q.rot, b: o.b, d: o.d }; this.dicht.push(b); w.kavels.ruim(b); } if (oer) { this.opOer(false); for (const k of w.net.knopen.values()) k.y = w.net.dekHoogte(k); } this.rust(); this.land();
  }
  /** De akkers zoals ze nu in het land staan. */ private velden = new Set<string>();
  /** Op een akker groeit geen gras en staat geen boom. Zo'n veld hoort altijd bij een boerderij of schaapskooi die hier staat. */ private land() { const nu = new Set<string>(); for (const g of this.w.gebouwen.values()) for (const a of g.akkers ?? []) nu.add(`${a.x.toFixed(1)} ${a.z.toFixed(1)} ${a.b.toFixed(1)} ${a.d.toFixed(1)}`); if (nu.size === this.velden.size && [...nu].every(k => this.velden.has(k))) return; if ([...this.velden].some(k => !nu.has(k))) this.C.braakErf(this.q.x, this.q.z, 700); this.velden = nu; for (const g of this.w.gebouwen.values()) if (g.akkers) for (const a of g.akkers) this.C.neemErf(a, a.gewas > 3 ? 100 : VELD[a.gewas], a.gewas > 3 ? 3 : 0); }
  /** Past een groot gebouw nergens binnen de muur, dan komt er een steeg minder. */
  private maakPlaats(t: GebouwType, x: number, z: number, R: number) { for (let i = this.komt.length - 1; i > 1; i--) { const l = this.komt[i]; this.komt[i] = []; const p = this.zoek(t, x, z, R, true); if (p) { this.straten.splice(i, 1); this.aanEen(); return p; } this.komt[i] = l; } return null; }
  /** Een straat die nergens meer op uitkomt vervalt ook. */
  private aanEen() { const er: V2[][] = this.plan!.start.map(l => l.p.map(o => this.P(o.x, o.z))), raakt = (q: V2) => er.some(l => l.some((a, i) => i + 1 < l.length && puntTotLijnstuk(q, a, l[i + 1]).d < 8)); let over = this.straten, n = 0; const mag = new Set<V2[]>(); while (n !== over.length) { n = over.length; over = over.filter(l => { const k = l.some(raakt); if (k) { er.push(l); mag.add(l); } return !k; }); } this.straten = this.straten.filter(l => mag.has(l)); this.komt = this.straten.map(stroken); }
  /** Houdt de plek van de grote gebouwen vrij, lang voor ze er komen. */
  /** Kijk even naar het oude land in plaats van naar hoe het er nu bij ligt. */
  private opOer(aan: boolean) { const K = this.w.kaart, o = this.oer; if (!o) return; if (aan) K.hoogte = (x, z) => o(x, z) ?? Kaart.prototype.hoogte.call(K, x, z); else delete (K as Partial<Kaart>).hoogte; }
  private bewaarPlek() {
    const { plan, zij, w } = this, dw = this.q.r + 40; for (const [k, t, x0, z0, R, in_] of VAST) { const [x, z] = plan?.plek[k] ?? [in_ ? x0 : x0 * zij, z0], p = this.zoek(t, x, z, R, in_) ?? (plan && in_ ? this.maakPlaats(t, x, z, R) : null) ?? (in_ ? this.zoek(t, zij * 120, dw, 190, false) : null); if (!p) continue; this.plek.set(k, { t, ...p }); const m = w.maten(t), b: Blok = { ...p, b: m.b, d: m.d }; this.dicht.push(b); w.kavels.ruim(b); }
  }
  private P(x: number, z: number): V2 { const c = Math.cos(this.q.rot), s = Math.sin(this.q.rot); return { x: this.q.x + x * c + z * s, z: this.q.z - x * s + z * c }; }
  private in(p: V2) { return puntInPolygoon(p, this.binnen); }
  /** Buiten de muur mag alleen aan de boerenkant gebouwd worden, op droge grond. */
  private uit(p: V2) { return !this.in(p) && (this.plan ? this.buiten(p, 24) : dist2(p, this.mid) > this.rx + 26) && this.w.kaart.hoogte(p.x, p.z) > 1.3 && lokaal({ ...this.q, b: 0, d: 0 }, p.x, p.z)[0] * this.zij > 18; }
  /** Minstens zoveel meter van de muur, aan welke kant ook. */ private buiten(p: V2, m: number) { return this.binnen.every((a, i) => puntTotLijnstuk(p, a, this.binnen[(i + 1) % this.binnen.length]).d > m); }
  private zoek(t: GebouwType, x: number, z: number, r: number, in_: boolean) { const al = Object.hasOwn(this.w.kaart, 'hoogte'); if (!al) this.opOer(true); const p = zoekPlek(this.w, t, this.P(x, z), r, p => in_ ? this.in(p) : this.uit(p), this.plan ? [.5, .15, .85] : undefined); if (!al) this.opOer(false); return p; }
  private zet(t: GebouwType, x: number, z: number, r: number, in_: boolean, v = 1) { const p = this.zoek(t, x, z, r, in_); return p ? this.neer(t, p, v) : null; }
  private neer(t: GebouwType, p: { x: number; z: number; rot: number }, v: number) { const g = this.w.zet(t, p.x, p.z, p.rot, 0, v); this.w.kavels.ruim(this.w.blok(g)); return g; }
  /** Vrijgehouden grond: de muur, het poortplein, de grote gebouwen en de straten die nog komen. */
  private vrij(b: Blok) { return this.dicht.some(d => overlap(b, d, .2)) || this.komt.some(l => l.some(d => overlap(b, d, .2))); }
  private rust() { this.w.gebeurtenissen.length = 0; this.w.meldingen.length = 0; }
  /** Vrije kavels, van de hoofdstraat naar buiten; langs de weg buiten de poort staat hier en daar een huis. */
  private kavels() { const w = this.w, v = `${w.kavels.versie}`; if (this.rij.v !== v) { const h = this.plan?.hart, c = h ? this.P(h.x, h.z) : this.P(0, 74), n = this.plan?.ruis ?? .6, D = (k: Kavel) => dist2(k, c) / this.rx + hash01(k.id, 5) * n + (this.in(k) ? 0 : .5); this.rij = { v, l: [...w.kavels.alle.values()].filter(k => hash01(k.id, 9) < .95 && (this.in(k) || (hash01(k.id, 8) < .34 && (this.plan ? this.buiten(k, 13) : dist2(k, this.mid) > this.rx + 12))) && !this.vrij(k)).map(k => ({ k, d: D(k) })).sort((a, b) => a.d - b.d || a.k.id - b.k.id).map(q => q.k) }; } return this.rij.l.filter(k => !k.gebouw && w.kavels.alle.has(k.id)); }
  private tel(s: string) { let n = 0; for (const c of this.gedaan) if (c === s) n++; return n; }
  /** Zet één stap; met v < 1 blijft het een bouwplaats tot `vorder` hem afmaakt. Er kunnen er meer tegelijk lopen. Lukt het niet, dan telt de stap wel, maar is er niets te zien. */
  stap(s: string, v = 1): boolean {
    const w = this.w, G: Gebouw[] = [], n = this.tel(s), nr = this.gedaan.length, v0 = Math.max(.02, v), hs = s === 'h' || s === 'u' ? ++this.huisstap : 0, voeg = (g: Gebouw | null) => { if (g) G.push(g); }; let muur = false, van = 0, anders = false;
    if (s === 'h') { for (const k of this.kavels()) { if (w.buurland?.raakt({ x: k.x, z: k.z, rot: k.rot, b: k.b, d: k.d }, false)) continue; k.zone = 'wonen'; const g = w.bouwOp(k, 'huis', v0, this.gedaan.includes('M') ? 1 : 0); if (g) { G.push(g); break; } } }
    else if (s === 'u') { const H = [...w.gebouwen.values()].filter(g => g.type === 'huis' && (this.plan ? g.staat !== 'brand' && (this.beurt.get(g.id) ?? 0) <= hs - UTREIN : g.staat === 'klaar') && g.stand < (this.groot ? 3 : 2) && (g.stand < 2 || (w.kavels.alle.get(g.kavel)?.b ?? 0) > 6.4)).map(g => ({ g, d: g.stand * 1.1 + dist2(g, this.mid) / this.rx + hash01(g.id, 31) * .5 })).sort((a, b) => a.d - b.d || a.g.id - b.g.id)[0]; if (H) { w.verhoog(H.g); van = .15; G.push(H.g); } }
    else if (s === 's') { const p = this.straten[n]; if (p) { this.komt[n] = []; anders = w.legWeg(p, 'weg', true).ok; } } else if (s === 'a') { for (const k of this.kavels()) { if (!this.in(k) || (this.plan && this.vrij({ x: k.x, z: k.z, rot: k.rot, b: 15, d: 15 }))) continue; const g = w.bouwOp(k, AMBACHT[(n + this.q.prov) % AMBACHT.length], v0); if (g) { G.push(g); break; } } }
    else if (s === 'b') { const v = (n === 1 || n === 4) && this.w.legWeg(this.veldweg(n > 1), 'pad', true).ok, g = this.hoeve(n, v0); voeg(g); anders = v; } else if (s === 'd') { const t = GOED[this.goed] ?? 'pakhuis'; voeg(this.zet(t, this.zij * 180, this.q.r + 30, 210, false, v0) ?? this.zet('pakhuis', 60, 92, 130, true, v0)); }
    else if (s === 't') voeg(this.zet('wachttoren', n % 2 ? -76 : 76, 78, 120, true, v0)); else if (s === 'p') voeg(this.zet(n % 2 ? 'put' : 'fontein', n % 2 ? -60 : 8, 70, 120, true, v0));
    else if (s === 'f') { if (n === 0) { voeg(this.zet('wachttoren', -16, this.q.r - 26, 60, true, v0)); voeg(this.zet('wachttoren', 20, this.q.r - 26, 60, true, v0)); } else if (n === 1 && this.muur) { this.muur.klaar = v0; w.muren.push(this.muur); w.muurVersie++; w.versie++; muur = true; } else if (n === 2) { const g = [...w.gebouwen.values()].find(q => q.type === 'kasteel')!; g.stand = 1; g.model = info('kasteel').modellen[1]; g.staat = 'bouw'; w.versie++; van = .04; G.push(g); } }
    else if (s >= '1' && s <= '6') { const t = VOLKEN[VOLKLIJST.find(v => VOLKEN[v].stap === s)!].gebouw; voeg(this.zet(t, 60, 60, 120, true, v0) ?? this.zet(t, this.zij * 200, this.q.r + 30, 260, false, v0)); }
    else if (this.plek.has(s)) { const p = this.plek.get(s)!; if (!n) voeg(this.neer(p.t, p, v0)); }
    else if (STAPGEBOUW[s]) { const t = STAPGEBOUW[s], h = this.hart, buiten = () => this.zet(t, this.zij * (150 + 40 * (n % 3)), this.q.r + 30, 240, false, v0); if (!LANDELIJK.includes(t)) voeg(this.zet(t, h.x + (hash01(nr, 41) - .5) * 90, h.z - 10, 130, true, v0)); if (!G.length) voeg(buiten()); }
    for (const g of G) if (hs) this.beurt.set(g.id, hs); if (G.length || anders) this.land(); this.gedaan += s; this.bezig.set(nr, { G, van, muur }); this.rust(); this.vorder(nr, v); return anders || muur || !!G.length;
  }
  /** Zet een boerderij waar ook land voor haar is: de eerste plek met ruimte voor alle akkers, anders de plek met de meeste. */
  private hoeve(n: number, v: number) { let b: { x: number; z: number; rot: number } | null = null, bo = -1; for (let i = 0; i <= HOEVEN.length && bo < 3; i++) { const [x, z] = HOEVEN[(n + i) % HOEVEN.length], p = i < HOEVEN.length ? this.zoek('boerderij', this.zij * x, this.q.r + z, 170, false) : this.zoek('boerderij', this.zij * 220, this.q.r + 60, 420, false); if (!p || (b && p.x === b.x && p.z === b.z)) continue; const k = this.w.planAkkers({ ...p, id: this.w.volg, type: 'boerderij', model: 'boerderij' }).length; if (k > bo) { bo = k; b = p; } } return b ? this.neer('boerderij', b, v) : null; }
  /** Met meer boeren komt er een veldweg bij: eerst verder het land in, later een tweede langs de andere kant van de velden. */
  private landweg: V2[] = []; private veldweg(tweede: boolean): V2[] { const z = this.zij, d = this.q.r + 40, h = hash01(this.q.prov, 71) * 40; const W = this.landweg, [a, m, b] = tweede ? [W[W.length - 1], this.P(z * 372, d - 96 - h), this.P(z * 486, d - 70 - h)] : [W[Math.round((W.length - 1) * .45)], this.P(z * 168, d + 104 + h), this.P(z * 300, d + 176 + h)]; return Wegennet.lijn(a, m, b); }
  /** Zet alle bouwplaatsen op hun stand; wat niet genoemd wordt is af. */
  werk(deel: Map<number, number>) { for (const nr of [...this.bezig.keys()]) this.vorder(nr, deel.get(nr) ?? 1); }
  /** Hoe ver een stap is, van 0 tot 1. */
  private vorder(nr: number, v: number) {
    const b = this.bezig.get(nr), w = this.w; if (!b) return; for (const g of b.G) { if (g.staat !== 'bouw' && v < 1) continue; g.voortgang = clamp(b.van + (1 - b.van) * v, .02, 1); if (v >= 1) g.staat = 'klaar'; } if (b.muur && this.muur) { const k = Math.floor((this.muur.klaar ?? 1) * 24); this.muur.klaar = v; if (Math.floor(v * 24) !== k) { w.muurVersie++; w.versie++; } if (v >= 1) { this.muur.klaar = undefined; w.muurVersie++; } } if (v >= 1) { this.bezig.delete(nr); w.versie++; }
  }
  /** Er wordt nu gebouwd: hier staan de steigers. */ get plaats(): V2 | null { for (const b of this.bezig.values()) { const g = b.G[0]; if (g) return { x: g.x, z: g.z }; if (b.muur) return this.binnen[0]; } return null; }
  /** Bij een plundering gaat een deel van de huizen in vlammen op; daarna worden ze weer opgebouwd. */
  brand(deel: number) { const w = this.w; for (const g of w.gebouwen.values()) if (g.type === 'huis' && g.staat === 'klaar' && hash01(g.id, 71, this.gedaan.length) < deel && this.brand_.length < 14) { g.staat = 'brand'; g.vuur = .8; this.brand_.push({ g, t: 0 }); } w.versie++; }
  tik(dt: number) { if (!this.brand_.length) return; for (const b of this.brand_) { const g = b.g; b.t += dt * (.7 + hash01(g.id, 72) * .6); if (g.staat === 'brand') { g.vuur = clamp(.9 - b.t / 340, .1, 1); if (b.t > 260) { g.staat = 'bouw'; g.vuur = 0; g.voortgang = .06; this.w.versie++; } } else { g.voortgang = Math.min(1, .06 + (b.t - 260) / 900); if (g.voortgang >= 1) { g.staat = 'klaar'; this.w.versie++; } } } this.brand_ = this.brand_.filter(b => b.g.staat !== 'klaar'); }
}

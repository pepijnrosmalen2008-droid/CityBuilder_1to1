import { boerDeel } from './bouwplan';
import { Lijn, maakLijn, opLijn } from '../core/continent';
import { troepLijst } from '../core/eenheden';
import { GOEDEREN, GOED_LIJST, Goed, isVerre } from '../core/goederen';
import { naarWereld } from '../core/kavels';
import { V2, clamp, dist2, lerp } from '../core/math';
import { Rng } from '../core/rng';
import type { Leger } from './oorlog';
import type { Huis, Provincie, Rijk } from './rijk';
import { zeegat } from './verreis';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// HANDEL: elke provincie heeft een voorraad, een eigen kist en een bevolking die iets nodig heeft
// Wat er tekort is wordt besteld waar het over is, en komt aan met een karavaan over de rijksweg of een
// koopvaarder over zee en rivier. Belasting reist net zo goed: goud telt pas mee als de wagen binnen is.
// Alles wat onderweg is kan dus worden opgehouden, omgeleid of geroofd. Daar komen oorlog, politiek en
// economie samen: een leger op de juiste weg is evenveel waard als een gewonnen slag.
// ════════════════════════════════════════════════════════════════════════════════════

export const WAREN = ['graan', 'vis', 'hout', 'steen', 'ijzer', 'wol', 'laken', 'gereedschap', 'wapens', 'paarden'] as const;
export type Waar = (typeof WAREN)[number];
export type Lading = Record<Waar, number>;
export type KonvooiSoort = 'handel' | 'levering' | 'reis' | 'proviand' | 'verre';
export interface Konvooi { id: number; soort: KonvooiSoort; huis: number; van: number; naar: number; /** Waar deze etappe begon, en wat er nog komt. */ hier: number; pad: number[]; t: number; zee: boolean; g: Goed | null; n: number; /** Belasting of tol aan boord. */ goud: number; /** Wat de koper bij aankomst betaalt. */ prijs: number; /** Leger waar het proviand heen gaat. */ leger?: number; wacht: number; terug?: boolean; /** Hoeveel schepen er samen varen, bij een verre reis. */ schepen?: number }
/** De huishouding van een provincie. */
export interface Huishouding { v: Lading; kist: number; /** Belasting: 0 licht, 1 gewoon, 2 zwaar. */ tol: number; /** Hoeveel van de vraag er deze maand vervuld werd, en van het eten. */ gevuld: number; eten: number; /** Vorst waar het volk zich aan verbonden voelt, en sinds wanneer het onder de huidige valt. */ heer: number; sinds: number; /** Laatste vertrek van een wagen naar de hoofdstad. */ weg: number; /** De eigenaar die het volk het laatst kende, en of het in opstand is. */ nu: number; opstand?: boolean }
export const TOL = [.5, 1, 1.55], TOLNAAM = ['Licht', 'Gewoon', 'Zwaar'];
export const VAART = { kar: 12, schip: 16, /* lichte wagens met verse paarden onderweg */ proviand: 18 }; /** Wagens doen er lang over, dus gaat er per tocht meer mee en legt een streek verder vooruit voorraad aan. */ const VRACHT = 1.8;
const leeg = (n = 0): Lading => Object.fromEntries(WAREN.map(g => [g, n])) as Lading, tel = (s: string, c: string) => { let n = 0; for (const q of s) if (q === c) n++; return n; };
/** Een ander huis int evenveel belasting als wij in onze provincies; dit deel blijft over voor de bouw, de rest gaat naar hof en leger. */ const AANDEEL = .5; /** Bouwstof die een stad gemiddeld per maand vraagt. */ const BOUWT = { hout: 6, steen: 5.5, ijzer: .6 } as const;
const MAXIMAAL = 200; /** Een halfvolle wagen blijft staan, tenzij er echt nood is: minder wagens, meer erop. */ const VOL = 45, TUSSEN = 5; /** Hoeveel er in het hele rijk van elke soort gemaakt wordt, vergeleken met wat er nodig is. */ const RUIM = { graan: 1.34, hout: 1.25, steen: 1.7, ijzer: 1.12, wol: 1.12 } as const;

export class Handel {
  h: Huishouding[] = []; konvooien: Konvooi[] = []; /** Vracht per stuk weg of zeeroute, zakt elke maand wat weg. */ stroom = new Map<string, number>(); /** Handel tussen de huizen, zelfde maat. */ om: number[][] = []; /** Net geroofd of verloren; alleen voor het beeld. */ geroofd: { x: number; z: number; tel: number }[] = []; versie = 0; /** Elk eiland is anders verdeeld; hiermee is er overal net genoeg voor iedereen, mits het aankomt. */ schaal: Partial<Lading> = {};
  private volg = 1; private rng: Rng; private lijnen = new Map<string, Lijn>(); private lijnV = ''; /** Verdragspartners die ons nu niet kunnen bereiken, en sinds wanneer we dat weten. */ geenWeg = new Map<number, number>(); private ankers = new Map<number, V2 | null>();
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x4a1d); }
  private get w() { return this.r.w; }
  private get P() { return this.r.prov; }

  /** Het begin: volle schuren en al volop verkeer onderweg. */
  begin(vol: boolean) {
    this.verdeel(); this.ijk(); for (const p of this.P) if (!p.zee) { const n = this.nodig(p), m = this.maakt(p), H = this.h[p.id]; for (const g of WAREN) H.v[g] = Math.round((n[g] * 3 + m[g] * 1.5) * (.7 + this.rng.next() * .6)); H.kist = Math.round(10 + this.rng.next() * 40); }
    for (let i = 0; i < (vol ? 3 : 2); i++) { for (const p of this.P) if (!p.zee) { this.h[p.id].weg = -9999; this.beurt(p, true); } if (vol) this.reizen(true); for (const k of this.konvooien) for (let s = 0; s < 3 && k.pad.length > 1 && this.rng.next() < .4; s++) this.etappe(k); } for (const k of this.konvooien) k.t = this.rng.next() * .9;
  }
  /** Stelt de opbrengsten af op dit land, voor een gemiddeld jaar. */
  private ijk() { this.schaal = {}; const M = leeg(), N = leeg(); for (const p of this.P) if (!p.zee && !this.isThuis(p.id)) { const m = this.maakt(p, 1), n = this.nodig(p); /* gerekend met zoveel boeren als erbij horen: wie er meer bouwt, houdt dus echt over */ m.graan /= Math.max(.2, boerDeel(this.grootte(p), p.goed === 'graan', this.boeren(p))); for (const g of WAREN) { M[g] += m[g]; N[g] += n[g]; } for (const g of ['hout', 'steen', 'ijzer'] as const) N[g] += BOUWT[g]; } N.wol = N.laken; N.ijzer = N.gereedschap + N.wapens + N.ijzer * .3; M.graan += M.vis; for (const g of ['graan', 'hout', 'steen', 'ijzer', 'wol'] as const) this.schaal[g] = +clamp(N[g] * RUIM[g] / Math.max(1, M[g]), .5, g === 'steen' ? 5 : 3).toFixed(3); this.schaal.vis = this.schaal.graan; }
  /** Zorgt dat elke provincie een huishouding heeft, ook in spellen van voor deze versie. */
  private verdeel() { const n = this.r.huizen.length; for (const p of this.P) this.h[p.id] ??= { v: leeg(), kist: 0, tol: 1, gevuld: 1, eten: 1, heer: p.eigenaar, sinds: -MAAND * 120, weg: -9999, nu: p.eigenaar }; while (this.om.length < n) this.om.push([]); for (const q of this.om) while (q.length < n) q.push(0); }

  // ─── Maken en nodig hebben ───
  private grootte(p: Provincie) { return this.r.gewicht(p) / 5000; }
  /** Wat een provincie per maand maakt, met de seizoenen, de oogst en de rust in het land. */
  maakt(p: Provincie, gemiddeld = 0): Lading {
    const u = leeg(), s = this.grootte(p), b = p.bouw ?? '', ring = !gemiddeld && this.dicht(p) ? this.r.bl.van(p)?.dicht ?? .9 : 0, o = 1 - .92 * ring, f = (1 - p.onrust / 190) * o, buiten = (1 - p.onrust / 190) * (1 - ring), rest = gemiddeld ? null : this.r.bs.rest(p), boer = boerDeel(s, p.goed === 'graan', this.boeren(p)) * (rest?.boer ?? 1); /* alles komt van de akkers: zonder boerderijen geen graan, en in een afgesloten stad komt er van buiten de muur niets binnen */ u.graan = 20 * s * (p.goed === 'graan' ? 1.7 : .66) * boer * buiten * (gemiddeld > 0 ? 1 : lerp(1, OOGST[this.w.maand], .5) * this.w.oogstJaar * this.r.lv.oogst(p.id)); if (p.buren.some(q => this.P[q].zee)) u.vis = 4 * s * f; u.hout = (p.aard === 'woud' ? 7 : 3) * s * f; u.steen = (p.aard === 'gebergte' ? 5 : 1.5) * s * f;
    /* een groeve, mijn of houthakkerskamp levert echt meer op */ if (p.goed !== 'graan') u[p.goed as Waar] += { vis: 15, hout: 25, steen: 17, ijzer: 9, wol: 14 }[p.goed as 'vis']! * s * f * (.8 + .25 * Math.min(4, tel(b, 'd'))) * (rest?.winning ?? 1); const a = tel(b, 'a') + (p.id === this.r.huizen[p.eigenaar]?.hoofd ? 2 : 0), v = this.h[p.id].v; for (const g in this.schaal) u[g as Waar] *= this.schaal[g as Waar]!; /* een kundige vorst zet meer mensen in bos, groeve en mijn */ if (!gemiddeld && p.eigenaar > 0) { const k = this.r.b.kunst(p.eigenaar).handen; u.hout *= k; u.steen *= k; u.ijzer *= k; } u.laken = Math.min(v.wol, 2.6 * a) * f; u.gereedschap = Math.min(v.ijzer, 1.7 * a) * f; /* wapens komen uit streken met een kazerne en een smid, paarden van het grasland en de stoeterijen */ u.wapens = b.includes('z') || p.id === this.r.huizen[p.eigenaar]?.hoofd ? Math.min(Math.max(0, v.ijzer - u.gereedschap), 1 + .55 * a) * f : 0; u.paarden = ((p.goed === 'wol' ? 2.6 : p.goed === 'graan' ? .9 : 0) * s + (b.includes('r') ? 1.6 : 0)) * f; return u;
  }
  /** Boerderijen die er staan: de eerste is zo oud als de streek zelf. */ boeren(p: Provincie) { return tel(p.bouw ?? '', 'b') + 1; }
  /** Wat één boerderij hier in deze maand opbrengt. */ perBoer(p: Provincie) { return this.maakt(p).graan / this.boeren(p); }
  /** Wat er per maand op gaat. Onder graan staat al het eten; vis telt daar gewoon in mee. */
  nodig(p: Provincie): Lading { const u = leeg(), s = this.grootte(p), b = p.bouw ?? '', a = tel(b, 'a') + (p.id === this.r.huizen[p.eigenaar]?.hoofd ? 2 : 0); u.graan = 20 * s; u.hout = 4.5 * s; u.steen = 1.2 * s; u.ijzer = Math.min(1.7 * a, 1 + 1.1 * s) + (/[zyrw]/.test(b) ? .8 : 0); u.wol = Math.min(2.6 * a, 1 + 1.7 * s); u.laken = 1.1 * s; u.gereedschap = .7 * s; const hoofd = p.id === this.r.huizen[p.eigenaar]?.hoofd; u.wapens = (/[zyw]/.test(b) ? .5 : 0) + (hoofd ? 2 : 0); u.paarden = (b.includes('r') ? .3 : 0) + (hoofd ? 1.1 : 0); return u; }
  isThuis(p: number) { return p === this.r.thuis.id && this.P[p].eigenaar === 0; }
  /** Hoeveel er ligt; eten telt samen. */
  ligt(p: number, g: Waar) { if (this.isThuis(p)) return g === 'graan' ? this.w.voedsel : this.w.voorraad[g]; const v = this.h[p].v; return g === 'graan' ? v.graan + v.vis : v[g]; }
  /** Voor hoeveel maanden er nog is. */
  maanden(p: Provincie, g: Waar) { const n = this.nodig(p)[g]; return n > 0 ? this.ligt(p.id, g) / n : 99; }
  /** Wat een ander mag komen halen. */
  over(p: Provincie, g: Waar): number { if (this.isThuis(p.id)) { const h = this.w.handel[g], v = this.w.voorraad[g]; return h.aan ? Math.max(0, v - Math.max(h.min * 1.6, h.max * .55)) : 0; } const n = this.nodig(p), v = this.h[p.id].v; if (g === 'graan' || g === 'vis') return clamp(v.graan + v.vis - n.graan * 2.7, 0, v[g]); return Math.max(0, v[g] - n[g] * 2.2); }
  /** Marktprijs hier: schaarste maakt duur. */
  prijs(p: Provincie, g: Waar) { return GOEDEREN[g].prijs * clamp(1.7 - this.maanden(p, g) * .22, .8, 1.7); }

  /** Wat elk goed in het land waard is, voor de koers op onze markt: schaarste elders, oorlogen, het seizoen. */
  noteer() {
    const { r, w } = this, o = r.o, mk = w.mk, H = r.vorsten().filter(h => r.landen(h.id).length), oorlog: string[] = []; for (const a of H) { if (a.band === 'oorlog') oorlog.push(`onze oorlog met ${a.naam}`); for (const b of H) if (a.id < b.id && o.isVijand(a.id, b.id)) oorlog.push(`de oorlog tussen ${a.naam} en ${b.naam}`); }
    const L = this.P.filter(p => !p.zee && p.eigenaar > 0 && !this.waaromNiet(0, p.eigenaar)), schaars = (g: Waar) => L.length ? L.reduce((s, p) => s + this.prijs(p, g), 0) / L.length / GOEDEREN[g].prijs : 1, m = w.maand;
    for (const g of GOED_LIJST) { const bron: Waar | null = g === 'brood' || g === 'meel' ? 'graan' : g === 'vlees' ? 'vis' : (WAREN as readonly Goed[]).includes(g) ? g as Waar : null; let d = bron ? .72 + (schaars(bron) - .8) * .62 : 1, waarom = d > 1.12 ? 'schaars in het land' : d < .82 ? 'ruim voorradig in het land' : '';
      if (oorlog.length && (g === 'wapens' || g === 'paarden' || g === 'ijzer')) { d += Math.min(.6, oorlog.length * (g === 'ijzer' ? .1 : .18)); waarom = oorlog[0]; } if (bron === 'graan') { const s = m >= 3 && m <= 6 ? .16 : m >= 8 && m <= 10 ? -.14 : 0; d += s; if (s && !waarom) waarom = s > 0 ? 'het magere voorjaar' : 'de oogst is binnen'; } if (w.pest > 0 && (g === 'laken' || g === 'bier')) { d -= .2; waarom = 'de pest houdt kopers thuis'; }
      if (isVerre(g)) { d = 1.06 - .12 * Math.min(3, r.vr.vreemd.length) / 3 + (oorlog.length ? .08 : 0); waarom = oorlog.length ? 'schepen blijven weg door de oorlog' : r.vr.vreemd.length > 2 ? 'andere huizen voeren het ook aan' : ''; } /* in slechte tijden koopt niemand laken of gereedschap */ if (g === 'laken' || g === 'gereedschap' || g === 'bier' || isVerre(g)) { const k = r.cj.vraag(); d *= .4 + .6 * k; if (k < .86) waarom = r.cj.crisis ? 'handelscrisis' : 'kooplui zijn voorzichtig'; } mk.doel[g] = clamp(d, .5, 1.9); mk.reden[g] = waarom; }
  }

  /** Een maand in de huishouding: maken, opeten, belasting innen. */
  private maandVan(p: Provincie) {
    const H = this.h[p.id], v = H.v, m = this.maakt(p), n = this.nodig(p), b = p.bouw ?? '', schuur = b.includes('G') ? 1.5 : 1; v.wol = Math.max(0, v.wol - m.laken); v.ijzer = Math.max(0, v.ijzer - m.gereedschap - m.wapens); for (const g of WAREN) v[g] += m[g]; if (!this.r.bl.van(p)) { /* in een belegerde stad gaat het eten per dag, zie beleg.ts */ const vis = Math.min(v.vis, n.graan * .5), graan = Math.min(v.graan, n.graan - vis), rest = Math.min(v.vis - vis, n.graan - vis - graan); v.vis -= vis + rest; v.graan -= graan; H.eten = n.graan ? (vis + graan + rest) / n.graan : 1; } let s = .5 * H.eten;
    for (const [g, k] of [['hout', .15], ['gereedschap', .15], ['laken', .2]] as const) { const d = Math.min(v[g], n[g]); v[g] -= d; s += k * (n[g] ? d / n[g] : 1); } for (const g of ['wapens', 'paarden'] as const) v[g] = Math.max(0, v[g] - n[g] * .3); for (const g of ['steen', 'ijzer'] as const) v[g] = Math.max(0, v[g] - (g === 'ijzer' ? /[zyrw]/.test(p.bouw ?? '') ? .8 : 0 : n[g])); H.gevuld = s; for (const g of WAREN) v[g] = Math.min(v[g], (40 + n[g] * 12 + (g === p.goed ? 60 + m[g] * 2.5 : 0)) * (g === 'graan' ? schuur : 1) + (b.includes('P') ? 60 : 0) + this.r.b.mist(p, g));
    // Welvaart volgt wat er op de markt ligt; honger jaagt mensen weg.
    const doel = .2 + .5 * s * s + .22 * Math.min(1, (p.bouw?.length ?? 0) / 60) + .1 * Math.min(1, this.drukte(p.id) / 260) * this.r.cj.vraag() - .7 * Math.max(0, this.r.cj.werkloos(p) - .08); p.welvaart = clamp(lerp(p.welvaart, doel, .035), .1, .95); if (H.eten < .6) { p.bevolking = Math.round(p.bevolking * (1 - (.6 - H.eten) * .03)); if (!this.r.bl.van(p)) p.garnizoen = Math.round(p.garnizoen * .985); } else { /* lege huizen lopen weer vol, zo prettig als het er is */ const wil = this.r.b.plaats(p) * clamp(.82 + .16 * p.welvaart + (H.gevuld > .7 ? .03 : 0) - p.onrust / 300, .55, .98); p.bevolking += this.r.lv.aanwas(p, wil); }
    const e = p.eigenaar, f = 1 - p.onrust / 100, dicht = this.r.o.belegeraars(p).length > 0; if (!dicht && e >= 0) { const u = this.r.huizen[e]; H.kist = Math.min(900, H.kist + (e ? this.r.gewicht(p) * .012 * AANDEEL * p.welvaart * f * (u.aard === 'handelsgeest' ? 1.2 : 1) * (this.r.o.vijanden(e).length ? .85 : 1) * (p.bouw?.includes('R') ? 1.12 : 1) * this.r.b.kunst(e).inkomen * (.55 + .45 * this.r.cj.vraag()) : this.r.gewicht(p) * .012 * p.welvaart * f * TOL[H.tol] * this.r.a.tol(p.id))); }
  }
  /** Rust soldaten van een ander huis uit van wat er in de hoofdstad ligt. Zonder wapens en paarden loopt een regiment traag vol. */
  rust(h: Huis, wapens: number, paarden: number): number { const v = this.h[h.hoofd]?.v; if (!v) return 1; const f = (g: 'wapens' | 'paarden', n: number) => { if (n <= 0) return 1; const k = Math.min(v[g], n); v[g] -= k; return k / n; }; return .5 + .3 * f('wapens', wapens) + .2 * f('paarden', paarden); }
  /** Hoeveel verkeer er langs deze provincie komt. */
  drukte(p: number) { let n = 0; for (const [k, v] of this.stroom) { const [a, b] = k.split(/[|~]/); if (+a === p || +b === p) n += v; } return n; }

  /** Met welke streken er over de weg of het water verkeer is, en hoeveel. */
  buurverkeer(p: number): [number, number][] { const u: [number, number][] = []; for (const [k, v] of this.stroom) { const [a, b] = k.split(/[|~]/); if (+a === p) u.push([+b, v]); else if (+b === p) u.push([+a, v]); } return u; }

  // ─── Wie handelt met wie ───
  /** Waarom deze twee huizen geen zaken doen, of null als de markt open is. */
  waaromNiet(a: number, b: number): string | null { if (a === b) return null; const o = this.r.o, H = this.r.huizen; if (a < 0 || b < 0 || H[a].opstand || H[b].opstand) return 'opstand'; if (o.isVijand(a, b)) return 'oorlog'; const q = a === 0 ? H[b] : b === 0 ? H[a] : null; if (q) return q.embargo ? 'embargo' : q.band === 'vrede' && q.relatie < -22 ? 'ze weigeren onze kooplui' : null; return (o.onder[a]?.[b] ?? 0) < -38 ? 'kwaad bloed' : null; }
  /** Mag een wagen van dit huis over dat land? */
  door(huis: number, e: number) { return e === huis || (e >= 0 && !this.waaromNiet(huis, e)); }
  private dicht(p: Provincie) { return this.r.o.belegeraars(p).length > 0; }
  /** Kortste weg over land, provincie voor provincie. lading voor een leger mag de laatste stap in vijandelijk land zetten. */
  route(van: number, naar: number, huis: number, leger = false, /** Een reiziger met een vrijgeleide mag overal door, behalve bij de vijand. */ vrij = false): number[] | null { const P = this.P, uit = new Map<number, number>([[van, -1]]), q = [van]; while (q.length) { const a = q.shift()!; if (a === naar) { const p: number[] = []; for (let c = naar; c !== van; c = uit.get(c)!) p.unshift(c); return p; } for (const b of P[a].buren) { if (uit.has(b) || P[b].zee) continue; if (!(vrij ? !this.r.o.isVijand(huis, P[b].eigenaar) || !!this.r.huizen[P[b].eigenaar]?.opstand : this.door(huis, P[b].eigenaar)) && !(leger && b === naar)) continue; if (this.dicht(P[b]) && !(leger && b === naar)) continue; uit.set(b, a); q.push(b); } } return null; }
  /** Waar koopvaarders aanleggen: bij ons aan de kade van een haven, elders op het strand of aan de oever. */
  anker(p: number): V2 | null {
    if (this.isThuis(p)) { let b: V2 | null = null; for (const g of this.w.gebouwen.values()) if (g.type === 'haven' && g.staat === 'klaar') { const m = this.w.blok(g); for (const d of [m.d / 2 + 16, m.d / 2 + 30, -m.d / 2 - 16]) { const q = naarWereld(g, 0, d); if (this.w.kaart.hoogte(q.x, q.z) < -.4) { b = { x: Math.round(q.x), z: Math.round(q.z) }; break; } } if (b) break; } return b; }
    if (this.ankers.has(p)) return this.ankers.get(p)!; const v = this.r.v, z = v.C.zetels.find(q => q.prov === p), s = z ? v.aanLand(p, z) : null, a = s ? { x: Math.round(s.schip.x), z: Math.round(s.schip.z) } : null; this.ankers.set(p, a); return a;
  }
  private veer(a: number, b: number, huis: number) { const A = this.anker(a), B = this.anker(b); if (!A || !B) return false; const C = this.r.v.C; return (!C.opRivier(A.x, A.z, 0) && !C.opRivier(B.x, B.z, 0)) || !this.brugTegen(a, b, huis); }
  /** Hoe iemand te paard ergens komt: over land, of met een schip als dat veel scheelt of niet anders kan. */
  reisweg(van: number, naar: number, huis: number): { pad: number[]; zee: boolean } | null { if (van === naar) return { pad: [], zee: false }; const l = this.route(van, naar, huis, true, true), z = (!l || l.length > 4) && this.veer(van, naar, huis); return z ? { pad: [naar], zee: true } : l ? { pad: l, zee: false } : null; }
  /** Een brug op de vaarroute die voor dit huis dicht blijft: vijanden laten er niemand door. */
  brugTegen(a: number, b: number, huis: number) { const N = this.r.v.bruggen.filter(q => !this.r.o.brugVrij(huis, q)); if (!N.length) return null; const p = this.traject(a, b, true).pts; return N.find(q => p.some(z => Math.hypot(z.x - q.x, z.z - q.z) < 44)) ?? null; }
  /** Etappes over land, of null als er alleen een schip kan komen. */
  private weg(van: number, naar: number, huis: number): { pad: number[]; zee: boolean; ver: number } | null { const l = this.dicht(this.P[naar]) ? null : this.route(van, naar, huis), z = this.veer(van, naar, huis); if (l && (l.length < 3 || !z)) return { pad: l, zee: false, ver: l.length }; return z && !this.dicht(this.P[van]) ? { pad: [naar], zee: true, ver: 2.4 } : l ? { pad: l, zee: false, ver: l.length } : null; }
  private vertrek(k: Omit<Konvooi, 'id' | 'hier' | 't' | 'wacht'>): Konvooi | null { if (this.konvooien.length >= MAXIMAAL + (k.soort === 'proviand' || k.soort === 'reis' ? 30 : 0)) return null; const q: Konvooi = { ...k, id: this.volg++, hier: k.van, t: 0, wacht: 0 }; this.konvooien.push(q); this.versie++; return q; }
  private onderweg(naar: number, g: Waar) { let n = 0; for (const k of this.konvooien) if (k.naar === naar && k.g && (k.g === g || (g === 'graan' && k.g === 'vis'))) n += k.n; return n; }
  private pak(p: Provincie, g: Waar, n: number) { if (this.isThuis(p.id)) this.w.stop(g, -n); else this.h[p.id].v[g] = Math.max(0, this.h[p.id].v[g] - n); }

  /** De maandbeurt van een provincie: huishouding, dan bestellen wat er mist en opsturen wat naar de vorst moet. */
  private beurt(p: Provincie, stil = false) { const thuis = this.isThuis(p.id), H = this.h[p.id]; if (H.heer < 0) H.heer = p.eigenaar; if (!thuis && !stil) this.maandVan(p); if (p.eigenaar < 0 || this.dicht(p)) return; this.bestel(p, thuis); if (!thuis) this.stuur(p); }
  /** Hoeveel vreemde kooplui wij tegelijk aankunnen: markten en havens. */ kraam() { let n = 1; for (const g of this.w.gebouwen.values()) if (g.staat === 'klaar') n += g.type === 'markt' ? 1 : g.type === 'haven' ? 2 : g.type === 'compagnie' ? 3 : 0; return Math.min(12, n); }
  private bestel(p: Provincie, thuis: boolean) {
    const e = p.eigenaar, n = this.nodig(p), T: { g: Waar; nood: number; wil: number }[] = []; for (const g of WAREN) { if (g === 'vis') continue; const l = this.ligt(p.id, g) + this.onderweg(p.id, g); if (thuis) { const h = this.w.handel[g], v = g === 'graan' ? this.w.voorraad.graan + this.onderweg(p.id, g) : l; if (h.aan && h.min > 0 && v < h.min) T.push({ g, nood: 1 - v / h.min, wil: h.min * 1.5 - v }); } else { const /* wat de bouwplaatsen nog moeten krijgen, gaat boven op wat het volk gebruikt */ B = this.r.b.mist(p, g), d = n[g] * (g === 'graan' ? 4.2 : 2.6) + B * .85; if ((n[g] > .2 || B > 4) && l < d) T.push({ g, nood: (1 - l / d) * (g === 'graan' ? 2.2 : 1), wil: Math.max(26, n[g] * 7 + B * .6) * VRACHT - l }); } }
    T.sort((a, b) => b.nood - a.nood); const uitvoer = this.kraam() - this.konvooien.filter(k => k.soort === 'handel' && k.prijs && k.van === this.r.thuis.id).length; for (const t of T.slice(0, 2)) {
      let best: { q: Provincie; g: Waar; w: NonNullable<ReturnType<Handel['weg']>>; s: number; o: number } | null = null; for (const q of this.P) { if (q.zee || q === p || q.eigenaar < 0 || this.waaromNiet(e, q.eigenaar)) continue; const g = t.g === 'graan' && this.over(q, 'vis') > this.over(q, 'graan') ? 'vis' : t.g, o = this.over(q, g), vreemd = q.eigenaar !== e; if (o < (t.g === 'graan' && t.nood > .8 ? Math.min(20, t.wil) : Math.min(VOL, t.wil * .7)) || (vreemd && this.isThuis(q.id) && uitvoer <= 0)) continue; const ruw = Math.hypot(q.x - p.x, q.y - p.y) / 130 + (vreemd ? 1.3 : 0) - Math.min(1, o / 60); if (best && ruw > best.s + 1.5) continue; const w = this.weg(q.id, p.id, q.eigenaar); if (!w || (!w.zee && w.pad.length > 5)) continue; const s = w.ver + (vreemd ? 1.3 : 0) - Math.min(1, o / 60); if (!best || s < best.s) best = { q, g, w, s, o }; }
      if (!best) continue; const { q, g, w } = best, vreemd = q.eigenaar !== e, stuk = this.prijs(p, g) * 1.1; let k = Math.floor(Math.min(best.o, t.wil, g === 'graan' || g === 'vis' ? 120 * VRACHT : 64 * VRACHT)); if (vreemd) k = Math.min(k, Math.floor((thuis ? Math.max(0, this.w.goud - Math.max(120, this.w.mk.bodem(t.g))) : this.h[p.id].kist + 30) / stuk)); if (k < (t.g === 'graan' && t.nood > .8 ? 3 : Math.min(VOL * .6, t.wil * .5))) continue; /* pas van de voorraad af als de wagen ook echt vertrekt */ if (this.vertrek({ soort: 'handel', huis: q.eigenaar, van: q.id, naar: p.id, pad: w.pad, zee: w.zee, g, n: k, goud: 0, prijs: vreemd ? Math.round(k * stuk) : 0 })) this.pak(q, g, k);
    }
  }
  /** Belasting en overschot gaan samen op de wagen naar de hoofdstad. */
  private stuur(p: Provincie) {
    const e = p.eigenaar, u = this.r.huizen[e], H = this.h[p.id]; if (u.opstand) return; if (p.id === u.hoofd) { u.goud = Math.min(2600, (u.goud ?? 0) + H.kist); H.kist = 0; for (const g of WAREN) { const o = this.over(p, g) - this.nodig(p)[g] * 3; if (o > 0) { H.v[g] -= o; u.goud = Math.min(2600, u.goud + o * GOEDEREN[g].prijs * .18); } } return; }
    if (this.w.tel - H.weg < MAAND * TUSSEN) return; let g: Waar | null = null, n = 0; for (const q of WAREN) { const o = Math.min(this.over(p, q), (q === 'graan' || q === 'vis' ? 70 : 44) * VRACHT * TUSSEN / 2.6); if (o < 14 || (e ? this.maanden(this.P[u.hoofd], q) > 4 : this.w.voorraad[q] > this.w.handel[q].max * .92)) continue; if (!g || o * GOEDEREN[q].prijs > n * GOEDEREN[g].prijs) { g = q; n = Math.floor(o); } } const goud = Math.floor(H.kist - 50); if (goud < 40 && !g) return; const w = this.weg(p.id, u.hoofd, e); if (!w) return;
    if (this.vertrek({ soort: 'levering', huis: e, van: p.id, naar: u.hoofd, pad: w.pad, zee: w.zee, g, n, goud: Math.max(0, goud), prijs: 0 })) { H.weg = this.w.tel; H.kist -= Math.max(0, goud); if (g) this.pak(p, g, n); }
  }
  /** Verdragspartners sturen om de maand een koopman met tol en waren naar onze markt. */
  tolVan(h: Huis) { return (24 + this.w.haarden * .007 * (h.aard === 'handelsgeest' ? 1.4 : 1)) * (h.band === 'handel' || h.band === 'verbond' ? 1 : 0); }
  reizen(stil = false) {
    const r = this.r, V = this.w.voorraad; for (const h of r.huizen) { if (!h.id || h.opstand || !(h.band === 'handel' || h.band === 'verbond') || h.embargo || (!stil && (this.w.maandNr + h.id) % 2)) continue; let b: { p: Provincie; w: NonNullable<ReturnType<Handel['weg']>> } | null = null; for (const p of r.landen(h.id)) { if (this.dicht(p)) continue; const w = this.weg(p.id, r.thuis.id, h.id); if (w && (!b || w.ver - (p.id === h.hoofd ? .8 : 0) < b.w.ver)) b = { p, w }; }
      if (b) this.geenWeg.delete(h.id); if (!b) { const al = this.geenWeg.get(h.id); if (al === undefined || this.w.tel - al > MAAND * 18) this.geenWeg.set(h.id, this.w.tel); else continue; if (!stil) this.w.meld('let', 'schip', `Geen weg naar ${h.naam}`, 'Hun kooplui kunnen onze markt niet bereiken: grenzen of bruggen onderweg zijn voor hen dicht. Een ander verdrag, vrede of een haven opent de weg.'); continue; } const mist = WAREN.filter(g => this.w.handel[g].aan && V[g] < Math.max(30, this.w.handel[g].min * 1.5) && this.over(b!.p, g) > 6).sort((x, y) => V[x] - V[y])[0] ?? null, n = mist ? Math.floor(Math.min(24, this.over(b.p, mist))) : 0;
      if (this.vertrek({ soort: 'reis', huis: h.id, van: b.p.id, naar: r.thuis.id, pad: b.w.pad, zee: b.w.zee, g: mist, n, goud: Math.round(this.tolVan(h) * 2), prijs: mist ? Math.round(n * GOEDEREN[mist].prijs * 1.1) : 0 }) && mist) this.pak(b.p, mist, n); }
  }
  /** Eten voor een leger te velde, uit de dichtstbijzijnde eigen schuur. Is de weg lang, dan volgt elke maand een wagen, tot er genoeg onderweg is om de reis te overbruggen. */
  bevoorraad(l: Leger, n: number): boolean { if (this.r.f.afgesneden(l)) return true; const K = this.konvooien.filter(k => k.leger === l.id); if (K.length) { const eet = Math.max(.4, this.r.pv.eet(l)), op = K.reduce((s, k) => s + k.n, 0) / eet + (l.mond ?? 0), reis = Math.max(...K.map(k => this.nog(k))) / MAAND; if (K.length > 5 || op > reis + 2.5 || K.some(k => k.hier === k.van && k.t * this.duur(k) < MAAND)) return true; } let b: { p: Provincie; pad: number[]; g: Waar } | null = null; for (const p of this.r.landen(l.huis)) { if (this.dicht(p) || p.id === l.prov) continue; const g: Waar = !this.isThuis(p.id) && this.h[p.id].v.vis > this.h[p.id].v.graan ? 'vis' : 'graan', o = this.isThuis(p.id) ? this.w.voorraad.graan - 40 : this.ligt(p.id, 'graan') - this.nodig(p).graan; if (o < Math.min(10, n)) continue; const pad = this.route(p.id, l.prov, l.huis, true); if (pad?.length && (!b || pad.length < b.pad.length)) b = { p, pad, g }; } if (!b) return false; const k = Math.ceil(Math.min(n, this.isThuis(b.p.id) ? this.w.voorraad.graan : this.h[b.p.id].v[b.g])); if (!this.vertrek({ soort: 'proviand', huis: l.huis, van: b.p.id, naar: l.prov, pad: b.pad, zee: false, g: b.g, n: k, goud: 0, prijs: 0, leger: l.id })) return false; this.pak(b.p, b.g, k); return true; }

  /** Schepen voor een verre reis: van de kade naar de horizon, of andersom. Null als er geen kade is. */
  zee(k: { huis: number; van: number; terug: boolean; g: Goed | null; n: number; goud: number; schepen: number }): number | null { if (!this.anker(k.van) || !this.P.some(p => p.zee)) return null; const q: Konvooi = { ...k, soort: 'verre', naar: k.van, pad: [k.van], zee: true, prijs: 0, id: this.volg++, hier: k.van, t: 0, wacht: 0 }; this.konvooien.push(q); this.versie++; return q.id; }
  /** De zichtbare weg van een schip dat naar het westen de kaart af vaart. */
  private zeeweg(p: number, terug: boolean): Lijn {
    const v = this.r.v, C = v.C, s = `${p}>zee:${+terug}`; let l = this.lijnen.get(s); if (l) return l; const a = this.anker(p); if (!a) return maakLijn([{ x: 0, z: 0 }, { x: 0, z: 1 }]);
    const rand = this.P.filter(q => q.zee).map(q => ({ q, d: q.x * 1.6 + Math.abs(q.y - this.P[p].y) })).sort((x, y) => x.d - y.d)[0].q, u = zeegat(v.tussen(a, { x: C.wx(Math.max(8, rand.x * .2)), z: C.wz(rand.y) }, true)); l = terug ? maakLijn([...u.pts].reverse()) : u; this.lijnen.set(s, l); return l;
  }

  // ─── Onderweg ───
  sleutel(a: number, b: number, zee: boolean) { return a < b ? `${a}${zee ? '~' : '|'}${b}` : `${b}${zee ? '~' : '|'}${a}`; }
  /** De lijn die een konvooi nu volgt: stad uit, over de rijksweg, stad in; of van kade tot kade. */
  lijn(k: Konvooi): Lijn { if (k.soort === 'verre') { this.fris(); return this.zeeweg(k.van, !!k.terug); } const naar = k.pad[0] ?? k.naar; return this.traject(k.hier, naar, k.zee, k.hier === k.van || this.isThuis(k.hier), k.pad.length < 2 || this.isThuis(naar)); }
  /** Wegen naar huis opnieuw uitzetten als er in de stad gebouwd is. */
  private fris() { const v = this.r.v, C = v.C, nv = `${C.versie}|${v.versie}|${this.w.net.versie}`; if (nv === this.lijnV) return; this.lijnV = nv; const T = C.thuis; for (const s of [...this.lijnen.keys()]) { const [x, y] = s.split(/[>:]/); if (+x === T || +y === T) this.lijnen.delete(s); } }
  traject(a: number, b: number, zee: boolean, uit = false, inn = false): Lijn {
    const v = this.r.v, C = v.C; this.fris(); const s = `${a}>${b}:${zee ? 'z' : `${+uit}${+inn}`}`; let l = this.lijnen.get(s); if (l) return l; const Z = (p: number) => C.zetels.find(q => q.prov === p);
    if (zee) { const A = this.anker(a), B = this.anker(b); l = A && B ? v.tussen(A, B, true) : maakLijn([A ?? B ?? { x: 0, z: 0 }, B ?? A ?? { x: 0, z: 1 }]); this.lijnen.set(s, l); return l; }
    const w = C.wegen.find(q => (q.a === a && q.b === b) || (q.a === b && q.b === a)), za = Z(a), zb = Z(b); let p: V2[] = w ? (w.a === a ? [...w.pts] : [...w.pts].reverse()) : v.tussen(za ? C.poort(za) : { x: 0, z: 0 }, zb ? C.poort(zb) : { x: 0, z: 0 }, false).pts; if (uit && !za) p = [...this.stadsweg(p[0]).reverse(), ...p]; if (inn && !zb) p = [...p, ...this.stadsweg(p[p.length - 1])]; l = maakLijn(p); this.lijnen.set(s, l); return l;
  }
  /** Van de rand van het speelveld over de weg tot waar de huizen beginnen; daar nemen de sjouwers het over. */
  private stadsweg(e: V2): V2[] { const w = this.w, net = w.net, G = [...w.gebouwen.values()], doel = G.filter(g => g.type === 'markt' && g.staat === 'klaar' && g.knoop).sort((a, b) => dist2(a, e) - dist2(b, e))[0] ?? G.find(g => g.type === 'kasteel' && g.knoop); if (!doel || !net.knopen.size) return []; let k = 0, kd = 1e9; for (const n of net.knopen.values()) { const d = dist2(n, e); if (d < kd) { kd = d; k = n.id; } } const R = net.route(k, doel.knoop); if (!R) return []; const uit: V2[] = []; for (const i of R) { const n = net.knopen.get(i)!; uit.push({ x: n.x, z: n.z }); if (w.gebouwenBij(n.x, n.z, 62).length > 3) break; } return uit; }
  plek(k: Konvooi) { const l = this.lijn(k); return opLijn(l, clamp(k.t, 0, 1) * l.L); }
  /** Plek op dit moment, ook tussen twee rekenstappen in: voor een vloeiend beeld. */
  nu(k: Konvooi) { const l = this.lijn(k), d = Math.max(50, l.L / this.vaart(k) * 10); return opLijn(l, clamp(k.t + (k.wacht > 0 ? 0 : this.w.tel % 10 / d), 0, 1) * l.L); }
  /** Waar een leger deze rit kan opwachten: het eerste punt van de etappe waar het eerder is dan de wagen. */
  opwacht(k: Konvooi, m: Leger): V2 | null { const v = this.r.v, van = v.plek(m), tempo = v.tempo(m), l = this.lijn(k), D = this.duur(k); let laatst: V2 | null = null; for (let t = k.t; t <= 1; t += .04) { const q = opLijn(l, Math.min(t, .97) * l.L), p = { x: q.x, z: q.z }; /* niet in het land van een vorst met wie we vrede hebben */ if (this.r.o.magNaar(m, p.x, p.z)) continue; laatst = p; if (Math.hypot(p.x - van.x, p.z - van.z) * 1.3 / tempo * 10 < (t - k.t) * D - 20) return p; } return laatst; }
  private vaart(k: Konvooi) { return k.zee ? VAART.schip : k.soort === 'proviand' ? VAART.proviand : VAART.kar; }
  /** Tellen voor deze etappe. */
  duur(k: Konvooi) { return Math.max(50, this.lijn(k).L / this.vaart(k) * 10); }
  /** Tellen tot aankomst, ongeveer. */
  nog(k: Konvooi) { return this.duur(k) * (1 - k.t) + Math.max(0, k.pad.length - 1) * 900; }
  /** De eerstvolgende brug waar een koopvaarder onderdoor moet. */
  brugWens(): { x: number; s: number; huis: number }[] { const uit: { x: number; s: number; huis: number }[] = [], C = this.r.v.C; for (const k of this.konvooien) if (k.zee) { const p = this.plek(k); if (C.opRivier(p.x, p.z, 0)) uit.push({ x: p.x, s: Math.sign(Math.sin(p.rot)) || 1, huis: k.huis }); } return uit; }

  /** Elke seconde: iedereen een stukje verder, en per keer een paar provincies aan de beurt. */
  stap(dt: number) {
    const w = this.w, t = w.tel, r = this.r; for (const p of this.P) if (!p.zee && Math.abs(t % MAAND - (6 + (p.id * 37) % 28 * 10)) < 5) this.beurt(p); if (t % MAAND < 10) this.maand(); if (!this.konvooien.length) return;
    const L = r.o.legers.filter(l => troepLijst(l.troep).length).map(l => ({ l, p: r.v.plek(l) })); for (const k of [...this.konvooien]) {
      if (k.soort === 'verre') { if (this.brugDicht(k)) { k.wacht += dt; continue; } k.wacht = 0; k.t += dt / this.duur(k); if (this.rover(k, L) || k.t < 1) continue; k.t = 1; r.vr.aan(k); this.weg_(k); continue; } if (!k.pad.length) { this.aankomst(k); continue; } if (k.t === 0 && !this.vrij(k)) { k.wacht += dt; if (k.wacht > MAAND * 3) this.stranden(k); else if (k.wacht % 100 < dt) this.omleiden(k); continue; } if (k.zee && this.brugDicht(k)) { k.wacht += dt; if (k.wacht > MAAND * (this.brugTegen(k.hier, k.pad[0] ?? k.naar, k.huis) ? 1 : 4)) this.stranden(k); continue; }
      k.t += dt / this.duur(k); if (this.rover(k, L)) continue; if (k.t < 1) continue; this.etappe(k); if (!this.tolhek(k)) continue; if (!k.pad.length) this.aankomst(k);
    }
  }
  private brugDicht(k: Konvooi) { const p = this.plek(k), v = this.r.v; if (!v.C.opRivier(p.x, p.z, 0)) return false; const s = Math.sign(Math.sin(p.rot)) || 1; return v.bruggen.some(b => { const d = (b.x - p.x) * s; return d > 0 && d < 40 && !this.r.o.brugVrij(k.huis, b); }); }
  /** Kan de volgende etappe beginnen? */
  private vrij(k: Konvooi) { if (k.zee) return true; const n = this.P[k.pad[0]]; if (k.soort === 'proviand' && k.pad.length < 2) return true; return !this.dicht(n) && this.door(k.huis, n.eigenaar); }
  private omleiden(k: Konvooi) { if (k.leger !== undefined) { const l = this.r.o.legers.find(q => q.id === k.leger); if (l) k.naar = l.prov; } const p = this.route(k.hier, k.naar, k.huis, k.soort === 'proviand'); if (p?.length) { k.pad = p; k.wacht = 0; } }
  private etappe(k: Konvooi) { const n = k.pad.shift()!, s = this.sleutel(k.hier, n, k.zee); this.stroom.set(s, (this.stroom.get(s) ?? 0) + 6 + k.n * .5 + k.goud * .2); k.hier = n; k.t = 0; k.wacht = 0; this.versie++; }
  /** Wat er bij een knooppunt kan gebeuren: beslag door een vijand, of struikrovers waar het gezag wankelt. */
  private tolhek(k: Konvooi): boolean {
    const p = this.P[k.hier], o = this.r.o, eigen = o.legers.some(l => l.prov === p.id && !l.vloot && l.huis === k.huis); if (o.isVijand(k.huis, p.eigenaar) && !eigen) { if (k.soort !== 'proviand' || this.rng.next() < .3) { this.beslag(k, p); return false; } return true; }
    if (!k.zee && p.onrust > 48 && !eigen && this.rng.next() < (p.onrust - 45) / 170) { const g = Math.round(k.goud * .6), n = Math.floor(k.n * .6); k.goud -= g; k.n -= n; if (k.huis === 0 || k.naar === this.r.thuis.id) this.w.meld('let', 'zwaard', `Struikrovers bij ${p.naam}`, `Een wagen verloor ${this.lading(g, n, k.g)}. Waar onrust is, zijn de wegen niet veilig.`, this.plek(k)); } return true;
  }
  /** Lading in gewone woorden. */
  lading(goud: number, n: number, g: Goed | null) { const a = n && g ? `${Math.round(n)} ${GOEDEREN[g].naam.toLowerCase()}` : '', b = goud >= 1 ? `${Math.round(goud)} goud` : ''; return a && b ? `${a} en ${b}` : a || b || 'niets'; }
  waarde(k: Konvooi) { return k.goud + (k.g ? k.n * GOEDEREN[k.g].prijs : 0); }
  private weg_(k: Konvooi) { this.konvooien = this.konvooien.filter(q => q !== k); this.versie++; }
  private beslag(k: Konvooi, p: Provincie) { const u = this.r.huizen[p.eigenaar]; if (u) { if (u.id) u.goud = Math.min(2600, (u.goud ?? 0) + this.waarde(k)); else this.w.ontvang('Krijgsbuit', this.waarde(k) * .7); } if (k.huis === 0) this.w.meld('let', 'zwaard', `Beslag in ${p.naam}`, `${u?.naam ?? 'De vijand'} hield onze wagen aan: ${this.lading(k.goud, k.n, k.g)} kwijt.`, this.plek(k)); this.weg_(k); }
  /** Een vijandelijk leger langs de weg, of oorlogsschepen in het vaarwater: weg lading. Eigen troepen in de buurt houden ze op afstand. */
  private rover(k: Konvooi, L: { l: Leger; p: V2 }[]): boolean {
    const o = this.r.o, q = this.plek(k), R = k.zee ? 400 : 165; let dader: Leger | null = null, bij = q as V2; for (const { l, p } of L) { if (l.vloot !== k.zee || Math.abs(p.x - q.x) > R || Math.abs(p.z - q.z) > R || Math.hypot(p.x - q.x, p.z - q.z) > R) continue; if (l.huis === k.huis || o.isVriend(l.huis, k.huis)) return false; if (!dader && o.isVijand(l.huis, k.huis)) { dader = l; bij = p; } } if (!dader) return false; /* Wie zelf een vijand naast zich heeft, komt niet aan roven toe. */ for (const { l, p } of L) if (l.vloot === k.zee && l !== dader && (l.huis === k.huis || o.isVriend(l.huis, k.huis)) && Math.hypot(p.x - bij.x, p.z - bij.z) < R) return false; const buit = this.waarde(k), T = this.lading(k.goud, k.n, k.g), H = this.r.huizen; if (this.geroofd.length > 20) this.geroofd.shift(); this.geroofd.push({ x: q.x, z: q.z, tel: this.w.tel });
    if (k.g === 'graan' || k.g === 'vis') dader.mond = Math.min(6, (dader.mond ?? 2) + 1); if (dader.huis === 0) { this.w.ontvang('Krijgsbuit', Math.round(buit * .7)); this.w.meld('goed', k.zee ? 'schip' : 'goud', k.zee ? 'Koopvaarder gekaapt' : 'Karavaan buitgemaakt', `${dader.naam} nam ${T} van ${H[k.huis].naam}.`, q); } else H[dader.huis].goud = Math.min(2600, (H[dader.huis].goud ?? 0) + buit * .7);
    if (k.huis === 0) this.w.meld('gevaar', k.zee ? 'schip' : 'zwaard', k.zee ? 'Koopvaarder gekaapt' : 'Karavaan overvallen', `${H[dader.huis].naam} roofde ${T}. Zet troepen langs de weg.`, q); else if (dader.huis && k.naar === this.r.thuis.id) this.w.meld('let', k.zee ? 'schip' : 'zwaard', 'Een koopman haalde onze markt niet', `${H[dader.huis].naam} roofde ${T} onderweg vanuit ${this.P[k.van].naam}.`, q); o.score(dader.huis, k.huis, 1); this.weg_(k); return true;
  }
  /** Nergens meer heen: de lading blijft liggen waar ze is. */
  private stranden(k: Konvooi) { const p = this.P[k.hier]; if (k.g && !this.isThuis(p.id) && !p.zee) this.h[p.id].v[k.g as Waar] += k.n; if (k.goud && !p.zee) this.h[p.id].kist += k.goud; if (k.huis === 0) this.w.meld('let', 'brief', `Wagen gestrand in ${p.naam}`, `De weg naar ${this.P[k.naar].naam} is afgesneden.`, this.plek(k)); this.weg_(k); }

  private aankomst(k: Konvooi) {
    const p = this.P[k.naar], thuis = this.isThuis(p.id), w = this.w, H = this.h[p.id], r = this.r; if (k.soort === 'proviand') { const l = r.o.legers.find(q => q.id === k.leger); if (l && l.prov !== k.hier && k.wacht < 5) { k.wacht++; this.omleiden(k); if (k.pad.length) return; } if (l && l.prov === k.hier) { l.mond = Math.min(6, (l.mond ?? 0) + k.n / Math.max(.4, r.pv.eet(l))); if (l.huis === 0) w.meld('info', 'brood', `Proviand voor ${l.naam}`, `${Math.round(k.n)} wagens eten uit ${this.P[k.van].naam}.`); } else if (!thuis) H.v.graan += k.n; this.weg_(k); return; }
    if (this.dicht(p)) { k.pad = [p.id]; k.hier = k.van === p.id ? k.hier : k.van; this.stranden(k); return; }
    /* Wie al onderweg was toen de grens dichtging, mag er evengoed niet in: de lading gaat mee terug en er wordt niets verdiend. */ if (k.huis !== p.eigenaar && p.eigenaar >= 0 && this.waaromNiet(k.huis, p.eigenaar) === 'embargo') { if (k.g && k.n) { if (this.isThuis(k.van)) w.stop(k.g, k.n); else if (this.h[k.van]) this.h[k.van].v[k.g as Waar] += k.n; } this.weg_(k); return; }
    if (k.g && k.n) { if (thuis) w.stop(k.g, k.n); else H.v[k.g as Waar] += k.n; } if (k.soort === 'levering') { if (thuis) { if (k.goud) w.ontvang('Provincies', k.goud); } else { const u = r.huizen[p.eigenaar]; if (u) u.goud = Math.min(2600, (u.goud ?? 0) + k.goud); } }
    if (k.prijs) { let b = k.prijs; if (thuis) w.betaal('Inkoop', b); else { b = Math.min(b, H.kist + 40); H.kist = Math.max(0, H.kist - b); } if (this.isThuis(k.van)) w.ontvang('Export', b); else this.h[k.van].kist += b; } const e = p.eigenaar; if (k.huis !== e && e >= 0) this.ruil(k.huis, e, this.waarde(k) + k.prijs * .5);
    if (k.soort === 'reis' && thuis) { w.ontvang('Handelsreizen', k.goud * w.mult.handel); this.naarHuis(k); } this.weg_(k);
  }
  /** De koopman gaat met onze waren terug. */
  private naarHuis(k: Konvooi) { let g: Waar | null = null, n = 0; for (const q of WAREN) { const o = Math.min(36, this.over(this.r.thuis, q)); if (o > 5 && (!g || o * GOEDEREN[q].prijs > n * GOEDEREN[g].prijs)) { g = q; n = Math.floor(o); } } const t = this.r.thuis.id, w = this.weg(t, k.van, k.huis); if (!w) return; if (g) { this.pak(this.r.thuis, g, n); this.w.ontvang('Export', n * GOEDEREN[g].prijs * .9); } this.vertrek({ soort: 'reis', huis: k.huis, van: t, naar: k.van, pad: w.pad, zee: w.zee, g, n, goud: 0, prijs: 0, terug: true }); }
  /** Zaken doen schept een band, ook tussen de andere huizen. */
  private ruil(a: number, b: number, waarde: number) { this.om[a][b] += waarde; this.om[b][a] += waarde; const o = this.r.o, H = this.r.huizen, d = Math.min(1, .25 + waarde / 160); if (!a || !b) { const h = H[a || b]; if (h.relatie < 70) h.relatie += d * .8; } else o.onder[a][b] = o.onder[b][a] = Math.min(60, o.onder[a][b] + d); }
  /** Deel van de buitenlandse handel van h dat met q loopt, 0 tot 1. */
  aandeel(h: number, q: number) { const R = this.om[h]; if (!R) return 0; let s = 160; for (const v of R) s += v; return R[q] / s; }
  private maand() { for (const [k, v] of this.stroom) if (v < 1) this.stroom.delete(k); else this.stroom.set(k, v * .88); this.om.forEach((q, a) => { for (let i = 0; i < q.length; i++) q[i] *= a !== i && this.waaromNiet(a, i) ? .84 : .93; }); this.reizen(); }

  // ─── Bewaren ───
  naarJson() { const f = (n: number) => +n.toFixed(1); return { bouwt: 2, h: this.h.map(q => q ? [WAREN.map(g => f(q.v[g])), f(q.kist), q.tol, +q.gevuld.toFixed(2), +q.eten.toFixed(2), q.heer, q.sinds, q.weg, q.nu, q.opstand ? 1 : 0] : null), k: this.konvooien.map(k => ({ ...k, t: +k.t.toFixed(4) })), stroom: [...this.stroom].map(([k, v]) => [k, f(v)] as [string, number]), om: this.om.map(q => q.map(Math.round)), volg: this.volg, schaal: this.schaal }; }
  vanJson(j: ReturnType<Handel['naarJson']> | undefined) { this.lijnen.clear(); this.ankers.clear(); this.geenWeg.clear(); this.om = []; this.h = []; this.stroom.clear(); this.konvooien = []; if (!j) { this.begin(true); return; } j.h.forEach((q, i) => { if (!q) return; const [v, kist, tol, gevuld, eten, heer, sinds, weg, nu, op] = q as [number[], number, number, number, number, number, number, number, number, number]; const L = leeg(); WAREN.forEach((g, n) => { L[g] = v[n] ?? 0; }); this.h[i] = { v: L, kist, tol, gevuld, eten, heer, sinds, weg, nu, opstand: !!op }; }); this.konvooien = j.k; this.stroom = new Map(j.stroom); this.om = j.om; this.volg = j.volg; this.schaal = j.schaal; this.verdeel(); if ((j.bouwt ?? 0) < 2) this.ijk(); /* een spel van voor de echte bouwprijzen of van voor de echte akkers */ }
}
const OOGST = [.55, .5, .5, .6, .8, 1, 1.5, 1.9, 1.8, 1.3, .85, .7];

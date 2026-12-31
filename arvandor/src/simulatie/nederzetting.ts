import { Continent, Zetel } from '../core/continent';
import { Gebouw, GebouwType, STANDEN, info } from '../core/gebouwen';
import type { Goed } from '../core/goederen';
import { Kaart } from '../core/kaart';
import { Blok, Kavel, lokaal, overlap } from '../core/kavels';
import { V2, clamp, dist2, puntInPolygoon } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { VOLKEN, VOLKLIJST } from '../core/volk';
import { Wegennet } from '../core/wegen';
import { zoekPlek } from './steden';
import { Muur, Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// NEDERZETTINGEN: de stadjes van de andere provincies, in hetzelfde landschap als de hoofdstad
// Elk stadje is een kleine Wereld op dezelfde Kaart. Daardoor kan er gewoon in gevochten worden
// en tekent het beeld hem met dezelfde gebouwen, muren en straten als de eigen stad.
// Een stadje groeit in stappen: huis, straat, kazerne, muur. Wie dezelfde stappen in dezelfde volgorde
// herhaalt krijgt precies hetzelfde stadje; daarom hoeft alleen het rijtje stappen bewaard te worden.
// ════════════════════════════════════════════════════════════════════════════════════

/** De grote kaart, gezien vanuit een stadje: andere burchtheuvel, eigen grenzen. De grond en het bos blijven zoals ze zijn. */
function plaatselijk(K: Kaart, x: number, z: number, r: number): Kaart { return Object.create(K, { burcht: { value: { x, z } }, buiten: { value: (px: number, pz: number, m = 0) => Math.hypot(px - x, pz - z) < r - m ? null : 'Buiten de stad' }, bewerk: { value: () => {} }, zetBos: { value: () => 0 }, vuil: { value: null, writable: true }, bosVuil: { value: [], writable: true } }) as Kaart; }
/** Kale wereld zonder gebouwen: open zee, of een veld ver van alles. */
export const leegLand = (K: Kaart, x: number, z: number, r = 900) => new Wereld(K.seed, null, K.land, plaatselijk(K, x, z, r));

/** Aan welke kant van de weg de boerderijen liggen; aan de andere kant is plaats voor een legerkamp. */
export const boerenkant = (seed: number, prov: number) => new Rng((prov + seed) * 77).kans(.5) ? 1 : -1;
/** De stappen waarin een stadje groeit, met prijs en bouwtijd in maanden. */
export const BOUWSTAPPEN: Record<string, { naam: string; goud: number; duur: number }> = {
  h: { naam: 'een woonhuis', goud: 22, duur: .7 }, u: { naam: 'een groter huis', goud: 36, duur: .6 }, s: { naam: 'een nieuwe straat', goud: 40, duur: .3 }, b: { naam: 'een boerderij', goud: 65, duur: 1 }, M: { naam: 'een marktplein', goud: 95, duur: 1 }, k: { naam: 'een kerk', goud: 260, duur: 3 }, a: { naam: 'een werkplaats voor ambachten', goud: 45, duur: .9 }, d: { naam: 'een bedrijf voor grondstoffen', goud: 80, duur: 1.1 }, p: { naam: 'een waterput', goud: 25, duur: .4 },
  t: { naam: 'een wachttoren', goud: 85, duur: 1 }, z: { naam: 'een kazerne', goud: 230, duur: 2 }, y: { naam: 'een schietbaan', goud: 160, duur: 1.4 }, r: { naam: 'een stoeterij', goud: 230, duur: 1.8 }, w: { naam: 'een belegeringswerkplaats', goud: 260, duur: 1.8 }, f: { naam: 'een vesting', goud: 170, duur: 1.5 },
};
for (const v of VOLKLIJST) BOUWSTAPPEN[VOLKEN[v].stap] = { naam: `een ${info(VOLKEN[v].gebouw).naam.toLowerCase()}`, goud: 420, duur: 3 };
/** Huizen per stand, afgelezen uit het rijtje stappen: voor de markt er is bouwt men hutten, daarna ambachtshuizen. */
export function huizenIn(rij: string, groot: boolean): number[] { const n = [0, 0, 0, 0], top = groot ? 3 : 2; let markt = 0; for (const c of rij) if (c === 'h') n[markt]++; else if (c === 'M') markt = 1; else if (c === 'u') { const s = n.findIndex((k, i) => k > 0 && i < top); if (s >= 0) { n[s]--; n[s + 1]++; } } return n; }
/** Zoveel mensen kunnen er wonen: dezelfde maat per huis als in de eigen stad. */
export const plaatsIn = (rij: string, groot: boolean) => huizenIn(rij, groot).reduce((s, k, i) => s + k * STANDEN[i].bewoners, 0);
/** Meer woonhuizen passen er niet in een stadje. */
export const MAXHUIZEN = { klein: 58, groot: 84 };
const AMBACHT: GebouwType[] = ['smidse', 'bakkerij', 'weverij', 'brouwerij', 'timmerwerf'], GOED: Partial<Record<Goed, GebouwType>> = { hout: 'houthakker', steen: 'steengroeve', ijzer: 'ijzermijn', graan: 'graanschuur', wol: 'schaapskooi', vis: 'pakhuis' };
/** Grote gebouwen met een vaste, vrijgehouden plek. */
const VAST: [string, GebouwType, number, number, number, boolean][] = [['k', 'kerk', -60, 62, 130, true], ['M', 'markt', 30, 90, 120, true], ['z', 'kazerne', -70, 20, 130, true], ['y', 'schietbaan', 150, 178, 170, false], ['r', 'stal', 70, 30, 130, true], ['w', 'werkplaats', 110, 178, 190, false]];
export class Stadje {
  readonly w: Wereld; /** De stappen die al gezet zijn. */ gedaan = ''; private binnen: V2[] = []; private muur: Muur | null = null; private dicht: Blok[] = []; private plek = new Map<string, { t: GebouwType; x: number; z: number; rot: number }>(); private straten: V2[][] = []; /** Straten die nog komen: die grond blijft vrij. */ private komt: Blok[][] = []; private bezig: { G: Gebouw[]; van: number; muur: boolean } | null = null; private rx: number; private mid: V2; private zij: 1 | -1; private rij: { v: string; l: Kavel[] } = { v: '', l: [] }; private brand_: { g: Gebouw; t: number }[] = [];
  constructor(C: Continent, private q: Zetel, readonly groot: boolean, private goed: Goed, /** Staat daar iets van de speler? */ vreemd: (b: Blok) => string | null) {
    const s = q.prov + C.kaart.seed, w = this.w = new Wereld((C.kaart.seed * 131 + q.prov * 17) >>> 0, null, C.kaart.land, plaatselijk(C.kaart, q.x, q.z, 760)), P = (x: number, z: number) => C.bij(q, x, z), mz = 22, r = new Rng(s * 77); w.vrijOntgrendeld = true; this.zij = r.kans(.5) ? 1 : -1; this.mid = P(0, mz); w.zet('kasteel', q.x, q.z, q.rot, 0, 1, 0);
    let rx = this.rx = groot ? 136 : 124; const rz = groot ? 118 : 108, ring = (f: number, a: number) => P(Math.sin(a) * rx * f, mz + Math.cos(a) * rz * f), boog = (f: number, van: number, tot: number, n: number) => { const p: V2[] = []; for (let i = 0; i <= n; i++) p.push(ring(f, van + (tot - van) * i / n)); return p; }, leg = (p: V2[], t: 'weg' | 'pad') => w.legWeg(p, t, true);
    leg(Wegennet.lijn(P(0, 34), P((hash01(s, 1) - .5) * 26, 90), P(0, q.r + 64)), 'weg'); const b1 = boog(.64, -1.75, 1.75, 22); leg(b1, 'weg'); this.straten = [boog(.86, -1 - hash01(s, 2) * .4, 1 + hash01(s, 3) * .4, 14), [b1[4], ring(.84, -1.3)], [b1[18], ring(.84, 1.3)], [b1[22], ...boog(.64, 2.0, 4.28, 15), b1[0]]];
    // De muur wordt nu al uitgezet, zodat er later niemand in de weg staat. Hij komt pas in beeld als hij gebouwd wordt.
    for (const f of [1, .97, 1.03, .94]) { rx = this.rx * f; const m: V2[] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + .2; m.push(ring(1 + .05 * Math.sin(a * 3 + s), a)); } this.binnen = m; if (w.legMuur(m, true, true).ok) break; } this.muur = w.muren.pop() ?? null; const strook = (a: V2, b: V2, d: number): Blok => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: dist2(a, b), d });
    this.binnen.forEach((a, i) => this.dicht.push(strook(a, this.binnen[(i + 1) % 16], 7))); if (this.muur) for (const g of w.muurDelen(this.muur).poorten) this.dicht.push({ x: g.x, z: g.z, rot: g.rot, b: 19, d: 38 }); this.dicht.push({ x: q.x, z: q.z, rot: q.rot, b: 69, d: 61 }); /* de burcht wordt nog groter */ w.muurVersie++;
    // Buiten de poort: een veldweg met boerderijen en een molen; aan de andere kant is plaats voor een legerkamp.
    const dw = q.r + 40, zij = this.zij; leg(Wegennet.lijn(P(0, dw), P(zij * 120, dw + 6 - 30 * r.next()), P(zij * 270, dw - 40 - 80 * r.next())), 'pad'); w.buurland = { raakt: (b, straat = true) => vreemd(b) ?? (straat && this.vrij(b) ? 'Vrijgehouden' : null), weg: () => null, vrij: b => this.vrij(b) };
    this.komt = this.straten.map(l => l.slice(1).map((b, i) => strook(l[i], b, 6.5))); this.zet('put', 20, 72, 90, true); this.zet('kapel', 34, 60, 110, true); this.zet('herberg', 44, 66, 120, true); this.zet('boerderij', zij * 215, dw - 30, 150, false); this.zet('molen', zij * 250, dw, 160, false);
    for (const [k, t, x, z, R, in_] of VAST) { const p = this.zoek(t, in_ ? x : x * zij, z, R, in_) ?? (in_ ? this.zoek(t, zij * 120, dw, 190, false) : null); if (!p) continue; this.plek.set(k, { t, ...p }); const m = w.maten(t), b: Blok = { ...p, b: m.b, d: m.d }; this.dicht.push(b); w.kavels.ruim(b); } this.rust();
  }
  private P(x: number, z: number): V2 { const c = Math.cos(this.q.rot), s = Math.sin(this.q.rot); return { x: this.q.x + x * c + z * s, z: this.q.z - x * s + z * c }; }
  private in(p: V2) { return puntInPolygoon(p, this.binnen); }
  /** Buiten de muur mag alleen aan de boerenkant gebouwd worden, op droge grond. */
  private uit(p: V2) { return !this.in(p) && dist2(p, this.mid) > this.rx + 26 && this.w.kaart.hoogte(p.x, p.z) > 1.3 && lokaal({ ...this.q, b: 0, d: 0 }, p.x, p.z)[0] * this.zij > 18; }
  private zoek(t: GebouwType, x: number, z: number, r: number, in_: boolean) { return zoekPlek(this.w, t, this.P(x, z), r, p => in_ ? this.in(p) : this.uit(p)); }
  private zet(t: GebouwType, x: number, z: number, r: number, in_: boolean, v = 1) { const p = this.zoek(t, x, z, r, in_); return p ? this.neer(t, p, v) : null; }
  private neer(t: GebouwType, p: { x: number; z: number; rot: number }, v: number) { const g = this.w.zet(t, p.x, p.z, p.rot, 0, v); this.w.kavels.ruim(this.w.blok(g)); return g; }
  /** Vrijgehouden grond: de muur, het poortplein, de grote gebouwen en de straten die nog komen. */
  private vrij(b: Blok) { return this.dicht.some(d => overlap(b, d, .2)) || this.komt.some(l => l.some(d => overlap(b, d, .2))); }
  private rust() { this.w.gebeurtenissen.length = 0; this.w.meldingen.length = 0; }
  /** Vrije kavels, van de hoofdstraat naar buiten; langs de weg buiten de poort staat hier en daar een huis. */
  private kavels() { const w = this.w, v = `${w.kavels.versie}`; if (this.rij.v !== v) { const c = this.P(0, 74), D = (k: Kavel) => dist2(k, c) / this.rx + hash01(k.id, 5) * .6 + (this.in(k) ? 0 : .5); this.rij = { v, l: [...w.kavels.alle.values()].filter(k => hash01(k.id, 9) < .95 && (this.in(k) || (hash01(k.id, 8) < .34 && dist2(k, this.mid) > this.rx + 12)) && !this.vrij(k)).map(k => ({ k, d: D(k) })).sort((a, b) => a.d - b.d || a.k.id - b.k.id).map(q => q.k) }; } return this.rij.l.filter(k => !k.gebouw && w.kavels.alle.has(k.id)); }
  private tel(s: string) { let n = 0; for (const c of this.gedaan) if (c === s) n++; return n; }
  /** Zet één stap; met v < 1 blijft het een bouwplaats tot `vorder` hem afmaakt. Lukt het niet, dan telt de stap wel, maar is er niets te zien. */
  stap(s: string, v = 1): boolean {
    this.vorder(1); const w = this.w, G: Gebouw[] = [], n = this.tel(s), v0 = Math.max(.02, v), voeg = (g: Gebouw | null) => { if (g) G.push(g); }; let muur = false, van = 0, anders = false;
    if (s === 'h') { for (const k of this.kavels()) { if (w.buurland?.raakt({ x: k.x, z: k.z, rot: k.rot, b: k.b, d: k.d }, false)) continue; k.zone = 'wonen'; const g = w.bouwOp(k, 'huis', v0, this.gedaan.includes('M') ? 1 : 0); if (g) { G.push(g); break; } } }
    else if (s === 'u') { const H = [...w.gebouwen.values()].filter(g => g.type === 'huis' && g.staat === 'klaar' && g.stand < (this.groot ? 3 : 2) && (g.stand < 2 || (w.kavels.alle.get(g.kavel)?.b ?? 0) > 6.4)).map(g => ({ g, d: g.stand * 1.1 + dist2(g, this.mid) / this.rx + hash01(g.id, 31) * .5 })).sort((a, b) => a.d - b.d || a.g.id - b.g.id)[0]; if (H) { w.verhoog(H.g); van = .15; G.push(H.g); } }
    else if (s === 's') { const p = this.straten[n]; if (p) { this.komt[n] = []; anders = w.legWeg(p, 'weg', true).ok; } } else if (s === 'a') { for (const k of this.kavels()) { if (!this.in(k)) continue; const g = w.bouwOp(k, AMBACHT[(n + this.q.prov) % AMBACHT.length], v0); if (g) { G.push(g); break; } } }
    else if (s === 'b') voeg(this.zet('boerderij', this.zij * (n % 2 ? 250 : 130), this.q.r + 30, 190, false, v0)); else if (s === 'd') { const t = GOED[this.goed] ?? 'pakhuis'; voeg(this.zet(t, this.zij * 180, this.q.r + 30, 210, false, v0) ?? this.zet('pakhuis', 60, 92, 130, true, v0)); }
    else if (s === 't') voeg(this.zet('wachttoren', n % 2 ? -76 : 76, 78, 120, true, v0)); else if (s === 'p') voeg(this.zet(n % 2 ? 'put' : 'fontein', n % 2 ? -60 : 8, 70, 120, true, v0));
    else if (s === 'f') { if (n === 0) { voeg(this.zet('wachttoren', -16, this.q.r - 26, 60, true, v0)); voeg(this.zet('wachttoren', 20, this.q.r - 26, 60, true, v0)); } else if (n === 1 && this.muur) { this.muur.klaar = v0; w.muren.push(this.muur); w.muurVersie++; w.versie++; muur = true; } else if (n === 2) { const g = [...w.gebouwen.values()].find(q => q.type === 'kasteel')!; g.stand = 1; g.model = info('kasteel').modellen[1]; g.staat = 'bouw'; w.versie++; van = .04; G.push(g); } }
    else if (s >= '1' && s <= '6') { const t = VOLKEN[VOLKLIJST.find(v => VOLKEN[v].stap === s)!].gebouw; voeg(this.zet(t, 60, 60, 120, true, v0) ?? this.zet(t, this.zij * 200, this.q.r + 30, 260, false, v0)); }
    else { const p = this.plek.get(s); if (p && !n) voeg(this.neer(p.t, p, v0)); }
    this.gedaan += s; this.bezig = { G, van, muur }; this.rust(); if (v >= 1) this.vorder(1); else this.vorder(v); return anders || muur || !!G.length;
  }
  /** Hoe ver de laatste stap is, van 0 tot 1. */
  vorder(v: number) {
    const b = this.bezig, w = this.w; if (!b) return; for (const g of b.G) { if (g.staat !== 'bouw' && v < 1) continue; g.voortgang = clamp(b.van + (1 - b.van) * v, .02, 1); if (v >= 1) g.staat = 'klaar'; } if (b.muur && this.muur) { const k = Math.floor((this.muur.klaar ?? 1) * 24); this.muur.klaar = v; if (Math.floor(v * 24) !== k) { w.muurVersie++; w.versie++; } if (v >= 1) { this.muur.klaar = undefined; w.muurVersie++; } } if (v >= 1) { this.bezig = null; w.versie++; }
  }
  /** Er wordt nu gebouwd: hier staan de steigers. */ get plaats(): V2 | null { const g = this.bezig?.G[0]; return g ? { x: g.x, z: g.z } : this.bezig?.muur ? this.binnen[0] : null; }
  /** Bij een plundering gaat een deel van de huizen in vlammen op; daarna worden ze weer opgebouwd. */
  brand(deel: number) { const w = this.w; for (const g of w.gebouwen.values()) if (g.type === 'huis' && g.staat === 'klaar' && hash01(g.id, 71, this.gedaan.length) < deel && this.brand_.length < 14) { g.staat = 'brand'; g.vuur = .8; this.brand_.push({ g, t: 0 }); } w.versie++; }
  tik(dt: number) { if (!this.brand_.length) return; for (const b of this.brand_) { const g = b.g; b.t += dt * (.7 + hash01(g.id, 72) * .6); if (g.staat === 'brand') { g.vuur = clamp(.9 - b.t / 340, .1, 1); if (b.t > 260) { g.staat = 'bouw'; g.vuur = 0; g.voortgang = .06; this.w.versie++; } } else { g.voortgang = Math.min(1, .06 + (b.t - 260) / 900); if (g.voortgang >= 1) { g.staat = 'klaar'; this.w.versie++; } } } this.brand_ = this.brand_.filter(b => b.g.staat !== 'klaar'); }
}

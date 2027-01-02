import { Gebouw, GebouwType, opKade } from '../core/gebouwen';
import { naarWereld } from '../core/kavels';
import { clamp } from '../core/math';
import { hash01 } from '../core/rng';
import { WEGEN } from '../core/wegen';
import type { Provincie, Rijk } from './rijk';
import { STANDLIJST } from './standen';
import { Figuur, Staander, soldaatZaad, voorkant } from './straat';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// TAFERELEN: wat er in de boeken staat, zie je op straat
// Uit de cijfers van een stad volgt een toestand (honger, werkloosheid, onrust, oorlog, feest, rouw …) en daaruit
// volgt wat er buiten staat en wie er samenkomt: een rij voor de bakker, krotten bij de poort, een woedende menigte
// voor de burcht, slingers over de straat. Het werkt voor de eigen stad en voor elke stad van een ander.
// Niets hier verandert de cijfers; wie op een tafereel klikt, leest waar het vandaan komt.
// ════════════════════════════════════════════════════════════════════════════════════
export type TafereelSoort = 'honger' | 'hout' | 'werkloos' | 'nood' | 'krotten' | 'soep' | 'oproer' | 'feest' | 'rouw' | 'oorlog' | 'pest' | 'vlaggen';
export interface Toestand {
  volk: number; /** Hoe vol de kramen liggen, 0 tot 1. */ koop: number; honger: number; werkloos: number; nood: number; krot: number; /** Vluchtelingen in een kamp voor de poort. */ kamp: number; onrust: number; boos: string; oorlog: string | null; beleg: boolean; pest: number; hulp: number; feest: string | null; /** Het feest is om een gewonnen stad of oorlog. */ zege: boolean; rouw: string | null;
  /** Hoe vol de schuren zijn, 0 tot 1. */ graan: number; hout: number; steen: number; waar: number; houtop: boolean; /** Huizen waarvan de vlag naast de onze hangt. */ vlaggen: number[]; /** Wie hier de baas is. */ huis: number; thuis: boolean;
}
/** Een los ding dat blijft staan zolang het tafereel duurt; `vlag` = de kleur van dat huis. */
export interface Ding { m: string; x: number; y: number; z: number; rot: number; s: number; zaad: number; vlag?: number }
export interface Tafereel { soort: TafereelSoort; x: number; z: number; r: number; icoon: string; kop: string; tekst: string; doe?: string; knop?: string }
/** Iemand in een tafereel. `nacht`: staat er ook als de stad slaapt. */
export type Volkje = Staander & { nacht?: boolean };
/** Een optocht die tussen twee gebouwen heen en weer trekt zolang het duurt. */
export interface Stoet { wat: 'rouw' | 'zege' | 'pest'; van: Gebouw; naar: Gebouw }
/** Wat een stad nu viert of betreurt. */
export interface Viering { soort: 'feest' | 'zege' | 'rouw'; reden: string; prov: number; tot: number }

const vol = (n: number, ruim: number) => clamp(Math.sqrt(Math.max(0, n) / Math.max(1, ruim)), 0, 1);
/** Hoe het er in onze hoofdstad voor staat. */
export function toestandThuis(w: Wereld, r: Rijk | null): Toestand {
  const s = w.stat, V = w.voorraad, O = s.opslag || 600, C = w.hh.vorig, klein = s.bewoners < 60, zonder = s.werklozen / Math.max(1, s.werkenden + s.werklozen), v = r?.viert(r.thuis.id), sd = r?.sd;
  const laag = sd?.actief ? [...STANDLIJST].sort((a, b) => sd.gunst[a] - sd.gunst[b])[0] : null, o1 = clamp((.42 - s.tevreden) / .2, 0, 1), o2 = laag ? clamp((27 - sd!.gunst[laag]) / 20, 0, 1) : 0, onrust = s.bewoners < 200 ? 0 : Math.max(o1, o2 * .9);
  const boos = onrust < .1 ? '' : o2 * .9 > o1 && laag ? sd!.kern(laag) : (L => L.length ? `Het meest hoor je: ${L.map(q => q.t.toLowerCase()).join(' en ')}.` : '')(w.hh.stemming(300).redenen.filter(q => q.n < -.5).slice(0, 2)), vij = r?.vorsten().filter(h => h.band === 'oorlog' && r.landen(h.id).length) ?? [];
  /* in mei en na de oogst viert men vanzelf, als er iets te vieren valt */ const mooi = w.beleid.feest > 0 && !vij.length && s.tevreden > .5 && s.voedselMnd > 1.2 && !w.pest && s.bewoners > 120, jaar = mooi && w.maand === 4 ? 'mei is begonnen' : mooi && w.maand === 9 && w.oogstJaar > 0 ? 'de oogst is binnen' : w.beleid.feest > 1 && mooi && w.maand === 0 ? 'het hof onthaalt de stad op nieuwjaar' : null;
  return {
    volk: s.bewoners, koop: clamp(.12 + .55 * clamp(s.voedselMnd / 1.6, 0, 1) + .33 * clamp((w.hh.koopkracht - .55) / .5, 0, 1), 0, 1), honger: klein ? 0 : clamp((1.2 - s.voedselMnd) / 1.2, 0, 1), werkloos: s.bewoners < 300 ? 0 : zonder, nood: C.gezinnen ? C.klas[0] / C.gezinnen : 0, krot: s.bewoners < 500 ? 0 : clamp(Math.max((zonder - .17) / .25, C.gezinnen ? C.uitgezet / C.gezinnen * 14 : 0, r?.tf.kamp ? .9 : 0), 0, 1), kamp: r?.tf.kamp?.n ?? 0,
    onrust: r?.beleg ? 0 : onrust, boos, oorlog: vij.length ? vij.map(h => h.naam).join(' en ') : null, beleg: !!r?.beleg, pest: w.pest, hulp: w.beleid.hulp, feest: v?.soort === 'feest' || v?.soort === 'zege' ? v.reden : v || r?.beleg ? null : jaar, zege: v?.soort === 'zege', rouw: v?.soort === 'rouw' ? v.reden : null,
    graan: vol(V.graan + V.meel + V.brood, O * 1.6), hout: vol(V.hout, O), steen: vol(V.steen, O), waar: vol(V.laken + V.gereedschap + V.bier + V.wol + V.ijzer, O * 1.5), houtop: V.hout < 12 && s.bewoners > 90, vlaggen: r ? r.vorsten().filter(h => (h.band === 'verbond' || h.band === 'handel' || h.leen === 0) && r.landen(h.id).length).map(h => h.id) : [], huis: 0, thuis: true,
  };
}
/** Hoe een andere stad ervoor staat, van ons of van een ander. */
export function toestandVan(r: Rijk, p: Provincie): Toestand {
  const H = r.h.h[p.id], e = Math.max(0, p.eigenaar), h = r.huizen[e], B = r.o.belegeraars(p), beleg = B.length > 0, v = r.viert(p.id), M = 200, zetel = h.hoofd === p.id, onrust = clamp((p.onrust - 34) / 38, 0, 1) * (beleg ? 0 : 1), w = r.w;
  const tegen = r.huizen.filter(q => q.id !== e && r.landen(q.id).length && r.o.isVijand(e, q.id)), koop = clamp(.08 + .45 * H.eten + .5 * p.welvaart, 0, 1) * (beleg ? .35 : 1), honger = clamp((.72 - H.eten) / .6, 0, 1), mooi = !tegen.length && !beleg && p.onrust < 30 && H.eten > .7 && w.maand === 4;
  return {
    volk: p.bevolking, koop, honger, werkloos: 0, nood: clamp((.36 - p.welvaart) / .3, 0, 1) * .4, krot: clamp((.33 - p.welvaart) / .22, 0, 1), kamp: 0, onrust, boos: onrust > .1 ? r.st.kern(p) : '', oorlog: tegen.length ? tegen.slice(0, 2).map(q => q.naam).join(' en ') : null, beleg, pest: 0, hulp: 0, feest: v?.soort === 'feest' || v?.soort === 'zege' ? v.reden : v ? null : mooi ? 'mei is begonnen' : null, zege: v?.soort === 'zege', rouw: v?.soort === 'rouw' ? v.reden : null,
    graan: vol(H.v.graan + H.v.vis, M * 1.5), hout: vol(H.v.hout, M), steen: vol(H.v.steen, M), waar: vol(H.v.laken + H.v.wol + H.v.gereedschap + H.v.ijzer, M * 1.5), houtop: false, vlaggen: zetel && e > 0 && h.leen === 0 ? [0] : [], huis: e, thuis: false,
  };
}

const VERZET = ['man', 'man', 'vrouw', 'man', 'vrouw'] as Figuur[], STADS = ['man', 'vrouw', 'vrouw', 'man', 'kind'] as Figuur[];
/** Wapenkleur van een huis in het zaad van een soldaat; die van ons heeft een vaste plek. */
export const wachtZaad = (huis: number, i: number) => soldaatZaad(huis ? (huis * .19 + .07) % 1 : .3, i);

export class Taferelen {
  T: Toestand; dingen: Ding[] = []; mensen: Volkje[] = []; lijst: Tafereel[] = []; stoet: Stoet | null = null; /** Gaat omhoog als er iets anders staat. */ versie = 0; private sl = ''; private vast: Record<string, number> = {}; private ds = '';
  constructor(readonly w: Wereld, private meet: () => Toestand, /** Zaaigetal, zodat elke stad haar eigen plekken kiest. */ private z = 0) { this.T = meet(); }
  /** Kijkt om de paar tellen of er iets veranderde; kleine schommelingen laten alles staan waar het stond. */
  stap(): boolean {
    const T = this.T = this.meet(), F = this.vast, n = (k: string, v: number, s = .1) => { if (F[k] === undefined || Math.abs(F[k] - v) > s * .75 || (!v !== !F[k] && (v < .02 || v > .05))) F[k] = Math.round(v / s) * s; return F[k]; };
    T.koop = n('koop', T.koop, .15); T.honger = n('honger', T.honger, .15); T.werkloos = n('werkloos', T.werkloos, .05); T.nood = n('nood', T.nood, .08); T.krot = n('krot', T.krot, .15); T.onrust = n('onrust', T.onrust, .15); T.pest = n('pest', T.pest, .2); T.graan = n('graan', T.graan, .17); T.hout = n('hout', T.hout, .17); T.steen = n('steen', T.steen, .17); T.waar = n('waar', T.waar, .17);
    const s = [T.koop, T.honger, T.werkloos, T.nood, T.krot, T.onrust, T.pest, T.graan, T.hout, T.steen, T.waar].map(q => q.toFixed(2)).join() + `|${T.kamp ? 'k' : ''}${T.oorlog}${T.beleg ? 1 : 0}${T.houtop ? 1 : 0}${T.hulp}|${T.feest}|${T.rouw}|${T.vlaggen.join()}|${T.huis}|${this.w.versie}|${this.w.net.versie}|${this.w.muurVersie}`; if (s === this.sl) return false; this.sl = s; this.bouw(); const ds = `${this.dingen.map(d => `${d.m}${d.x.toFixed(1)},${d.z.toFixed(1)},${d.vlag ?? ''}`).join()}|${this.mensen.length}|${this.lijst.map(t => t.soort + t.tekst).join()}|${T.koop}${T.feest}|${this.stoet?.wat}`; /* vaak staat alles er nog net zo */ if (ds === this.ds) return false; this.ds = ds; this.versie++; return true;
  }
  /** Het tafereel op of vlak bij dit punt. */
  bij(x: number, z: number, ruim = 0): Tafereel | null { let b: Tafereel | null = null, bd = 1e9; for (const t of this.lijst) { const d = Math.hypot(t.x - x, t.z - z) - t.r; if (d < ruim && d < bd) { bd = d; b = t; } } return b; }

  // ─── Hulp bij het neerzetten ───
  private perType = new Map<GebouwType, Gebouw[]>();
  private L(...t: GebouwType[]) { return t.flatMap(q => this.perType.get(q) ?? []); }
  private m(g: Gebouw) { return this.w.maten(g.type, g.model); }
  private h(a: number, b = 0) { return hash01(a + 11, b + 3, this.z); }
  /** Plek voor de deur: `lx` opzij, `uit` meter van de gevel. */
  private voor(g: Gebouw, lx: number, uit: number) { this.hof = g; return naarWereld(g, lx, (voorkant(g, this.m(g).d) + uit) * (opKade(g.type) ? -1 : 1)); }
  /** Het gebouw waar we voor de deur staan: op zijn voorhof mag je staan, ook al hoort dat bij het erf. */ private hof: Gebouw | null = null;
  private kijk(g: Gebouw) { return g.rot + (opKade(g.type) ? Math.PI : 0); }
  /** Is hier plaats voor iets met straal r? `straat` = het mag ook op de weg staan. */
  private vrij(x: number, z: number, r: number, straat = false) {
    /* op de markt staan er kramen, daar past alleen een mens tussen */ const w = this.w, K = w.kaart; if (K.hoogte(x, z) < 1.4 || K.helling(x, z) > .3) return false; if (!straat) { const q = w.net.wegBij({ x, z }, 4 + r); if (q && q.d < WEGEN[q.weg.type].b / 2 + r + .1) return false; } const b = { x, z, rot: 0, b: r * 2, d: r * 2 };
    return !w.botst(b, this.hof?.id ?? 0, .1) && !(w.muren.length && w.muurRaakt(b, 2.4)) && !this.dingen.some(d => Math.abs(d.x - x) + Math.abs(d.z - z) < r + 1 && d.m !== 'd-slinger');
  }
  private zet(m: string, x: number, z: number, rot: number, s = 1, vlag?: number) { this.dingen.push({ m, x, y: this.w.kaart.hoogte(x, z), z, rot, s, zaad: this.h(Math.round(x * 3), Math.round(z * 3)), vlag }); }
  /** Zet het alleen neer als er plaats is. */
  private past(m: string, x: number, z: number, rot: number, r: number, s = 1, straat = false) { if (!this.vrij(x, z, r, straat)) return false; this.zet(m, x, z, rot, s); return true; }
  private sta(x: number, z: number, rot: number, figuur: Figuur, k: number, actief = 0, nacht = false, zaad = this.h(k, 41)) { if (this.mensen.some(m => Math.abs(m.x - x) + Math.abs(m.z - z) < .5)) return null; const w = this.w, op = w.gebouwOp({ x, z }); if (w.kaart.hoogte(x, z) < .8 || (op && op !== this.hof && op.type !== 'markt' && op.type !== 'plantsoen')) return null; const p: Volkje = { figuur, x, y: w.kaart.hoogte(x, z) + .06, z, rot, zaad, schaal: figuur === 'kind' ? .86 + zaad * .2 : .95 + zaad * .1, actief, nacht }; this.mensen.push(p); return p; }
  /** Een kring van mensen die met elkaar praten. */
  private kring(x: number, z: number, n: number, k: number, F: Figuur[], nacht = false) { const r = n < 3 ? .45 : .5 + n * .085, a0 = this.h(k) * 6.28; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.2832 + (this.h(k, i + 1) - .5) * .35; this.sta(x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI, F[Math.floor(this.h(k, i + 20) * F.length)], k * 31 + i, i % 4 === 3 ? 0 : 2, nacht); } }
  /** Een rij wachtenden langs de gevel, met het gezicht naar voren. */
  private rij(g: Gebouw, n: number, k: number, F: Figuur[], vanaf = 1.1) { const M = this.m(g), e = this.h(k) < .5 ? 1 : -1, R = this.kijk(g); let n0 = 0; for (let i = 0; i < n; i++) { const d = vanaf + i * .82 + (this.h(k, i) - .5) * .2, om = Math.max(0, d - M.b / 2 - 1.4), lx = e * (d - om), q = this.voor(g, lx, 1.25 + om + (this.h(k, i + 50) - .5) * .25); const R1 = om > 0 ? R + Math.PI : R - e * Math.PI / 2; if (this.sta(q.x, q.z, R1 + (this.h(k, i + 90) - .5) * .7, F[Math.floor(this.h(k, i + 20) * F.length)], k * 37 + i, this.h(k, i + 70) < .22 ? 2 : 0)) n0++; } return n0; }
  /** Zoekt voor dit gebouw een vrije plek van straal r, het dichtst bij de deur. */
  private plekje(g: Gebouw, r: number, k: number, straat = false) { const M = this.m(g); let best: { x: number; z: number } | null = null, bs = 1e9; for (let i = 0; i < 46; i++) { const lx = (this.h(k, i) - .5) * (M.b + 9), uit = r + .6 + this.h(k, i + 60) * 9, q = this.voor(g, lx, uit), s = uit + Math.abs(lx) * .35; if (s < bs && this.vrij(q.x, q.z, r, straat)) { bs = s; best = q; } } return best; }
  /** Plekken voor n mensen die zich om een deur verdringen: zo dicht mogelijk erbij, en niemand staat door een ander heen. */
  private drom(g: Gebouw, n: number, breed: number, van: number, tot: number, ruim = .95) { const P: { x: number; z: number; d: number }[] = [], S: { x: number; z: number }[] = []; for (let i = 0; i < n * 8; i++) { const lx = (this.h(i, 5) - .5) * breed, uit = van + this.h(i, 6) * (tot - van); P.push({ ...this.voor(g, lx, uit), d: Math.hypot(lx * .55, uit) }); } P.sort((a, b) => a.d - b.d); for (const q of P) { if (S.length >= n) break; if (S.some(s => Math.abs(s.x - q.x) + Math.abs(s.z - q.z) < ruim) || !this.vrij(q.x, q.z, .3, true)) continue; S.push(q); } return S; }
  private meldt(soort: TafereelSoort, x: number, z: number, r: number, icoon: string, kop: string, tekst: string, doe?: string, knop?: string) { this.lijst.push({ soort, x, z, r, icoon, kop, tekst, doe: this.T.thuis ? doe : undefined, knop: this.T.thuis ? knop : undefined }); }
  /** Binnenkant van een poort: +1 als de stad aan de kant van +z ligt. */
  private binnen(p: { x: number; z: number; rot: number }) { return this.w.binnenMuur(naarWereld(p, 0, 9)) ? 1 : -1; }

  // ─── Wat er nu te zien is ───
  private bouw() {
    const T = this.T, w = this.w; this.dingen = []; this.mensen = []; this.lijst = []; this.stoet = null; this.perType.clear(); for (const g of w.gebouwen.values()) if (g.staat === 'klaar') { let l = this.perType.get(g.type); if (!l) this.perType.set(g.type, l = []); l.push(g); }
    this.voorraad(); if (T.beleg) { if (T.honger > .1) this.honger(); this.verweer(); return; }
    if (T.feest) this.feest(T.feest); else if (T.rouw) this.rouw(T.rouw); if (T.pest > .05) this.pest(); if (T.onrust > .2) this.oproer(); if (T.honger > .1) this.honger(); if (T.oorlog) this.verweer(); if (T.krot > .1) this.krotten(); if (T.hulp && (T.nood > .05 || T.werkloos > .06 || T.honger > .1)) this.soep(); if (T.werkloos > .11) this.dagloners(); if (T.nood > .1) this.bedelaars(); if (T.houtop) this.houtop(); if (T.vlaggen.length) this.vlaggen();
  }
  /** Zakken, planken en balen op het erf: hoe voller de schuur, hoe meer er buiten staat. */
  private voorraad() {
    const T = this.T, leg = (g: Gebouw, v: number, soorten: string[], plekken: number, r = 1.15) => { const M = this.m(g), n = Math.round(v * plekken); let gelegd = 0; for (let i = 0; i < plekken * 2 && gelegd < n; i++) { const zij = i % 3 === 2, e = this.h(g.id, i) < .5 ? 1 : -1, q = zij ? naarWereld(g, e * (M.b / 2 + 1.5), (this.h(g.id, i + 9) - .5) * M.d * .7) : this.voor(g, (i % 2 ? 1 : -1) * (1.9 + this.h(g.id, i + 5) * Math.max(0, M.b / 2 - 2.2)), 1 + this.h(g.id, i + 7) * .5); const m = soorten[Math.floor(this.h(g.id, i + 21) * soorten.length)]; if (this.past(m, q.x, q.z, this.kijk(g) + (zij ? Math.PI / 2 : 0) + (this.h(g.id, i + 31) - .5) * .25, r * .8, m === 'houtstapel' ? .7 : .95)) gelegd++; } };
    for (const g of this.L('pakhuis').slice(0, 4)) { leg(g, T.hout, ['d-planken'], 2, 1.6); leg(g, T.waar, ['d-balen', 'kratten', 'vaten'], 4); leg(g, T.steen, ['stenen'], 2); } for (const g of this.L('graanschuur', 'molen').slice(0, 4)) leg(g, T.graan, ['d-zakken', 'd-zakken', 'd-manden'], g.type === 'molen' ? 2 : 5); for (const g of this.L('bakkerij').slice(0, 5)) leg(g, T.graan, ['d-zakken'], 2);
    for (const g of this.L('timmerwerf').slice(0, 3)) leg(g, T.hout, ['d-planken', 'd-planken', 'houtstapel'], 4, 1.6); for (const g of this.L('haven').slice(0, 2)) leg(g, T.waar, ['d-balen', 'vaten', 'kratten', 'd-zakken'], 7); for (const g of this.L('weverij').slice(0, 3)) leg(g, T.waar, ['d-balen'], 2); for (const g of this.L('steengroeve').slice(0, 2)) leg(g, T.steen, ['stenen'], 4); for (const g of this.L('houthakker').slice(0, 3)) leg(g, T.hout, ['houtstapel'], 4, 1.5);
  }
  private honger() {
    const T = this.T, k = [...this.L('bakkerij').slice(0, 2), ...this.L('markt').slice(0, 1), ...this.L('graanschuur').slice(0, 1)].slice(0, 3); k.forEach((g, i) => { const n = this.rij(g, Math.round(6 + 12 * T.honger), g.id + i, ['vrouw', 'man', 'vrouw', 'kind']); if (!n) return; const q = this.voor(g, 0, 2); this.meldt('honger', q.x, q.z, 7, 'brood', T.honger > .6 ? 'Honger' : 'In de rij voor brood', T.thuis ? `Er is nog voor ${this.w.stat.voedselMnd.toFixed(1).replace('.', ',')} maanden eten. Zolang de schuren zo leeg zijn, staat men hier elke dag.` : T.beleg ? 'De stad is omsingeld en er komt niets meer binnen.' : 'Er komt hier te weinig eten binnen.', 'groep:voedsel', 'Voedsel bouwen'); });
  }
  /** Zonder hout ligt de bouw stil; de timmerlui staan te kletsen op een leeg erf. */
  private houtop() { for (const g of [...this.L('timmerwerf'), ...this.L('pakhuis'), ...this.L('kasteel')].slice(0, 2)) { const q = this.voor(g, this.m(g).b * .2, 2.6); this.kring(q.x, q.z, 4, g.id, ['man']); this.meldt('hout', q.x, q.z, 4, 'hout', 'Het hout is op', 'De timmerlui hebben niets om mee te werken. Nieuwe huizen blijven uit en stoken wordt duur.', 'groep:grondstof', 'Hout halen'); } }
  private dagloners() {
    const T = this.T, n = Math.round(clamp(T.werkloos * 22, 2, 7)), P = [...this.L('markt'), ...this.L('herberg'), ...this.L('haven'), ...this.L('raadhuis'), ...this.L('kerk')]; let k = 0; for (let i = 0; i < P.length * 2 && k < n; i++) { const g = P[i % P.length], M = this.m(g), e = i < P.length ? 1 : -1, q = this.voor(g, e * (M.b * .36 + this.h(g.id, i) * 1.5), 2.2 + this.h(g.id, i + 3)); if (!this.vrij(q.x, q.z, .9, true)) continue; this.kring(q.x, q.z, 3 + Math.floor(this.h(g.id, i + 7) * 2.4), g.id * 3 + i, ['man', 'man', 'man', 'vrouw']); k++; if (k < 4) this.meldt('werkloos', q.x, q.z, 3, 'werk', 'Dagloners zonder werk', `Ze staan hier vanaf zonsopgang en hopen dat iemand handen nodig heeft. ${Math.round(T.werkloos * 100)}% van wie kan werken heeft niets te doen.`, 'groep:kavels', 'Werk scheppen'); }
  }
  private bedelaars() { const T = this.T; for (const g of [...this.L('kathedraal'), ...this.L('kerk'), ...this.L('kapel')].slice(0, 2)) { const M = this.m(g), n = Math.round(2 + T.nood * 9), R = this.kijk(g); for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1, q = this.voor(g, e * (1.9 + Math.floor(i / 2) * 1.1), .9 + this.h(g.id, i) * .3); this.sta(q.x, q.z, R + (this.h(g.id, i + 4) - .5) * .8, (['man', 'vrouw', 'kind', 'vrouw'] as Figuur[])[i % 4], g.id + i * 7, i % 3 ? 0 : 2); } const q = this.voor(g, 0, 1.4); this.meldt('nood', q.x, q.z, Math.min(6, M.b / 2), 'huis', 'Gezinnen in nood', T.thuis ? `${Math.round(T.nood * 100)}% van de gezinnen kan eten of huur niet betalen. Ze wachten hier op een aalmoes.` : 'Deze streek is arm. Wie niets heeft, wacht hier op een aalmoes.', 'btab:wonen', 'Bekijk waarom'); } }
  private soep() {
    const g = [...this.L('kerk'), ...this.L('hospitaal'), ...this.L('kapel'), ...this.L('markt')][0]; if (!g) return; const q = this.plekje(g, 1.7, g.id) ?? this.plekje(g, 1.5, g.id, true); if (!q) return; const R = this.kijk(g); this.zet('d-ketel', q.x, q.z, R); const o = (lx: number, lz: number) => naarWereld({ x: q.x, z: q.z, rot: R }, lx, lz), a = o(-.5, -1.25); this.sta(a.x, a.z, R, 'monnik', g.id + 5, 1);
    for (let i = 0; i < 7; i++) { const p = o(1.9 + (i % 2) * .2, 1 + i * .8); this.sta(p.x, p.z, R + Math.PI + (this.h(g.id, i) - .5) * .5, (['vrouw', 'kind', 'man', 'vrouw'] as Figuur[])[i % 4], g.id + i * 5, i ? 0 : 2); } this.meldt('soep', q.x, q.z, 5, 'eten', 'De soepketel', `Jouw armenzorg betaalt ${this.T.hulp > 1 ? 'eten en huur' : 'het eten'} voor wie het niet redt. Het kost goud en houdt mensen in hun huis.`, 'btab:wonen', 'Armenzorg bekijken');
  }
  /** Wie geen werk of huis heeft, timmert iets in elkaar buiten de poort, of aan de rand als er geen muur staat. */
  private krotten() {
    const w = this.w, K = w.kaart, n = Math.max(3, Math.round(this.T.krot * 10)), P = w.poorten; let best: { x: number; z: number; rot: number }[] = [], m = { x: 0, z: 0 }; const probeer = (x: number, z: number, rot: number) => { const L: { x: number; z: number; rot: number }[] = []; for (let i = 0; i < 16 && L.length < n; i++) { const q = naarWereld({ x, z, rot }, (i % 4 - 1.5) * 5.4 + (this.h(i, Math.round(x)) - .5) * 1.3, (Math.floor(i / 4) - 1.5) * 5.6 + (this.h(i, Math.round(z) + 7) - .5) * 1.3); if (this.vrij(q.x, q.z, 2) && !w.kavels.bij(q.x, q.z, 5).length && K.bos[K.vakBij(q.x, q.z)] < 90 && !w.binnenMuur(q)) L.push({ ...q, rot: rot + Math.floor(this.h(i, 99) * 4) * Math.PI / 2 + (this.h(i, 98) - .5) * .5 }); } if (L.length > best.length) { best = L; m = { x, z }; } };
    if (P.length) for (const p of P) { const uit = -this.binnen(p); for (const lx of [20, -20, 33, -33, 47, -47]) for (const d of [20, 34, 50]) if (best.length < n) { const q = naarWereld(p, lx, uit * d); probeer(q.x, q.z, p.rot); } }
    else { const H = this.L('huis'), c = { x: H.reduce((s, g) => s + g.x, 0) / (H.length || 1), z: H.reduce((s, g) => s + g.z, 0) / (H.length || 1) }; for (const g of [...H].sort((a, b) => Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(a.x - c.x, a.z - c.z)).slice(0, 14)) if (best.length < n) { const d = Math.hypot(g.x - c.x, g.z - c.z) || 1; for (const u of [20, 32]) probeer(g.x + (g.x - c.x) / d * u, g.z + (g.z - c.z) / d * u, g.rot); } }
    if (best.length < 2) return; best.forEach((q, i) => { this.zet(i % 2 ? 'd-krot2' : 'd-krot1', q.x, q.z, q.rot, .95 + this.h(i, 7) * .15); const p = naarWereld(q, .4, 2.3); if (i % 3 !== 2) this.sta(p.x, p.z, q.rot + (this.h(i, 8) - .5) * 1.5, STADS[i % 5], i * 13 + 5, i % 4 ? 0 : 1); }); const v = { x: m.x, z: m.z }; if (this.vrij(v.x, v.z, .6)) { this.zet('d-vuurpot', v.x, v.z, 0, .9); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .5; this.sta(v.x + Math.sin(a) * 1.25, v.z + Math.cos(a) * 1.25, a + Math.PI, VERZET[i], i * 17, i % 2 ? 2 : 0, true); } }
    if (this.T.kamp) this.meldt('krotten', m.x, m.z, 15, 'mensen', 'Het kamp voor de poort', `${this.T.kamp} mensen wachten hier tot ze naar huis kunnen. Er is soep, zeildoek en weinig nieuws.`, 'btab:stad', 'Hoe de stad ervoor staat'); else this.meldt('krotten', m.x, m.z, 15, 'huis', 'Krotten aan de rand', this.T.thuis ? `Hier wonen gezinnen die geen werk of huis vonden. ${this.T.werkloos > .15 ? 'Met meer werk verdwijnen de krotten vanzelf.' : 'Lagere huur of armenzorg houdt mensen in hun huis.'}` : 'Het gaat slecht met deze streek. Wie niets meer heeft, woont hier.', this.T.werkloos > .15 ? 'groep:kavels' : 'btab:wonen', this.T.werkloos > .15 ? 'Werk scheppen' : 'Bekijk waarom');
  }
  /** Een menigte voor de burcht of het raadhuis, met de wacht ertussen. */
  private oproer() {
    const T = this.T, g = this.L('kasteel')[0] ?? this.L('raadhuis')[0] ?? this.L('markt')[0]; if (!g) return; const n = Math.round(10 + T.onrust * 30), R = this.kijk(g), deur = this.voor(g, 0, 1), zee = (i: number) => wachtZaad(T.huis, i); const wacht = 5 + Math.round(T.onrust * 5); for (let i = 0; i < wacht; i++) { const q = this.voor(g, (i - (wacht - 1) / 2) * 1.15, 2.8); this.sta(q.x, q.z, R, 'soldaat', i, 0, true, zee(i + 3)); }
    this.drom(g, n, 46, 5, 22).forEach((q, i) => { const t = this.h(i, 9), kant = Math.atan2(deur.x - q.x, deur.z - q.z); if (!this.sta(q.x, q.z, kant + (t - .5) * .5, VERZET[i % 5], i * 3 + 1, t < .55 ? 3 : t < .8 ? 2 : 0, true)) return; const h = { x: q.x + Math.cos(kant) * .42, z: q.z - Math.sin(kant) * .42 }; if (t > .8) this.zet(t > .9 ? 'fakkel' : 'd-hooivork', h.x, h.z, kant, t > .9 ? .8 : 1); });
    for (const e of [-1, 1]) { const q = this.voor(g, e * 7.6, 3.2); this.past('d-barricade', q.x, q.z, R, 1.5, 1, true); } const q = this.voor(g, 0, 7); this.meldt('oproer', q.x, q.z, 11, 'vuur', T.onrust > .65 ? 'Oproer' : 'Een boze menigte', `${T.boos || 'De mensen zijn het zat.'} ${T.thuis ? 'Zolang dat zo blijft, gaan ze niet naar huis.' : ''}`, 'btab:humeur', 'Bekijk waarom');
  }
  private feest(reden: string) {
    const T = this.T, w = this.w, g = this.L('markt')[0], c = g ?? this.L('kerk', 'kapel', 'kasteel')[0]; if (!c) return; let midden = { x: c.x, z: c.z }; if (g) midden = naarWereld(g, 0, 6.3); else { const q = this.plekje(c, 4, c.id) ?? this.plekje(c, 3.2, c.id, true); if (!q) return; midden = q; } const V = { ...midden, rot: c.rot }; this.zet('d-meiboom', V.x, V.z, V.rot);
    const ring = T.volk > 900 ? 12 : 8; for (let i = 0; i < ring; i++) { const a = i / ring * 6.2832, p = this.sta(V.x + Math.sin(a) * 3.15, V.z + Math.cos(a) * 3.15, 0, (['vrouw', 'man'] as Figuur[])[i % 2], i * 11 + 2, 0, true); if (p) p.dans = { x: V.x, z: V.z, r: 3.15, a }; } for (let i = 0; i < 16; i++) { const a = this.h(i, 51) * 6.28, d = 4.5 + this.h(i, 52) * 1.2, x = V.x + Math.sin(a) * d, z = V.z + Math.cos(a) * d; if (this.vrij(x, z, .3, true)) this.sta(x, z, a + Math.PI, STADS[i % 5], i * 19 + 3, i % 3 ? 3 : 0, true); }
    if (g) for (const e of [-1, 1]) { const q = naarWereld(g, e * 3.4, -6); this.zet('d-tafel', q.x, q.z, g.rot); for (let i = 0; i < 4; i++) { const p = naarWereld(g, e * 3.4 + (i % 2 ? .9 : -.9), -6 + (i < 2 ? 1.75 : -1.75)); this.sta(p.x, p.z, g.rot + (i < 2 ? Math.PI : 0), STADS[(i + 1) % 4], i * 23 + e, 2, true); } }
    // Slingers boven de straten rond het plein.
    const S: { x: number; z: number }[] = [], M = { x: c.x, z: c.z }, k = this.L('kasteel')[0]; for (const q of [...w.net.wegen.values()].filter(q => !q.brug && q.type !== 'pad' && q.L > 6).map(q => { const a = w.net.knopen.get(q.a)!, b = w.net.knopen.get(q.b)!, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; return { x, z, rot: Math.atan2(-(b.z - a.z), b.x - a.x) + Math.PI / 2, d: Math.min(Math.hypot(x - M.x, z - M.z), k ? Math.hypot(x - k.x, z - k.z) + 25 : 1e9) }; }).filter(q => q.d < 190).sort((a, b) => a.d - b.d)) { if (S.length >= 14) break; if (S.some(s => Math.hypot(s.x - q.x, s.z - q.z) < 15)) continue; const e = [-4.5, 4.5].map(l => naarWereld(q, l, 0)); if (e.some(p => w.gebouwOp(p) || w.kaart.hoogte(p.x, p.z) < 1.4) || Math.abs(w.kaart.hoogte(e[0].x, e[0].z) - w.kaart.hoogte(e[1].x, e[1].z)) > .9) continue; S.push(q); this.zet('d-slinger', q.x, q.z, q.rot); }
    if (T.zege) { const a = this.L('kazerne')[0] ?? g, b = this.L('kasteel')[0]; if (a && b && a !== b) this.stoet = { wat: 'zege', van: a, naar: b }; } this.meldt('feest', V.x, V.z, 9, 'vermaak', 'Feest in de stad', `De reden: ${reden}. Er wordt gedanst, gegeten en morgen wat later begonnen.`);
  }
  private rouw(reden: string) {
    const B = [...this.L('kasteel'), ...this.L('kathedraal'), ...this.L('kerk'), ...this.L('raadhuis'), ...this.L('kapel'), ...this.L('markt')].slice(0, 7); for (const g of B) { const M = this.m(g); for (const e of [-1, 1]) { const q = this.voor(g, e * Math.min(M.b * .42, 6.4), 1.5); this.past('d-rouw', q.x, q.z, this.kijk(g), .3, 1, true); } } for (const p of this.w.poorten) for (const e of [-1, 1]) { const q = naarWereld(p, e * 4.6, this.binnen(p) * 7); this.past('d-rouw', q.x, q.z, p.rot, .3, 1, true); }
    const k = this.L('kathedraal')[0] ?? this.L('kerk')[0] ?? this.L('kapel')[0], b = this.L('kasteel')[0]; if (k) { const R = this.kijk(k); this.drom(k, 20, 26, 1.4, 8, 1.25).forEach((q, i) => this.sta(q.x, q.z, R + Math.PI + (this.h(i, 3) - .5) * .6, (['edelman', 'edelvrouw', 'man', 'vrouw', 'monnik'] as Figuur[])[i % 5], i * 29 + 1, 0)); const q = this.voor(k, 0, 3.6); this.meldt('rouw', q.x, q.z, 7, 'kroon', 'De stad rouwt', `${reden} De klokken luiden en op de burcht hangt zwart.`, 'rtab:familie', 'Naar de familie'); if (b) this.stoet = { wat: 'rouw', van: b, naar: k }; } if (b) { const q = this.voor(b, 0, 3); this.meldt('rouw', q.x, q.z, 7, 'kroon', 'De stad rouwt', `${reden} De klokken luiden en op de burcht hangt zwart.`, 'rtab:familie', 'Naar de familie'); }
  }
  /** Oorlog: rekken met speren bij de burcht, versperringen en een dubbele wacht bij de poort. */
  private verweer() {
    const T = this.T, zaad = (i: number) => wachtZaad(T.huis, i); for (const g of [...this.L('kasteel'), ...this.L('kazerne'), ...this.L('werkplaats')].slice(0, 3)) { const M = this.m(g); for (const e of [-1, 1]) { const q = this.voor(g, e * Math.min(M.b * .34, 11), 1.9); if (this.past('d-wapenrek', q.x, q.z, this.kijk(g), 1.5)) { const p = this.voor(g, e * Math.min(M.b * .34, 11), 3.6); this.sta(p.x, p.z, this.kijk(g) + Math.PI, 'soldaat', e + 5, 1, false, zaad(e + 9)); } } }
    this.w.poorten.slice(0, 6).forEach((p, j) => { const in_ = this.binnen(p); if (!T.beleg) for (const e of [-1, 1]) { const q = naarWereld(p, e * 6.8, -in_ * 15); this.past('d-barricade', q.x, q.z, p.rot + e * .25, 1.5); const f = naarWereld(p, e * 5.2, -in_ * 9); this.past('d-vuurpot', f.x, f.z, 0, .5); } if (!T.beleg || !T.thuis) for (let i = 0; i < 4; i++) { const q = naarWereld(p, (i % 2 ? 1 : -1) * (3.5 + Math.floor(i / 2) * 1.3), in_ * (T.beleg ? 9 : -8.4)); this.sta(q.x, q.z, p.rot + (in_ > 0 ? Math.PI : 0), 'soldaat', j * 4 + i, 0, true, zaad(j * 4 + i)); } if (!T.beleg && j < 2) { const q = naarWereld(p, 0, -in_ * 12); this.meldt('oorlog', q.x, q.z, 9, 'zwaard', 'De poort is versterkt', T.thuis ? `We zijn in oorlog met ${T.oorlog}. De wacht is verdubbeld en er staan versperringen klaar.` : `Deze stad is in oorlog met ${T.oorlog}.`, 'paneel:leger', 'Naar het leger'); } });
    const b = this.L('kasteel')[0]; if (b && T.oorlog) { const q = this.voor(b, 11, 2.6); this.meldt('oorlog', q.x, q.z, 4, 'zwaard', 'Te wapen', T.thuis ? `Oorlog met ${T.oorlog}. De rekken staan buiten, zodat iedereen die kan vechten iets kan pakken.` : `Hier maakt men zich klaar voor de strijd met ${T.oorlog}.`, 'paneel:leger', 'Naar het leger'); }
  }
  private pest() {
    const w = this.w, c = this.L('markt')[0] ?? this.L('kasteel')[0] ?? { x: 0, z: 0 }, Z = this.L('huis').filter(g => (g.ziek ?? 0) > 0).map(g => ({ g, d: Math.hypot(g.x - c.x, g.z - c.z) })).sort((a, b) => a.d - b.d).slice(0, 48); for (const { g } of Z) { const q = this.voor(g, 1.5, .8); if (!w.gebouwOp(q)) this.zet('d-kruis', q.x, q.z, g.rot); } for (const g of [...this.L('markt'), ...this.L('hospitaal')].slice(0, 4)) { const M = this.m(g); for (const e of [-1, 1]) { const q = this.voor(g, e * (M.b / 2 - .8), 1.4); this.past('d-vuurpot', q.x, q.z, 0, .5, 1, true); } }
    const a = this.L('hospitaal')[0] ?? this.L('kerk')[0], b = this.L('kasteel')[0]; if (!this.stoet && a && b) this.stoet = { wat: 'pest', van: a, naar: b }; const q = Z[0] ? this.voor(Z[0].g, 0, 1.5) : c; this.meldt('pest', q.x, q.z, 12, 'pest', 'De pest', `Een rood kruis betekent: blijf buiten. ${w.stat.ziek} mensen liggen ziek op bed. Hospitalen en schoon water redden levens.`, 'btab:ziekte', 'Bekijk waarom');
  }
  /** Wie met ons verbonden is, heeft zijn vlag voor de burcht. */
  private vlaggen() { const T = this.T, g = this.L('kasteel')[0]; if (!g) return; const M = this.m(g); let n = 0; T.vlaggen.slice(0, 6).forEach((h, i) => { const e = i % 2 ? 1 : -1, q = this.voor(g, e * (Math.min(M.b * .2, 9) + 2.6 + Math.floor(i / 2) * 2.2), 2.6); if (!this.vrij(q.x, q.z, .3, true)) return; this.zet('banier', q.x, q.z, this.kijk(g), .95, h); n++; }); if (n && T.thuis) { const q = this.voor(g, 0, 3); this.meldt('vlaggen', q.x, q.z, 6, 'vlag', 'Vlaggen van vrienden', 'Elk huis dat met ons handelt, trouw zwoer of een verbond sloot, heeft hier zijn banier. Gaat de band kapot, dan verdwijnt de vlag.', 'paneel:diplomatie', 'Naar de vorsten'); } }
}


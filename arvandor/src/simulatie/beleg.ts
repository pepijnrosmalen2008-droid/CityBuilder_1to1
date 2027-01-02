import { Troepen, berekenSlag, deel, eenheid, isStuk, sterkte, troepLijst, troepNet, troepTel } from '../core/eenheden';
import type { Gebouw } from '../core/gebouwen';
import { V2, clamp, lerp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { muurModules } from './muurwerk';
import type { Leger, Strijd } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import { muurHp } from './slag/terrein';
import { sterkteVan, wal } from './bouwplan';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// BELEG: muren breken, de burcht slopen of een stad uithongeren
// Een leger voor een stad maakt een ring. Vanaf dat moment telt elke dag. Het tuig beukt op één plek tot daar
// een bres is, en door de bres kan het leger naar binnen. Wie de straten verliest trekt zich terug in de burcht,
// en pas als die valt wisselt de stad van heer. Wie geen tuig of geen haast heeft, sluit de wegen af: de voorraad
// in de stad raakt op, de moed zakt, soldaten lopen weg en uiteindelijk gaan de poorten vanzelf open.
// Dezelfde regels gelden voor iedereen: voor ons, voor onze vijanden en tussen de andere vorsten onderling.
// Wat stuk is blijft stuk tot het gemetseld is, ook op het slagveld als je zelf het bevel voert.
// ════════════════════════════════════════════════════════════════════════════════════

export type Aanpak = 'sloop' | 'honger';
export type Doelsoort = 'poort' | 'muur' | 'toren' | 'burcht';
/** Een stuk muur, een toren of een poort. */
export interface Deel { sleutel: string; soort: 'muur' | 'toren' | 'poort'; x: number; z: number; rot: number; b: number; /** Een stuk palissade. */ hout: boolean; /** 1 is heel, 0 ligt in puin. */ hp: number }
/** Alles rond één belegerde stad. */
export interface Ring {
  door: number; dagen: number; aanpak: Aanpak; /** Waar het tuig op gericht staat: een muurdeel, of 'burcht'. */ doel: string | null; /** De speler koos dit doel zelf. */ kies?: boolean; /** Hoe goed de wegen dicht zitten, 0 tot 1. */ dicht: number; /** Dagen dat er in de stad niets meer te eten is. */ honger: number; /** Moed van de verdedigers, 0 tot 100. */ moed: number; /** De straten zijn genomen, de burcht houdt nog stand. */ binnen: boolean; /** Wat er op het land rond de stad nog te halen valt. */ land: number; /** Na zoveel dagen wil een vorst iets zien gebeuren. */ geduld: number; /** Bestorm vanzelf zodra er een bres is en de kans goed is. */ storm: boolean; /** Laatste keer dat er om overgave gevraagd is. */ eis?: number; /** Schade van vandaag, voor de schatting. */ tempo: number;
}
/** Een bestorming die nu bezig is. */
export interface Gaande { t: number; duur: number; wint: boolean; begin: [Troepen, Troepen]; rest: [Troepen, Troepen]; x: number; z: number }

/** Wat elk tuig per dag van een poort, van een muur of van een burcht afbreekt. */
export const KRACHT: Record<'ram' | 'katapult' | 'blijde' | 'bombarde' | 'veldkanon', [poort: number, muur: number, burcht: number, vanVer: number]> = { ram: [34, 21, 38, 0], katapult: [19, 19, 20, 9], blijde: [38, 38, 40, 34], bombarde: [62, 62, 64, 46], veldkanon: [38, 34, 36, 24] };
/** Stevigheid van een motte, een stenen burcht en een koningsburcht. */
export const BURCHTHP = [1300, 3200, 5200];
export const TUIG = ['ram', 'katapult', 'blijde', 'bombarde', 'veldkanon'] as const;
/** Zoveel van de kracht van een muur valt weg bij een, twee of meer gaten. */
const OPEN = [0, .62, .74, .84];
export const FASEN = ['Omsingeld', 'Bres in de muur', 'Gevecht in de straten', 'Alleen de burcht houdt stand'];

export class Belegering {
  ring = new Map<number, Ring>(); /** Wat er van een burcht over is; ontbreekt als hij heel is. */ burcht = new Map<number, number>(); versie = 0;
  private muur = new Map<number, { w: Wereld; v: number; D: Deel[] }>(); /** Schade die nog op zijn plek gezet moet worden. */ private los = new Map<number, [number, number, number][]>(); private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x51e6); }
  private get o() { return this.r.o; }
  thuis(p: Provincie) { return p.id === this.r.thuis.id && p.eigenaar === 0; }
  van(p: Provincie | number) { return this.ring.get(typeof p === 'number' ? p : p.id) ?? null; }
  wereld(p: Provincie) { return p.id === this.r.thuis.id ? this.r.w : this.r.v.stad(p.id); }
  /** Wie er voor deze stad ligt. */
  leger(p: Provincie) { return this.o.belegeraars(p).filter(l => this.o.isVijand(l.huis, p.eigenaar)); }

  // ─── Muren en burcht ───
  /** De muur van een stad in delen, met wat er stuk aan is. */
  delen(p: Provincie): Deel[] {
    const w = this.wereld(p); if (!w) return []; const c = this.muur.get(p.id); if (c && c.w === w && c.v === w.muurVersie) return c.D; const oud: [number, number, number, boolean?][] = c ? c.D.filter(d => d.hp < 1).map(d => [d.x, d.z, d.hp, d.hout]) : this.los.get(p.id) ?? []; this.los.delete(p.id);
    const D: Deel[] = []; for (const m of w.muren) if (m.klaar === undefined) for (const q of muurModules(w, m)) D.push({ sleutel: q.sleutel, soort: q.soort, hout: q.hout, x: q.x, z: q.z, rot: q.rot, b: q.b, hp: oud.find(o => Math.hypot(o[0] - q.x, o[1] - q.z) < 3.5 && (o[3] ?? q.hout) === q.hout)?.[2] ?? 1 }); this.muur.set(p.id, { w, v: w.muurVersie, D }); this.merk(p, w, D); return D;
  }
  /** Laat het beeld en het slagveld weten wat er stuk is. */
  private merk(p: Provincie, w: Wereld, D: Deel[]) { w.breuk.clear(); for (const d of D) if (d.hp < 1) w.breuk.set(d.sleutel, d.hp); w.breukV++; const g = this.kasteel(p), b = this.heel(p); if (g && p.id !== this.r.thuis.id) { const s = b <= 0 || (g.staat === 'bouw' && g.schade !== undefined && b < 1); if (s) { if (g.staat !== 'bouw') w.versie++; g.staat = 'bouw'; g.voortgang = .18 + .82 * b; g.schade = 1 - b; } else if (g.schade !== undefined && g.staat === 'bouw') { g.staat = 'klaar'; g.schade = undefined; w.versie++; } else g.schade = b < 1 ? 1 - b : undefined; } else if (g) g.schade = b < 1 ? 1 - b : undefined; this.versie++; }
  /** Na een slag die je zelf leidde: wat daar brak, blijft kapot. */
  schade(p: Provincie, M: { sleutel: string; hp: number; max: number; stuk: boolean }[]) { const D = this.delen(p); let n = 0; for (const m of M) { const d = m.sleutel ? D.find(q => q.sleutel === m.sleutel) : null, h = m.stuk ? 0 : clamp(m.hp / m.max, 0, 1); if (d && h < d.hp - .01) { d.hp = h; n++; } } const w = this.wereld(p); if (n && w) this.merk(p, w, D); return n; }
  /** Een stadje dat net gebouwd is krijgt de schade die het al had. */
  toepas(p: Provincie) { if (this.los.has(p.id) || this.muur.has(p.id) || this.burcht.has(p.id)) this.delen(p); }
  kasteel(p: Provincie): Gebouw | null { const w = this.wereld(p); if (!w) return null; for (const g of w.gebouwen.values()) if (g.type === 'kasteel') return g; return null; }
  heel(p: Provincie) { return this.burcht.get(p.id) ?? 1; }
  ommuurd(p: Provincie) { return this.thuis(p) ? this.r.w.muren.some(m => m.dicht && m.klaar === undefined) : wal(p) > 0; }
  /** Staat er alleen een palissade om de stad? */
  hout(p: Provincie) { return this.thuis(p) ? !this.r.w.muren.some(m => m.dicht && !m.hout && m.klaar === undefined) && this.ommuurd(p) : wal(p) === 1; }
  gaten(p: Provincie) { return this.ommuurd(p) ? this.delen(p).filter(d => d.hp <= 0).length : 0; }
  /** Hoeveel van het voordeel van de muur al weg is. */
  open(p: Provincie) { return this.muur.has(p.id) || this.los.has(p.id) ? OPEN[Math.min(3, this.gaten(p))] : 0; }
  private stevig(p: Provincie) { return p.eigenaar === 0 ? this.r.muurMult * (this.thuis(p) ? this.r.w.eg.walSterkte : 1) : (1 + this.r.b.eeuw(p.eigenaar) * .08) * this.r.af.muur(p.eigenaar); }
  private stand(p: Provincie) { return clamp(this.kasteel(p)?.stand ?? 0, 0, 2); }
  /** Waar de belegeraars vandaan komen: het kamp van het eerste leger. */
  private kamp(p: Provincie): V2 { const l = this.leger(p)[0]; if (l) return this.r.v.halte(l); const g = this.kasteel(p); return g ?? { x: 0, z: 0 }; }
  tuig(B: Leger[]) { const t = { ram: 0, katapult: 0, blijde: 0, bombarde: 0, veldkanon: 0 }; for (const l of B) for (const e of TUIG) t[e] += l.troep[e] ?? 0; return t; }
  /** Hoeveel er per dag van dit doel af gaat. */
  private perDag(p: Provincie, B: Leger[], soort: Doelsoort, binnen: boolean) { const t = this.tuig(B), voet = B.reduce((s, l) => s + troepTel(deel(l.troep, false)), 0), hout = soort === 'burcht' && this.stand(p) === 0, pal = soort !== 'burcht' && this.hout(p); let n = 0; for (const e of TUIG) { const k = KRACHT[e]; n += t[e] * (soort === 'poort' ? k[0] : soort === 'burcht' ? binnen || !this.ommuurd(p) ? k[2] : k[3] : k[1]); } if (pal) /* met bijlen en touwen komt elk leger door een rij boomstammen */ n += Math.min(260, voet) * .13; else if (soort === 'poort') n += Math.min(200, voet) * .06; else if (soort === 'burcht' && (binnen || !this.ommuurd(p))) n += Math.min(300, voet) * (hout ? .13 : .035); return n * Math.max(1, ...B.map(l => this.r.a.leger(l).beleg)) / this.stevig(p); }
  private taai(p: Provincie, d: Deel | 'burcht') { return d === 'burcht' ? BURCHTHP[this.stand(p)] : muurHp(d.soort, d.hout); }
  /** Waar het tuig nu op slaat. Zonder keuze van de speler pakt het de plek die het eerst breekt. */
  doel(p: Provincie, R: Ring, B: Leger[] = this.leger(p)): Deel | 'burcht' | null {
    if (R.binnen || !this.ommuurd(p)) return this.heel(p) > 0 ? 'burcht' : null; const D = this.delen(p); if (R.doel === 'burcht' && this.perDag(p, B, 'burcht', false) > 0 && this.heel(p) > 0) return 'burcht'; const nu = R.doel ? D.find(d => d.sleutel === R.doel && d.hp > 0) : null; if (nu) return nu; R.kies = undefined; if (this.gaten(p) >= 3) { R.doel = null; return this.perDag(p, B, 'burcht', false) > 0 && this.heel(p) > 0 ? 'burcht' : null; }
    const k = this.kamp(p), gat = D.find(d => d.hp <= 0), bij = (d: Deel) => gat ? Math.hypot(d.x - gat.x, d.z - gat.z) * 1.4 + Math.hypot(d.x - k.x, d.z - k.z) * .25 : Math.hypot(d.x - k.x, d.z - k.z), kies = (s: Deel['soort']) => D.filter(d => d.soort === s && d.hp > 0).sort((a, b) => bij(a) - bij(b))[0], tijd = (d: Deel | undefined) => d ? d.hp * muurHp(d.soort, d.hout) / Math.max(1, this.perDag(p, B, d.soort, false)) + bij(d) * .02 : 1e9, P = kies('poort'), M = kies('muur'), d = tijd(P) <= tijd(M) ? P : M; if (!d) return null; R.doel = d.sleutel; return d;
  }
  /** Zet het tuig op een ander doel. */
  richt(p: Provincie, wat: Doelsoort | { x: number; z: number } | { sleutel: string }): string | null {
    const R = this.van(p), B = this.leger(p); if (!R) return 'Hier wordt niets belegerd'; if (R.binnen) return 'De straten zijn al van ons, alleen de burcht houdt nog stand'; if (wat === 'burcht') { if (!this.ommuurd(p) || this.perDag(p, B, 'burcht', false) > 0) { R.doel = 'burcht'; R.kies = true; R.aanpak = 'sloop'; this.versie++; return null; } return 'Over de muur heen schieten alleen blijden, katapulten en geschut'; }
    const D = this.delen(p).filter(d => d.hp > 0), k = this.kamp(p); let d: Deel | undefined; if (typeof wat === 'string') d = D.filter(q => q.soort === wat).sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - Math.hypot(b.x - k.x, b.z - k.z))[0]; else if ('sleutel' in wat) d = D.find(q => q.sleutel === wat.sleutel); else d = D.map(q => ({ q, a: Math.hypot(q.x - wat.x, q.z - wat.z) })).filter(q => q.a < 14).sort((a, b) => a.a - b.a)[0]?.q; if (!d) return 'Daar staat geen muur meer'; if (this.perDag(p, B, d.soort, false) < 1) return 'Zonder stormram of geschut breekt die muur niet'; R.doel = d.sleutel; R.kies = true; R.aanpak = 'sloop'; this.versie++; return null;
  }
  zetAanpak(p: Provincie, a: Aanpak) { const R = this.van(p); if (R) { R.aanpak = a; this.versie++; } }

  // ─── De ring ───
  /** Hoeveel man er nodig zijn om alle wegen dicht te houden. */
  nodig(p: Provincie) { return this.thuis(p) ? clamp(180 + this.r.w.haarden * .045, 200, 900) : 150 + sterkteVan(p) * 45 + (this.r.b.groot.has(p.id) ? 110 : 0); }
  begin(l: Leger, p: Provincie, binnen = false): Ring { l.beleg ??= { dagen: 0, storm: 0 }; if (l.huis && !l.brand && this.r.bs.wil(l, p)) l.brand = true; let R = this.ring.get(p.id); if (!R) { const s = this.r.gewicht(p) / 5000; R = { door: l.huis, dagen: 0, aanpak: 'sloop', doel: null, dicht: 0, honger: 0, moed: 78, binnen: false, land: 14 + s * 22, geduld: 34 + sterkteVan(p) * 6 + this.rng.next() * 22, storm: false, tempo: 0 }; this.ring.set(p.id, R); } if (binnen) R.binnen = true; this.delen(p); this.versie++; this.r.versie++; return R; }
  private eind(p: Provincie) { this.ring.delete(p.id); if (p.id === this.r.thuis.id) { this.r.w.omsingeld = 0; this.r.herreken(); } this.versie++; this.r.versie++; }
  /** Komt er nog eten binnen over zee? */
  overZee(p: Provincie, R: Ring) { const P = this.r.prov, z = p.buren.filter(b => P[b].zee); return z.length > 0 && !z.some(b => this.o.legers.some(l => l.vloot && l.prov === b && !l.pad.length && (l.huis === R.door || this.o.isVriend(l.huis, R.door)) && sterkte(deel(l.troep, true)) > 25)); }
  /** Voor hoeveel dagen er nog eten in de stad ligt. */
  dagenEten(p: Provincie): number { const R = this.van(p); if (this.thuis(p)) return Math.max(0, this.r.w.stat.voedselMnd * 30); const n = this.r.h.nodig(p).graan / 30; return Math.round(this.r.h.ligt(p.id, 'graan') / Math.max(.02, n * (R ? this.tekort(p, R) : 1))); }
  /** Welk deel van het dagelijkse eten uit de eigen voorraad moet komen. Een stad op rantsoen eet minder. */
  private tekort(p: Provincie, R: Ring) { return .72 * clamp(1 - (1 - R.dicht) * .55 - (this.overZee(p, R) ? .5 : 0), .1, 1); }

  /** Elke dag, voor elke ring. */
  stap() { for (const [id, R] of [...this.ring]) this.dag(this.r.prov[id], R); if (this.burcht.size || this.muur.size) this.herstel(); }
  private dag(p: Provincie, R: Ring) {
    const o = this.o, B = this.leger(p); if (!B.length) { this.eind(p); return; } if (!B.some(l => l.huis === R.door)) R.door = B[0].huis; R.dagen++; const man = B.reduce((s, l) => s + troepTel(l.troep), 0), was = R.dicht; R.dicht = clamp(man / this.nodig(p), .12, 1); for (const l of B) l.beleg!.dagen += 1; this.eten(p, R); if (this.thuis(p)) { this.r.w.omsingeld = R.dicht; if (Math.abs(was - R.dicht) > .2) this.r.herreken(); } if (o.strijden.some(s => s.prov === p.id && (s.gaande || s.a.legers.some(id => B.some(l => l.id === id))))) return;
    for (const l of B) this.timmer(l, p); R.tempo = 0; if (R.aanpak === 'sloop' || R.binnen) this.sloop(p, R, B); if (!this.ring.has(p.id)) return; this.verlies(p, R, B); this.moed(p, R, B); if (!this.ring.has(p.id) || this.uitval(p, R, B)) return; this.besluit(p, R, B);
  }
  /** Wie lang genoeg voor een vesting ligt, laat timmerlieden een stormram bouwen. */
  private timmer(l: Leger, p: Provincie) { const d = l.beleg!.dagen; if (d !== 12 || l.vloot || troepTel(l.troep) <= 80 || troepLijst(l.troep).some(([e]) => eenheid(e).klasse === 'tuig')) return; l.troep.ram = troepTel(l.troep) > 340 ? 2 : 1; if (l.huis === 0) this.r.w.meld('info', 'beleg', 'De stormram is klaar', `De timmerlieden van ${l.naam} hebben hem voor de poort van ${p.naam} gebouwd.`); else if (p.eigenaar === 0) this.r.w.meld('let', 'beleg', 'De belegeraars bouwen stormrammen', `${this.o.huis(l.huis).naam} maakt zich klaar voor de aanval op ${p.naam}.`); }
  private sloop(p: Provincie, R: Ring, B: Leger[]) {
    const d = this.doel(p, R, B); if (!d) return; const soort: Doelsoort = d === 'burcht' ? 'burcht' : d.soort, n = this.perDag(p, B, soort, R.binnen) * (.65 + this.rng.next() * .7); R.tempo = n; if (n <= 0) return; if (d === 'burcht') { const b = Math.max(0, this.heel(p) - n / this.taai(p, d)); this.burcht.set(p.id, b); const w = this.wereld(p); if (w) this.merk(p, w, this.delen(p)); if (b <= 0) this.burchtValt(p, R, B); return; }
    d.hp = Math.max(0, d.hp - n / this.taai(p, d)); const w = this.wereld(p)!; if (d.hp > 0) { this.merk(p, w, this.delen(p)); return; } this.bres(p, R, d, w);
  }
  private bres(p: Provincie, R: Ring, d: Deel, w: Wereld) {
    this.merk(p, w, this.delen(p)); const r = this.r, n = this.gaten(p); R.moed -= 8; this.dun(p, .97); r.w.gebeurtenissen.push({ soort: 'bres', x: d.x, z: d.z }); const wat = d.soort === 'poort' ? 'De poort ligt open' : d.soort === 'toren' ? 'Een toren is ingestort' : d.hout ? 'Gat in de palissade' : 'Bres in de muur'; if (R.door === 0) r.w.meld('goed', 'beleg', `${wat}: ${p.naam}`, n > 1 ? `Er zijn nu ${n} gaten. Hoe meer gaten, hoe lichter de bestorming.` : 'Het leger kan naar binnen. Bestorm de stad, of breek eerst nog een stuk weg.', d); else if (p.eigenaar === 0) r.w.meld('gevaar', 'beleg', `${wat} van ${p.naam}!`, `${r.huizen[R.door].naam} kan nu naar binnen. ${this.thuis(p) ? 'Luid de stormklok of doe een uitval.' : 'Stuur snel een leger.'}`, d); r.versie++;
  }
  private burchtValt(p: Provincie, R: Ring, B: Leger[]) { const r = this.r, g = this.kasteel(p); if (g) r.w.gebeurtenissen.push({ soort: 'bres', x: g.x, z: g.z }); if (R.binnen || !this.ommuurd(p)) { this.dun(p, .5); this.o.neem(B.find(l => l.huis === R.door) ?? B[0], p, 'burcht'); return; } R.moed -= 25; R.doel = null; if (R.door === 0) r.w.meld('goed', 'kasteel', `De burcht van ${p.naam} ligt in puin`, 'De verdedigers hebben geen toevlucht meer. Valt de muur, dan valt de stad.', g ?? undefined); else if (p.eigenaar === 0) r.w.meld('gevaar', 'kasteel', `Onze burcht in ${p.naam} is kapotgeschoten`, 'Als ze door de muur komen is er geen toevlucht meer.', g ?? undefined); }
  /** Maakt de bezetting kleiner. */
  private dun(p: Provincie, f: number) { if (this.thuis(p)) { const G = this.o.garnizoen; for (const [e, n] of troepLijst(G)) if (!isStuk(e) && !eenheid(e).zee) G[e] = n * f; troepNet(G); this.o.tel(); } else p.garnizoen = Math.max(0, p.garnizoen * f); }
  bezetting(p: Provincie) { return this.thuis(p) ? troepTel(deel(this.o.garnizoen, false)) + this.o.burgerwacht() : p.garnizoen; }

  // ─── Honger ───
  private eten(p: Provincie, R: Ring) {
    const h = this.r.h, s = this.r.gewicht(p) / 5000, seizoen = h.maakt(p, -1).graan / Math.max(.1, h.nodig(p).graan); R.land = Math.min(70, R.land + 20 * s * .55 * clamp(seizoen, .2, 1.4) / 30); if (this.thuis(p)) { R.honger = this.r.w.stat.voedselMnd < .12 ? R.honger + 1 : Math.max(0, R.honger - 2); return; }
    const v = h.h[p.id].v, H = h.h[p.id]; let n = h.nodig(p).graan / 30 * this.tekort(p, R); const vol = n; for (const g of ['vis', 'graan'] as const) { const k = Math.min(v[g], n); v[g] -= k; n -= k; } const mis = vol > 0 ? n / vol : 0; if (mis > .5) { if (R.honger === 0) { if (R.door === 0) this.r.w.meld('goed', 'brood', `Honger in ${p.naam}`, 'De laatste zakken graan zijn op. Er lopen al soldaten over.'); else if (p.eigenaar === 0) this.r.w.meld('gevaar', 'brood', `${p.naam} heeft niets meer te eten`, 'Breek de ring of stuur schepen, anders gaan de poorten open.'); } R.honger++; } else R.honger = Math.max(0, R.honger - 1.5); H.eten = clamp(1 - R.honger / 24, 0, 1) * .85;
  }
  /** Eten dat de belegeraars van het omliggende land halen. */
  oogst(p: Provincie, n: number) { const R = this.van(p); if (!R) return 0; const k = Math.min(n, R.land); R.land -= k; return k; }
  private verlies(p: Provincie, R: Ring, B: Leger[]) {
    const sterk = this.bezetting(p), sloopt = R.aanpak === 'sloop' || R.binnen, torens = (this.ommuurd(p) ? 2 + p.fort - +this.hout(p) * .5 : 1) + this.r.tw.extra(p), n = (sterk * .0042 + torens * .3) * (R.binnen ? .8 : sloopt ? 1 : .15) * (.4 + R.moed / 130), man = B.reduce((s, l) => s + troepTel(l.troep), 0) || 1; for (const l of B) { const f = 1 - Math.min(.05, n / man); for (const [e, k] of troepLijst(l.troep)) if (!isStuk(e)) l.troep[e] = k * f; else if (sloopt && k >= 1 && this.rng.next() < k * (e === 'blijde' ? .0016 : e === 'ram' ? .007 : .004) * (.4 + sterk / 260)) { l.troep[e] = k - 1; if (l.huis === 0) this.r.w.meld('let', 'vuur', `${eenheid(e).naam} verloren bij ${p.naam}`, 'Brandende pek van de muur zette hem in lichterlaaie.'); } troepNet(l.troep); }
    const T = this.tuig(B), schiet = T.katapult + T.blijde + T.bombarde + T.veldkanon; this.dun(p, 1 - (sloopt ? .0012 + Math.min(4, schiet) * .0008 : 0) - (R.honger > 0 ? .012 + Math.min(.014, R.honger * .0005) : 0)); if (R.honger > 0) for (const l of this.o.binnen(p)) { for (const [e, k] of troepLijst(l.troep)) if (!isStuk(e)) l.troep[e] = k * .99; l.moreel = Math.max(15, l.moreel - .6); troepNet(l.troep); }
  }
  /** Waar de moed van de stad naartoe gaat, met de redenen. */
  moedLijst(p: Provincie, R: Ring, B = this.leger(p)): { tekst: string; n: number }[] {
    const o = this.o, L: { tekst: string; n: number }[] = [], zet = (tekst: string, n: number) => { if (Math.abs(n) >= 1) L.push({ tekst, n: Math.round(n) }); }, a = B.reduce((s, l) => s + o.kracht(l), 0), v = (sterkte(o.garnizoenVan(p)) + o.binnen(p).reduce((s, l) => s + sterkte(l.troep), 0)) * o.mult(p.eigenaar) * 1.5 || 1; zet('Achter de muren', this.ommuurd(p) && !R.binnen ? this.hout(p) ? 3 + p.fort : 6 + p.fort * 2 : 0); zet(a > v ? 'Ze zijn ver in de minderheid' : 'Ze zijn met veel', clamp(-Math.log2(a / v) * 9, -26, 12)); const g = this.gaten(p); zet(g > 1 ? 'Gaten in de muur' : 'Een bres in de muur', R.binnen ? 0 : -(g ? 8 + 4 * Math.min(3, g) : 0)); zet('De straten zijn verloren', R.binnen ? -24 : 0); zet('De burcht brokkelt af', -(1 - this.heel(p)) * 22); zet('Honger', -Math.min(72, R.honger * 1.8)); zet('Al zo lang ingesloten', -Math.min(12, R.dagen * .06)); if (this.ontzet(p)) zet('Er komt hulp aan', 14); return L;
  }
  /** Is er een leger onderweg om de stad te bevrijden? */
  ontzet(p: Provincie) { return this.o.legers.some(l => !l.vloot && l.pad.length && l.pad[l.pad.length - 1] === p.id && (l.huis === p.eigenaar || this.o.isVriend(l.huis, p.eigenaar))); }
  private moed(p: Provincie, R: Ring, B: Leger[]) { const wil = clamp(70 + this.moedLijst(p, R, B).reduce((s, q) => s + q.n, 0), 0, 100); R.moed = clamp(lerp(R.moed, wil, .075), 0, 100); if (this.thuis(p)) return; const leeg = this.bezetting(p) < 12 && !this.o.binnen(p).some(l => troepTel(l.troep) > 20), op = R.moed < 14 && (R.honger > 6 || R.binnen || this.gaten(p) > 0); if (leeg || op) this.o.neem(B.find(l => l.huis === R.door) ?? B[0], p, R.honger > 3 ? 'honger' : 'overgave'); }
  /** Vraagt de stad om zich over te geven. Wie nog moed heeft, lacht. */
  waaromNiet(p: Provincie): string | null { const R = this.van(p); if (!R) return 'Hier ligt geen leger voor de muren'; if (this.o.strijden.some(s => s.prov === p.id)) return 'Er wordt nu gevochten'; if (R.eis !== undefined && this.r.w.tel - R.eis < 200) return `Ze praten pas weer over ${Math.ceil((200 - this.r.w.tel + R.eis) / 10)} dagen`; return null; }
  eis(p: Provincie): { ja: boolean; tekst: string } | string { const f = this.waaromNiet(p); if (f) return f; const R = this.van(p)!, B = this.leger(p); R.eis = this.r.w.tel; if (R.moed < 36) { this.o.neem(B.find(l => l.huis === 0) ?? B[0], p, 'overgave'); return { ja: true, tekst: `De stadsvoogd van ${p.naam} knielt en overhandigt de sleutels.` }; } R.moed = Math.min(100, R.moed + 2); const L = this.moedLijst(p, R, B).filter(q => q.n > 0).sort((a, b) => b.n - a.n)[0]; return { ja: false, tekst: `Ze weigeren. ${L ? `Hun moed: ${L.tekst.toLowerCase()}.` : 'Ze hopen nog op hulp.'} Bij een moed onder de 36 geven ze toe, nu is het ${Math.round(R.moed)}.` }; }

  // ─── Uitval en bestorming ───
  /** 's Nachts sluipt er soms een groep de poort uit om het tuig in brand te steken. */
  private uitval(p: Provincie, R: Ring, B: Leger[]): boolean {
    if (this.thuis(p) || R.binnen || this.o.strijden.some(s => s.prov === p.id)) return false; const G = this.bezetting(p) + this.o.binnen(p).reduce((s, l) => s + troepTel(l.troep), 0), man = B.reduce((s, l) => s + troepTel(l.troep), 0); if (G > 60 && R.moed > 45 && this.rng.next() < .011) { const l = B[Math.floor(this.rng.next() * B.length)], e = TUIG.filter(q => (l.troep[q] ?? 0) >= 1).sort((a, b) => eenheid(b).goud - eenheid(a).goud)[0], v = Math.round(6 + this.rng.next() * 14); for (const [q, k] of troepLijst(l.troep)) if (!isStuk(q)) l.troep[q] = k * (1 - Math.min(.1, v / man)); if (e) l.troep[e]! -= 1; troepNet(l.troep); this.dun(p, 1 - Math.min(.12, v * .8 / G)); if (l.huis === 0) this.r.w.meld('let', 'vuur', `Uitval uit ${p.naam}`, e ? `In het donker staken ze een ${eenheid(e).naam.toLowerCase()} in brand. ${v} man verloren.` : `Een nachtelijke aanval op het kamp kostte ${v} man.`); }
    /* staat er binnen een groter leger dan erbuiten, dan komt het naar buiten */ if (R.dagen % 9 === 4 && G > man * .75 && this.rng.next() < .5) { const s = this.o.uitvalVan(p); if (s && this.o.kans(s) > .56) { this.o.meldStrijd(s); return true; } } return false;
  }
  /** Wat een vreemde vorst doet: bestormen als het kan, wachten als het moet, opbreken als het zinloos is. De speler kan zijn legers hetzelfde laten doen. */
  private besluit(p: Provincie, R: Ring, B: Leger[]) {
    if (R.binnen) return; const o = this.o, l = B.find(q => q.huis === R.door) ?? B[0]; if (!R.door && !R.storm) return; if (this.r.w.tel % 20 && R.dagen % 2) return; const s = o.stormplan(l, p), k = o.kans(s), thuis = this.thuis(p), gat = this.gaten(p); if (!R.door) { if (gat && k > .52) { R.storm = false; this.storm(s); } return; }
    const durf = thuis ? .36 : .48, open = gat > 0 || !this.ommuurd(p) && R.dagen > 9; if ((open && k > durf) || (k > .8 && R.dagen > 16) || (R.dagen > R.geduld * 2 && k > .3)) { o.meldStrijd(s); return; } R.aanpak = gat >= 3 || (k < .2 && !this.perDag(p, B, 'poort', false)) ? 'honger' : 'sloop';
    if (R.dagen > R.geduld * 2.6 && k < .24 && this.dagenEten(p) > 30) { o.breekOp(l); if (p.eigenaar === 0) this.r.w.meld('goed', 'schild', thuis ? 'De belegeraars trekken af' : `Beleg van ${p.naam} opgebroken`, 'Hun voorraden zijn op en de stad houdt nog stand.'); }
  }
  /** Een bestorming in de wereld: er wordt dagen achtereen gevochten, bij de bres en in de straten. */
  storm(s: Strijd) { const o = this.o, [a, v] = o.krachten(s), u = berekenSlag(a, v, this.rng), p = this.r.prov[s.prov], R = this.van(p), D = R ? this.delen(p) : [], k = R ? this.kamp(p) : null, gat = D.filter(d => d.hp <= 0).sort((x, y) => k ? Math.hypot(x.x - k.x, x.z - k.z) - Math.hypot(y.x - k.x, y.z - k.z) : 0)[0] ?? D.filter(d => d.soort === 'poort').sort((x, y) => k ? Math.hypot(x.x - k.x, x.z - k.z) - Math.hypot(y.x - k.x, y.z - k.z) : 0)[0], g = this.kasteel(p), over = Math.min(...[a.troep, v.troep].map((t, i) => troepTel(u.rest[i]) / Math.max(1, troepTel(t)))); s.gaande = { t: 0, duur: Math.round(clamp(12 + over * 13 + (troepTel(a.troep) + troepTel(v.troep)) / 80, 12, 30)), wint: u.winnaar === 0, begin: [{ ...a.troep }, { ...v.troep }], rest: u.rest, x: Math.round(gat?.x ?? g?.x ?? p.x), z: Math.round(gat?.z ?? g?.z ?? p.y) }; if (!o.strijden.includes(s)) o.strijden.push(s); this.r.w.gebeurtenissen.push({ soort: 'storm', x: s.gaande.x, z: s.gaande.z }); this.versie++; this.r.versie++; }
  /** Hoeveel er nu nog staan aan beide kanten. */
  nu(s: Strijd): [Troepen, Troepen] { const G = s.gaande!, f = clamp(G.t / G.duur, 0, 1), q = (i: 0 | 1) => { const u: Troepen = {}; for (const [e, n] of troepLijst(G.begin[i])) u[e] = lerp(n, G.rest[i][e] ?? 0, f); return u; }; return [q(0), q(1)]; }
  /** Een dag verder in elke bestorming. */
  gevechten() { for (const s of [...this.o.strijden]) { const G = s.gaande; if (!G) continue; if (++G.t >= G.duur) { this.o.uitslag(s, G.wint, G.begin, G.rest); continue; } } }
  /** Breekt een bestorming af: beide kanten houden over wat er nu nog staat. */
  staak(s: Strijd) { if (!s.gaande) return; const n = this.nu(s); this.o.staak(s, s.gaande.begin, n.map(t => { const u: Troepen = {}; for (const [e, k] of troepLijst(t)) u[e] = Math.round(k); return u; }) as [Troepen, Troepen]); this.versie++; }
  /** De straten zijn genomen. Geeft true als de burcht nog standhoudt en het beleg dus doorgaat. */
  ingenomen(l: Leger, p: Provincie): boolean {
    const thuis = this.thuis(p), g = this.kasteel(p); if (!g || g.staat === 'bouw' && g.schade === undefined && thuis || this.heel(p) <= 0) return false; const n = thuis ? troepTel(deel(this.o.garnizoen, false)) : p.garnizoen; if (n < 14) return false; const R = this.begin(l, p, true); R.doel = null; R.aanpak = 'sloop'; R.moed = Math.min(R.moed, 46); this.r.v.steekAan(p.id, .08); return true;
  }

  // ─── Herstel ───
  private herstel() {
    const r = this.r, dagen = r.w.tel / 10; for (const p of r.prov) { if (p.zee || this.ring.has(p.id)) continue; const b = this.burcht.get(p.id), M = this.muur.get(p.id), stuk = M ? M.D.filter(d => d.hp < 1) : []; if (b === undefined && !stuk.length) continue; const thuis = this.thuis(p), V = r.w.voorraad, tempo = r.a.bouw(p.id); if (thuis && V.steen < 6) { if (dagen % 60 < 1) r.w.meld('let', 'steen', 'Geen steen om de muren te herstellen', 'De bressen blijven open tot er weer steen is.'); continue; }
      let n = .036 * tempo * (thuis ? 1.6 : 1); if (thuis) r.w.stop('steen', -n * 16); const d = stuk.sort((x, y) => (y.soort === 'poort' ? 1 : 0) - (x.soort === 'poort' ? 1 : 0) || y.hp - x.hp)[0]; let dicht = false; if (d) { const was = d.hp; d.hp = Math.min(1, d.hp + n); dicht = d.hp >= 1; if (dicht || Math.floor(was * 4) !== Math.floor(d.hp * 4) || was <= 0) this.merk(p, M!.w, M!.D); if (dicht && stuk.length === 1 && p.eigenaar === 0) r.w.meld('goed', 'steen', `De muur van ${p.naam} is weer dicht`, 'De metselaars hebben het laatste gat gevuld.'); } else if (b !== undefined) { n *= .28; const q = b + n; if (q >= 1) this.burcht.delete(p.id); else this.burcht.set(p.id, q); const w = this.wereld(p); if (w && (q >= 1 || Math.floor(b * 20) !== Math.floor(q * 20))) { this.merk(p, w, this.delen(p)); if (q >= 1 && p.eigenaar === 0) r.w.meld('goed', 'kasteel', `De burcht van ${p.naam} staat weer`, 'De steigers kunnen weg.'); } }
    }
  }

  // ─── Voor het paneel ───
  /** Alles wat je over een beleg wilt weten. */
  overzicht(p: Provincie) {
    const R = this.van(p); if (!R) return null; const B = this.leger(p), S = this.o.strijden.find(s => s.prov === p.id && s.gaande) ?? null, d = R.aanpak === 'sloop' || R.binnen ? this.doel(p, R, B) : null, soort: Doelsoort | null = !d ? null : d === 'burcht' ? 'burcht' : d.soort, n = soort ? this.perDag(p, B, soort, R.binnen) : 0, hp = d === 'burcht' ? this.heel(p) : d ? d.hp : 0, gat = this.gaten(p), l = B.find(q => q.huis === R.door) ?? B[0], wacht = !!l && !R.binnen && !S; return { R, B, S, fase: R.binnen ? 3 : S ? 2 : gat ? 1 : 0, soort, doel: d, hp, /** Dagen tot het doel breekt. */ nog: n > 0 && d ? Math.ceil(hp * this.taai(p, d) / n) : null, gaten: gat, burcht: this.heel(p), bezetting: Math.round(this.bezetting(p)), man: B.reduce((s, q) => s + troepTel(q.troep), 0), nodig: Math.round(this.nodig(p)), eten: this.dagenEten(p), zee: this.overZee(p, R), kans: wacht ? this.o.kans(this.o.stormplan(l, p)) : null, tuig: this.tuig(B), kasteel: ['motte', 'stenen burcht', 'koningsburcht'][this.stand(p)], ommuurd: this.ommuurd(p) };
  }
  /** Alle belegeringen waar wij bij betrokken zijn. */
  onze() { return [...this.ring].filter(([id, R]) => R.door === 0 || this.r.prov[id].eigenaar === 0).map(([id]) => this.r.prov[id]); }
  /** Een vaste plek per dag, zodat het beeld bij dezelfde stand hetzelfde toont. */ toeval(p: number, n: number) { return hash01(p, n, 91); }

  naarJson() { const m: [number, [number, number, number][]][] = []; for (const [id, M] of this.muur) { const s = M.D.filter(d => d.hp < 1).map(d => [Math.round(d.x), Math.round(d.z), +d.hp.toFixed(3)] as [number, number, number]); if (s.length) m.push([id, s]); } for (const [id, s] of this.los) m.push([id, s]); return { ring: [...this.ring], burcht: [...this.burcht].map(([a, b]) => [a, +b.toFixed(4)] as [number, number]), muur: m }; }
  vanJson(j: ReturnType<Belegering['naarJson']> | undefined) { this.ring = new Map(j?.ring ?? []); this.burcht = new Map(j?.burcht ?? []); this.muur.clear(); this.los = new Map(j?.muur ?? []); /* een beleg uit een ouder spel krijgt alsnog zijn ring */ for (const l of this.o.legers) if (l.beleg && !this.ring.has(l.prov) && this.r.prov[l.prov] && !this.r.prov[l.prov].zee) { const R = this.begin(l, this.r.prov[l.prov]); R.dagen = Math.round(l.beleg.dagen); l.beleg.dagen = R.dagen; } }
}

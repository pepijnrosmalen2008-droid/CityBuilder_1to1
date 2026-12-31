import { eenheid, troepLijst, troepTel } from '../core/eenheden';
import { opLijn, type Lijn } from '../core/continent';
import { V2, clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import type { Post } from './forten';
import type { Leger } from './oorlog';
import type { Huis, Provincie, Rijk } from './rijk';
import type { Boog } from './veldtocht';
import { BLIK } from './zicht';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// SPEURDERS: wat de andere vorsten van ons weten
// Een andere vorst ziet net zo weinig als wij. Voor hij aanvalt stuurt hij een handvol ruiters vooruit: die tellen de
// mannen op de muur en onthouden waar een fort staat. Kent hij een fort, dan trekt zijn leger er met een boog omheen,
// zolang dat niet te ver is; wat langs de weg achterblijft, snijdt wel de wagens met eten af. Vang je zijn ruiters, dan
// weet hij niets. Een onervaren vorst verkent niet en loopt overal tegenaan; een meester blijft ook uit het zicht van je
// torens. Dat hangt aan dezelfde stand als hoe goed hij bouwt.
// ════════════════════════════════════════════════════════════════════════════════════

/** Hoe goed een vorst verkent, bij elke stand van zijn kunde. */
export const LIST: { /** Kans per maand dat hij ruiters stuurt. */ speur: number; groepen: number; /** Zoveel keer langer mag een omweg zijn. */ om: number; /** Hoe ver hij ernaast zit als hij niets weet. */ mis: number; /** Blijft uit het zicht van torens. */ luw: boolean; tekst: string }[] = [
  { speur: 0, groepen: 0, om: 0, mis: 1.25, luw: false, tekst: 'Ze verkennen niet en lopen recht op je forten af.' },
  { speur: .5, groepen: 1, om: 1.5, mis: 1, luw: false, tekst: 'Ze sturen vaak ruiters vooruit en trekken om een fort heen als dat niet ver om is.' },
  { speur: .85, groepen: 1, om: 2, mis: .85, luw: false, tekst: 'Ze kijken eerst en trekken dan pas op, om je forten heen.' },
  { speur: 1, groepen: 2, om: 2.6, mis: .7, luw: true, tekst: 'Ze kijken eerst, trekken om je forten heen en blijven uit het zicht van je torens.' },
];
/** De weg die een leger kiest: waar het omheen trekt, en welke forten het hoe dan ook tegenkomt. */
export interface Gids { mijd: Boog[]; om: number[]; door: Post[]; /** Zoveel keer langer dan rechtdoor. */ langer: number }
const RECHT: Gids = { mijd: [], om: [], door: [], langer: 1 };
/** Zo lang is wat verkenners zagen nog goed genoeg om op af te gaan, in maanden. */
const VERS = 5, GROEP = 12, PRIJS = 45, RUIM = 34;

export class Speurders {
  private S: Map<number, { t: number; n: number }>[] = []; private F: Map<number, number>[] = []; private rng: Rng;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x2b7d); }
  private get w() { return this.r.w; }
  private get o() { return this.r.o; }
  private streken(h: number) { return this.S[h] ??= new Map(); }
  private fort(h: number) { return this.F[h] ??= new Map(); }
  /** Hoe goed dit huis verkent. */
  list(h: number) { return LIST[clamp(this.r.huizen[h]?.opbouw ?? this.r.b.opbouw, 0, 3)]; }
  /** Groepen die nu onderweg zijn. */
  groepen(h: number) { return this.o.legers.filter(l => l.huis === h && l.speur); }

  // ─── Weten ───
  /** Zoveel maanden geleden zag dit huis deze stad, of null als het er nooit keek. */
  oud(h: number, p: number) { const k = this.S[h]?.get(p); return k ? (this.w.tel - k.t) / MAAND : null; }
  /** Zoveel keer zo sterk denkt dit huis dat de verdediging is. Hoe verser het bericht, hoe dichter bij de waarheid. */
  gok(h: number, p: Provincie) { const m = this.oud(h, p.id), g = .74 + hash01(h * 31 + p.id, Math.floor(this.w.tel / MAAND / 5), this.w.seed & 1023) * .58, L = this.list(h); return Math.max(.5, 1 + (g - 1) * L.mis * (m === null ? 1 : clamp(m / 10, .06, 1))); }
  /** Weet dit huis dat dit fort er staat? Wie geen vijand is, hoeft het niet te weten. */
  kent(h: number, fort: number) { return this.F[h]?.has(fort) ?? false; }
  /** Vijandelijke forten die dit huis kent en die nog overeind staan. */
  private forten(h: number) { return this.r.f.alle().filter(q => (this.F[h]?.has(q.g.id) || (!h && this.r.z.zietPlek(q.g.x, q.g.z))) && this.o.isVijand(h, q.huis) && this.r.f.staat(q)); }
  /** Een leger loopt ertegenaan: nu weet zijn heer het ook. */
  stuitte(h: number, q: Post) { this.fort(h).set(q.g.id, this.w.tel); }
  /** Rondkijken: elk huis eens in de zes tellen, om de beurt. */
  private kijk(h: number) {
    const { r, o, w } = this, E = r.z.ogen(h), S = this.streken(h), F = this.fort(h); for (const q of r.f.alle()) if (q.huis !== h && !F.has(q.g.id) && E.some(k => (k.x - q.g.x) ** 2 + (k.z - q.g.z) ** 2 < k.r * k.r)) F.set(q.g.id, w.tel);
    for (const p of r.prov) if (!p.zee && p.eigenaar >= 0 && p.eigenaar !== h && !o.isVriend(h, p.eigenaar) && r.z.zietStad(h, p)) S.set(p.id, { t: w.tel, n: Math.round(p.garnizoen) });
  }

  // ─── De weg kiezen ───
  /** Houdt dit fort een leger op dat deze lijn volgt? Net als onderweg: pas als het dichterbij komt. */
  raakt(L: Lijn, q: V2, R: number) { for (let d = 0; d < L.L; d += 40) { const a = opLijn(L, d), e = Math.hypot(q.x - a.x, q.z - a.z); if (e > R + 60) { d += Math.max(0, Math.floor((e - R - 60) / 40)) * 40; continue; } if (e < R) { const b = opLijn(L, Math.min(L.L, d + 40)); if (Math.hypot(q.x - b.x, q.z - b.z) < e - 4) return true; } } return false; }
  /** De beste weg langs deze provincies, met wat dit huis weet. */
  weg(l: Leger, pad: number[], om = this.list(l.huis).om): Gids {
    const f = this.r.f; if (l.vloot || !om || !pad.length || this.r.z.spion(l)) return RECHT; const F = this.forten(l.huis).filter(q => !l.langs?.includes(q.g.id)), eind = this.r.prov[pad[pad.length - 1]], T: Boog[] = l.huis && !eind.eigenaar && this.list(l.huis).luw ? this.torens(l.huis) : []; if (!F.length && !T.length) return RECHT;
    const v = this.r.v, recht = v.benen(l, pad), L0 = recht.reduce((s, q) => s + q.L, 0), R = (q: Post) => f.bereik(q.huis), raak = F.filter(q => recht.some(b => this.raakt(b, q.g, R(q)))); if (!raak.length && !T.length) return RECHT;
    /* eerst om alles heen; wat dan nog in de weg staat, bewaakt een brug, een pas of de stad zelf */ const boog = (q: Post): Boog => [Math.round(q.g.x), Math.round(q.g.z), Math.round(R(q) + RUIM), 24], bij = F.filter(q => recht.some(b => Math.hypot(b.pts[0].x - q.g.x, b.pts[0].z - q.g.z) < b.L + 1500)); let M = [...bij.map(boog), ...T], B = v.benen(l, pad, M), door = raak.length || T.length ? bij.filter(q => B.some(b => this.raakt(b, q.g, R(q)))) : [];
    if (door.length) { M = [...bij.filter(q => !door.includes(q)).map(boog), ...T]; if (!M.length) return { ...RECHT, door: raak }; B = v.benen(l, pad, M); door = bij.filter(q => B.some(b => this.raakt(b, q.g, R(q)))); } const L1 = B.reduce((s, q) => s + q.L, 0); if (L1 > L0 * om + 300 || (door.length && door.length >= raak.length)) return raak.length ? { ...RECHT, door: raak } : RECHT; return { mijd: M, om: raak.filter(q => !door.includes(q)).map(q => q.g.id), door, langer: L1 / Math.max(1, L0) };
  }
  /** Torens van de kroon in streken waar zijn ruiters geweest zijn. */
  private torens(h: number): Boog[] { const S = this.streken(h); return this.r.z.torens().filter(q => S.has(this.r.v.C.provincie(q.x, q.z))).slice(0, 8).map(q => [Math.round(q.x), Math.round(q.z), Math.round(Math.min(q.r, BLIK.toren) * .8), 1.9]); }
  /** Zet een leger op zijn weg. Wat er achterblijft, houdt straks de wagens tegen. */
  leid(l: Leger, g: Gids) { if (!g.mijd.length) return; l.mijd = g.mijd; for (const id of g.om) if (!l.langs?.includes(id)) (l.langs ??= []).push(id); }
  /** Hoe zwaar deze weg weegt tegen de kans op winst. */
  last(l: Leger, g: Gids) { let n = Math.min(.14, (g.langer - 1) * .07); for (const q of g.door) { const k = this.r.f.kans(l, q), tuig = troepLijst(l.troep).some(([e]) => eenheid(e).klasse === 'tuig'); n += tuig ? .07 : k > .7 ? .1 : .3; } return n; }
  /** Staat een leger voor een fort, dan kan het er ook met een boog omheen. Geeft de extra meters, of null als dat hier niet kan. */
  omweg(l: Leger): { g: Gids; meter: number } | null {
    const q = l.voor && this.r.f.van(l.voor.f), v = this.r.v, m = v.mars(l); if (!q || !m || l.vloot) return null; const R = this.r.f.bereik(q.huis), ander = this.forten(l.huis).filter(k => k !== q && k.g.id !== q.g.id && !l.langs?.includes(k.g.id) && Math.hypot(k.g.x - q.g.x, k.g.z - q.g.z) < 3000), M: Boog[] = [[Math.round(q.g.x), Math.round(q.g.z), Math.round(R + RUIM), 24], ...ander.map((k): Boog => [Math.round(k.g.x), Math.round(k.g.z), Math.round(this.r.f.bereik(k.huis) + RUIM), 24])], a = opLijn(m.l, m.d), e = m.l.pts[m.l.pts.length - 1], P = l.pad.length ? v.benen(l, l.pad, M) : [v.tussen(a, e, false, M)];
    /* het staat al binnen schot: daarom telt een klein stukje dichterbij niet mee */ if (P.some(b => this.raakt(b, q.g, R - 45))) return null; const L1 = P.reduce((s, b) => s + b.L, 0), L0 = m.l.L - m.d + (l.pad.length > 1 ? v.benen(l, l.pad).slice(1).reduce((s, b) => s + b.L, 0) : 0); return { g: { mijd: M, om: [q.g.id], door: [], langer: L1 / Math.max(1, L0) }, meter: Math.max(0, Math.round(L1 - L0)) };
  }
  omtrek(l: Leger): string | null { const u = this.omweg(l), q = l.voor && this.r.f.van(l.voor.f); if (!u || !q) return 'Hier is geen weg omheen'; const p = this.r.prov[this.r.v.C.provincie(q.g.x, q.g.z)]; this.o.buig(l, u.g.mijd); this.leid(l, u.g); l.voor = undefined; this.r.versie++; if (!l.huis) this.w.meld('info', 'fort', `${l.naam} trekt eromheen`, `Ongeveer ${Math.round(u.meter / 100) * 100} meter om, buiten schot. Zolang het fort er staat, komen er geen wagens achter ons aan.`, q.g); else if (!q.huis) this.w.meld('let', 'fort', `Ze trekken om ons fort in ${p.naam} heen`, `${this.r.huizen[l.huis].naam} laat het links liggen. Hun wagens komen er niet langs: ze moeten eten van het land.`, q.g); return null; }

  // ─── Ruiters vooruit ───
  /** Wacht dit huis nog op bericht uit deze streek? */
  wacht(h: number, p: number) { const m = this.oud(h, p); return (m === null || m > VERS) && this.o.legers.some(l => l.huis === h && l.speur?.p === p); }
  /** Stuurt een groep vooruit naar waar het plan of de oorlog om gaat. */
  stuurUit(h: Huis, A: Leger[], V: number[]) {
    const K = this.list(h.id), { r, o } = this, G = this.groepen(h.id); if (G.length >= K.groepen || this.rng.next() > K.speur) return; const P = h.plan, W: number[] = []; if (P && P.p !== undefined && P.f && P.s !== 'wonder' && r.prov[P.p].eigenaar !== h.id) W.push(P.p); if (V.length) for (const p of V.flatMap(v => r.landen(v)).filter(p => p.buren.some(b => r.prov[b].eigenaar === h.id)).sort((a, b) => (this.oud(h.id, b.id) ?? 99) - (this.oud(h.id, a.id) ?? 99) || a.id - b.id)) W.push(p.id);
    const doel = W.find(p => { const m = this.oud(h.id, p); return (m === null || m > VERS - 1) && !G.some(g => g.speur!.p === p); }); if (doel === undefined) return; const van = A.find(l => !l.beleg && !l.pad.length && !l.keer && o.legers.includes(l) && r.prov[l.prov].eigenaar === h.id && (l.troep.verkenner ?? 0) >= GROEP + 4); if (!van && (h.goud ?? 0) < PRIJS) return;
    const l = o.nieuw(h.id, van?.prov ?? h.hoofd, false, { verkenner: GROEP }, `Verkenners van ${h.naam}`); if (van) { van.troep.verkenner! -= GROEP; l.erv = van.erv; } else h.goud! -= PRIJS; l.speur = { p: doel, tot: this.w.tel + MAAND * 3 }; const q = r.z.kijkplek(l, r.prov[doel]); if (!q || o.naar(l, q.x, q.z)) { if (van) van.troep.verkenner! += GROEP; else h.goud! += PRIJS; o.verwijder(l); return; }
    /* tijd genoeg voor de weg heen, ook als die lang is */ l.speur.tot += Math.round(r.v.benen(l, l.pad).reduce((s, b) => s + b.L, 0) / r.v.tempo(l) * 12);
  }
  /** Rijden, kijken, en weer weg voor iemand ze te pakken krijgt. */
  private rijd(l: Leger) {
    const { r, o, w } = this, s = l.speur!, q = r.v.plek(l), stil = !l.pad.length && !l.keer; for (const k of o.legers) { if (k.vloot || !o.isVijand(l.huis, k.huis) || k.speur) continue; const p = r.v.plek(k); if (Math.hypot(p.x - q.x, p.z - q.z) < 175 && ruiters(k) >= 6 && r.z.ziet(k.huis, l)) { this.vang(l, k); return; } } if (!r.landen(l.huis).length) { o.verwijder(l); return; }
    if (s.p < 0) { if (stil && r.prov[l.prov].eigenaar === l.huis) this.thuis(l); else if (stil) { o.naarHuis(l); if (!l.pad.length && w.tel > s.tot) o.verwijder(l); } return; }
    const vers = (this.oud(l.huis, s.p) ?? 9) < .2; if (stil && vers) { s.wacht ??= w.tel + 90 + Math.floor(this.rng.next() * 90); if (w.tel < s.wacht) return; } else if (!(stil || w.tel > s.tot)) return; s.p = -1; s.wacht = undefined; s.tot = w.tel + MAAND * 4; o.naarHuis(l);
  }
  /** Terug bij de eigen mensen: ze sluiten zich weer aan. */
  private thuis(l: Leger) { const m = this.o.legers.find(q => q !== l && q.huis === l.huis && !q.vloot && !q.speur && !q.tocht); if (m) m.troep.verkenner = (m.troep.verkenner ?? 0) + (l.troep.verkenner ?? 0); this.o.verwijder(l); }
  /** Wie ze inhaalt, krijgt te horen waar ze voor kwamen. Te voet haal je ze niet in. */
  vang(l: Leger, k: Leger | null, waar?: Provincie) {
    const { r, o, w } = this, H = r.huizen[l.huis], q = r.v.plek(l), p = waar ?? r.prov[r.v.C.provincie(q.x, q.z)], doel = l.speur && l.speur.p >= 0 ? r.prov[l.speur.p] : null; if (k && ruiters(k) < 6 && this.rng.next() > .3) { if (!k.huis) w.meld('let', 'e-verkenner', 'Ze zijn ons te snel af', 'Te voet haal je ruiters niet in. Stuur lichte ruiters of ridders achter ze aan.', q); if (l.speur) { l.speur.p = -1; l.speur.tot = w.tel + MAAND * 4; } o.naarHuis(l); return; }
    const heer = k ? k.huis : p.eigenaar; o.verwijder(l); if (heer) return; w.meld('goed', 'e-verkenner', `Verkenners van ${H.naam} gevangen`, `${doel && !doel.eigenaar ? `Ze telden de mannen op de muur van ${doel.naam}. Nu hoort hun heer niets.` : 'Hun heer wacht op een bericht dat niet komt.'}${o.isVijand(0, H.id) ? '' : ` ${H.titel} ${H.vorst} is dus iets van plan.`}`, q); if (!o.isVijand(0, H.id)) H.relatie = Math.max(-100, H.relatie - 4);
  }
  /** Onze mensen zien vreemde ruiters in of vlak bij ons land. */
  inZicht(l: Leger, q: V2) {
    const s = l.speur!, P = this.r.prov, n = this.r.v.C.provincie(q.x, q.z), H = this.r.huizen[l.huis]; if (s.gezien || s.p < 0 || P[s.p].eigenaar || !(P[n] && (!P[n].eigenaar || P[n].buren.some(b => !P[b].eigenaar && !P[b].zee)))) return; s.gezien = true; const vij = this.o.isVijand(0, l.huis);
    this.w.meld('let', 'oog', vij ? `Verkenners van ${H.naam}` : 'Vreemde ruiters', vij ? `Een tiental ruiters rijdt naar ${P[s.p].naam}. Jaag ze op met eigen ruiters: dan komt hun heer niets te weten.` : `Een tiental ruiters bekijkt de muren van ${P[s.p].naam}. Ze horen bij ${H.naam}. Wie zo kijkt, is iets van plan.`, { x: q.x, z: q.z });
  }

  // ─── De klok ───
  begin(showcase: boolean) { /* de buren kennen elkaar al */ for (const h of this.r.vorsten()) { this.kijk(h.id); if (showcase) for (const p of this.r.prov) if (!p.zee && p.eigenaar >= 0 && p.eigenaar !== h.id && p.buren.some(b => this.r.prov[b].eigenaar === h.id)) { const S = this.streken(h.id); if (!S.has(p.id)) S.set(p.id, { t: this.w.tel - MAAND * 4, n: Math.round(p.garnizoen) }); } } }
  stap() { const t = this.w.tel; if (t % 10) return; const n = this.r.huizen.length; for (let h = 1; h < n; h++) if ((t / 10 + h) % 6 === 0 && this.r.landen(h).length) this.kijk(h); if (t % 20 === 0) for (const l of [...this.o.legers]) if (l.speur) this.rijd(l); }
  /** Verkenners in een vreemd land lopen het risico om betrapt te worden, net als die van ons. */
  maand() {
    const { r, o } = this; for (const l of [...o.legers]) { if (!l.speur) continue; if (!r.z.spion(l)) { l.speur = undefined; continue; } const q = r.v.plek(l), p = r.prov[r.v.C.provincie(q.x, q.z)]; if (!p || p.zee || p.eigenaar < 0 || p.eigenaar === l.huis || o.isVriend(l.huis, p.eigenaar)) continue; const kans = p.eigenaar ? .08 : r.z.toont(l) ? .25 : .05; if (this.rng.next() < kans) this.vang(l, null, p); }
    /* forten die er niet meer staan, vergeten */ const B = new Set(r.f.alle().map(q => q.g.id)); for (const F of this.F) if (F) for (const id of F.keys()) if (!B.has(id)) F.delete(id);
  }

  naarJson() { const H = this.r.huizen.map((_, h) => h); return { s: H.map(h => [...this.streken(h)].map(([p, k]) => [p, k.t, k.n])), f: H.map(h => [...this.fort(h)]) }; }
  vanJson(j?: ReturnType<Speurders['naarJson']>) { this.S = (j?.s ?? []).map(L => new Map((L ?? []).map(([p, t, n]) => [p, { t, n }]))); this.F = (j?.f ?? []).map(L => new Map(L ?? [])); }
}
/** Ruiters die anderen kunnen inhalen. */
function ruiters(l: Leger) { return l.vloot ? 0 : troepTel(Object.fromEntries(troepLijst(l.troep).filter(([e]) => eenheid(e).klasse === 'ruiter'))); }

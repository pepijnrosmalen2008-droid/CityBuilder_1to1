import { GebouwType, info } from '../core/gebouwen';
import type { Bundel, Goed } from '../core/goederen';
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import { WEGEN } from '../core/wegen';
import { GOED, STAPGEBOUW, huisTal, huizenIn } from './nederzetting';
import type { Huis, Provincie } from './rijk';
import { ontginning } from './uitleg';
import { OPHOUT, PALISSADE } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// BOUWPLAN: wat een vorst wil bouwen, en wat dat kost
// Een andere vorst betaalt precies wat de speler betaalt: hetzelfde goud, hetzelfde hout en steen, dezelfde
// bouwtijd. Wat hij kiest hangt af van drie dingen. Zijn aanpak geldt voor het hele rijk en verandert soms.
// De rol van een stad zegt waar die plaats voor dient. En de stand van zaken zegt wat er nu mist.
// Daardoor bouwt geen rijk hetzelfde, en is geen stad een kopie van haar buur.
// ════════════════════════════════════════════════════════════════════════════════════

/** Een bouwplaats. */
export interface Werk { s: string; t: number; duur: number; /** Hoeveel afgebouwde stappen er in het rijtje voor deze komen. */ na: number; /** Hout, steen en ijzer dat nog gebracht moet worden. */ m: [number, number, number]; /** Wat er in totaal nodig is. */ tot: number; /** Hier wacht het werk op. */ mist?: string }
export type Aanpak = 'boeren' | 'krijg' | 'vesting' | 'handel' | 'geloof' | 'groei';
export type Rol = 'hof' | 'graan' | 'grens' | 'markt' | 'ambacht' | 'bisdom' | 'mijn';
type Gewicht = Partial<Record<string, number>>;
export const AANPAK: Record<Aanpak, { naam: string; tekst: string; icoon: string; /** Wat hij liever wel of niet bouwt. */ w: Gewicht; /** Deze rollen deelt hij vaker uit. */ rol: Partial<Record<Rol, number>>; /** Zoveel goud houdt hij achter de hand. */ kas: number }> = {
  boeren: { naam: 'Volle schuren', tekst: 'Eerst akkers en voorraad, dan pas soldaten.', icoon: 'graan', w: { b: 1.7, O: 1.6, G: 1.6, d: 1.2, h: 1.15, z: .62, y: .6, r: .6, w: .4, f: .8, t: .8 }, rol: { graan: 1.7 }, kas: 90 },
  krijg: { naam: 'Zwaard voorop', tekst: 'Kazernes en stallen gaan voor alles.', icoon: 'zwaard', w: { z: 1.9, y: 1.8, r: 1.75, w: 1.6, t: 1.1, a: 1.1, k: .55, K: .6, S: .4, H: .7, R: .7, U: .5, u: .8 }, rol: { grens: 1.6, mijn: 1.2 }, kas: 40 },
  vesting: { naam: 'Dikke muren', tekst: 'Wie hierheen wil, moet eerst langs een muur.', icoon: 'kasteel', w: { f: 2.2, t: 1.9, y: 1.4, z: 1.15, G: 1.5, w: .6, r: .6, I: .7 }, rol: { grens: 1.7, mijn: 1.3 }, kas: 80 },
  handel: { naam: 'Volle beurzen', tekst: 'Werkplaatsen, pakhuizen en drukke wegen.', icoon: 'goud', w: { a: 1.7, P: 1.8, I: 1.7, M: 1.3, d: 1.5, u: 1.25, z: .6, r: .55, y: .7, w: .4, R: 1.3 }, rol: { markt: 1.8, ambacht: 1.4 }, kas: 140 },
  geloof: { naam: 'Torens naar de hemel', tekst: 'Kerken, scholen en hospitalen voor het volk.', icoon: 'geloof', w: { k: 2, K: 1.7, S: 1.9, H: 1.7, U: 1.5, D: 1.3, z: .7, r: .55, w: .35 }, rol: { bisdom: 2.2 }, kas: 70 },
  groei: { naam: 'Veel volk', tekst: 'Zo veel mogelijk huizen, zo snel als het kan.', icoon: 'persoon', w: { h: 1.45, s: 1.3, p: 1.25, b: 1.25, u: .75, k: .8, f: .85 }, rol: { markt: 1.2, graan: 1.2 }, kas: 40 },
};
export const ROLLEN: Record<Rol, { naam: string; w: Gewicht }> = {
  hof: { naam: 'Hofstad', w: { z: 1.6, r: 1.35, y: 1.25, k: 1.5, R: 1.6, U: 1.6, S: 1.2, H: 1.2, f: 1.4, u: 1.3 } },
  graan: { naam: 'Graanstad', w: { b: 2, O: 1.8, G: 1.8, z: .25, y: .25, r: .5, w: .1, f: .65, k: .8 } },
  grens: { naam: 'Grensstad', w: { t: 1.7, f: 1.7, z: 1.6, y: 1.5, r: 1.1, w: .95, b: .8, k: .5, a: .7, I: .8, S: .5 } },
  markt: { naam: 'Marktstad', w: { I: 1.8, P: 1.6, a: 1.3, u: 1.3, M: 1.5, z: .3, y: .3, r: .4, w: .15, f: .8 } },
  ambacht: { naam: 'Ambachtsstad', w: { a: 2.2, d: 1.4, P: 1.2, z: .35, y: .3, r: .3, w: .7, f: .75 } },
  bisdom: { naam: 'Bisschopsstad', w: { k: 2.4, K: 1.6, S: 2, H: 1.7, z: .2, y: .2, r: .2, w: .05, f: .65, D: 1.3 } },
  mijn: { naam: 'Mijnstad', w: { d: 2.6, P: 1.5, a: 1.4, t: 1.15, z: .4, y: .3, r: .2, w: .5, k: .6, f: .8 } },
};
/** Hoe goed de andere vorsten kunnen bouwen. Prijzen en bouwtijden zijn altijd die van de speler; wat verschilt is hoe goed ze ermee omgaan, en bij Rustig en Meester ook hun inkomen. */
export const OPBOUW: { naam: string; uitleg: string; /** Huizen en grote gebouwen tegelijk, per stad. */ huizen: number; groot: number; /** Maanden tussen twee ronden plannen. */ denk: number; /** Hoe vaak hij ernaast zit. */ ruis: number; /** Spaart hij voor iets groots? */ spaar: boolean; inkomen: number; /** Hoeveel handen er in bos, groeve en mijn staan. */ handen: number }[] = [
  { naam: 'Rustig', uitleg: 'Ze bouwen op hun gemak, sparen niet en kiezen vaak het verkeerde. Hun inkomen is een vijfde lager.', huizen: 1, groot: 1, denk: 2, ruis: 1.3, spaar: false, inkomen: .8, handen: .8 },
  { naam: 'Gewoon', uitleg: 'Ze betalen dezelfde prijzen als jij en bouwen zoals een gewone speler.', huizen: 2, groot: 1, denk: 1, ruis: .5, spaar: true, inkomen: 1, handen: 1 },
  { naam: 'Kundig', uitleg: 'Zelfde prijzen, zelfde inkomen, maar goed gespeeld: anderhalf keer zoveel mensen in bos en groeve, meer bouwplaatsen tegelijk en weinig fouten.', huizen: 3, groot: 2, denk: .5, ruis: .2, spaar: true, inkomen: 1, handen: 1.5 },
  { naam: 'Meester', uitleg: 'Ze maken bijna geen fouten, halen dubbel zoveel hout en steen binnen en innen vier tiende meer dan jij.', huizen: 4, groot: 3, denk: .34, ruis: .06, spaar: true, inkomen: 1.4, handen: 2 },
];

export const tel = (rij: string, c: string) => { let n = 0; for (const q of rij) if (q === c) n++; return n; };
export interface Kost { goud: number; hout: number; steen: number; ijzer: number; /** Bouwtijd in maanden. */ duur: number }
const VAK: GebouwType[] = ['smidse', 'bakkerij', 'weverij', 'brouwerij', 'timmerwerf'];
/** Omtrek van een stadsmuur, in meters. */ export const OMTREK = 740;
const kost = (goud: number, m: Bundel | undefined, dagen: number): Kost => ({ goud, hout: m?.hout ?? 0, steen: m?.steen ?? 0, ijzer: m?.ijzer ?? 0, duur: dagen / 30 });
/** Wat een stap kost, gegeven wat er al staat: de prijzen van de speler. */
export function stapKost(s: string, rij: string, goed: Goed, groot: boolean): Kost {
  if (s === 'h') { const m = rij.includes('M'); return kost(0, m ? { hout: OPHOUT[0].hout + OPHOUT[1].hout, steen: OPHOUT[1].steen } : OPHOUT[0], info('huis').bouwtijd * (m ? 1.4 : 1)); }
  if (s === 'u') { const n = huizenIn(rij, groot), i = Math.max(0, n.findIndex((k, j) => k > 0 && j < (groot ? 3 : 2))); return kost(0, OPHOUT[i + 1], info('huis').bouwtijd * (1.4 + i * .4) * .85); }
  if (s === 's') { const W = WEGEN.weg; return kost(Math.round(9 * W.kosten), { steen: Math.round(9 * W.steen) }, 6); }
  if (s === 'a') { const T = info(VAK[tel(rij, 'a') % VAK.length]); return kost(T.goud, T.mat, T.bouwtijd); }
  if (s === 'd') { const T = info(ontginning(GOED[goed] ?? 'pakhuis', tel(rij, 'd'))); return kost(T.goud, T.mat, T.bouwtijd); }
  if (s === 'q') return kost(Math.round(OMTREK * PALISSADE[0]), { hout: Math.round(OMTREK * PALISSADE[1]) }, 22);
  if (s === 'f') { const n = Math.min(2, tel(rij, 'f')), T = info('wachttoren'); return n === 0 ? kost(T.goud * 2, { hout: T.mat!.hout! * 2, steen: T.mat!.steen! * 2 }, T.bouwtijd * 1.5) : n === 1 ? kost(Math.round(OMTREK * .9), { steen: Math.round(OMTREK * .45) }, 75) : kost(1500, { steen: 420, hout: 180, ijzer: 40 }, 110); }
  const T = info(STAPGEBOUW[s] ?? 'put'); return kost(T.goud, T.mat, T.bouwtijd);
}
/** Soldij en onderhoud van wat er voor het leger staat; de rest betaalt een stad zelf. */
export function onderhoudVan(rij: string) { let n = 0; for (const c of 'zyrw') if (rij.includes(c)) n += info(STAPGEBOUW[c]).onderhoud; return n + tel(rij, 't') * info('wachttoren').onderhoud * .5; }
/** Wat er om een stad heen staat: niets, een palissade of een stenen muur. */
export const wal = (p: { fort: number; bouw?: string }): 0 | 1 | 2 => p.fort > 1 ? 2 : p.bouw?.includes('q') ? 1 : 0;
/** De vesting als getal: wachttorens 1, stadsmuur 2, burcht 3, en een palissade er tussenin. */
export const sterkteVan = (p: { fort: number; bouw?: string }) => p.fort + (wal(p) === 1 ? .6 : 0);
/** Alles wat er staat en in aanbouw is, op volgorde van beginnen, en waar elk lopend werk in dat rijtje zit. */
export function volgorde(p: { bouw?: string; werken?: Werk[] }): { rij: string; op: number[] } {
  const b = p.bouw ?? '', W = p.werken; if (!W?.length) return { rij: b, op: [] }; const S = W.map((k, j) => ({ k, j })).sort((x, y) => x.k.na - y.k.na || x.j - y.j), op: number[] = []; let rij = '', i = 0; for (const { k, j } of S) { rij += b.slice(i, k.na) + k.s; i = k.na; op[j] = rij.length - 1; } return { rij: rij + b.slice(i), op };
}

// ─── Boerenland ───
/** Meer boerderijen passen er niet rond een stad; daarna moet het van beter boeren komen. */ const BOERMAX = [7, 9];
/** Hoeveel boerderijen een streek nodig heeft. Graanstreken leven van het land en hebben er tweemaal zoveel. s: gewicht van de streek. */
export const boerNodig = (s: number, graan: boolean) => clamp(s * (graan ? 3.7 : 1.75), 1.6, BOERMAX[+graan]);
/** Welk deel van dat land bewerkt wordt. Elke boerderij voegt evenveel toe; met meer boeren dan nodig ligt er land braak. */
export const boerDeel = (s: number, graan: boolean, boeren: number) => Math.min(1.2, boeren / boerNodig(s, graan));

// ─── Wat er nodig is ───
export interface Toestand { /** Alles wat er staat of gebouwd wordt. */ rij: string; tijd: number; oorlog: boolean; /** 0 rustig, 1 vijanden voor de deur. */ dreiging: number; hoofd: boolean; aanpak: Aanpak; rol: Rol; aard: Huis['aard']; /** Hoogste vesting die nu mag. */ vest: number; /** Letter van het eigen gebouw, als dat hier hoort. */ eigen?: string; /** Bij zoveel huizen is er weer een straat nodig. */ straat: number; /** Zoveel huizen passen er in deze plattegrond. */ ruimte: number; /** Deel van de huizen dat bewoond is. */ vol: number; /** Deel van het eten dat er is. */ eten: number; /** Zoveel boerderijen horen bij dit aantal monden. */ boeren: number; /** Hoe het de stad vergaat, -1 tot 1: in een stad in verval bouwt niemand een verdieping bij. */ bloei?: number; /** Deel van de mensen zonder werk. */ werkloos?: number }
export interface Wens { s: string; n: number }
/** Alles wat deze stad nu zou willen, het dringendste eerst. */
export function wensen(T: Toestand, rng: Rng, ruis: number): Wens[] {
  const { rij } = T, n = (c: string) => tel(rij, c), alle = huisTal(rij), h = alle - (T.hoofd ? 16 : 10), A = AANPAK[T.aanpak].w, R = ROLLEN[T.rol].w, K: Wens[] = [], strijd = (T.oorlog ? .5 : 0) + T.dreiging * .7 + (T.aard === 'krijgshaftig' ? .25 : T.aard === 'handelsgeest' ? -.15 : 0);
  /* wat een stad echt niet past, komt er ook niet als er verder niets te doen is */ const op = (c: string, v: number, krijg = false) => { if (v <= 0) return; const k = v * (A[c] ?? 1) * (R[c] ?? 1) * (krijg ? 1 + strijd : 1); if (k < .62) return; K.push({ s: c, n: k * (1 + (rng.next() - .3) * ruis) }); };
  const ruim = T.ruimte - alle, eerst = 'hsMbp'; op('h', ruim <= 0 ? 0 : h < 7 ? 4 : 2.7 * clamp((T.vol - .76) / .16, 0, 1)); if (alle > T.straat) op('s', 3.4); if (n('b') + 1 < T.boeren) op('b', T.eten < .85 ? 3.2 : 1.9); if (!n('M') && alle > 9) op('M', 2.6); if (n('p') < Math.min(3, h / 14)) op('p', 1.3); if (n('a') < Math.min(T.rol === 'ambacht' ? 6 : 4, h / 9)) op('a', 1.25); if (n('d') < (T.rol === 'mijn' ? 3 : 1) + +(h > 24) + +(h > 52) && h > 7) op('d', 1.4);
  if (n('t') < Math.min(3, h / 13)) op('t', 1, true); if (h > 9) { if (!n('z')) op('z', 1.6, true); else { if (!n('y')) op('y', 1.25, true); if (!n('r')) op('r', 1.2, true); if (!n('w') && T.tijd > 0) op('w', 1, true); } } const f = n('f'); /* een rij boomstammen staat er snel, en houdt een bende plunderaars al tegen; wie bijna aan steen toe is slaat hem over */ if (f < 2 && !n('q') && h > 2 && (T.vest < 2 || h < 11)) op('q', 1.6, true); if (f < T.vest && h > [6, 12, 22][f]) op('f', 1.35 + f * .1, true); const bloei = T.bloei ?? 0; if (n('M') && n('u') < alle * (.4 + T.tijd * .5) * (1 + .3 * bloei) && bloei > -.4) op('u', 1.15 + T.tijd * .3 + bloei * .4);
  if (!n('k') && h > (T.hoofd ? 16 : 22)) op('k', 1.25); if (n('K') < 1 && h > 16) op('K', .8); if (n('b') > 1 && !n('G')) op('G', .95); if (n('b') > 2 && !n('O')) op('O', 1); if (h > 18 && !n('I')) op('I', .9); if (h > 14 && !n('P')) op('P', .85); if (h > 20 && !n('S')) op('S', .8 + T.tijd * .1); if (h > 24 && !n('H')) op('H', .8 + T.tijd * .06);
  if (T.tijd > 0 && T.hoofd && !n('R')) op('R', 1.05); if (T.tijd > 1 && T.hoofd && n('S') && !n('U')) op('U', .8); if (T.tijd > 1 && n('S') && !n('D')) op('D', .75); if (T.tijd > 4 && (T.rol === 'ambacht' || T.rol === 'markt' || T.hoofd) && !n('C')) op('C', 1.2); if (T.tijd > 4 && (T.rol === 'mijn' || T.hoofd) && !n('V')) op('V', 1.2);
  /* een grote stad heeft van alles meer dan een: kerken voor elke wijk, herbergen langs elke weg */ if (h > 62 && bloei > -.3) { const m = h > 112 ? 3 : 2; if (n('K') < m) op('K', .9); if (n('I') < 2) op('I', .85); if (n('P') < m) op('P', .8); if (n('S') < (h > 100 ? 2 : 1)) op('S', .85); if (n('p') < 4 + +(h > 100)) op('p', .9); if (n('a') < (T.rol === 'ambacht' ? 9 : 6)) op('a', .95); }
  if ((T.werkloos ?? 0) > .1 && n('a') < 12) op('a', .9 + (T.werkloos ?? 0) * 4);
  if (T.eigen && h > 20 && !rij.includes(T.eigen)) op(T.eigen, 1.9); K.sort((a, b) => b.n - a.n); /* zonder huizen, water en een markt begint niemand aan iets groots */ if (h < 6) K.sort((a, b) => +eerst.includes(b.s) - +eerst.includes(a.s)); return K;
}

// ─── Hoe een vorst zijn rijk indeelt ───
/** Welke aanpak bij een vorst past. Dezelfde vorst kan in een ander spel heel anders te werk gaan. */
export function kiesAanpak(h: Huis, rng: Rng, o: { oorlog: boolean; verliest: boolean; land: number; nu?: Aanpak; anderen: (Aanpak | undefined)[] }): Aanpak {
  const g: Record<Aanpak, number> = { boeren: 1, krijg: .8, vesting: .8, handel: .8, geloof: .7, groei: 1 }, bij = (k: Aanpak, n: number) => { g[k] += n; }; if (h.aard === 'krijgshaftig') { bij('krijg', 1.7); bij('vesting', .6); bij('groei', .3); } if (h.aard === 'handelsgeest') { bij('handel', 2); bij('groei', .4); } if (h.aard === 'vroom') { bij('geloof', 1.8); bij('boeren', .5); bij('vesting', .3); } if (h.aard === 'sluw') { bij('vesting', 1); bij('handel', .6); bij('krijg', .4); bij('groei', .4); }
  if (o.oorlog) { bij('krijg', .9); bij('vesting', o.verliest ? 1.6 : .4); g.geloof *= .5; } if (o.land < 4) bij('groei', .6); if (o.nu) g[o.nu] *= .25; for (const a of o.anderen) if (a) g[a] *= .55; let t = 0; for (const k in g) t += g[k as Aanpak]; let q = rng.next() * t; for (const k in g) if ((q -= g[k as Aanpak]) <= 0) return k as Aanpak; return 'groei';
}
/** Geeft elke stad zonder rol er een die bij haar past, en zorgt dat niet elke stad hetzelfde wordt. */
export function kiesRollen(L: Provincie[], hoofd: number, aanpak: Aanpak, rng: Rng, o: { grens: (p: Provincie) => number; kust: (p: Provincie) => boolean; drukte: (p: Provincie) => number }) {
  const vaak: Partial<Record<Rol, number>> = {}; for (const p of L) { if (p.id === hoofd) p.rol = 'hof'; else if (p.rol === 'hof') p.rol = 'markt'; if (p.rol) vaak[p.rol] = (vaak[p.rol] ?? 0) + 1; } const open = L.filter(p => !p.rol), K: { p: Provincie; r: Rol; n: number }[] = [];
  for (const p of open) { const g = p.goed, S: Record<Exclude<Rol, 'hof'>, number> = { graan: g === 'graan' ? 2.6 : g === 'vis' ? 1.1 : g === 'wol' ? 1 : .5, mijn: g === 'ijzer' || g === 'steen' ? 2.4 : g === 'hout' ? 1.7 : 0, markt: .7 + (o.kust(p) ? .7 : 0) + Math.min(1, o.drukte(p) / 200), ambacht: g === 'wol' ? 1.8 : g === 'ijzer' || g === 'hout' ? 1.1 : .7, grens: .3 + o.grens(p) * .55, bisdom: .8 }; for (const r in S) K.push({ p, r: r as Rol, n: S[r as 'graan'] * (AANPAK[aanpak].rol[r as Rol] ?? 1) * (.7 + rng.next() * .7) }); }
  while (K.length) { let b = K[0], bn = -1; for (const k of K) { const n = k.n * Math.pow(.42, vaak[k.r] ?? 0); if (n > bn) { bn = n; b = k; } } b.p.rol = b.r; vaak[b.r] = (vaak[b.r] ?? 0) + 1; for (let i = K.length - 1; i >= 0; i--) if (K[i].p === b.p) K.splice(i, 1); }
}

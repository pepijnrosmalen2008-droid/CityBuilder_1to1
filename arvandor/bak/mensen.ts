import { Bouwer, O, V, kruis, len, maal, min, nrm, plus } from './bouwer';
import { DEEL, Laag, STOF, laagNr } from '../src/render/lagen';
import { M } from './modellen';

// ════════════════════════════════════════════════════════════════════════════════════
// MENSEN (voorkant = +z, links = +x)
// Lijven zijn gladde huiden over ringen: ovale doorsneden met plooien, per band een eigen kleur.
// Elk figuur draagt al zijn hoofddeksels, baarden en spullen; de shader toont er per persoon een
// paar van (vier groepen van acht plekken) en kiest huid, haar en stofkleuren uit het zaad.
// ════════════════════════════════════════════════════════════════════════════════════

/** Kleurcodes in het tintkanaal; gelijk aan `kleurMens` in bieb.ts. */
const C = { vast: 0, huid: 30, haar: 64, metaal: 102, broek: 128, pij: 153, kap: 178, edel: 204, kleed: 255 } as const;
type Kl = O & { uv: [number, number][] };
const kl = (B: Bouwer, s: keyof typeof STOF, c: keyof typeof C = 'vast'): Kl => ({ ...B.kleur(s), tint: C[c] / 255 });
/** Alleen zichtbaar bij wie in groep g op plek lo..lo+br-1 (van 8) uitkomt. */
const als = (g: 0 | 1 | 2 | 3, lo: number, br = 1): O => ({ gloed: (g << 6 | lo << 3 | (br - 1)) / 255 });

/** Ring: midden, straal opzij (a) en naar voren (b), opening aan de voorkant, diepte van de plooien, zwaaigewicht, kleur tot de volgende ring, grofste niveau. */
interface Ring { p: V; a: number; b: number; open?: number; plooi?: number; w?: number; k?: O; f?: number }
const r = (y: number, a: number, b: number, z = 0, o: Partial<Ring> = {}): Ring => ({ p: [0, y, z], a, b, ...o });
const S = (B: Bouwer, a: number, b: number, c: number) => [a, b, c][B.niv];

/** Gladde huid over ringen. Van onder naar boven opgegeven kijkt een opening naar +z; `draai` verlegt haar. */
function huid(B: Bouwer, R0: Ring[], n: number, o: O & { plooien?: number; fase?: number; draai?: number }, laag: Laag = 'stof') {
  const R = R0.filter(q => (q.f ?? 2) >= B.niv), L = laagNr(laag), P: V[][] = [], as: V[] = [], dicht = R.every(q => !q.open);
  R.forEach((q, j) => {
    const T = nrm(min(R[Math.min(R.length - 1, j + 1)].p, R[Math.max(0, j - 1)].p)), X: V = Math.abs(T[0]) > .9 ? [0, 1, 0] : [1, 0, 0], s = nrm(min(X, maal(T, X[0] * T[0] + X[1] * T[1] + X[2] * T[2]))), f = kruis(s, T); as.push(T); const rij: V[] = [];
    for (let i = 0; i <= n; i++) { const h = q.open ?? 0, a = h + (Math.PI * 2 - 2 * h) * i / n + (o.draai ?? 0), g = Math.cos(a * (o.plooien ?? 8) + (o.fase ?? 0) + j * .35), m = B.niv ? 1 : 1 + (q.plooi ?? 0) * (g > 0 ? g : g * .6); rij.push(plus(q.p, plus(maal(s, Math.sin(a) * q.a * m), maal(f, Math.cos(a) * q.b * m)))); } P.push(rij);
  });
  const N = P.map((rij, j) => rij.map((_, i) => { const l = dicht && i === 0 ? n - 1 : Math.max(0, i - 1), h = dicht && i === n ? 1 : Math.min(n, i + 1), nn = kruis(min(rij[h], rij[l]), min(P[Math.min(P.length - 1, j + 1)][i], P[Math.max(0, j - 1)][i])); if (len(nn) > 1e-7) return nrm(nn); return maal(as[j], j ? 1 : -1); }));
  for (let j = 0; j + 1 < R.length; j++) {
    const k = { ...o, ...R[j].k } as O, uv = k.uv?.[0] ?? [0, 0], o0 = B.p.length / 3; for (const jj of [j, j + 1]) for (let i = 0; i <= n; i++) B.punt(P[jj][i], N[jj][i], uv[0], uv[1], L, { ...k, w: R[jj].w ?? (k.w as number | undefined) ?? 0 });
    for (let i = 0; i < n; i++) { const a = o0 + i, b = a + n + 1; if (R[j].a > 1e-4) B.idx.push(a, a + 1, b + 1); if (R[j + 1].a > 1e-4) B.idx.push(a, b + 1, b); }
  }
}
/** Rond buisje langs punten, met kop en staart. */
const buis = (B: Bouwer, pts: [V, number, number?][], n: number, o: O) => huid(B, pts.map(([p, a, b]) => ({ p, a, b: b ?? a })), n, o);
/** Klein vlak op het gezicht, gedraaid naar buiten. */
const vlak = (B: Bouwer, x: number, y: number, z: number, b: number, h: number, rot: number, o: O) => B.in([x, y, z], rot, () => B.vier([-b / 2, -h / 2, 0], [b / 2, -h / 2, 0], [b / 2, h / 2, 0], [-b / 2, h / 2, 0], 'stof', o));

const HOOFD: O = { deel: DEEL.hoofd, w: 1.5 };
/** Hoofd met neus, ogen, wenkbrauwen, mond en oren, op volwassen hoogte (kin 1,53, kruin 1,77). */
function hoofd(B: Bouwer, o: { vrouw?: boolean; oud?: boolean } = {}) {
  const h = { ...kl(B, 'huidLicht', 'huid'), ...HOOFD }, v = o.vrouw ? .94 : 1;
  huid(B, [r(1.41, .058 * v, .056, -.012), r(1.5, .05 * v, .053, -.006), r(1.55, .046 * v, .05, 0, { f: 1 })], S(B, 10, 6, 3), { ...h, deel: DEEL.lijf, w: 1.74 });
  huid(B, [r(1.524, .0, .0, .03), r(1.53, .03 * v, .034, .034, { f: 0 }), r(1.543, .048 * v, .058, .024, { f: 1 }), r(1.566, .06 * v, .076, .016, { f: 0 }), r(1.6, .0695 * v, .0885, .008), r(1.64, .0745 * v, .094, .003, { f: 0 }), r(1.685, .077 * v, .098, -.002), r(1.728, .068 * v, .086, -.006, { f: 1 }), r(1.757, .046 * v, .058, -.008, { f: 0 }), r(1.773, 0, 0, -.008)], S(B, 16, 7, 5), h);
  if (B.niv) return;
  const D = (a: V, b: V, c: V) => B.drie(a, b, c, 'stof', { ...h, uv: [h.uv[0], h.uv[0], h.uv[0]] }), n0: V = [0, 1.655, .095], n1: V = [0, 1.612, o.vrouw ? .119 : .123], nl: V = [.0165, 1.603, .092], nr: V = [-.0165, 1.603, .092]; D(n0, n1, nl); D(n0, nr, n1); D(n1, nr, nl);
  const wit = { ...kl(B, 'creme'), ...HOOFD, ao: .75 }, oog = { ...kl(B, 'nacht'), ...HOOFD, ao: .8 }, haar = { ...kl(B, 'wit', 'haar'), ...HOOFD, ao: .7 }, lip = { ...kl(B, o.vrouw ? 'roestrood' : 'bruinrood'), ...HOOFD, ao: .85 };
  for (const e of [1, -1]) { vlak(B, e * .0295 * v, 1.641, .0935, .025, .0125, e * .32, wit); vlak(B, e * .0285 * v, 1.641, .0985, .0115, .0125, e * .3, oog); vlak(B, e * .031 * v, 1.6585, .0965, .034, o.vrouw ? .006 : .009, e * .34, haar); buis(B, [[[e * .07 * v, 1.612, -.004], .004, .008], [[e * .078 * v, 1.63, -.006], .009, .02], [[e * .08 * v, 1.654, -.01], .008, .018], [[e * .074 * v, 1.664, -.01], .001]], 6, h); }
  vlak(B, 0, 1.5785, .1005, .036, .0085, 0, lip); vlak(B, 0, 1.586, .1, .012, .005, 0, { ...h, ao: .5 });
}
/** Haarkap: `lang` valt tot op de schouders. */
function haar(B: Bouwer, o: { lang?: boolean; kruin?: boolean; op?: O; kleur?: O } = {}) {
  const k = { ...(o.kleur ?? kl(B, 'wit', 'haar')), ...HOOFD, ...o.op, plooien: 13 }, n = S(B, 18, 7, 5);
  if (o.kruin) { huid(B, [r(1.585, .078, .094, -.008, { open: 1.35, plooi: .03 }), r(1.63, .084, .104, -.004, { open: 1.3, plooi: .03 }), r(1.7, .083, .103, -.006, { open: .9, plooi: .04 }), r(1.735, .069, .086, -.008, { open: .5 })], n, k); return; }
  if (o.lang) huid(B, [r(1.3, .1, .035, -.1, { open: 1.4, plooi: .07, f: 1 }), r(1.42, .115, .075, -.06, { open: 1.6, plooi: .06 }), r(1.53, .1, .1, -.02, { open: 1.35, plooi: .05 }), r(1.62, .092, .112, -.004, { open: 1.12, plooi: .04 })], n, k);
  huid(B, [r(1.572, .078, .094, -.012, { open: 1.45, plooi: .05, f: 1 }), r(1.62, .087, .106, -.004, { open: 1.22, plooi: .04 }), r(1.675, .0885, .11, -.002, { open: .98, plooi: .04 }), r(1.712, .084, .106, -.002, { open: .62, plooi: .05, f: 0 }), r(1.748, .068, .088, -.005, { open: .22, plooi: .05, f: 1 }), r(1.78, .034, .044, -.008, { f: 0 }), r(1.788, 0, 0, -.008)], n, k);
}
function baard(B: Bouwer, lang: boolean, op: O) {
  if (B.niv) return; const k = { ...kl(B, 'wit', 'haar'), ...HOOFD, ...op, draai: Math.PI, plooien: 9 };
  huid(B, [...(lang ? [r(1.4, .012, .01, .085, { open: .6 }), r(1.45, .036, .03, .075, { open: .8, plooi: .1 })] : [r(1.5, .014, .014, .05, { open: .6 })]), r(1.535, .055, .066, .032, { open: 1.0, plooi: .05 }), r(1.566, .068, .0865, .0175, { open: 1.25, plooi: .04 }), r(1.592, .0755, .096, .0095, { open: 1.42, plooi: .02 })], S(B, 12, 6, 4), k);
  if (!B.niv) vlak(B, 0, 1.5825, .1085, .036, .0075, 0, { ...kl(B, 'bruinrood'), ...HOOFD, ...op, ao: .8 });
}
const snor = (B: Bouwer, op: O) => { if (!B.niv) for (const e of [1, -1]) buis(B, [[[e * .002, 1.592, .104], .006], [[e * .02, 1.588, .101], .007], [[e * .04, 1.574, .088], .002]], 5, { ...kl(B, 'wit', 'haar'), ...HOOFD, ...op }); };

// ─── Hoofddeksels ───
function kap(B: Bouwer, k: O, op: O, staart = true) { // Kaproen: kraag over de schouders, kap en lange punt.
  const n = S(B, 18, 7, 5), l = { ...k, ...op, deel: DEEL.lijf, w: 1.74 }, h = { ...k, ...op, ...HOOFD };
  huid(B, [r(1.235, .272, .2, 0, { plooi: .05, f: 1 }), r(1.33, .262, .178, 0, { plooi: .03 }), r(1.41, .19, .135, -.004, { plooi: .015 }), r(1.462, .112, .108, -.004), r(1.5, .094, .105, -.006, { f: 0 })], n, { ...l, plooien: 9 });
  huid(B, [r(1.47, .1, .112, -.006, { open: .5 }), r(1.54, .097, .118, -.002, { open: .78 }), r(1.62, .1, .126, -.004, { open: .92, f: 1 }), r(1.7, .1, .126, -.01, { open: .74 }), r(1.75, .084, .108, -.02, { open: .42, f: 0 }), r(1.79, .05, .07, -.04, { f: 1 }), r(1.812, 0, 0, -.06)], n, h);
  if (staart && !B.niv) buis(B, [[[0, 1.77, -.07], .04], [[0, 1.74, -.15], .026], [[0, 1.6, -.185], .019], [[.01, 1.42, -.19], .013], [[.012, 1.34, -.185], .003]], S(B, 7, 4, 3), h);
}
function strohoed(B: Bouwer, op: O) { const k = { ...kl(B, 'hooi'), ...HOOFD, ...op }, n = S(B, 16, 7, 5); huid(B, [r(1.715, .088, .108, -.004, { f: 0 }), r(1.7, .2, .215, -.004, { plooi: .03 }), r(1.708, .202, .217, -.004, { plooi: .03, f: 0 }), r(1.728, .1, .12, -.004, { k: kl(B, 'leer') }), r(1.752, .096, .114, -.004, { f: 0 }), r(1.81, .076, .09, -.006), r(1.83, 0, 0, -.006)], n, { ...k, plooien: 5 }); }
function muts(B: Bouwer, k: O, op: O) { huid(B, [r(1.672, .092, .112, -.004), r(1.69, .112, .134, -.004, { f: 0 }), r(1.712, .112, .134, -.006), r(1.72, .098, .118, -.008, { f: 0 }), r(1.775, .1, .118, -.016, { plooi: .05, f: 1 }), r(1.81, .062, .075, -.022, { plooi: .06 }), r(1.82, 0, 0, -.022)], S(B, 16, 7, 5), { ...k, ...HOOFD, ...op, plooien: 7 }); }
function huif(B: Bouwer, op: O) { const k = { ...kl(B, 'linnen'), ...HOOFD, ...op }; huid(B, [r(1.54, .072, .088, 0, { open: 1.42, f: 1 }), r(1.6, .093, .113, -.004, { open: 1.24 }), r(1.67, .099, .122, -.004, { open: .92 }), r(1.725, .092, .117, -.006, { open: .46 }), r(1.775, .062, .08, -.01, { f: 1 }), r(1.806, 0, 0, -.012)], S(B, 16, 7, 5), k); if (!B.niv) huid(B, [r(1.522, .044, .05, .03, { open: 1.7 }), r(1.535, .056, .066, .028, { open: 1.7 })], 8, { ...k, draai: Math.PI }); }
function sluier(B: Bouwer, k: O, op: O, hals: boolean) { // Kap en doek van een vrouw; `hals` = ook onder de kin.
  const n = S(B, 18, 7, 5), h = { ...k, ...HOOFD, ...op }; if (hals) huid(B, [r(1.375, .16, .125, 0, { plooi: .04, f: 1 }), r(1.44, .102, .1, .002, { plooi: .03 }), r(1.525, .07, .082, .018), r(1.57, .078, .094, .008, { open: .85 }), r(1.63, .086, .104, 0, { open: 1.05 })], n, { ...h, plooien: 7 });
  huid(B, [r(1.27, .19, .1, -.09, { open: 1.75, plooi: .1, f: 1 }), r(1.38, .17, .12, -.05, { open: 1.6, plooi: .08 }), r(1.5, .125, .125, -.02, { open: 1.3, plooi: .06 }), r(1.62, .102, .124, -.006, { open: 1.05, plooi: .03 }), r(1.7, .097, .12, -.004, { open: .72, plooi: .01 }), r(1.755, .078, .1, -.008, { open: .3, f: 0 }), r(1.79, .04, .052, -.012, { f: 1 }), r(1.803, 0, 0, -.012)], n, { ...h, plooien: 9 });
}
const vlechten = (B: Bouwer, op: O) => { if (B.niv > 1) return; const k = { ...kl(B, 'wit', 'haar'), ...HOOFD, ...op }; for (const e of [1, -1]) buis(B, B.niv ? [[[e * .07, 1.58, -.04], .022], [[e * .1, 1.4, .06], .018], [[e * .1, 1.2, .1], .008]] : [[[e * .068, 1.6, -.05], .02], [[e * .085, 1.54, -.02], .026], [[e * .092, 1.49, .015], .02], [[e * .098, 1.44, .05], .025], [[e * .1, 1.39, .082], .019], [[e * .102, 1.34, .1], .023], [[e * .102, 1.29, .112], .017], [[e * .1, 1.25, .115], .02], [[e * .1, 1.2, .112], .006]], S(B, 6, 4, 3), k); if (!B.niv) huid(B, [r(1.7, .0915, .1145, -.002), r(1.714, .0905, .1135, -.002)], 16, { ...kl(B, 'wit', 'kap'), ...HOOFD, ...op }); };

// ─── Lijf en ledematen ───
type Prof = [y: number, a: number, b: number, z: number, plooi: number, w: number, f: number, k?: O][];
const ringen = (P: Prof, d = 0, open?: number): Ring[] => P.map(([y, a, b, z, plooi, w, f, k]) => ({ p: [0, y, z], a: a + d, b: b + d, plooi, w, f, k, open }));
/** Rok: van zoom tot taille, met donkere binnenkant en een bies. */
function rok(B: Bouwer, P: Prof, n: number, k: O, plooien: number) { const [y, a, b, z] = P[0]; if (B.niv < 2) huid(B, [r(y + .09, a * .5, b * .5, z), r(y + .004, a * .97, b * .97, z, { plooi: P[0][4] })], n, { ...kl(B, 'zwartgrijs'), gloed: k.gloed, deel: DEEL.rok, w: P[0][5], plooien, ao: .25 }); huid(B, ringen(P), n, { ...k, deel: DEEL.rok, plooien }); }
interface Arm { k: O; mouw?: number; bies?: O; dun?: number; handschoen?: O; schouder?: number }
function arm(B: Bouwer, e: 1 | -1, o: Arm) {
  const d = o.dun ?? 1, X = o.schouder ?? 0, d0 = e > 0 ? DEEL.armLm : DEEL.armRm, k = { ...o.k, deel: d0, w: 1.385 }, m = o.mouw ?? .036, x = (q: number) => e * (q + X), hh = { ...(o.handschoen ?? kl(B, 'huidLicht', 'huid')), deel: e > 0 ? DEEL.handL : DEEL.handR, w: 1.385 };
  huid(B, [{ p: [x(.115), 1.435, 0], a: .012, b: .03 }, { p: [x(.17), 1.402, 0], a: .042 * d, b: .056 * d }, { p: [x(.202), 1.34, -.002], a: .054 * d, b: .064 * d, f: 0 }, { p: [x(.22), 1.24, -.006], a: .053 * d, b: .06 * d }, { p: [x(.236), 1.15, -.012], a: .046 * d, b: .053 * d, f: 0 }, { p: [x(.24), 1.12, -.01], a: .05 * d, b: .056 * d }, { p: [x(.25), 1.02, .006], a: lerp(.043 * d, m, .5), b: lerp(.047 * d, m * 1.15, .5), f: 0 }, { p: [x(.262), .93, .026], a: m, b: m * 1.2, k: o.bies }, { p: [x(.263), .905, .031], a: m * 1.03, b: m * 1.24, f: 0 }].map(q => q as Ring), S(B, 10, 5, 3), k);
  if (m > .05 && !B.niv) huid(B, [{ p: [x(.263), .907, .031], a: m, b: m * 1.2 }, { p: [x(.262), .95, .024], a: .02, b: .02 }], 10, { ...kl(B, 'zwartgrijs'), deel: d0, w: 1.385, ao: .3 });
  if (B.niv > 1) return; buis(B, [[[x(.262), .95, .024], .022 * d, .026 * d], [[x(.263), .895, .033], .019, .03], [[x(.262), .85, .043], .018, .036], [[x(.258), .805, .052], .015, .031], [[x(.254), .765, .055], .01, .02], [[x(.253), .75, .055], .001]].filter((_, i) => !B.niv || i % 2 === 0 || i === 5) as [V, number, number][], S(B, 8, 4, 3), hh);
  if (!B.niv) buis(B, [[[x(.256), .885, .058], .01], [[x(.25), .85, .082], .011], [[x(.246), .815, .088], .009], [[x(.246), .805, .088], .001]], 5, hh);
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
interface Been { k: O; schoen: O; laars?: number; w?: number; alleenVoet?: boolean }
function been(B: Bouwer, e: 1 | -1, o: Been) {
  const deel = e > 0 ? DEEL.beenLm : DEEL.beenRm, w = o.w ?? .92, k = { ...o.k, deel, w }, s = { ...o.schoen, deel, w }, x = e * .092;
  if (!o.alleenVoet) huid(B, [{ p: [x, .1, -.006], a: .037, b: .041 }, { p: [x, .2, -.012], a: .042, b: .049, f: 0 }, { p: [x, .34, -.018], a: .055, b: .064, f: 1 }, { p: [x, .48, .002], a: .054, b: .061 }, { p: [x, .62, .004], a: .068, b: .077, f: 0 }, { p: [x * .98, .78, 0], a: .082, b: .092, f: 0 }, { p: [x * .9, .95, 0], a: .088, b: .1 }] as Ring[], S(B, 10, 5, 3), k);
  if (o.laars && B.niv < 2) huid(B, [{ p: [x, .05, -.012], a: .042, b: .052 }, { p: [x, .13, -.01], a: .043, b: .049, f: 0 }, { p: [x, o.laars, -.014], a: .062, b: .069 }, { p: [x, o.laars + .012, -.014], a: .054, b: .061, f: 0 }] as Ring[], S(B, 10, 5, 3), s);
  if (B.niv < 2) huid(B, ([{ p: [x, .05, -.075], a: .004, b: .01 }, { p: [x, .052, -.058], a: .034, b: .044 }, { p: [x, .055, -.01], a: .039, b: .054, f: 0 }, { p: [x + e * .003, .044, .055], a: .044, b: .042 }, { p: [x + e * .006, .031, .115], a: .044, b: .029, f: 0 }, { p: [x + e * .004, .024, .17], a: .027, b: .02 }, { p: [x + e * .002, .024, .205], a: .003, b: .006 }] as Ring[]), S(B, 9, 5, 4), s);
}
const riem = (B: Bouwer, y: number, a: number, b: number, k: O, gesp = true) => { if (B.niv) return; huid(B, [r(y - .02, a, b, .002), r(y + .018, a + .002, b + .002, .002)], 18, { ...k, deel: DEEL.lijf, w: 1.74 }); if (gesp) vlak(B, 0, y, b + .009, .04, .036, 0, { ...kl(B, 'brons', 'metaal'), deel: DEEL.lijf, w: 1.74 }); };

// ─── Spullen ───
const RUG: O = { deel: DEEL.lijf, w: 1.74 };
const zak = (B: Bouwer, op: O) => { if (B.niv > 1) return; const k = { ...kl(B, 'zeil'), ...RUG, ...op }; huid(B, [r(.99, 0, 0, -.21), r(1.0, .12, .085, -.22, { f: 0 }), r(1.09, .175, .125, -.245, { plooi: .03 }), r(1.24, .165, .12, -.24, { plooi: .04, f: 0 }), r(1.36, .12, .085, -.215, { plooi: .06 }), r(1.42, .045, .035, -.19), r(1.47, .075, .055, -.18, { plooi: .12, f: 0 }), r(1.46, 0, 0, -.18)], S(B, 14, 6, 4), { ...k, plooien: 7 }); if (!B.niv) B.balk([-.17, 1.44, .02], [.13, 1.06, .155], .02, 'stof', { ...kl(B, 'leer'), ...RUG, ...op, dik2: .045, kop: false }); };
const kiepe = (B: Bouwer, op: O) => { if (B.niv > 1) return; const n = S(B, 12, 6, 4), k = { ...kl(B, 'lichthout'), ...RUG, ...op }; huid(B, [r(.98, 0, 0, -.27), r(.98, .12, .1, -.27, { k: kl(B, 'hout') }), r(1.06, .14, .115, -.275, { f: 0 }), r(1.14, .155, .125, -.28, { k: kl(B, 'hout'), f: 0 }), r(1.22, .168, .135, -.285, { f: 0 }), r(1.36, .185, .145, -.295), r(1.37, .165, .125, -.295, { k: kl(B, 'zwartgrijs') }), r(1.33, 0, 0, -.295)], n, k); for (let i = 0; i < (B.niv ? 1 : 7); i++) { const a = i * 2.4, q = i ? .08 : 0; B.in([Math.sin(a) * q, 1.35, -.295 + Math.cos(a) * q * .8], a, () => huid(B, [r(0, .02, .02), r(.045, .052, .05), r(.09, 0, 0)], S(B, 6, 4, 3), { ...kl(B, (['appelgroen', 'pompoen', 'bladDonker'] as const)[i % 3]), ...RUG, ...op })); } };
const hout = (B: Bouwer, op: O) => { if (B.niv > 1) return; for (let i = 0; i < (B.niv ? 3 : 8); i++) { const a = i * 2.4, q = i ? .065 : 0, y = 1.2 + Math.sin(a) * q, z = -.24 + Math.cos(a) * q; B.balk([-.36 + B.rnd() * .08, y + .02, z], [.34 + B.rnd() * .08, y - .01, z], .045, 'schors', { ...RUG, ...op, tint: 0 }); } if (!B.niv) for (const e of [1, -1]) B.balk([e * .13, 1.42, .06], [e * .15, 1.17, -.2], .02, 'stof', { ...kl(B, 'leer'), ...RUG, ...op, kop: false }); };
const mand = (B: Bouwer, e: 1 | -1, op: O, inhoud: (keyof typeof STOF)[]) => { if (B.niv > 1) return; const x = e * .345, z = .07, h = { deel: e > 0 ? DEEL.handL : DEEL.handR, w: 1.385, ...op }, k = { ...kl(B, 'lichthout'), ...h }, n = S(B, 12, 6, 4); const q = (y: number, a: number, b: number, o: Partial<Ring> = {}): Ring => ({ p: [x, y, z], a, b, ...o }); huid(B, [q(.52, 0, 0), q(.52, .1, .125, { k: kl(B, 'hout') }), q(.57, .115, .145, { f: 0 }), q(.61, .122, .152, { k: kl(B, 'hout'), f: 0 }), q(.66, .13, .16), q(.665, .115, .145, { k: kl(B, 'zwartgrijs') }), q(.62, 0, 0)], n, k); if (!B.niv) { const H: [V, number][] = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; H.push([[x - e * Math.sin(a) * .075, .66 + Math.sin(a) * .15, z + Math.cos(a) * .15], .009]); } buis(B, H, 5, { ...kl(B, 'hout'), ...h }); } for (let i = 0; i < (B.niv ? 1 : 6); i++) { const a = i * 2.4, s = i ? .068 : 0; B.in([x + Math.sin(a) * s, .625, z + Math.cos(a) * s * 1.2], a, () => huid(B, [r(0, .02, .02), r(.04, .045, .045), r(.08, 0, 0)], S(B, 6, 4, 3), { ...kl(B, inhoud[i % inhoud.length]), ...h })); } };
const staf = (B: Bouwer, op: O, lengte = 1.5) => { if (B.niv < 2) buis(B, [[[-.268, .03, .085], .013], [[-.264, .8, .078], .015], [[-.262, lengte, .075], .018], [[-.262, lengte + .02, .075], .002]], S(B, 6, 4, 3), { ...kl(B, 'hout'), deel: DEEL.handR, w: 1.385, ...op }); };
const hamer = (B: Bouwer, op: O) => { if (B.niv > 1) return; const h = { deel: DEEL.handR, w: 1.385, ...op }; B.balk([-.258, .8, -.06], [-.258, .8, .32], .026, 'balk', { ...h, tint: 0 }); B.balk([-.258, .73, .3], [-.258, .88, .3], .055, 'stof', { ...kl(B, 'staalDonker', 'metaal'), ...h }); };
const emmer = (B: Bouwer, e: 1 | -1, op: O) => { if (B.niv > 1) return; const x = e * .33, z = .06, h = { deel: e > 0 ? DEEL.handL : DEEL.handR, w: 1.385, ...op }; const q = (y: number, a: number, k?: O, f = 2): Ring => ({ p: [x, y, z], a, b: a, k, f }); huid(B, [q(.42, 0), q(.42, .09, kl(B, 'staalDonker', 'metaal')), q(.45, .092, undefined, 0), q(.6, .108, kl(B, 'staalDonker', 'metaal'), 0), q(.63, .11), q(.632, .1, kl(B, 'leiblauw')), q(.6, 0)], S(B, 12, 6, 4), { ...kl(B, 'lichthout'), ...h }); if (!B.niv) buis(B, [[[x, .63, z + .105], .007], [[x - e * .05, .76, z + .05], .007], [[x - e * .062, .78, z], .009], [[x - e * .05, .76, z - .05], .007], [[x, .63, z - .105], .007]], 5, { ...kl(B, 'hout'), ...h }); };
const mantel = (B: Bouwer, k: O, op: O, y0 = .34) => { const n = S(B, 20, 7, 4), m = { ...k, deel: DEEL.mantel, ...op }; huid(B, [r(y0, .35, .31, -.02, { open: 1.72, plooi: .07, w: 1 }), r(y0 + (1.2 - y0) * .5, .315, .265, -.015, { open: 1.68, plooi: .055, w: .5, f: 1 }), r(1.2, .285, .21, -.01, { open: 1.6, plooi: .035, w: .12, f: 0 }), r(1.34, .268, .175, -.005, { open: 1.35, plooi: .02, w: 0 }), r(1.415, .2, .14, -.004, { open: .8, w: 0 }), r(1.465, .1, .1, -.006, { open: .55, w: 0 })], n, { ...m, plooien: 11 }); if (!B.niv) { huid(B, [r(1.41, .21, .15, -.004, { open: .8, w: 0 }), r(1.34, .276, .183, -.005, { open: 1.35, w: 0 })].reverse(), n, { ...m, tint: (k.tint ?? 0) }); B.in([0, 1.41, .118], 0, () => huid(B, [r(-.018, 0, 0), r(-.012, .014, .008), r(.012, .014, .008), r(.018, 0, 0)], 8, { ...kl(B, 'goud', 'metaal'), ...RUG, ...op })); } };
const beurs = (B: Bouwer, x = .13) => { if (!B.niv) B.in([x, .93, x < 0 ? .085 : .125], x < 0 ? -1.05 : .7, () => huid(B, [r(-.06, 0, 0), r(-.05, .035, .018), r(-.01, .038, .02), r(.03, .026, .012), r(.05, .012, .008)], 8, { ...kl(B, 'leer'), deel: DEEL.rok, w: .06 })); };

// ─── Figuren ───
const TORSO: Prof = [[1.015, .168, .126, 0, 0, 0, 2], [1.06, .176, .134, .002, .01, 0, 0], [1.16, .185, .138, .004, 0, 0, 1], [1.27, .198, .144, .006, 0, 0, 0], [1.35, .204, .134, .002, 0, 0, 2], [1.4, .188, .112, -.004, 0, 0, 1], [1.44, .125, .088, -.006, 0, 0, 0], [1.468, .064, .066, -.006, 0, 0, 2]];
const lijf = (B: Bouwer, k: O, P: Prof = TORSO, kraag?: O) => huid(B, ringen(P).map((q, i) => ({ ...q, w: 1.74, k: kraag && i === P.length - 2 ? kraag : undefined })), S(B, 18, 7, 5), { ...k, deel: DEEL.lijf, w: 1.74, plooien: 9 });

function man(B: Bouwer) {
  const T = kl(B, 'wit', 'kleed'), T2 = kl(B, 'wit', 'broek'), K = kl(B, 'wit', 'kap'), leer = kl(B, 'leer'), bies = kl(B, 'linnen');
  const R: Prof = [[.55, .252, .222, 0, .075, 1, 2, B.niv ? undefined : K], [.575, .249, .219, 0, .073, .95, 0], [.7, .234, .2, 0, .06, .62, 0], [.86, .212, .17, 0, .04, .22, 1], [.97, .18, .137, 0, .018, .03, 0], [1.02, .169, .127, 0, 0, 0, 2]];
  for (const e of [1, -1] as const) { been(B, e, { k: T2, schoen: leer, laars: .2 }); arm(B, e, { k: T, bies: K }); } rok(B, R, S(B, 30, 7, 5), T, 8); lijf(B, T, TORSO, bies); riem(B, 1.0, .183, .142, leer); beurs(B);
  hoofd(B); haar(B); if (B.niv < 2) { kap(B, K, als(0, 1, 2)); huif(B, als(0, 3)); muts(B, K, als(0, 4, 2)); strohoed(B, als(0, 6)); } else { kap(B, K, als(0, 1, 2)); strohoed(B, als(0, 6)); muts(B, K, als(0, 4, 2)); mantel(B, K, als(3, 6, 2)); } baard(B, false, als(1, 3, 2)); baard(B, true, als(1, 7)); snor(B, als(1, 5, 2));
  zak(B, als(2, 2)); kiepe(B, als(2, 3)); staf(B, als(2, 4)); hamer(B, als(2, 5)); hout(B, als(2, 6)); mand(B, 1, als(2, 7), ['stro', 'lichthout', 'creme']);
  if (B.niv < 2) { mantel(B, K, als(3, 6, 2)); const s = { ...kl(B, 'leer'), draai: Math.PI, plooien: 8 }; huid(B, ringen(R.filter(q => q[0] > .6), .014, 2.05), S(B, 12, 5, 3), { ...s, ...als(3, 0, 2), deel: DEEL.rok }); huid(B, ringen(TORSO.filter(q => q[0] < 1.3), .012, 2.15).map(q => ({ ...q, w: 1.74 })), S(B, 10, 4, 3), { ...s, ...als(3, 0, 2), deel: DEEL.lijf }); }
}
const JURK: Prof = [[.03, .345, .33, -.01, .085, 1, 2], [.06, .34, .325, -.01, .085, .97, 0], [.28, .3, .275, -.004, .075, .7, 1], [.55, .25, .215, 0, .06, .36, 0], [.8, .212, .175, 0, .04, .12, 2], [.95, .176, .14, 0, .015, .02, 0], [1.03, .152, .12, 0, 0, 0, 2]];
const BUSTE: Prof = [[1.03, .152, .12, 0, 0, 0, 2], [1.1, .152, .12, .002, 0, 0, 1], [1.2, .165, .138, .012, 0, 0, 0], [1.265, .176, .15, .018, 0, 0, 2], [1.33, .178, .13, .008, 0, 0, 0], [1.385, .168, .11, 0, 0, 0, 1], [1.43, .11, .086, -.004, 0, 0, 0], [1.462, .058, .062, -.008, 0, 0, 2]];
function vrouw(B: Bouwer) {
  const T = kl(B, 'wit', 'kleed'), T2 = kl(B, 'wit', 'broek'), K = kl(B, 'wit', 'kap'), linnen = kl(B, 'linnen');
  for (const e of [1, -1] as const) { been(B, e, { k: T2, schoen: kl(B, 'leer'), w: .5, alleenVoet: true }); arm(B, e, { k: T, bies: linnen, dun: .86, schouder: -.018 }); }
  rok(B, JURK.map((q, i) => i === 0 && !B.niv ? [...q.slice(0, 7), K] as Prof[0] : q), S(B, 32, 8, 5), T, 9); lijf(B, T, BUSTE, linnen); riem(B, 1.03, .158, .126, kl(B, 'leer'), false); beurs(B, -.175);
  hoofd(B, { vrouw: true }); haar(B, { lang: false }); if (B.niv < 2) { sluier(B, linnen, als(0, 0, 3), true); sluier(B, K, als(0, 3, 2), false); haar(B, { lang: true, op: als(0, 7) }); strohoed(B, als(0, 7)); } else { sluier(B, linnen, als(0, 0, 3), false); sluier(B, K, als(0, 3, 2), false); strohoed(B, als(0, 7)); mantel(B, K, als(3, 5, 2), .5); } vlechten(B, als(0, 5, 2));
  mand(B, 1, als(2, 2, 2), ['rood', 'appelgroen', 'pompoen']); mand(B, 1, als(2, 4), ['stro', 'creme', 'lichthout']); emmer(B, -1, als(2, 5)); kiepe(B, als(2, 6));
  if (B.niv < 2) { mantel(B, K, als(3, 5, 2), .5); const s = { ...linnen, ...als(3, 0, 4), draai: Math.PI, plooien: 9 }; huid(B, ringen(JURK.filter(q => q[0] > .2), .013, 2.15), S(B, 14, 5, 3), { ...s, deel: DEEL.rok }); if (!B.niv) huid(B, [r(1.005, .163, .131), r(1.04, .165, .133)], 18, { ...linnen, ...als(3, 0, 4), ...RUG }); }
}
function monnik(B: Bouwer) {
  const T = kl(B, 'wit', 'pij'), donker = kl(B, 'zwartgrijs'), k2 = kl(B, 'bruin'); const P: Prof = [[.05, .3, .285, 0, .06, 1, 2], [.3, .28, .255, 0, .055, .7, 1], [.6, .25, .215, 0, .045, .32, 0], [.88, .215, .172, 0, .035, .08, 2], [1.0, .186, .145, 0, .02, 0, 0], [1.04, .18, .138, 0, 0, 0, 2]];
  for (const e of [1, -1] as const) { been(B, e, { k: T, schoen: kl(B, 'leer'), w: .5, alleenVoet: true }); arm(B, e, { k: T, mouw: .07 }); } rok(B, P, S(B, 30, 7, 5), T, 9); lijf(B, T, TORSO.map((q, i) => i ? q : [1.04, .18, .138, 0, 0, 0, 2])); riem(B, 1.02, .189, .148, kl(B, 'creme'), false);
  if (!B.niv) for (const [x, y] of [[.05, .55], [.075, .62]]) buis(B, [[[x, 1.02, .15], .008], [[x + .01, .85, .185], .008], [[x + .015, y, .225], .009], [[x + .015, y - .03, .228], .014], [[x + .015, y - .06, .23], .002]], 5, { ...kl(B, 'creme'), deel: DEEL.rok, w: .25 });
  if (B.niv < 2) for (const d of [0, Math.PI]) { huid(B, ringen(P, .012, 2.55), S(B, 8, 3, 3), { ...k2, ...als(3, 0, 4), deel: DEEL.rok, draai: d + Math.PI, plooien: 9 }); huid(B, ringen(TORSO.filter(q => q[0] < 1.42), .012, 2.55).map(q => ({ ...q, w: 1.74 })), S(B, 6, 3, 3), { ...k2, ...als(3, 0, 4), ...RUG, draai: d + Math.PI }); }
  hoofd(B, { oud: true }); haar(B, { kruin: true }); baard(B, false, als(1, 2, 2)); baard(B, true, als(1, 4, 3)); kap(B, T, B.niv < 2 ? als(0, 5, 3) : {}, false);
  if (B.niv < 2) { huid(B, [r(1.36, .235, .165, 0, { f: 0 }), r(1.41, .2, .15, -.01), r(1.47, .125, .13, -.02), r(1.49, .085, .09, -.02, { f: 0 }), r(1.45, .06, .06, -.02)], S(B, 16, 8, 4), { ...T, ...als(0, 0, 5), ...RUG }); huid(B, [r(1.22, 0, 0, -.17), r(1.28, .06, .035, -.175), r(1.4, .11, .05, -.15), r(1.47, .09, .05, -.11), r(1.49, 0, 0, -.09)], S(B, 10, 5, 4), { ...T, ...als(0, 0, 5), ...RUG }); }
  staf(B, als(2, 0, 2), 1.42); if (B.niv < 2) B.in([.268, .84, .1], 0, () => { B.blok(0, -.09, 0, .05, .17, .13, 'stof', { ...kl(B, 'roestrood'), deel: DEEL.handL, w: 1.385, ...als(2, 3, 3), zonder: '' }); if (!B.niv) B.blok(0, -.082, .004, .036, .154, .132, 'stof', { ...kl(B, 'creme'), deel: DEEL.handL, w: 1.385, ...als(2, 3, 3), zonder: '' }); }); void donker;
}
function soldaat(B: Bouwer) {
  const T = kl(B, 'wit', 'kleed'), malie = kl(B, 'staalDonker', 'metaal'), staal = kl(B, 'staal', 'metaal'), leer = kl(B, 'leer'), L = { ...RUG };
  const R: Prof = [[.5, .245, .215, 0, .06, 1, 2, B.niv ? undefined : malie], [.56, .243, .212, 0, .055, .9, 0], [.72, .225, .19, 0, .045, .5, 0], [.88, .205, .165, 0, .03, .18, 1], [1.02, .178, .136, 0, 0, 0, 2]]; const TT = TORSO.map(q => [q[0], q[1] * 1.05, q[2] * 1.08, ...q.slice(3)] as Prof[0]);
  for (const e of [1, -1] as const) been(B, e, { k: malie, schoen: leer, laars: .34 }); rok(B, R, S(B, 26, 7, 5), T, 7); lijf(B, T, TT); riem(B, 1.0, .19, .15, leer);
  // Rechterarm houdt de speer vast, links draagt het schild.
  const a = S(B, 10, 5, 3); buis(B, [[[-.14, 1.425, 0], .03], [[-.19, 1.405, 0], .06, .066], [[-.232, 1.32, -.004], .066, .07], [[-.268, 1.16, -.015], .054, .058], [[-.285, 1.1, .02], .054, .054], [[-.29, 1.12, .12], .047, .045], [[-.29, 1.145, .185], .04, .04]], a, { ...malie, ...L }); buis(B, [[[-.29, 1.14, .17], .042, .04], [[-.292, 1.155, .225], .04, .045], [[-.294, 1.165, .27], .004]], S(B, 8, 4, 3), { ...leer, ...L });
  buis(B, [[[.14, 1.425, 0], .03], [[.19, 1.405, 0], .06, .066], [[.232, 1.32, -.002], .066, .07], [[.27, 1.17, .0], .054, .058], [[.275, 1.12, .045], .052, .052], [[.235, 1.12, .15], .045, .045], [[.2, 1.125, .2], .03]], a, { ...malie, ...L });
  buis(B, [[[-.292, .06, .232], .016], [[-.292, 2.28, .232], .015]], S(B, 6, 4, 3), { ...kl(B, 'hout'), ...L }); huid(B, [{ p: [-.292, 2.24, .232], a: .02, b: .02 }, { p: [-.292, 2.32, .232], a: .021, b: .021 }, { p: [-.292, 2.36, .232], a: .042, b: .009 }, { p: [-.292, 2.56, .232], a: 0, b: 0 }] as Ring[], S(B, 8, 4, 4), { ...staal, ...L });
  // Schild: gebogen driehoek met veld in de huiskleur en een gouden balk en paal.
  B.in([.26, .82, .245], .62, () => {
    const nx = S(B, 6, 2, 2), ny = S(B, 8, 3, 2), br = (t: number) => .225 * (t > .52 ? 1 : Math.sqrt(Math.max(0, 1 - ((.52 - t) / .52) ** 1.9))), pt = (u: number, t: number, d: number): V => { const x = u * br(t); return [x, t * .6, .05 - x * x * 1.25 + d]; };
    const doe = (u0: number, u1: number, t0: number, t1: number, d: number, k: O, achter = false, sx = nx, sy = ny) => { for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const u = (q: number) => u0 + (u1 - u0) * q / sx, t = (q: number) => t0 + (t1 - t0) * q / sy, N = (q: number): V => nrm([u(q) * .55, .04, achter ? -1 : 1]), P = [pt(u(i), t(j), d), pt(u(i + 1), t(j), d), pt(u(i + 1), t(j + 1), d), pt(u(i), t(j + 1), d)] as V[]; if (achter) B.vier(P[1], P[0], P[3], P[2], 'stof', { ...k, ...L, n: [N(i + 1), N(i), N(i), N(i + 1)] }); else B.vier(P[0], P[1], P[2], P[3], 'stof', { ...k, ...L, n: [N(i), N(i + 1), N(i + 1), N(i)] }); } };
    doe(-1, 1, 0, 1, 0, T); doe(-1, 1, 0, 1, -.014, kl(B, 'hout'), true); if (B.niv < 2) { doe(-.17, .17, .02, 1, .005, kl(B, 'goud'), false, 1, S(B, 5, 2, 1)); doe(-1, 1, .6, .78, .005, kl(B, 'goud'), false, S(B, 6, 2, 1), 1); }
    if (!B.niv) { const rand: [V, number][] = []; for (let i = 0; i <= 10; i++) rand.push([pt(-1, 1 - i / 10, 0), .009]); for (let i = 1; i <= 10; i++) rand.push([pt(1, i / 10, 0), .009]); buis(B, rand, 5, { ...staal, ...L }); buis(B, [[pt(-1, 1, 0), .009], [pt(-.5, 1, 0), .009], [pt(0, 1, 0), .009], [pt(.5, 1, 0), .009], [pt(1, 1, 0), .009]], 5, { ...staal, ...L }); }
  });
  if (B.niv < 2) { buis(B, [[[.2, .98, -.02], .022, .016], [[.25, .55, -.17], .019, .013], [[.285, .27, -.27], .008]], S(B, 6, 4, 3), { ...leer, deel: DEEL.rok, w: .3 }); if (!B.niv) { const o = { deel: DEEL.rok, w: .05 }; B.balk([.125, .985, -.03], [.27, .995, .0], .02, 'stof', { ...staal, ...o }); buis(B, [[[.198, .99, -.018], .012], [[.188, 1.1, .02], .012], [[.187, 1.11, .024], .02], [[.184, 1.135, .034], .004]], 6, { ...leer, ...o }); } }
  hoofd(B); snor(B, als(1, 0, 3)); baard(B, false, als(1, 3, 2)); const n = S(B, 16, 7, 5);
  huid(B, [r(1.3, .25, .175, 0, { plooi: .03, f: 1 }), r(1.385, .205, .15, 0, { plooi: .02 }), r(1.455, .108, .105, -.002), r(1.52, .083, .095, .008, { open: .35, f: 0 }), r(1.6, .087, .105, -.002, { open: .92 }), r(1.68, .09, .113, -.004, { open: .8 }), r(1.74, .07, .09, -.008, { f: 1 }), r(1.79, 0, 0, -.008)], n, { ...malie, ...HOOFD, plooien: 9, deel: DEEL.lijf, w: 1.74 });
  huid(B, [r(1.685, .1, .122, -.004, { f: 0 }), r(1.668, .185, .205, -.004), r(1.674, .187, .207, -.004, { f: 0 }), r(1.702, .108, .13, -.004), r(1.76, .098, .118, -.006, { f: 0 }), r(1.81, .066, .08, -.008), r(1.835, .02, .024, -.008, { f: 0 }), r(1.842, 0, 0, -.008)], n, { ...staal, ...(B.niv < 2 ? als(0, 0, 5) : {}), deel: DEEL.lijf, w: 1.74 });
  if (B.niv < 2) { const h = { ...staal, ...als(0, 5, 3), deel: DEEL.lijf, w: 1.74 }; huid(B, [r(1.57, .098, .12, -.01, { open: 1.35, f: 0 }), r(1.655, .101, .124, -.006, { open: .95 }), r(1.7, .099, .122, -.006, { f: 1 }), r(1.77, .08, .1, -.012), r(1.84, .04, .05, -.022, { f: 0 }), r(1.9, 0, 0, -.032)], n, h); if (!B.niv) B.vier([-.013, 1.6, .131], [.013, 1.6, .131], [.013, 1.72, .118], [-.013, 1.72, .118], 'stof', h); }
}
function kind(B: Bouwer) {
  const f = .665, T = kl(B, 'wit', 'kleed'), K = kl(B, 'wit', 'kap'); // Kleiner lijf, groter hoofd.
  const R: Prof = [[.47, .262, .235, 0, .075, 1, 2], [.62, .24, .21, 0, .06, .62, 0], [.82, .214, .175, 0, .035, .2, 1], [1.02, .176, .138, 0, 0, 0, 2]];
  const v0 = B.w.length; B.in([0, 0, 0], 0, () => { for (const e of [1, -1] as const) { been(B, e, { k: kl(B, 'huidLicht', 'huid'), schoen: kl(B, 'leer') }); arm(B, e, { k: T, dun: .94 }); } rok(B, R, S(B, 26, 8, 5), T, 7); lijf(B, T, TORSO, kl(B, 'linnen')); riem(B, 1.0, .183, .142, kl(B, 'leer'), false); if (B.niv < 2) { rok(B, [[.14, .3, .28, 0, .07, 1, 2], [.5, .27, .24, 0, .06, .7, 1], [.86, .225, .185, 0, .03, .14, 0], [1.0, .186, .146, 0, 0, 0, 2]].map(q => q as Prof[0]), S(B, 26, 8, 5), { ...T, ...als(1, 0, 4) }, 8); staf(B, als(2, 6), 1.0); mand(B, 1, als(2, 4), ['rood', 'appelgroen']); } }, f);
  for (let i = v0; i < B.w.length; i++) if (B.ex[i * 4 + 1] < DEEL.rok) B.w[i] *= f; // gewrichten krimpen mee
  B.in([0, 1.468 * f - 1.468 * .9, 0], 0, () => { hoofd(B, { vrouw: true }); haar(B); if (B.niv < 2) { haar(B, { lang: true, op: als(1, 0, 4) }); muts(B, K, als(0, 4, 2)); huif(B, als(0, 6)); } }, .9);
}
function edel(B: Bouwer, v: boolean) { // Rijke burgers en hof: lange mantels met bont, goud en fluweel.
  const T = kl(B, 'wit', 'edel'), K = kl(B, 'wit', 'kap'), bont = kl(B, 'creme'), goud = kl(B, 'goud', 'metaal'); const P: Prof = v ? [[.02, .4, .4, -.06, .09, 1, 2, B.niv ? undefined : bont], [.075, .385, .38, -.05, .09, .95, 0], [.3, .32, .3, -.02, .08, .68, 1], [.6, .25, .22, 0, .06, .3, 0], [.86, .205, .17, 0, .035, .08, 2], [1.09, .148, .118, .002, 0, 0, 2]] : [[.16, .31, .285, 0, .1, 1, 2, B.niv ? undefined : bont], [.225, .3, .276, 0, .1, .92, 0], [.5, .265, .235, 0, .085, .5, 1], [.8, .225, .185, 0, .06, .14, 0], [.98, .186, .144, 0, .02, 0, 0], [1.03, .172, .13, 0, 0, 0, 2]];
  for (const e of [1, -1] as const) { been(B, e, v ? { k: K, schoen: goud, w: .5, alleenVoet: true } : { k: kl(B, 'wit', 'broek'), schoen: kl(B, 'zwartgrijs') }); arm(B, e, { k: T, mouw: v ? .062 : .078, bies: bont, dun: v ? .86 : 1.08, schouder: v ? -.018 : .005 }); }
  rok(B, P, S(B, 32, 8, 5), T, v ? 9 : 10); const Q: Prof = v ? BUSTE.map((q, i) => i ? q : [1.09, .148, .118, .002, 0, 0, 2] as Prof[0]).filter((q, i) => !i || q[0] > 1.1) : TORSO.map(q => [q[0], q[1] * 1.04, q[2] * 1.06, ...q.slice(3)] as Prof[0]); lijf(B, T, Q); riem(B, v ? 1.07 : 1.0, v ? .16 : .188, v ? .13 : .147, goud, !v);
  if (B.niv < 2) huid(B, v ? [r(1.33, .184, .138, .008), r(1.37, .186, .13, .004, { f: 0 }), r(1.405, .15, .104, .0), r(1.4, .13, .09, .0, { f: 0 })] : [r(1.31, .22, .16, .004), r(1.37, .225, .155, 0, { f: 0 }), r(1.44, .125, .11, -.004), r(1.475, .085, .09, -.004, { f: 0 }), r(1.46, .06, .06, -.004)], S(B, 16, 7, 5), { ...bont, ...RUG });
  if (!B.niv) { const K2: [V, number][] = []; for (let i = 0; i <= 10; i++) { const a = -1.5 + i * .3; K2.push([[Math.sin(a) * (v ? .1 : .15), 1.44 - Math.cos(a) * (v ? .06 : .2), .1 + Math.cos(a) * .072], .008]); } buis(B, K2, 5, { ...goud, ...RUG }); }
  hoofd(B, { vrouw: v }); if (v) { haar(B, { lang: true }); if (B.niv < 2) { const w = { ...kl(B, 'wit'), ...HOOFD, ...als(0, 0, 4) }; huid(B, [r(1.7, .096, .118, -.02), r(1.76, .088, .1, -.05, { f: 0 }), r(1.93, .05, .055, -.14, { f: 1 }), r(2.1, .012, .014, -.23), r(2.11, 0, 0, -.235)], S(B, 14, 7, 5), { ...K, ...HOOFD, ...als(0, 0, 4) }); huid(B, [r(1.1, .16, .06, -.3, { open: 1.7, plooi: .12, f: 1 }), r(1.45, .14, .06, -.27, { open: 1.7, plooi: .1 }), r(1.8, .08, .04, -.25, { open: 1.6, plooi: .06 }), r(2.1, .012, .012, -.235, { open: 1.2 })], S(B, 14, 6, 4), { ...w, plooien: 7 }); huid(B, [r(1.665, .1, .124, -.004), r(1.7, .118, .142, -.006, { f: 0 }), r(1.735, .1, .122, -.008), r(1.74, .08, .1, -.008, { f: 0 })], S(B, 16, 7, 5), { ...goud, ...HOOFD, ...als(0, 4, 4) }); sluier(B, kl(B, 'wit'), als(0, 6, 2), false); } }
  else { haar(B); baard(B, false, als(1, 0, 3)); baard(B, true, als(1, 3)); snor(B, als(1, 4, 2)); if (B.niv < 2) { const h = { ...K, ...HOOFD, ...als(0, 0, 5) }; huid(B, [r(1.675, .096, .117, -.004), r(1.69, .128, .15, -.004), r(1.725, .134, .156, -.006, { f: 0 }), r(1.75, .112, .134, -.008), r(1.81, .108, .124, -.02, { plooi: .09, f: 1 }), r(1.845, .06, .07, -.03, { plooi: .1 }), r(1.85, 0, 0, -.03)], S(B, 16, 7, 5), { ...h, plooien: 6 }); buis(B, [[[.11, 1.79, .02], .04, .02], [[.17, 1.7, .01], .038, .016], [[.17, 1.5, .03], .034, .013], [[.165, 1.3, .1], .036, .012], [[.165, 1.27, .105], .004]], S(B, 7, 4, 3), h); muts(B, K, als(0, 5, 3)); if (!B.niv) buis(B, [[[-.1, 1.7, .02], .006], [[-.13, 1.82, -.03], .02, .008], [[-.14, 1.92, -.12], .026, .008], [[-.13, 1.96, -.22], .012, .006], [[-.125, 1.95, -.26], .001]], 6, { ...kl(B, 'wit'), ...HOOFD, ...als(0, 5, 3) }); } }
  if (B.niv < 2) { mantel(B, K, als(3, 0, 4), v ? .1 : .3); if (!v) staf(B, als(2, 0, 2), 1.2); }
}
const O_ = { bereik: .55, mens: true }; M('man', man, O_); M('vrouw', vrouw, O_); M('monnik', monnik, O_); M('soldaat', soldaat, O_); M('kind', kind, O_); M('edelman', B => edel(B, false), O_); M('edelvrouw', B => edel(B, true), O_);
export { kl, als, r, S, huid, buis, vlak, hoofd, haar, baard, snor, been, arm, rok, lijf, riem, ringen, mantel, kap, TORSO, HOOFD, RUG, monnik };
export type { Ring, Prof };

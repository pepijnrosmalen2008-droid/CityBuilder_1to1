import type { Bouwer } from './bouwer';
import { M } from './modellen';
import { deuren, vlag } from './modellen2';

// ════════════════════════════════════════════════════════════════════════════════════
// PALISSADE: een wal van gepunte boomstammen, met een loopgang van planken erachter
// Goedkoper dan steen en in elke eeuw hetzelfde. Langs x, met +z naar buiten. Staat achteraan in de lijst, zodat het zaad
// van alle eerdere modellen gelijk blijft. Waar en wanneer: src/simulatie/muurwerk.ts.
// ════════════════════════════════════════════════════════════════════════════════════
/** Hoogte van de loopgang; de spitsen steken daar een borstwering bovenuit. */ const GANG = 2.6, TOP = 4.5;
/** Eén gepunte stam. `h` is de hoogte tot de punt, `sx`/`sz` hoever de top uit het lood staat. */
function stam(B: Bouwer, x: number, z: number, r: number, h: number, diep = 3) { const n = [6, 4, 3][B.niv], t = { tint: .5 }; B.in([x, 0, z], B.rnd() * 6, () => { if (!B.niv) { B.draaibank(0, 0, [[r * 1.08, -diep], [r * .96, h - r * 2.5]], n, 'schors', t); B.draaibank(0, 0, [[r * .96, h - r * 2.5], [0, h]], n, 'plank', t); } else B.draaibank(0, 0, [[r * 1.1, -diep], [r, h - r * 2.2], [0, h]], n, 'schors', t); }); }
/** Een rij stammen van x0 tot x1; van ver minder en dikkere stammen, zodat de rij dicht blijft. */
function rij(B: Bouwer, x0: number, x1: number, h = (x: number) => TOP + 0 * x, z = 0) { const br = [.47, .62, 1.3][B.niv], n = Math.max(1, Math.round((x1 - x0) / br)), s = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * s, y = h(x); if (y > .1) stam(B, x + B.tussen(-.03, .03), z + B.tussen(-.05, .05), s * (B.niv === 2 ? .6 : .56), y + B.tussen(-.22, .22)); } if (B.niv === 2 && n > 1) { const a = Math.min(h(x0 + .2), h(x1 - .2)); if (a > 2) for (const e of [1, -1]) B.vier([e > 0 ? x0 : x1, -3, z + e * .3], [e > 0 ? x1 : x0, -3, z + e * .3], [e > 0 ? x1 : x0, a - .9, z + e * .3], [e > 0 ? x0 : x1, a - .9, z + e * .3], 'schors', { tint: .3 }); } }
/** De loopgang: palen, een dek van planken en schoren tegen de stammen. */
function gang(B: Bouwer, x0: number, x1: number, ladder = false) {
  const L = x1 - x0, m = (x0 + x1) / 2; B.blok(m, GANG - .12, -1.02, L, .12, 1.5, 'plank', { zonder: '', tint: .2 }); if (B.niv === 2) return; for (const y of [1.15, 3.35]) B.balk([x0, y, -.34], [x1, y, -.34], .16, 'balk', { kop: false });
  const n = Math.max(1, Math.round(L / 2.7)); for (let i = 0; i < n; i++) { const x = x0 + (i + .5) / n * L; B.balk([x, -1.5, -1.62], [x, GANG - .1, -1.62], .2, 'balk', { kop: false }); B.balk([x, GANG - .2, -1.72], [x, GANG - .2, -.2], .16, 'balk', { kop: false }); if (!B.niv) B.balk([x, .7, -.3], [x, GANG - .2, -1.5], .13, 'balk', { kop: false }); }
  if (ladder && !B.niv) { for (const e of [-.26, .26]) B.balk([m + e + .9, 0, -2.9], [m + e + .9, GANG + .5, -1.72], .08, 'balk'); for (let i = 1; i < 7; i++) { const t = i / 7; B.balk([m + .62, GANG * t, -2.9 + 1.06 * t], [m + 1.18, GANG * t, -2.9 + 1.06 * t], .06, 'balk', { kop: false }); } }
}
/** Een lage aarden wal aan de voet, met schuin gezette puntpalen. */
function voet(B: Bouwer, x0: number, x1: number, palen: number) { const P: [number, number][] = [[.1, .5], [1, .26], [2.3, -.4]]; for (let i = 0; i < 2; i++) { const [z0, y0] = P[i], [z1, y1] = P[i + 1]; B.vier([x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0], 'aarde', { tint: .2, seg: B.niv ? undefined : [3, 1] }); } if (B.niv < 2) for (let i = 0; i < palen; i++) { const x = x0 + (i + .5 + B.tussen(-.2, .2)) / palen * (x1 - x0), d = B.tussen(-.18, .18); B.balk([x, -.1, 1.05], [x + d, 1.45, 2.3], .17, 'plank', { dik2: .05 }); } }

M('palissade', B => { rij(B, -4, 4, x => TOP + Math.sin(x * 1.3) * .12); gang(B, -4, 4, true); voet(B, -4, 4, 5); }, { bereik: 3 });
M('palissadekort', B => { rij(B, -2, 2, x => TOP + Math.cos(x * 1.7) * .12); gang(B, -2, 2); voet(B, -2, 2, 2); }, { bereik: 3 });
/** Hoek: een dichte ring stammen, iets hoger dan de rij. */
M('palissadehoek', B => { const n = [13, 9, 6][B.niv], R = 1.15, r = R * Math.sin(Math.PI / n) * 1.12; for (let i = 0; i < n; i++) { const a = i / n * 6.283; stam(B, Math.sin(a) * R, Math.cos(a) * R, r, TOP + .75 + B.tussen(-.2, .2)); } B.schijf(0, 3.3, 0, R, [10, 8, 6][B.niv], 'plank'); if (B.niv < 2) for (const y of [1.1, 3.1]) B.draaibank(0, 0, [[R + r + .02, y], [R + r + .05, y + .1], [R + r + .02, y + .2]], [14, 9, 6][B.niv], 'stof', B.kleur('leer')); }, { bereik: 3 });
/** Een uitkijktoren op vier palen: een hok van planken met een rieten kap. */
function uitkijk(B: Bouwer, x: number, z: number, h: number, s = 1.35, kap = true) {
  B.in([x, 0, z], 0, () => {
    for (const a of [1, -1]) for (const b of [1, -1]) B.balk([a * (s + .3), -3, b * (s + .3)], [a * s, h + (kap ? 2.5 : 1.15), b * s], .3, 'schors', { dik2: .22 }); if (B.niv < 2) for (const [a, b, c, d] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) { B.balk([a * (s + .22), h * .28, b * (s + .22)], [c * (s + .08), h * .72, d * (s + .08)], .13, 'balk', { kop: false }); if (!B.niv) B.balk([c * (s + .22), h * .28, d * (s + .22)], [a * (s + .08), h * .72, b * (s + .08)], .13, 'balk', { kop: false }); }
    const q = s + .35; B.blok(0, h - .16, 0, q * 2, .16, q * 2, 'plank', { zonder: '' }); for (const [r, w] of [[0, q], [Math.PI / 2, q], [Math.PI, q], [-Math.PI / 2, q]] as const) B.in([0, h, 0], r, () => { if (B.niv) B.blok(0, 0, w - .05, w * 2, 1.05, .1, 'plank', { zonder: 'o' }); else { const n = 9; for (let i = 0; i < n; i++) B.blok(-w + (i + .5) / n * w * 2, 0, w - .05, w * 2 / n * .95, 1.05 + B.tussen(-.1, .1), .09, 'plankgrijs', { zonder: 'o', tint: .3 }); B.balk([-w, .8, w - .14], [w, .8, w - .14], .1, 'balk', { kop: false }); } });
    if (kap) { const d = q + .45, y = h + 2.35; for (let i = 0; i < 4; i++) B.in([0, 0, 0], i * Math.PI / 2, () => { B.drie([-d, y, d], [d, y, d], [0, y + 1.9, 0], 'riet', { tint: .2 }); B.drie([d, y, d], [-d, y, d], [0, y + .25, 0], 'riet', { tint: .1 }); }); }
  });
}
M('palissadetoren', B => { const n = [5, 4, 2][B.niv]; for (let k = 0; k < 4; k++) B.in([0, 0, 0], k * Math.PI / 2, () => { for (let i = 0; i < n; i++) stam(B, -1.5 + (i + .5) * 3 / n, 1.5, 1.5 / n * 1.12, TOP - .2 + B.tussen(-.2, .2)); }); uitkijk(B, 0, 0, 5.3); if (B.niv < 2) vlag(B, 0, 9.3, 0, 2, 'blauw', 1.5); }, { bereik: 4 });

// ─── Poort ───
/** Twee torens van stammen met een plank eroverheen; de deuren staan er ook als ze open zijn. */
const poort = (open: boolean) => (B: Bouwer) => {
  const br = 4.6; for (const e of [1, -1]) { uitkijk(B, e * 4, 0, 5.5, 1.1, false); const n = [5, 4, 2][B.niv]; for (const z of [1.45, -1.45]) for (let i = 0; i < n; i++) stam(B, e * (2.55 + (i + .5) * 2.9 / n), z, 1.45 / n * 1.12, TOP + B.tussen(-.2, .2)); for (const x of [2.5, 5.5]) for (let i = 0; i < n - 1; i++) stam(B, e * x, -1.45 + (i + 1) * 2.9 / n, 1.45 / n * 1.12, TOP + B.tussen(-.2, .2)); const a = e * 5.6, b = e * 8; rij(B, Math.min(a, b), Math.max(a, b)); }
  B.blok(0, 5.34, 0, 6.2, .16, 2.3, 'plank', { zonder: '' }); for (const z of [1.1, -1.1]) { B.blok(0, 5.5, z, 5.4, 1, .1, 'plank', { zonder: 'o', tint: .2 }); B.balk([-3, 5.05, z], [3, 5.05, z], .36, 'schors', { kop: false }); } if (B.niv < 2) { for (const e of [1, -1]) { B.balk([e * 2.5, 3.9, 1.1], [e * 1.5, 5, 1.1], .2, 'balk', { kop: false }); vlag(B, e * 4.9, 6.4, .9, 2.4, 'blauw', 1.7); } for (let i = 0; i < 7; i++) B.balk([-2.4 + i * .8, 6.4, 1.1], [-2.4 + i * .8, 6.95 + B.tussen(-.1, .1), 1.1], .13, 'schors', { dik2: .03 }); }
  deuren(B, br, .35, 4.5, open ? 1.32 : 0);
};
M('palissadepoort', poort(false), { bereik: 4 });
M('palissadepoortopen', poort(true), { bereik: 4 });

// ─── Kapot ───
const plat = (B: Bouwer, x: number, z: number, a: number, L: number, r: number, y = .2) => { const c = Math.cos(a) * L / 2, s = Math.sin(a) * L / 2; B.balk([x - c, y, z - s], [x + c, y + B.tussen(-.05, .25), z + s], r * 1.7, 'schors', { dik2: r * .7 }); };
/** Half gekapt: een paar stammen zijn eruit of staan scheef. */
M('palissadeschade', B => { rij(B, -4, 4, x => Math.abs(x + .9) < .7 ? 2.1 + Math.sin(x * 9) * .6 : Math.abs(x - 2.2) < .4 ? 3.1 : TOP); gang(B, -4, -2); gang(B, .4, 4); voet(B, -4, 4, 2); if (B.niv < 2) { plat(B, -.6, 1.5, .3, 3.4, .22); plat(B, -1.4, 2.1, -.5, 2.6, .2); } }, { bereik: 3 });
/** Een gat: links en rechts afgebroken stammen, ertussen liggen ze om. */
M('palissadebres', B => { rij(B, -4, -1.9, x => [TOP, 3.4, 1.6][Math.min(2, Math.max(0, Math.round((x + 3.6) / .8)))]); rij(B, 2, 4, x => [1.3, 3, TOP][Math.min(2, Math.max(0, Math.round((x - 2.2) / .7)))]); if (B.niv < 2) { rij(B, -1.8, 1.9, x => .25 + Math.abs(Math.sin(x * 7)) * .5); gang(B, 2.9, 4); } for (const [x, z, a, L] of [[-.9, 1.3, 1.2, 3.8], [.5, 1.9, 1.75, 4], [1.5, .9, .5, 3], [-.4, -1.7, 1.45, 3.9], [.9, -1.3, 2.1, 3.4], [-1.8, -.9, .2, 2.6]].slice(0, [6, 5, 3][B.niv])) plat(B, x, z, a, L, .24, .18 + B.rnd() * .2); if (!B.niv) for (let i = 0; i < 6; i++) B.blok(B.tussen(-2.4, 2.4), .02, B.tussen(-2.6, 2.6), B.tussen(.7, 1.5), .07, .2, 'plankgrijs', { zonder: 'o', tint: .3 }); }, { bereik: 3 });
const hoop = (B: Bouwer, n: number, R: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + B.rnd(), q = Math.sqrt((i + .5) / n) * R; plat(B, Math.sin(a) * q * .6, Math.cos(a) * q * .6, a * 1.9, B.tussen(2.2, 3.9), B.tussen(.17, .25), .15 + (1 - q / R) * .9); } };
M('palissadetorenbres', B => { const n = [9, 7, 4][B.niv]; for (let i = 0; i < n; i++) { const a = i / n * 6.283; stam(B, Math.sin(a) * 1.5, Math.cos(a) * 1.5, .25, B.tussen(.5, 2.6)); } hoop(B, [13, 9, 4][B.niv], 2.4); if (B.niv < 2) B.in([.8, .9, .6], .7, () => B.blok(0, 0, 0, 2, .14, 1.8, 'plank', { zonder: '' })); }, { bereik: 3 });
M('palissadepoortbres', B => { for (const e of [1, -1]) { for (const z of [1.3, -1.3]) for (const x of [2.7, 5.3]) B.balk([e * x, -3, z], [e * (x + B.tussen(-.5, .3)), B.tussen(1.6, 4.9), z + B.tussen(-.4, .4)], .3, 'schors', { dik2: .22 }); const a = e * 5.6, b = e * 8; rij(B, Math.min(a, b), Math.max(a, b), x => TOP - Math.max(0, 7.2 - Math.abs(x)) * 1.7); B.in([e * 4, 0, .3], e * .6, () => hoop(B, [8, 5, 3][B.niv], 2)); } for (const [e, a] of [[1, .35], [-1, -.5]] as const) B.in([e * 1.1, .15, 1.6 * e], a, () => { B.blok(0, 0, 0, 2.2, .13, 4, 'plank', { zonder: '', tint: .3 }); if (B.niv < 2) for (const z of [-1.3, 1.3]) B.blok(0, .13, z, 2.2, .04, .18, 'stof', { ...B.kleur('staalDonker'), zonder: 'o' }); }); }, { bereik: 4 });
/** Losse stammen naast een geraakt stuk. */
M('palissadepuin', B => { hoop(B, [7, 5, 2][B.niv], 1.7); }, { bereik: 2 });

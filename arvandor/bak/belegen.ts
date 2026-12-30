import { Laag, MAAT } from '../src/render/lagen';
import type { Bouwer, V } from './bouwer';
import { M } from './modellen';

/** Muren uit latere eeuwen zijn van baksteen, dus hun puin ook. */ const steen = (B: Bouwer): Laag => B.stijl ? 'baksteen' : 'breuk', dik = (B: Bouwer) => B.stijl ? 2.6 : 2;
// Wat er na een beleg van muren en burchten over is. Staat achteraan, zodat het zaad van alle eerdere modellen gelijk blijft.

/** Een afgebrokkeld stuk muur langs x: `prof` is de rafelige bovenrand als [x, hoogte]. */
function rafel(B: Bouwer, prof: [number, number][], dik: number) {
  const S = steen(B), m = MAAT[S], d = dik / 2, o = { tint: .2 }, uv = (x: number, y: number, e: number): [number, number] => [e * x / m, y / m], Z = prof.map(() => [B.tussen(-.28, .12), B.tussen(-.28, .12)]);
  for (let i = 0; i + 1 < prof.length; i++) {
    const [x0, h0] = prof[i], [x1, h1] = prof[i + 1], a = d + Z[i][0], b = d + Z[i + 1][0], a2 = -d - Z[i][1], b2 = -d - Z[i + 1][1];
    B.vier([x0, -4, d], [x1, -4, d], [x1, h1, b], [x0, h0, a], S, { ...o, uv: [uv(x0, -4, 1), uv(x1, -4, 1), uv(x1, h1, 1), uv(x0, h0, 1)] }); B.vier([x1, -4, -d], [x0, -4, -d], [x0, h0, a2], [x1, h1, b2], S, { ...o, uv: [uv(x1, -4, -1), uv(x0, -4, -1), uv(x0, h0, -1), uv(x1, h1, -1)] });
    B.vier([x0, h0, a], [x1, h1, b], [x1, h1, b2], [x0, h0, a2], S, { tint: .1 });
  }
  for (const [i, e] of [[0, -1], [prof.length - 1, 1]] as const) { const [x, h] = prof[i], a = d + Z[i][0], b = -d - Z[i][1]; if (e > 0) B.vier([x, -4, d], [x, -4, -d], [x, h, b], [x, h, a], S, o); else B.vier([x, -4, -d], [x, -4, d], [x, h, a], [x, h, b], S, o); }
}
/** Een hoop gevallen steen: een lage rug met losse blokken erop. */
function hoop(B: Bouwer, rx: number, rz: number, h: number, n: number, hout = 0) {
  const k = [12, 8, 6][B.niv], R = [1, .72, .38], P: V[][] = R.map((r, j) => Array.from({ length: k }, (_, i) => { const a = i / k * 6.283 + j * .3, f = r * B.tussen(.82, 1.14); return [Math.sin(a) * rx * f, j ? h * [0, .42, .84][j] * B.tussen(.7, 1.2) : -.7, Math.cos(a) * rz * f] as V; }));
  for (let j = 0; j < 2; j++) for (let i = 0; i < k; i++) B.vier(P[j][i], P[j][(i + 1) % k], P[j + 1][(i + 1) % k], P[j + 1][i], 'grind', { tint: .1 }); for (let i = 0; i < k; i++) B.drie(P[2][i], P[2][(i + 1) % k], [0, h, 0], 'grind', { tint: .1 });
  const m = Math.round(n * [1, .5, .22][B.niv]); for (let i = 0; i < m; i++) { const a = i * 2.4 + B.rnd(), q = Math.sqrt((i + .4) / m) * 1.12, s = B.tussen(.4, 1.05) * (1.25 - q * .55); B.in([Math.sin(a) * q * rx, h * Math.max(0, 1 - q) * .95 - s * .3, Math.cos(a) * q * rz], a * 1.7, () => B.blok(0, 0, 0, s * B.tussen(.9, 1.5), s * .72, s, B.stijl ? i % 4 ? 'baksteen' : 'blok' : i % 3 ? 'blok' : 'breuk', { zonder: 'o', tint: .15 })); }
  if (B.niv < 2) for (let i = 0; i < hout; i++) { const a = i * 2.1 + .5, x = Math.sin(a) * rx * .55, z = Math.cos(a) * rz * .55, L = B.tussen(1.6, 3.2); B.balk([x, h * .3, z], [x + Math.sin(a * 3) * L, h * .3 + B.tussen(.3, 1.9), z + Math.cos(a * 3) * L], .2, 'balk'); }
}
/** Een afgebroken ronde toren, van binnen vol puin. */
function stomp(B: Bouwer, x: number, z: number, r: number, laag: number, hoog: number) {
  const n = [16, 10, 6][B.niv], S = steen(B), m = MAAT[S], t = .75, draai = B.rnd() * 6.283, H = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + draai; return laag + (hoog - laag) * Math.max(0, .5 + .5 * Math.sin(a)) ** 1.4 + B.tussen(-.5, .5); }), P = (i: number, q: number, y: number): V => { const a = i / n * 6.283; return [x + Math.sin(a) * q, y, z + Math.cos(a) * q]; };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, u0 = i / n * 6.283 * r / m, u1 = (i + 1) / n * 6.283 * r / m; B.vier(P(i, r * 1.16, -4), P(i + 1, r * 1.16, -4), P(i + 1, r, H[j]), P(i, r, H[i]), S, { tint: .2, uv: [[u0, -4 / m], [u1, -4 / m], [u1, H[j] / m], [u0, H[i] / m]] }); B.vier(P(i + 1, r - t, 0), P(i, r - t, 0), P(i, r - t, H[i]), P(i + 1, r - t, H[j]), S, { tint: .2, uv: [[u1, 0], [u0, 0], [u0, H[i] / m], [u1, H[j] / m]] }); B.vier(P(i, r, H[i]), P(i + 1, r, H[j]), P(i + 1, r - t, H[j]), P(i, r - t, H[i]), S, { tint: .1 }); }
  B.in([x, laag * .35, z], 0, () => hoop(B, r - t + .1, r - t + .1, laag * .35, 8, 2));
}

/** Bres: links en rechts een rafelige stomp, ertussen een helling van puin waar je overheen kunt. */
M('muurbres', B => {
  const L: [number, number][] = [[-4, 7], [-3.5, 7.15], [-3.05, 5.9], [-2.6, 4.6], [-2.2, 3.1], [-1.7, 1.5]], R: [number, number][] = [[1.5, 1.2], [2.1, 2.6], [2.5, 4.9], [3.1, 5.4], [3.5, 6.6], [4, 7]]; const dun = (P: [number, number][]) => B.niv === 2 ? P.filter((_, i) => i % 2 === (P === L ? 0 : 1) || i === 0 || i === P.length - 1) : P; rafel(B, dun(L), dik(B)); rafel(B, dun(R), dik(B));
  if (B.niv < 2) for (const e of [1, -1]) B.blok(e * 3.7, 7, .7, .55, 1.5, .5, steen(B), { zonder: 'o', tint: .2 }); hoop(B, 3.4, 5.2, 1.5, 30, 2);
}, { bereik: 4 });
M('torenbres', B => { stomp(B, 0, 0, 3.4, 2.6, 7.4); B.in([1.6, 0, 3.9], 0, () => hoop(B, 4, 3, 1.5, 18, 2)); }, { bereik: 5 });
/** De poort: twee afgeknotte torens, de deuren eruit en het valhek plat. */
M('poortbres', B => {
  stomp(B, -5.8, .45, 2.8, 5.2, 9.4); stomp(B, 5.8, .45, 2.8, 3.6, 8.2); rafel(B, [[-4, 6.4], [-3.3, 5.6], [-2.9, 3.6], [-2.6, 1.6]], 5.4); rafel(B, [[2.5, 1.2], [2.9, 3], [3.4, 4.4], [4, 5.2]], 5.4); B.in([.2, 0, .6], 0, () => hoop(B, 2.8, 5.6, 1, 22, 4)); if (B.niv === 2) return;
  for (const [x, z, a, h] of [[-1.3, 5.6, .5, .55], [1.5, -5, -.7, .5]] as const) B.in([x, h, z], a, () => { for (let i = 0; i < 5; i++) B.balk([i * .48 - 1, 0, -1.9 + (i * 7 % 3) * .3], [i * .48 - 1, .25 + (i % 2) * .1, 1.7 - (i * 5 % 4) * .25], .34, 'plank', { dik2: .16 }); B.balk([-1.3, .28, -.9], [1.2, .3, -.9], .16, 'balk'); B.balk([-1.3, .36, .8], [1.2, .36, .8], .16, 'balk'); });
}, { bereik: 6 });
/** Een berg puin met balken, rond een gevallen burcht. */
M('puinhoop', B => hoop(B, 5, 4.2, 2.1, 34, 6), { bereik: 3 });
/** Zwaar beschoten muur: een hap uit de bovenkant, de weergang weg, gevallen stenen aan de voet. */
M('muurschade', B => {
  const P: [number, number][] = [[-4, 7], [-3.3, 7.05], [-2.7, 6.2], [-1.9, 5.5], [-1.1, 4.4], [-.2, 4.7], [.6, 3.9], [1.5, 5.1], [2.2, 5.6], [2.9, 6.7], [3.4, 7.1], [4, 7]]; rafel(B, B.niv === 2 ? P.filter((_, i) => i % 3 === 0 || i === P.length - 1) : P, dik(B));
  if (B.niv < 2) for (const x of [-3.7, 3.7]) B.blok(x, 7, .7, .55, 1.5, .5, steen(B), { zonder: 'o', tint: .2 }); B.in([.2, 0, 2.6], 0, () => hoop(B, 2.8, 1.9, 1.1, 14));
}, { bereik: 4 });

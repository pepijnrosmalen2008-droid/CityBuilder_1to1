import { Laag, STOF } from '../src/render/lagen';
import type { Bouwer, O, V } from './bouwer';
import { Vorm, rechthoek } from './modellen';
import { glas, omtrek, plaat, schuifraam, verf, vlak } from './stijlen';

// ═══════════════════════════════════════════════════════════════════════════════
// SIERWERK: wat een gevel een gezicht geeft
//   krullen, guirlandes, ovale vensters, muurankers, pilasters, erkers, balkons,
//   gemetselde dakgevels en de geknikte mansardekap
// ═══════════════════════════════════════════════════════════════════════════════
type Kl = keyof typeof STOF;
type Punt = [number, number];

/** Rond of ovaal vlak met een rand: een venster (oeil-de-boeuf), een rozet of de krul van een hals- of klokgevel. */
export function schijf(B: Bouwer, c: V, rx: number, ry: number, hart: 'glas' | 'steen' | Kl = 'wit', rand: 'steen' | Kl = 'wit', dik = .09) {
  if (B.niv > 1) return; B.in(c, 0, () => {
    const n = B.niv ? 7 : 14, br = Math.min(.12, rx * .3), G = glas(B, 2, 2).uv, um = (G[0][0] + G[1][0]) / 2, vm = (G[0][1] + G[2][1]) / 2, ub = (G[1][0] - G[0][0]) / 2, vb = (G[2][1] - G[0][1]) / 2, kl = (k: string): [Laag, O] => k === 'steen' ? ['blok', { tint: .1 }] : ['stof', B.kleur(k as Kl)], [Rl, R] = kl(rand), P = (i: number, s: number, z: number): V => { const a = i / n * Math.PI * 2; return [-Math.sin(a) * rx * s, Math.cos(a) * ry * s, z]; }, uv = (i: number): Punt => { const a = i / n * Math.PI * 2; return [um - Math.sin(a) * ub, vm + Math.cos(a) * vb]; }, s = 1 - br / rx;
    for (let i = 0; i < n; i++) {
      if (hart === 'glas') B.drie([0, 0, .03], P(i, s, .03), P(i + 1, s, .03), 'ramen', { uv: [[um, vm], uv(i), uv(i + 1)] }); else B.drie([0, 0, dik * .8], P(i, s, dik), P(i + 1, s, dik), ...kl(hart));
      B.vier(P(i, s, dik), P(i, 1, dik), P(i + 1, 1, dik), P(i + 1, s, dik), Rl, R); B.vier(P(i, 1, dik), P(i, 1, 0), P(i + 1, 1, 0), P(i + 1, 1, dik), Rl, { ...R, ao: .7 });
    }
  });
}
/** Guirlande van vruchten en bladeren in natuursteen, met strikken aan de uiteinden. */
export function slinger(B: Bouwer, x: number, y: number, z: number, w: number) {
  if (B.niv) return; const k = B.kleur('wit'), n = 6, P = (i: number): V => { const t = i / n * 2 - 1; return [x + t * w / 2, y - .3 * (1 - t * t), z + .06]; };
  for (let i = 0; i < n; i++) B.balk(P(i), P(i + 1), i === 2 || i === 3 ? .16 : i === 1 || i === 4 ? .13 : .09, 'stof', { ...k, kop: false }); for (const e of [1, -1]) B.blok(x + e * w / 2, y - .3, z + .05, .11, .42, .1, 'stof', { ...k, zonder: 'a' });
}
/** Smeedijzeren muuranker, vlak op de muur; z naar buiten. */
export function anker(B: Bouwer, x: number, y: number, z: number, h = .62) {
  if (B.niv) return; const zw: O = { ...B.kleur('nacht') }; vlak(B, x - .03, y, x + .03, y + h, z + .03, 'stof', zw); vlak(B, x - .13, y + h * .3, x + .13, y + h * .3 + .05, z + .031, 'stof', zw); vlak(B, x - .13, y + h * .66, x + .13, y + h * .66 + .05, z + .031, 'stof', zw);
}
/** Kolossale pilaster over meer verdiepingen, met voet en kapiteel. */
export function pilaster(B: Bouwer, x: number, y0: number, y1: number, z: number, w = .5) {
  if (B.niv > 1) return; const k: O = { tint: .1 }; if (B.niv) { vlak(B, x - w / 2, y0, x + w / 2, y1, z + .06, 'blok', k); return; }
  B.blok(x, y0, z + .06, w, y1 - y0, .12, 'blok', { ...k, zonder: 'oab' }); B.blok(x, y0, z + .09, w + .14, .3, .18, 'blok', { ...k, zonder: 'a' }); B.blok(x, y1 - .42, z + .09, w + .1, .1, .18, 'blok', { ...k, zonder: 'a' }); B.blok(x, y1 - .2, z + .11, w + .24, .2, .24, 'blok', { ...k, zonder: 'a' });
}
/** Smal balkon met een hek van siersmeedwerk, op twee consoles. */
export function balkon(B: Bouwer, x: number, y: number, z: number, b: number, diep: number, kl: Kl = 'nacht') {
  if (B.niv > 1) return; const k: O = { ...B.kleur(kl) }; B.blok(x, y - .16, z + diep / 2, b, .16, diep, 'blok', { zonder: 'a', tint: .1 });
  if (B.niv) { B.blok(x, y, z + diep - .03, b - .06, .85, .04, 'stof', { ...B.kleur('grijsDonker'), zonder: 'o' }); return; }
  for (const e of [1, -1]) { B.blok(x + e * (b / 2 - .28), y - .52, z + diep * .35, .18, .36, diep * .7, 'blok', { zonder: 'ab', tint: .1 }); B.balk([x + e * (b / 2 - .04), y + .84, z], [x + e * (b / 2 - .04), y + .84, z + diep - .04], .05, 'stof', { ...k, kop: false }); for (let i = 0; i < 2; i++) B.balk([x + e * (b / 2 - .04), y, z + diep * (.3 + i * .35)], [x + e * (b / 2 - .04), y + .84, z + diep * (.3 + i * .35)], .035, 'stof', { ...k, kop: false }); }
  const Z = z + diep - .04, n = Math.max(3, Math.round(b / .42)); for (const h of [.1, .84]) B.balk([x - b / 2 + .02, y + h, Z], [x + b / 2 - .02, y + h, Z], .05, 'stof', { ...k, kop: false }); for (let i = 0; i <= n; i++) { const u = x - b / 2 + .04 + i * (b - .08) / n; B.balk([u, y, Z], [u, y + .84, Z], i % n ? .03 : .06, 'stof', { ...k, kop: false }); }
  for (let i = 0; i < n; i++) { const u = x - b / 2 + .04 + (i + .5) * (b - .08) / n, r = (b - .08) / n * .36; for (let q = 0; q < 6; q++) { const a = q / 6 * Math.PI * 2, c = (q + 1) / 6 * Math.PI * 2; B.vier([u + Math.sin(a) * r, y + .47 + Math.cos(a) * r, Z + .02], [u + Math.sin(a) * r * .72, y + .47 + Math.cos(a) * r * .72, Z + .02], [u + Math.sin(c) * r * .72, y + .47 + Math.cos(c) * r * .72, Z + .02], [u + Math.sin(c) * r, y + .47 + Math.cos(c) * r, Z + .02], 'stof', k); } }
}
/** Houten erker op klossen: drie ramen met schuine kanten, panelen in kleur en een loden dakje. */
export function erker(B: Bouwer, x: number, y: number, z: number, b: number, h: number, diep: number, kl: Kl) {
  if (B.niv > 1) { B.blok(x, y, z + diep * .4, b * .9, h, diep * .8, 'stof', { ...B.kleur('wit'), zonder: 'a' }); return; }
  B.in([x, y, z], 0, () => {
    const s = Math.min(diep, b * .24), P: Punt[] = [[-b / 2, 0], [-b / 2 + s, diep], [b / 2 - s, diep], [b / 2, 0]], wit = B.kleur('wit'), k = verf(B, kl), pl = .72, bij = (o: number): Punt[] => [[-b / 2 - o, 0], [-b / 2 + s - o * .6, diep + o], [b / 2 - s + o * .6, diep + o], [b / 2 + o, 0]];
    for (let i = 0; i < 3; i++) {
      const [a, c] = [P[i], P[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]); B.in([a[0], 0, a[1]], Math.atan2(-(c[1] - a[1]), c[0] - a[0]), () => {
        vlak(B, 0, 0, L, h, 0, 'stof', wit); vlak(B, .1, .1, L - .1, pl - .1, .014, 'stof', k); if (i === 1) schuifraam(B, [L / 2, pl, 0], 0, L - .16, h - pl - .12, 3, { zij: true }); else vlak(B, .1, pl + .06, L - .1, h - .16, .02, 'ramen', glas(B, 2, 4)); if (!B.niv) { B.blok(L / 2, pl - .05, .04, L + .02, .1, .12, 'stof', { ...wit, zonder: 'a' }); if (i !== 1) vlak(B, .1, pl + (h - pl) * .46, L - .1, pl + (h - pl) * .46 + .05, .03, 'stof', wit); }
      });
    }
    const ring = (Q: Punt[], y0: number, y1: number, W: Punt[], laag: Laag, o: O) => { for (let i = 0; i < 3; i++) B.vier([Q[i][0], y0, Q[i][1]], [Q[i + 1][0], y0, Q[i + 1][1]], [W[i + 1][0], y1, W[i + 1][1]], [W[i][0], y1, W[i][1]], laag, o); }, deksel = (Q: Punt[], yy: number, op: boolean, o: O) => { const q = Q.map(([u, v]): V => [u, yy, v]); if (op) B.vier(q[0], q[1], q[2], q[3], 'stof', o); else B.vier(q[3], q[2], q[1], q[0], 'stof', o); };
    const R = bij(.12); ring(R, h, h + .16, R, 'stof', wit); deksel(R, h, false, wit); const top: Punt[] = [[-b * .32, .02], [-b * .24, .1], [b * .24, .1], [b * .32, .02]]; ring(R, h + .16, h + .62, top, 'lei', { tint: 1 }); deksel(top, h + .62, true, B.kleur('leisteen'));
    const voet: Punt[] = [[-b * .3, 0], [-b * .22, .06], [b * .22, .06], [b * .3, 0]]; ring(voet, -.42, 0, P, 'stof', wit); if (!B.niv) for (const e of [1, -1]) B.blok(e * b * .26, -.62, diep * .28, .16, .62, diep * .56, 'stof', { ...k, zonder: 'ab' });
  });
}
/** Gemetselde gevel die boven de kroonlijst uitsteekt, met raam, krullen en een eigen dakje. */
export function dakgevel(B: Bouwer, x: number, y: number, z: number, w: number, h: number, top: number, v: Vorm, laag: Laag, tint: number, diep: number, dak: Laag, st: number) {
  B.in([x, y, z], 0, () => {
    if (B.niv > 1) { B.blok(0, 0, -diep / 2, w, h, diep, laag, { zonder: 'oab', tint }); B.zadel(w, diep, h, top, 'z', dak, laag, { over: .1, kopover: 0, zak: 0, c: [0, -diep / 2], gevelO: { tint } }); vlak(B, -.45, h * .15, .45, h * .9, .03, 'ramen', glas(B)); return; }
    B.blok(0, 0, -diep / 2, w, h, diep, laag, { zonder: 'oab', tint }); B.zadel(w, diep, h, top * .86, 'z', dak, laag, { over: .12, kopover: -.14, zak: 0, c: [0, -diep / 2], kaal: true }); plaat(B, omtrek(v, w / 2, top, 1), h, 0, .28, laag, tint, v === 'fronton' ? 'wit' : 'blok', v === 'trap');
    schuifraam(B, [0, h * .1, 0], 0, Math.min(1.05, w * .42), h * .8, st); if (v === 'fronton') schijf(B, [0, h + top * .44, .04], top * .24, top * .24, 'glas'); else { if (top > 1.2) schijf(B, [0, h + top * .42, 0], .3, .38, 'glas'); krullen(B, v, w / 2, h, top, 0); }
  });
}
/** Krullen aan de voet en de schouders van een hals- of klokgevel, met een schelp in de top. */
export function krullen(B: Bouwer, v: Vorm, hb: number, y: number, h: number, z: number) {
  if (B.niv || (v !== 'hals' && v !== 'klok')) return; const wn = Math.max(.72, hb * .4), yy = y + .22 + h * .74, r = Math.min(.24, hb * .1);
  const krul = (x: number, u: number, q: number, e: number) => { schijf(B, [x, u, z + .02], q, q, 'steen', 'steen', .08); schijf(B, [x - e * q * .1, u - q * .06, z + .05], q * .5, q * .5, 'steen', 'steen', .09); }; for (const e of [1, -1]) { krul(e * (hb - r * .55), y + .24 + r * .5, r, e); krul(e * (wn + r * .3), yy - r * .3, r * .85, e); }
  if (v === 'klok') schijf(B, [0, yy + .5, z + .02], .17, .21, 'steen', 'steen'); else schijf(B, [0, yy + h * .3 + .34, z + .05], .15, .15, 'steen', 'steen');
}
/** Mansardekap: een steile geknikte onderkant waar een hele verdieping achter past, met een flauw dak erop. */
export function mansarde(B: Bouwer, b: number, d: number, y: number, h: number, dak: Laag) {
  const h1 = h * .7, in1 = Math.min(h1 * .34, d * .14), R = rechthoek(b + .24, d + .24, y), T = rechthoek(b - in1 * 2, d - in1 * 2, y + h1); for (let i = 0; i < 4; i++) B.vier(R[i][0], R[i][1], T[i][1], T[i][0], dak, { tint: 1 }); const bb = b - in1 * 2, dd = d - in1 * 2, dw = dd > bb;
  if (B.niv < 2) B.blok(0, y + h1 - .05, 0, bb + .24, .14, dd + .24, 'stof', { ...B.kleur('wit'), zonder: '' }); B.in([0, 0, 0], dw ? Math.PI / 2 : 0, () => B.schild(dw ? dd : bb, dw ? bb : dd, y + h1 + (B.niv < 2 ? .2 : .1), h - h1, Math.max(.4, Math.abs(dd - bb) + .3), dak, { over: B.niv < 2 ? .06 : 0 })); return in1 / h1;
}

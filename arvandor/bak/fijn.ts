import { Bouwer, V, inp, kruis, maal, min, nrm, plus } from './bouwer';
import { Laag, MAAT, laagNr } from '../src/render/lagen';

// ─── Het fijnste detailniveau (alleen stand Ultra, van dichtbij) ─────────────────────────────
// Alles hier komt bovenop niveau 0 en trekt uit een eigen toevalsrij, zodat de vorm eronder gelijk blijft.
// Balken van vakwerk volgen precies de tekening in de textuur (zie `vakwerk` in texturen.py) en lenen daar ook
// hun kleur: het patroon van veraf en het model van dichtbij vallen dus samen.

/** Uitsparing in een wand (raam, deur): x langs de wand, y vanaf de vloer. */
export type Gat = [number, number, number, number];
/** Assenstelsel op een wand: x van a naar b, z naar buiten. */
export const opWand = (B: Bouwer, a: V, b: V, f: () => void) => B.in(a, Math.atan2(-(b[2] - a[2]), b[0] - a[0]), f);

/** Stukken van het lijnstuk p→q (halve breedte w) die in het gebied en buiten de gaten vallen. */
function snij(p: [number, number], q: [number, number], w: number, binnen: [number, number, number][], gaten: Gat[]): [number, number][] {
  let t0 = 0, t1 = 1; const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
  for (const [a, b, c] of binnen) { const f0 = a * p[0] + b * p[1] - c, f1 = a * q[0] + b * q[1] - c; if (f0 > 0 && f1 > 0) return []; if (f0 > 0) t0 = Math.max(t0, f0 / (f0 - f1)); else if (f1 > 0) t1 = Math.min(t1, f0 / (f0 - f1)); }
  let uit: [number, number][] = t1 > t0 ? [[t0, t1]] : [];
  for (const [x0, x1, y0, y1] of gaten) {
    let a = 0, b = 1; const vak = (o: number, d: number, lo: number, hi: number) => { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) a = 2; return; } const s = (lo - o) / d, e = (hi - o) / d; a = Math.max(a, Math.min(s, e)); b = Math.min(b, Math.max(s, e)); };
    vak(p[0], dx, x0 - w, x1 + w); vak(p[1], dy, y0 - w, y1 + w); if (a >= b) continue; uit = uit.flatMap(([s, e]) => ([[s, Math.min(e, a)], [Math.max(s, b), e]] as [number, number][]).filter(([s2, e2]) => e2 - s2 > 1e-6));
  }
  return uit.filter(([s, e]) => (e - s) * L > .1);
}
/** Een lat of balk die plat op de wand ligt. */
function lat(B: Bouwer, p: [number, number], q: [number, number], w: number, d: number, laag: Laag, uv: ((x: number, y: number) => [number, number]) | null, koppen = true) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / L * w, ny = (q[0] - p[0]) / L * w, c: [number, number][] = [[p[0] - nx, p[1] - ny], [q[0] - nx, q[1] - ny], [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]], z = (i: number, h: number): V => [c[i][0], c[i][1], h], m = MAAT.balk, r = B.rnd();
  B.vier(z(0, d), z(1, d), z(2, d), z(3, d), uv ? 'vakwerk' : laag, uv ? { tint: 1, uv: c.map(e => uv(...e)) as [number, number][] } : { tint: .35, uv: [[r, 0], [r, L / m], [r + 2 * w / m, L / m], [r + 2 * w / m, 0]] });
  for (const [i, j] of [[0, 1], [2, 3], ...(koppen ? [[1, 2], [3, 0]] : [])]) B.vier(z(i, 0), z(j, 0), z(j, d), z(i, d), uv ? 'balk' : laag, { uv: [[r, 0], [r, L / m], [r + d / m, L / m], [r + d / m, 0]] });
}
/** Vakwerk in reliëf. tx/ty = plek in de textuur (m) van de oorsprong, sx/sy = rek van textuur naar wand. */
export function vakbalken(B: Bouwer, x0: number, x1: number, h: number, tx: number, ty: number, sx: number, sy: number, gaten: Gat[], schuin: [number, number, number][] = []) {
  const binnen: [number, number, number][] = [[-1, 0, -x0], [1, 0, x1], [0, -1, 0], [0, 1, h], ...schuin], uv = (x: number, y: number): [number, number] => [(x / sx + tx) / 6, (y / sy + ty) / 5.6];
  const balk = (a: number, b: number, c: number, d: number, br: number, dik: number) => { const p: [number, number] = [(a - tx) * sx, (b - ty) * sy], q: [number, number] = [(c - tx) * sx, (d - ty) * sy]; for (const [s, e] of snij(p, q, br / 2, binnen, gaten)) lat(B, [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s], [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e], br / 2, dik, 'balk', uv, s > 0 || e < 1); };
  for (let j = Math.floor(ty / 2.8 + .01); j * 2.8 < ty + h / sy - .05; j++) {
    const y = j * 2.8, S = ((j % 2) + 2) % 2 ? ['leeg', 'V', 'leeg', 'schuin'] : ['kruis', 'leeg', 'K', 'leeg'];
    for (let i = Math.floor((x0 / sx + tx) / 1.5 + .01); i * 1.5 < x1 / sx + tx - .05; i++) {
      const x = i * 1.5, so = S[((i % 4) + 4) % 4];
      if (so === 'kruis') { balk(x, y + .1, x + 1.5, y + 2.7, .15, .035); balk(x + 1.5, y + .1, x, y + 2.7, .15, .03); }
      if (so === 'K') { balk(x + .05, y + 1.35, x + 1.45, y + 2.65, .15, .035); balk(x + .05, y + 1.35, x + 1.45, y + .15, .15, .035); }
      if (so === 'V') { balk(x, y + .1, x + .75, y + 1.3, .14, .035); balk(x + 1.5, y + .1, x + .75, y + 1.3, .14, .035); }
      if (so === 'schuin') balk(x, y + .1, x + 1.5, y + 2.65, .16, .035);
      balk(x, y + 1.35, x + 1.5, y + 1.35, .13, .045); if (x > x0 / sx + tx + .12) balk(x, y, x, y + 2.8, .19, .06);
    }
    balk(x0 / sx + tx, y + .1, x1 / sx + tx, y + .1, .22, .07); balk(x0 / sx + tx, y + 2.68, x1 / sx + tx, y + 2.68, .2, .07);
  }
}
/** Deklatten over de naden van een planken wand. */
export function deklatten(B: Bouwer, L: number, h: number, laag: Laag, gaten: Gat[]) {
  const n = Math.max(3, Math.round(L / .44)), z: V = [0, 0, 1]; void z; for (let i = 1; i < n; i++) { const x = i * L / n + B.tussen(-.04, .04), w = B.tussen(.025, .04), p: [number, number] = [x, 0], q: [number, number] = [x, h]; for (const [s, e] of snij(p, q, w, [], gaten)) lat(B, [x, h * s], [x + B.tussen(-.01, .01), h * e], w, B.tussen(.02, .035), laag, null, false); }
}

// ─── Groen op en aan de gevel ────────────────────────────────────────────────────────────────
type Kl = Parameters<Bouwer['kleur']>[0];
/** Eén blad of bloem: een ruitje dat ongeveer naar `n` kijkt. */
function blad(B: Bouwer, p: V, n: V, m: number, kl: Kl, lang = 1.35) {
  const N = nrm([n[0] + B.tussen(-.55, .55), n[1] + B.tussen(-.35, .55), n[2] + B.tussen(-.35, .35)]), a = B.rnd() * 6.28; let u = nrm(kruis(Math.abs(N[1]) > .9 ? [1, 0, 0] : [0, 1, 0], N)); const v = kruis(N, u), U = plus(maal(u, Math.cos(a) * m), maal(v, Math.sin(a) * m)), W = maal(kruis(N, U), lang); u = U;
  B.vier(plus(p, maal(W, -.5)), plus(p, maal(u, .5)), plus(p, maal(W, .5)), plus(p, maal(u, -.5)), 'stof', { ...B.kleur(kl), ao: B.tussen(.5, 1), n: [0, 1, 2, 3].map(() => nrm(plus(N, [B.tussen(-.3, .3), B.tussen(-.1, .4), 0]))) as V[] });
}
/** Klimop vanaf de grond: ranken die omhoog dwalen, om ramen heen. x van→tot langs de wand. */
export function klimop(B: Bouwer, x0: number, x1: number, h: number, gaten: Gat[], n = 230) {
  const vrij = (x: number, y: number) => gaten.every(g => x < g[0] - .04 || x > g[1] + .04 || y < g[2] - .04 || y > g[3] + .04), r = 6; for (let i = 0; i < r; i++) {
    let x = x0 + (x1 - x0) * (i + B.tussen(.2, .8)) / r, y = -.1, hoek = B.tussen(-.2, .2); const top = h * B.tussen(.45, 1), st = top / (n / r); for (let k = 0; k < n / r; k++) { y += st * B.tussen(.7, 1.3); if (y > h) break; hoek = hoek * .9 + B.tussen(-.22, .22); x = Math.min(x1 + .3, Math.max(x0, x + hoek * st * 1.6)); const v = 1 - y / top * .45, bx = x + B.tussen(-.3, .3) * v, by = y + B.tussen(-.12, .12); if (vrij(bx, by)) blad(B, [bx, by, B.tussen(.03, .13)], [0, .35, 1], B.tussen(.13, .21), (['bladDonker', 'groen', 'bladDonker', 'blad'] as const)[Math.floor(B.rnd() * 4)]); }
  }
}
/** Bloembak onder een raam; oorsprong op de onderdorpel, z = naar buiten. */
export function bloembak(B: Bouwer, b: number) {
  B.blok(0, -.34, .17, b, .2, .2, 'plank', { zonder: 'a', tint: .4 }); const kl = (['rood', 'goud', 'wit', 'paars', 'oranje'] as const)[Math.floor(B.rnd() * 5)]; for (let i = 0; i < 26; i++) { const x = B.tussen(-.48, .48) * b, y = -.15 + B.rnd() * .2, z = .17 + B.tussen(-.09, .13); blad(B, [x, y - (z > .26 ? .1 : 0), z], [0, .8, .7], B.tussen(.09, .14), i % 3 ? 'blad' : 'groen'); } for (let i = 0; i < 13; i++) blad(B, [B.tussen(-.47, .47) * b, -.04 + B.rnd() * .14, .19 + B.tussen(-.08, .12)], [0, .6, .8], .075, i % 5 ? kl : 'wit', 1);
}

// ─── Ramen en deuren ─────────────────────────────────────────────────────────────────────────
/** Roeden, openstaande luiken en een bloembak; oorsprong op de onderdorpel. */
export function raamfijn(B: Bouwer, b: number, h: number, soort: string, steen: boolean, luik: number, bak: boolean, boog: boolean) {
  const st = B.kleur('staalDonker');
  if (soort === 'kruis' || steen) { B.blok(0, 0, .05, .085, h, .06, 'blok', { zonder: 'oab', tint: .2 }); B.blok(0, h * .52, .05, b, .085, .058, 'blok', { zonder: 'alr', tint: .2 }); }
  else if (soort === 'ruitjes') { B.blok(0, 0, .05, .06, h, .05, 'balk', { zonder: 'oab' }); for (const y of [.02, h - .06]) B.blok(0, y, .045, b, .05, .04, 'balk', { zonder: 'alr' }); }
  else for (const y of [.18, .72]) for (const e of [1, -1]) B.blok(e * b * .27, h * y, .045, b * .4, .045, .03, 'stof', { ...st, zonder: 'a' });
  if (boog) for (let i = -2; i <= 2; i++) B.blok(i * (b + .24) / 5, h + .1, .05, (b + .24) / 5 - .025, i ? .25 : .33, .11 + (i ? 0 : .04), 'blok', { zonder: 'a', tint: .3 });
  if (luik >= 0 && soort === 'ruitjes' && !steen) { const w = b / 2, k = 2 + luik, u0 = (k + .02) / 4, u1 = (k + (luik ? .5 : .24)) / 4, uv: [number, number][] = [[u0, .752], [u1, .752], [u1, .998], [u0, .998]]; for (const e of [1, -1]) B.in([e * (b / 2 + .1), 0, .1], -e * B.tussen(.1, .5), () => { B.blok(e * w / 2, 0, 0, w, h, .035, 'plank', { zonder: 'va', tint: .3 }); const x0 = e > 0 ? 0 : -w, x1 = x0 + w; B.vier([x0, 0, .018], [x1, 0, .018], [x1, h, .018], [x0, h, .018], 'ramen', { uv, tint: 1 }); B.vier([x1, 0, -.018], [x0, 0, -.018], [x0, h, -.018], [x1, h, -.018], 'ramen', { uv, tint: 1 }); for (const y of [.2, .76]) B.blok(e * w * .4, h * y, .025, w * .75, .04, .02, 'stof', { ...st, zonder: 'a' }); }); }
  if (bak) bloembak(B, b * .98);
}
/** Beslag, ring en een lantaarn naast de deur; oorsprong onder het midden van de deur. */
export function deurfijn(B: Bouwer, b: number, h: number, lamp: number) {
  const st = B.kleur('staalDonker'); for (const y of [.22, .8]) B.blok(-b * .08, h * y, .07, b * .72, .055, .03, 'stof', { ...st, zonder: 'a' }); B.blok(b * .33, h * .47, .08, .05, .13, .05, 'stof', { ...st, zonder: 'a' });
  if (lamp) B.in([lamp * (b / 2 + .42), h * .86, .02], 0, () => { B.balk([0, .3, 0], [0, .34, .34], .035, 'stof', { ...st }); B.blok(0, 0, .32, .13, .19, .13, 'stof', { ...B.kleur('vlam'), gloed: .55, zonder: 'ob' }); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) B.blok(x * .07, -.02, .32 + z * .07, .02, .23, .02, 'stof', { ...st, zonder: 'ob' }); B.blok(0, -.04, .32, .18, .03, .18, 'stof', { ...st, zonder: '' }); B.draaibank(0, .32, [[.13, .2], [.02, .3]], 4, 'stof', { ...st, van: Math.PI / 4, tot: Math.PI * 2.25 }); });
}
/** Bank tegen de gevel. */
export function bank(B: Bouwer, b: number) { B.blok(0, .4, .3, b, .06, .32, 'plank', { zonder: '', tint: .2 }); for (const e of [1, -1]) B.blok(e * b * .38, 0, .3, .08, .4, .26, 'balk', { zonder: 'ob' }); }
/** Kraagsteentjes met een lijst erboven, onder het dak van stenen huizen. */
export function kroonlijst(B: Bouwer, L: number, h: number) { const n = Math.round(L / .8); for (let i = 0; i < n; i++) B.blok((i + .5) * L / n, h - .42, .09, .2, .24, .2, 'blok', { zonder: 'ab', tint: .3 }); B.blok(L / 2, h - .18, .13, L + .28, .16, .28, 'blok', { zonder: 'a', tint: .2 }); }

/** Weergang: kraagstenen onder de borstwering en een afdeksteen op elke kanteel. Oorsprong op de hartlijn, y = 0 op maaiveld. */
export function weergang(B: Bouwer, L: number, h: number, z: number, stap = 1.7) {
  const n = Math.round(L / .8); for (let i = 0; i < n; i++) { const x = (i + .5) * L / n, b = B.tussen(.24, .3); B.blok(x, h - .78, z + .13, b, .3, .28, 'blok', { zonder: 'a', tint: .3 }); B.blok(x, h - .98, z + .07, b * .9, .22, .16, 'blok', { zonder: 'ab', tint: .3 }); }
  const k = Math.max(1, Math.round(L / stap)); for (let i = 0; i < k; i++) { const x = (i + .5) * L / k; B.blok(x, h + 1.8, z - .25, L / k * .58 + .14, .11, .66, 'blok', { zonder: '', tint: .3 }); if (i % 2) B.blok(x, h + .95, z + .012, .09, .6, .02, 'stof', { ...B.kleur('nacht'), zonder: 'a' }); B.blok((i + 1) * L / k, h + .81, z - .25, L / k * .42 - .12, .07, .6, 'blok', { zonder: 'o', tint: .3 }); }
  for (let i = 0; i < L * 1.6; i++) B.blok(B.tussen(.3, L - .3), B.tussen(2.4, h - 1.2), z, B.tussen(.25, .6), B.tussen(.14, .3), B.tussen(.05, .12), 'breuk', { zonder: 'a', tint: .4, uo: B.rnd() }); // stenen die wat uitsteken
  for (let i = 0; i < 3; i++) B.blok(B.tussen(.6, L - .6), B.tussen(3, h - 1.5), z + .011, .16, .18, .02, 'stof', { ...B.kleur('nacht'), zonder: 'a' }); // steigergaten
}
/** Een berg hooi met een rommelig silhouet. */
export function hooi(B: Bouwer, x: number, z: number, r: number, h: number) {
  const n = 22, m = 9, o0 = B.p.length / 3, l = laagNr('riet'), P = (i: number, j: number): V => { const a = i / n * Math.PI * 2, t = j / m, b = r * (.93 + .1 * Math.sin(t * 3)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.1))) * (1 + .07 * Math.sin(a * 3 + t * 5) + .04 * Math.sin(a * 7 - t * 9)); return [x + Math.sin(a) * b, h * t * (1 - .05 * Math.sin(a * 2)), z + Math.cos(a) * b]; };
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const p = P(i, j), c = nrm(kruis(min(P(i + .5, j), P(i - .5, j)), min(P(i, Math.min(m, j + .5)), P(i, Math.max(0, j - .5))))); B.punt(p, j === m ? [0, 1, 0] : c, i / n * 3, j / m * 1.1, l, { tint: 1 }); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = o0 + j * (n + 1) + i; B.idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
  for (let i = 0; i < 150; i++) { const a = B.rnd() * 6.283, t = Math.pow(B.rnd(), 1.3) * .95, p = P(a / 6.283 * n, t * m), u: V = nrm([Math.sin(a) + B.tussen(-.5, .5), B.tussen(-.9, .3), Math.cos(a) + B.tussen(-.5, .5)]), L = B.tussen(.18, .42), s = nrm(kruis(u, [0, 1, 0])), e = plus(p, maal(u, L)), kl = B.kleur(i % 3 ? 'stro' : 'hooi'), w = B.tussen(.008, .018); B.vier(plus(p, maal(s, -w)), plus(p, maal(s, w)), plus(e, maal(s, w)), plus(e, maal(s, -w)), 'stof', { ...kl, ao: B.tussen(.7, 1), n: [0, 1, 2, 3].map(() => nrm([Math.sin(a), .6, Math.cos(a)])) as V[] }); }
  for (let i = 0; i < 40; i++) { const a = B.rnd() * 6.283, d = r * B.tussen(.9, 1.35), p: V = [x + Math.sin(a) * d, .03, z + Math.cos(a) * d], b = B.rnd() * 3, c = Math.cos(b) * .16, s = Math.sin(b) * .16; B.vier([p[0] - c - s * .08, .03, p[2] - s + c * .08], [p[0] + c - s * .08, .035, p[2] + s + c * .08], [p[0] + c + s * .08, .035, p[2] + s - c * .08], [p[0] - c + s * .08, .03, p[2] - s - c * .08], 'stof', { ...B.kleur('stro'), ao: .9 }); }
}

// ─── Daken ───────────────────────────────────────────────────────────────────────────────────
export interface Dak { hb: number; hd: number; X: number; Z: number; yo: number; y: number; /** Bovenkant van de muur. */ ym: number; h: number; s: number; dak: Laag; zak: number; e: number; dk: number; gevel: Laag; g?: (x: number, y: number) => [number, number]; gaten?: Gat[]; open?: boolean; tint: number }
const wals = (z: number, u: number, k: number) => .55 * Math.sin(z * 1.35 + k * 2 + u * 1.7) + .45 * Math.sin(z * .6 - k + u * 4.4);
/** Plek op het dakvlak: w meter langs de goot (naar rechts gezien van buiten), u 0-1 naar de nok, o meter erboven. */
function opDak(D: Dak, k: number) {
  const H = D.y + D.h - D.yo, L = Math.hypot(D.X, H), N: V = [k * H / L, D.X / L, 0], a = D.dak === 'riet' ? .075 : .042, zk = (z: number) => { const t = (D.Z - z) / (2 * D.Z) * 4, i = Math.min(3, Math.max(0, Math.floor(t))), f = t - i, q = (j: number) => D.zak * Math.sin(j / 4 * Math.PI); return q(i) * (1 - f) + q(i + 1) * f; };
  const golf = (z: number, u: number) => a * wals(z, u, k) * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, u))))) * Math.min(1, Math.max(0, (D.Z - D.e * u - Math.abs(z)) / .7));
  return { L, N, zk, golf, P: (w: number, u: number, o = 0): V => { const z = -k * w, q = zk(z), g = golf(z, u) + o; return [k * D.X * (1 - u) + N[0] * g, D.yo - q * .3 + (H - q * .7) * u + N[1] * g, z]; } };
}
/** Dakvlak met de deining van een oud dak in plaats van vier rechte platen. */
export function dakvlak(B: Bouwer, D: Dak, k: number) {
  const F = opDak(D, k), m = MAAT[D.dak], nw = Math.max(8, Math.round(D.Z * 2 / .8)), nu = 7, o0 = B.p.length / 3, l = laagNr(D.dak), E = .05;
  for (let j = 0; j <= nu; j++) for (let i = 0; i <= nw; i++) { const u = j / nu, r = D.Z - D.e * u, w = -r + 2 * r * i / nw, p = F.P(w, u), a = min(F.P(w + E, u), F.P(w - E, u)), b = min(F.P(w, Math.min(1, u + .02)), F.P(w, Math.max(0, u - .02))); let n = nrm(kruis(a, b)); if (inp(n, F.N) < .2) n = F.N; B.punt(p, n, w / m, u * F.L / m, l, { tint: D.tint }); }
  for (let j = 0; j < nu; j++) for (let i = 0; i < nw; i++) { const q = o0 + j * (nw + 1) + i; B.idx.push(q, q + 1, q + nw + 2, q, q + nw + 2, q + nw + 1); }
}
/** Losse pannen, goot, spanten, nok en topgevel. */
export function dakdetail(B: Bouwer, D: Dak) {
  const groot = D.hb > 1.4, riet = D.dak === 'riet', m = MAAT[D.dak], Zn = D.Z - D.e; if (D.open) return;
  for (const k of [1, -1]) {
    const F = opDak(D, k), pan = (w: number, um: number, b: number, l: number, til: number, uit = 0) => { const s = B.tussen(-.018, .018), u0 = (um - uit) / F.L, u1 = (um + l) / F.L, a = F.P(w - b / 2 + s, u0, til + .03), c = F.P(w + b / 2 + s, u0, til + .03 + B.tussen(-.008, .008)), d = F.P(w + b / 2, u1, .004), e = F.P(w - b / 2, u1, .004), a0 = F.P(w - b / 2 + s, u0, -.012), c0 = F.P(w + b / 2 + s, u0, -.012), du = Math.floor(B.rnd() * 7) * .31, dv = Math.floor(B.rnd() * 5) * .2, uv = (x: number, y: number): [number, number] => [(w + x) / m + du, (um + y) / m + dv];
      B.vier(a, c, d, e, D.dak, { tint: D.tint, ao: .95, uv: [uv(-b / 2, 0), uv(b / 2, 0), uv(b / 2, l), uv(-b / 2, l)] }); B.vier(a0, c0, c, a, D.dak, { tint: D.tint, ao: .6, uv: [uv(-b / 2, 0), uv(b / 2, 0), uv(b / 2, .04), uv(-b / 2, .04)] }); B.drie(a0, a, e, D.dak, { tint: D.tint, ao: .7 }); B.drie(c0, d, c, D.dak, { tint: D.tint, ao: .7 }); };
    if (!riet) { // De onderste rij steekt over de goot, en hier en daar ligt een pan los.
      const bt = D.dak === 'leien' ? .3 : D.dak === 'lei' ? .34 : .24, n = Math.round(2 * D.Z / bt); for (let i = 0; i < n; i++) pan(-D.Z + (i + .5) * 2 * D.Z / n, 0, 2 * D.Z / n * .95, .34, B.tussen(0, .018), B.tussen(.03, .07));
      const op = F.L * 2 * D.Z, z = Math.min(70, op * .5); for (let i = 0; i < z; i++) { const u = B.tussen(.07, .9), r = D.Z - D.e * u - .3; pan(B.tussen(-r, r), u * F.L, bt * B.tussen(.8, 1.05), B.tussen(.26, .36), B.tussen(.002, .022)); }
    } else { // Riet heeft een dikke, ronde rand.
      const pr: [number, number][] = [[-.02, .012], [.075, -.1], [.05, -.24], [-.1, -D.dk - .01]], n = 6; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const w0 = -D.Z + 2 * D.Z * i / n, w1 = w0 + 2 * D.Z / n, P = (w: number, q: [number, number]): V => { const p = F.P(w, 0); return [p[0] + k * q[0], p[1] + q[1], p[2]]; }, nn = (q: number): V => ([[k * .5, .85, 0], [k * .95, .2, 0], [k * .85, -.5, 0], [k * .2, -1, 0]] as V[])[q]; B.vier(P(w0, pr[j + 1]), P(w1, pr[j + 1]), P(w1, pr[j]), P(w0, pr[j]), 'riet', { tint: .5, n: [nn(j + 1), nn(j + 1), nn(j), nn(j)], uv: [[w0 / m, j * .05], [w1 / m, j * .05], [w1 / m, j * .05 + .05], [w0 / m, j * .05 + .05]] }); }
    }
    if (groot) { const n = Math.max(3, Math.round(2 * D.hd / .8)); for (let i = 0; i < n; i++) { const z = -D.hd + (i + .5) * 2 * D.hd / n, q = F.zk(z) * .3; B.balk([k * (D.X - .05), D.yo - D.dk - .055 + .05 * D.s - q, z], [k * D.hb, D.y - D.dk - .055, z], .1, 'balk', { dik2: .13 }); } }
    if (riet && groot) { // Nokband met een geschulpte rand, vastgezet met gebogen roeden.
      const n = Math.round(2 * Zn / .34), W = (i: number) => -Zn + 2 * Zn * i / n, diep = (i: number) => (i % 2 ? .66 : .5) / F.L, l = B.kleur('lichthout'); for (let i = 0; i < n; i++) { const w0 = W(i), w1 = W(i + 1), a = F.P(w0, 1 - diep(i), .09), b = F.P(w1, 1 - diep(i + 1), .09), c = F.P(w1, 1, .12), d = F.P(w0, 1, .12); B.vier(a, b, c, d, 'riet', { tint: .7, uv: [[.13, w0 / m], [.13, w1 / m], [.33, w1 / m], [.33, w0 / m]] }); B.vier(F.P(w0, 1 - diep(i), -.02), F.P(w1, 1 - diep(i + 1), -.02), b, a, 'riet', { tint: .4 }); }
      for (const u of [.16, .44]) for (let i = 0; i < 4; i++) B.balk(F.P(-Zn + Zn * i / 2, 1 - u / F.L, .105), F.P(-Zn + Zn * (i + 1) / 2, 1 - u / F.L, .105), .03, 'stof', { ...l, ao: .9, kop: false }); const q = Math.round(2 * Zn / .55); for (let i = 0; i < q; i++) { const a = -Zn + 2 * Zn * i / q, b = a + 2 * Zn / q; B.balk(F.P(a, 1 - .16 / F.L, .105), F.P(b, 1 - .44 / F.L, .105), .022, 'stof', { ...l, ao: .9, kop: false }); B.balk(F.P(b, 1 - .16 / F.L, .105), F.P(a, 1 - .44 / F.L, .105), .022, 'stof', { ...l, ao: .9, kop: false }); }
    } else if (D.dak === 'leien') { const n = Math.max(2, Math.round(2 * Zn / 1.5)); for (let i = 0; i < n; i++) { const w0 = -Zn + 2 * Zn * i / n - .03, w1 = w0 + 2 * Zn / n + .06, o = .035 + (i % 2) * .025, a = F.P(w0, 1 - .24 / F.L, o), b = F.P(w1, 1 - .24 / F.L, o), c = F.P(w1, 1, o + .02), d = F.P(w0, 1, o + .02), r = B.rnd(); B.vier(a, b, c, d, 'plankgrijs', { tint: .4, uv: [[r, 0], [r, 1], [r + .15, 1], [r + .15, 0]] }); B.vier(F.P(w0, 1 - .24 / F.L, -.01), F.P(w1, 1 - .24 / F.L, -.01), b, a, 'plankgrijs', { uv: [[r, 0], [r, 1], [r + .03, 1], [r + .03, 0]] }); } }
  }
  if (!riet && D.dak !== 'leien') { const F = opDak(D, 1), n = Math.round(2 * Zn / .36), r = .15, pr: [number, number][] = [[r, -r * .95], [r * .55, .03], [-r * .55, .03], [-r, -r * .95]]; for (let i = 0; i < n; i++) { const z0 = Zn - 2 * Zn * i / n + .03, z1 = z0 - 2 * Zn / n - .05, top = (z: number) => F.P(-z, 1)[1], y0 = top(z0) + .062 + B.tussen(-.008, .012), y1 = top(z1) + .035, u = B.rnd(), nn: V[] = [[.9, .4, 0], [.45, .9, 0], [-.45, .9, 0], [-.9, .4, 0]]; for (let j = 0; j < 3; j++) B.vier([pr[j][0], y0 + pr[j][1], z0], [pr[j][0] * .93, y1 + pr[j][1], z1], [pr[j + 1][0] * .93, y1 + pr[j + 1][1], z1], [pr[j + 1][0], y0 + pr[j + 1][1], z0], D.dak, { tint: D.tint, ao: 1, n: [nn[j], nn[j], nn[j + 1], nn[j + 1]], uv: [[u, u * .7], [u + .1, u * .7], [u + .1, u * .7 + .04], [u, u * .7 + .04]] }); B.vier([pr[3][0], y0 + pr[3][1], z0], [pr[0][0], y0 + pr[0][1], z0], [pr[1][0], y0 + pr[1][1], z0], [pr[2][0], y0 + pr[2][1], z0], D.dak, { tint: D.tint }); } }
  if (D.gevel === 'vakwerk' && D.g && groot) for (const e of [1, -1]) B.in([0, D.ym, e * D.hd], e > 0 ? 0 : Math.PI, () => { const [u, v] = D.g!(0, D.ym), n = Math.hypot(D.h, D.hb); vakbalken(B, -D.hb, D.hb, D.h - (D.e ? D.e * D.s * .9 : 0), u * 6, v * 5.6, 1, 1, e > 0 ? D.gaten ?? [] : (D.gaten ?? []).filter(q => q[2] < -1), [[D.h / n, D.hb / n, D.h * D.hb / n - .16], [-D.h / n, D.hb / n, D.h * D.hb / n - .16]]); });
}

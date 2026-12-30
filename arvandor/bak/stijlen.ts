import { Laag, MAAT, STOF } from '../src/render/lagen';
import type { Bouwer, O, V } from './bouwer';
import { bloembak, deurfijn, klimop, opWand } from './fijn';
import { Huis, LATER, M, MODELLEN, Vorm, luifel, rechthoek, uithangbord } from './modellen';
import { anker, balkon, dakgevel, erker, krullen, mansarde, pilaster, schijf, slinger } from './sier';

// ═══════════════════════════════════════════════════════════════════════════════
// BOUWSTIJLEN: dezelfde stad, een paar eeuwen later
//   1 renaissance      baksteen met banden van zandsteen, trapgevels, kruisramen
//   2 classicisme      klok- en halsgevels met krullen en guirlandes, schuiframen, pilasters
//   3 vroege industrie mansardekappen, erkers, balkons van siersmeedwerk, geschilderde winkelpuien
// Elk pand krijgt uit zijn zaad een eigen steensoort: van oranje en dieprood tot zalm, bruin en zwart geteerd.
// `huis` uit modellen.ts verwijst hierheen zodra de bouwer een stijl heeft. Elk gebouw dat van `huis`
// gebruikmaakt (smederij, school, herberg) krijgt zo vanzelf zijn latere gedaante.
// ═══════════════════════════════════════════════════════════════════════════════
type Kl = keyof typeof STOF;
type Punt = [number, number];
/** Rechthoek op een wand: van (x0, y0) tot (x1, y1), z naar buiten. */
export const vlak = (B: Bouwer, x0: number, y0: number, x1: number, y1: number, z: number, laag: Laag, o: O = {}) => B.vier([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], laag, o);
/** Lijnolieverf voor deuren, luiken en puien: diep van kleur, zoals grachtengroen. */
export const verf = (B: Bouwer, k: Kl): O => ({ ...B.kleur(k), gloed: .1 });
/** Ruitjes uit het kruisraam van de atlas: k kolommen en r rijen, precies op de roeden. */
export const glas = (B: Bouwer, k = 4, r = 4): { uv: Punt[] } => { const u0 = .25 + (B.rnd() < .5 ? .12 : .54) / 4, u1 = u0 + .085 * k / 4, v1 = .88, v0 = .88 - .105 * r / 4; return { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] }; };

/** Schuifraam met witte kozijnen en roeden; `c` = midden van de onderdorpel. */
export function schuifraam(B: Bouwer, c: V, rot: number, w: number, h: number, st: number, o: { luik?: Kl; bak?: boolean; /** Achterkant of zijkant: daar volstaat het vlakke raam. */ zij?: boolean } = {}) {
  B.in(c, rot, () => {
    const wit = B.kleur('wit'), k = w > .8 ? 3 : 2; if (B.niv === 2) { vlak(B, -w / 2, 0, w / 2, h, .03, 'ramen', glas(B)); return; }
    vlak(B, -w / 2 - .02, -.02, w / 2 + .02, h + .02, .022, 'stof', wit); vlak(B, -w / 2 + .07, .07, w / 2 - .07, h - .07, B.niv ? .05 : .03, 'ramen', glas(B, k, 4)); if (o.luik) for (const e of [1, -1]) { const x = e * (w * .75 + .08); if (B.niv || (o.zij && !B.fijn)) vlak(B, x - w / 4, 0, x + w / 4, h, .04, 'stof', B.kleur(o.luik)); else { B.blok(x, 0, .035, w * .5, h, .05, 'stof', { ...B.kleur(o.luik), zonder: 'ao' }); for (const y of [.06, .53]) vlak(B, x - w * .19, h * y, x + w * .19, h * (y + .41), .066, 'stof', { ...B.kleur(o.luik), ao: .55 }); } }
    if (B.niv) return; if (o.zij && !B.fijn) { vlak(B, -w / 2 - .12, -.14, w / 2 + .12, -.02, .05, 'blok', { tint: .1 }); vlak(B, -w / 2 - .1, h + .02, w / 2 + .1, h + .2, .02, 'blok', { tint: .1 }); for (const [t, q] of [[.5, .04], [.26, .016], [.74, .016]]) vlak(B, -w / 2 + .07, h * t - q, w / 2 - .07, h * t + q, .036, 'stof', wit); for (let i = 1; i < k; i++) { const x = -w / 2 + .07 + i * (w - .14) / k; vlak(B, x - .016, .07, x + .016, h - .07, .035, 'stof', wit); } return; } const hh = h - .14, ww = w - .14;
    for (const e of [1, -1]) B.blok(e * (w / 2 - .02), 0, .04, .09, h, .08, 'stof', { ...wit, zonder: 'oab' }); for (const y of [0, h - .08]) B.blok(0, y, .04, w - .1, .08, .08, 'stof', { ...wit, zonder: 'alr' }); B.blok(0, .07 + hh / 2 - .035, .042, ww, .07, .05, 'stof', { ...wit, zonder: 'alr' });
    for (let i = 1; i < k; i++) { const x = -ww / 2 + i * ww / k; vlak(B, x - .014, .07, x + .014, h - .07, .048, 'stof', wit); } for (const t of [.25, .75]) vlak(B, -ww / 2, .07 + hh * t - .014, ww / 2, .07 + hh * t + .014, .047, 'stof', wit);
    B.blok(0, -.13, .08, w + (o.luik ? w + .3 : .26), .12, .2, 'blok', { zonder: 'a', tint: .1 }); if (st === 3) { /* gemetselde boog met aanzetstenen en een sluitsteen */ B.blok(0, h + .02, .045, w * .98, .24, .09, 'baksteen', { zonder: 'a', tint: .1, uo: .3 }); for (const e of [1, -1]) B.blok(e * (w / 2 + .09), h - .02, .06, .22, .26, .12, 'blok', { zonder: 'a', tint: .1 }); B.blok(0, h + .02, .07, .2, .34, .14, 'blok', { zonder: 'a', tint: .1 }); } else { B.blok(0, h + .02, .04, w + .24, .2, .08, 'baksteen', { zonder: 'a', tint: .1, uo: .3 }); B.blok(0, h + .01, .06, .2, .3, .12, 'blok', { zonder: 'a' }); }
    if (o.bak) B.detail(() => bloembak(B, w));
  });
}
/** Kruisraam in natuursteen, met een ontlastingsboog en halve luiken. */
export function kruisraam(B: Bouwer, c: V, rot: number, w: number, h: number, luik?: Kl, bak = false, zij = false) {
  B.raam(c, rot, w, h, 'kruis', { diep: .03 }); if (B.niv > 1) return; B.in(c, rot, () => {
    if (luik) for (const e of [1, -1]) { const x = e * (w * .75 + .04); if (B.niv) vlak(B, x - w / 4, 0, x + w / 4, h * .52, .035, 'stof', B.kleur(luik)); else { B.blok(x, 0, .035, w * .48, h * .52, .05, 'stof', { ...B.kleur(luik), zonder: 'ao' }); for (const [y, s] of [[.1, 1], [.1, -1]]) { const a: V = [x - s * w * .17, h * .52 * y, .064], q: V = [x + s * w * .17, h * .52 * (1 - y), .064]; B.balk(a, q, .035, 'stof', { ...B.kleur('creme'), kop: false }); } } }
    if (B.niv || (zij && !B.fijn)) return; B.blok(0, -.12, .07, w + .28, .12, .18, 'blok', { zonder: 'a', tint: .1 }); for (const e of [1, -1]) B.blok(e * (w / 2 + .04), 0, .05, .1, h, .11, 'blok', { zonder: 'oab', tint: .1 }); B.blok(0, 0, .055, .075, h, .06, 'blok', { zonder: 'oab' }); B.blok(0, h * .52, .055, w, .075, .058, 'blok', { zonder: 'alr' });
    for (let i = -2; i <= 2; i++) B.in([i * (w + .2) / 5, h + .02 + (i ? (Math.abs(i) > 1 ? -.03 : .03) : .06), .05], 0, () => B.blok(0, 0, 0, (w + .2) / 5 - .015, i ? .24 : .3, .1, i % 2 ? 'baksteen' : 'blok', { zonder: 'a', tint: .1, uo: i * .13 })); if (bak) B.detail(() => bloembak(B, w));
  });
}
/** Voordeur met stoep, omlijsting en bovenlicht. */
export function voordeur(B: Bouwer, x: number, z: number, h: number, st: number, kl: Kl, rijk: number, lamp = 0) {
  B.in([x, 0, z], 0, () => {
    const w = 1.12, hd = 2.1, y = .3, wit = B.kleur(st === 1 ? 'creme' : 'wit'); if (B.niv > 1) { vlak(B, -w / 2, 0, w / 2, hd + .3, .035, 'stof', B.kleur(kl)); return; }
    B.blok(0, -.6, .45, 1.9, .75, .9, 'blok', { zonder: 'oa', tint: .1 }); B.blok(0, -.6, .3, 1.5, .9, .6, 'blok', { zonder: 'oa', tint: .1 });
    if (st === 1) { B.raam([0, y, 0], 0, w, hd, 'beslagdeur', { diep: .05 }); if (B.niv) return; for (const e of [1, -1]) for (let i = 0; i < 5; i++) B.blok(e * (w / 2 + .12), y + i * .43, .07, i % 2 ? .24 : .32, .41, .16, 'blok', { zonder: 'oa', tint: .1 }); for (let i = 0; i < 7; i++) { const a = (i - 3) / 3.5 * 1.15; B.in([Math.sin(a) * .82, y + hd - .42 + Math.cos(a) * .66, .07], 0, () => B.blok(0, 0, 0, .23, i === 3 ? .42 : .28, .16, i % 2 ? 'baksteen' : 'blok', { zonder: 'a', tint: .1, uo: i * .17 })); } }
    else {
      const D = verf(B, kl); vlak(B, -w / 2, y, w / 2, y + hd, .03, 'stof', D); vlak(B, -w / 2, y + hd + .06, w / 2, y + hd + .5, .03, 'ramen', glas(B, 4, 1)); if (!B.niv) for (const [px, py, pb, ph] of [[-.25, .12, .38, .62], [.25, .12, .38, .62], [-.25, .86, .38, 1.08], [.25, .86, .38, 1.08]]) B.blok(px, y + py, .045, pb, ph, .035, 'stof', { ...D, zonder: 'a' }); if (!B.niv) { B.blok(.42, y + 1, .07, .06, .06, .06, 'stof', { ...B.kleur('goud'), zonder: 'a' }); }
      const H = y + hd + .55; for (const e of [1, -1]) B.blok(e * (w / 2 + .13), 0, .07, .24, H, .16, 'stof', { ...wit, zonder: 'oa' }); B.blok(0, H, .1, w + .62, .2, .24, 'stof', { ...wit, zonder: 'a' }); if (!B.niv) { B.blok(0, H + .2, .15, w + .8, .08, .36, 'stof', { ...wit, zonder: 'a' }); B.blok(0, y + hd, .06, w, .06, .1, 'stof', { ...wit, zonder: 'alr' }); }
      if (rijk > 1) { const T = H + .28, X = w / 2 + .4; B.drie([-X, T, .3], [X, T, .3], [0, T + .55, .3], 'stof', wit); for (const e of [1, -1]) { const a: V = [e * X, T, .3], b: V = [e * X, T, 0], c: V = [0, T + .55, 0], d: V = [0, T + .55, .3]; if (e > 0) B.vier(a, b, c, d, 'stof', wit); else B.vier(d, c, b, a, 'stof', wit); } }
      if (!B.niv && st === 2) for (const e of [1, -1]) { const zw = { ...B.kleur('nacht'), kop: false }; for (const q of [.12, .86]) B.balk([e * .9, .1, q], [e * .9, .98, q], .035, 'stof', zw); B.balk([e * .9, .95, .02], [e * .9, .95, .9], .045, 'stof', zw); B.balk([e * .9, .55, .02], [e * .9, .55, .9], .03, 'stof', zw); }
    }
    if (lamp) B.detail(() => deurfijn(B, w, hd + .3, lamp));
  });
}

/** Halve omtrek van een topgevel, van de voet naar de top; de hoogte telt vanaf de muurkroon. */
export function omtrek(v: Vorm, hb: number, h: number, niv: number): Punt[] {
  if (v === 'trap') { const n = niv > 1 ? 3 : Math.max(3, Math.min(7, Math.round(h / .74))), hs = (h + .35) / n, P: Punt[] = []; for (let i = 0; i < n; i++) { const w = i ? hb * (1 - i * hs / h) + .22 : hb; P.push([w, i * hs], [w, (i + 1) * hs]); } const t = Math.min(.42, P[P.length - 1][0]); P.push([t, n * hs], [t, n * hs + .75]); return P; }
  if (v === 'tuit') { const t = Math.min(.42, hb * .3); return [[hb, 0], [hb, .28], [t, h + .28 - h * t / hb], [t, h + .8]]; }
  if (v === 'fronton') return [[hb + .16, 0], [hb + .16, .16], [0, h + .24]];
  const wn = Math.max(.72, hb * .4), top = h * .74, n = niv > 1 ? 2 : niv ? 4 : 9, P: Punt[] = [[hb, 0], [hb, .22]]; for (let i = 1; i <= n; i++) { const t = i / n, s = t * t * (3 - 2 * t); P.push([wn + (hb - wn) * (1 - s), .22 + t * top]); }
  const y = .22 + top; if (v === 'hals') P.push([wn, y + h * .3], [wn + .2, y + h * .3], [wn + .2, y + h * .3 + .14], [0, y + h * .3 + .72]); else if (niv > 1) P.push([0, y + .8]); else for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; P.push([(wn + .12) * Math.cos(a), y + .1 + .72 * Math.sin(a)]); }
  return P;
}
/** Topgevel als plaat met een afgedekte rand; voorvlak op z, `d` dik naar achteren. */
export function plaat(B: Bouwer, P: Punt[], y: number, z: number, d: number, laag: Laag, tint: number, rand: Laag | Kl, trap = false) {
  if (B.niv > 1) d = .05; const m = MAAT[laag], kl: O = rand in STOF ? B.kleur(rand as Kl) : { tint: .1 }, rl: Laag = rand in STOF ? 'stof' : rand as Laag; for (let i = 0; i + 1 < P.length; i++) {
    const [a, u] = P[i], [b, v] = P[i + 1], y0 = y + u, y1 = y + v; if (v - u > 1e-4) for (const e of [1, -1]) { const q = (x: number, yy: number): V => [x * e, yy, e > 0 ? z : z - d], uv = (x: number, yy: number): Punt => [x * e / m, yy / m]; if (b > .001) B.vier(q(-a, y0), q(a, y0), q(b, y1), q(-b, y1), laag, { tint, uv: [uv(-a, y0), uv(a, y0), uv(b, y1), uv(-b, y1)], seg: B.niv || a < 1 ? undefined : [Math.max(1, Math.round(a)), Math.max(1, Math.round((v - u) / 1.2))] }); else B.drie(q(-a, y0), q(a, y0), q(0, y1), laag, { tint, uv: [uv(-a, y0), uv(a, y0), uv(0, y1)] }); }
    if (B.niv > 1) continue; const uit = .07, vlakke = Math.abs(v - u) < 1e-4;
    for (const e of [1, -1]) { if (trap && !vlakke) { const p: V = [e * a, y0, z], q: V = [e * a, y0, z - d], r: V = [e * b, y1, z - d], s: V = [e * b, y1, z]; if (e > 0) B.vier(p, q, r, s, laag, { tint }); else B.vier(q, p, s, r, laag, { tint }); continue; } if (trap) { /* afdeksteen op een trede */ const x = e * (a + b) / 2 + e * uit / 2; B.blok(x, y0 - .02, z - d / 2, a - b + uit + .02, .13, d + .14, rl, { ...kl, zonder: 'o' + (e > 0 ? 'l' : 'r') }); continue; }
      const L = Math.hypot(b - a, v - u), nx = (v - u) / L, ny = (a - b) / L, h = B.niv ? 0 : .1, A: Punt = [a, y0], C: Punt = [b, y1], F = (p: Punt, o: number, zz: number): V => [e * (p[0] + nx * o), p[1] + ny * o, zz], zv = z + (B.niv ? .012 : uit), za = z - d - (B.niv ? 0 : uit); const vq = (p: V, q: V, r: V, s: V) => e > 0 ? B.vier(p, q, r, s, rl, kl) : B.vier(q, p, s, r, rl, kl);
      vq(F(A, h, zv), F(A, h, za), F(C, h, za), F(C, h, zv)); /* band op het voorvlak */ const bw = B.niv ? .2 : .18; if (e > 0) B.vier(F(A, -bw, zv), F(A, h, zv), F(C, h, zv), F(C, -bw, zv), rl, kl); else B.vier(F(A, h, zv), F(A, -bw, zv), F(C, -bw, zv), F(C, h, zv), rl, kl); if (!B.niv) { const p = F(A, -bw, z), q = F(A, -bw, zv), r = F(C, -bw, zv), s = F(C, -bw, z); if (e > 0) B.vier(p, q, r, s, rl, { ...kl, ao: .6 }); else B.vier(q, p, s, r, rl, { ...kl, ao: .6 }); } }
  }
  const [tb, th] = P[P.length - 1]; if (trap && B.niv < 2) { B.blok(0, y + th - .02, z - d / 2, tb * 2 + .16, .14, d + .14, rl, { ...kl, zonder: 'o' }); if (!B.niv) B.draaibank(0, z - d / 2, [[.16, y + th + .1], [.2, y + th + .3], [.06, y + th + .4], [.1, y + th + .85], [0, y + th + 1.05]], 7, 'blok', {}); } else if (tb > .001 && B.niv < 2) B.blok(0, y + th - .02, z - d / 2, tb * 2 + .2, .16, d + .18, rl, { ...kl, zonder: 'o' });
}
/** Gemetselde schoorsteen met kraag en potten. */
export function pijpen(B: Bouwer, x: number, z: number, y: number, h: number, b: number, d: number, n: number, laag: Laag = 'baksteen') {
  B.blok(x, y, z, b, h, d, laag, { zonder: 'o', tint: .3 }); if (B.niv > 1) return; B.blok(x, y + h - .34, z, b + .14, .12, d + .14, laag === 'baksteen' ? 'baksteen' : 'blok', { zonder: '', tint: .3 }); B.blok(x, y + h - .06, z, b + .22, .14, d + .22, 'blok', { zonder: '', tint: .1 });
  const k = B.kleur('roestrood'); for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) - .5) * (Math.max(b, d) - .34) : 0, px = x + (b >= d ? t : 0), pz = z + (b >= d ? 0 : t); if (B.niv) B.blok(px, y + h + .08, pz, .2, .4, .2, 'stof', { ...k, zonder: 'o' }); else B.draaibank(px, pz, [[.13, y + h + .06], [.1, y + h + .42], [.14, y + h + .46], [.14, y + h + .52], [.06, y + h + .5]], 7, 'stof', k); }
}
/** Lijst rondom of alleen langs de voorkant, met klossen. */
export function lijst(B: Bouwer, b: number, d: number, y: number, uit: number, h: number, kl: Kl, klos = true) {
  const k = B.kleur(kl); if (B.niv > 1) return; B.blok(0, y, 0, b + uit * 2, h, d + uit * 2, 'stof', { ...k, zonder: B.niv ? '' : 'b' }); if (B.niv) return; B.blok(0, y - .22, 0, b + .1, .22, d + .1, 'stof', { ...k, zonder: 'ob' }); B.blok(0, y + h, 0, b + uit * 2 + .1, .07, d + uit * 2 + .1, 'stof', { ...k, zonder: 'o' });
  if (klos) for (const [i, [a, c]] of rechthoek(b, d, y).entries()) if (B.fijn ? i !== 2 : !i) opWand(B, a, c, () => { const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(L / (B.fijn ? .62 : .8)); for (let q = 0; q < n; q++) B.blok((q + .5) * L / n, -.16, uit * .45, .14, .17, uit * .8, 'stof', { ...k, zonder: 'ab' }); });
}
/** Dakhuis: een stenen dakkapel in de gevel, met een eigen topgevel of een fronton. */
export function dakhuis(B: Bouwer, x: number, y: number, z: number, w: number, h: number, diep: number, st: number, laag: Laag, dak: Laag) {
  B.in([x, y, z], 0, () => {
    if (B.niv > 1) { B.blok(0, 0, -diep / 2, w, h, diep, laag, { zonder: 'oa', tint: .35, top: dak }); vlak(B, -.4, h * .2, .4, h * .85, .03, 'ramen', glas(B)); return; }
    if (st === 1) { B.blok(0, 0, -diep / 2, w, h, diep, laag, { zonder: 'oab', tint: .35 }); kruisraam(B, [0, h * .22, 0], 0, w * .42, h * .66); B.zadel(w, diep, h, w * .6, 'z', dak, laag, { over: .1, kopover: -.12, zak: 0, c: [0, -diep / 2], kaal: true }); plaat(B, omtrek('trap', w / 2, w * .6, 1), h, 0, .26, laag, .35, 'blok', true); }
    else { const wit = B.kleur('wit'); B.blok(0, 0, -diep / 2, w, h, diep, 'stof', { ...wit, zonder: 'oab' }); schuifraam(B, [0, .12, .01], 0, w * .66, h * .84, st); const T = w * .3, X = w / 2 + .14, t = .2; B.blok(0, h, -diep / 2 + t / 2, X * 2, .1, diep + t, 'stof', { ...wit, zonder: 'b' }); B.drie([-X, h + .1, t], [X, h + .1, t], [0, h + .1 + T, t], 'stof', wit); for (const e of [1, -1]) { const a: V = [e * X, h + .1, t], b: V = [e * X, h + .1, -diep], c: V = [0, h + .1 + T, -diep], d: V = [0, h + .1 + T, t]; if (e > 0) B.vier(a, b, c, d, dak, { tint: 1 }); else B.vier(d, c, b, a, dak, { tint: 1 }); } }
  });
}
/** Zuil met voet en kapiteel. */
export const zuil = (B: Bouwer, x: number, z: number, y: number, h: number, r = .24) => { if (B.niv) { B.blok(x, y, z, r * 1.9, h, r * 1.9, 'stof', { ...B.kleur('wit'), zonder: 'ob' }); return; } B.blok(x, y, z, r * 2.7, .16, r * 2.7, 'stof', { ...B.kleur('wit'), zonder: 'o' }); B.draaibank(x, z, [[r * 1.2, y + .16], [r * 1.2, y + .28], [r, y + .34], [r * 1.02, y + h * .4], [r * .84, y + h - .34], [r * 1.05, y + h - .28], [r * 1.25, y + h - .16]], 12, 'stof', B.kleur('wit')); B.blok(x, y + h - .16, z, r * 2.7, .16, r * 2.7, 'stof', { ...B.kleur('wit'), zonder: '' }); };

const DAK: Record<number, Partial<Record<Laag, Laag>>> = { 1: { pannen: 'rood', leien: 'pannen', riet: 'pannen' }, 2: { leien: 'pannen', riet: 'pannen' }, 3: { pannen: 'rood', leien: 'lei', riet: 'pannen', rood: 'lei' } };
export function pand(B: Bouwer, o: Huis) {
  const st = B.stijl, { b, d } = o, n = o.hl.length, X = b / 2, Z = d / 2, schuur = o.wand.every(w => w === 'plank' || w === 'plankgrijs') || o.ramen === 0, hout = schuur && n === 1 && st < 3 && !o.muur;
  const muur: Laag = o.muur ?? (hout ? 'plank' : 'baksteen'), tint = muur === 'pleister' ? 1 : .35, hl = o.vorm ? o.hl : o.hl.map((h, i) => h + (schuur ? 0 : i ? .15 : .25)), H = hl.reduce((s, h) => s + h, 0), rijk = o.rijk ?? (n > 2 ? 2 : 1), kl = (o.kleur ?? (st === 1 ? 'groen' : 'petrol')) as Kl;
  const vorm: Vorm = o.vorm ?? (o.nok === 'z' ? st === 1 ? 'trap' : st === 2 ? n > 2 ? 'hals' : 'klok' : n > 1 ? 'klok' : 'fronton' : schuur || o.wolf ? 'tuit' : st === 1 ? n > 1 ? 'trap' : 'tuit' : n > 1 && st === 2 ? 'schild' : n > 1 ? 'mansarde' : 'lang'), rondom = vorm === 'schild' || vorm === 'mansarde', kop = o.nok === 'z' && !rondom && vorm !== 'lang', dak = o.vorm ? o.dak : o.wolf && st === 1 ? o.dak : st === 2 && o.dak === 'pannen' && (b + d) % 2 ? 'rood' : DAK[st][o.dak] ?? o.dak;
  const hoog = o.vorm ? o.dakh : vorm === 'mansarde' ? Math.max(2.6, Math.min(3.6, o.dakh, Math.min(b, d) * .42)) : st === 3 ? Math.min(o.dakh, (kop ? b * (vorm === 'klok' ? .55 : .3) : d * .3)) : vorm === 'schild' ? Math.min(o.dakh, d * .42) : o.dakh, soort = o.raam === 'luikenDicht' && schuur ? 'dicht' : st === 1 ? 'kruis' : 'schuif';
  // Muren.
  if (B.niv > 1) {
    if (muur === 'baksteen') for (const [i, [a, c]] of rechthoek(b, d, 0).entries()) { const f = i % 2 ? Math.min(1, d / b) : 1; B.vier(a, c, [c[0], H, c[2]], [a[0], H, a[2]], 'ver', { tint: .5, uv: [[.003, .003 + (n === 1 ? .247 : 0)], [.003 + .494 * f, .003 + (n === 1 ? .247 : 0)], [.003 + .494 * f, .497], [.003, .497]] }); }
    else { for (const [a, c] of rechthoek(b, d, 0)) B.vier(a, c, [c[0], H, c[2]], [a[0], H, a[2]], muur, { tint }); if (o.ramen) for (const e of [1, -1]) { let y = 0; for (const h of hl) { const r = Math.min(3, o.ramen); for (let i = 0; i < r; i++) schuifraam(B, [e * (-X + (i + .5) * b / r), y + h * .24, e * Z], e > 0 ? 0 : Math.PI, 1, h * .6, st); y += h; } } }
  } else {
    B.blok(0, -1.8, 0, b + .16, 2.25, d + .16, st === 1 ? 'breuk' : 'blok', { zonder: 'ob', tint: .15 }); for (const [a, c] of rechthoek(b + .16, d + .16, .45)) { const s = b / (b + .16), t = d / (d + .16); B.vier(a, c, [c[0] * s, .5, c[2] * t], [a[0] * s, .5, a[2] * t], 'blok'); }
    let y = 0; for (let v = 0; v < n; v++) {
      const h = hl[v], laag: Laag = v === 0 && o.muur === 'pleister' && st !== 1 && !hout ? 'pleister' : v === 0 && rijk > 2 && st === 1 ? 'blok' : muur, tt = laag === 'pleister' ? 1 : laag === 'blok' ? .2 : tint;
      for (const [i, [a, c]] of rechthoek(b, d, y).entries()) { const L = i % 2 ? d : b; B.vier(a, c, [c[0], y + h, c[2]], [a[0], y + h, a[2]], laag, { tint: tt, seg: B.niv ? undefined : [Math.max(1, Math.round(L / 3)), 2], vo: y / MAAT[laag], uo: i * .37 }); }
      if (!hout && st === 1 && !schuur) for (const [t, hb] of [[.31, .13], [.8, .13]] as const) { /* speklagen */ const yy = y + h * t; if (yy < .5) continue; if (B.niv) vlak(B, -X, yy, X, yy + hb, Z + .012, 'blok', { tint: .1 }); else B.blok(0, yy, 0, b + .05, hb, d + .05, 'blok', { zonder: 'ob', tint: .1 }); }
      if (v && !hout && !schuur) B.niv ? vlak(B, -X, y - .1, X, y + .06, Z + .014, 'blok', { tint: .1 }) : B.blok(0, y - .1, 0, b + (st === 1 ? .1 : .14), st === 1 ? .16 : .12, d + (st === 1 ? .1 : .14), 'blok', { tint: .1, zonder: '' });
      if (st > 1 && !B.niv && !hout && !schuur && !o.pilaar && rijk > 1) for (const e of [1, -1]) for (let q = 0; q < Math.floor((h - .2) / .6); q++) { const bw = q % 2 ? .34 : .52, y0 = y + .12 + q * .6; if (B.fijn) B.blok(e * (X - .2), y0, Z + .005, bw, .48, .08, 'blok', { zonder: 'a', tint: .1 }); else vlak(B, e * X - (e > 0 ? bw : 0), y0, e * X + (e > 0 ? 0 : bw), y0 + .48, Z + .02, 'blok', { tint: .1 }); } // hoekblokken
      if (st === 3 && laag === 'pleister' && !B.niv) for (let q = 1; q < Math.floor(h / .55); q++) B.blok(0, q * .55 + .1, Z + .002, b - .02, .04, .012, 'stof', { ...B.kleur('grijsDonker'), zonder: 'a' }); // voegen in het pleisterwerk
      // Ramen en deuren.
      const nr = o.ramen ?? Math.max(1, Math.round(b / 2.2)), w = Math.min(1.08, b / Math.max(1, nr) * .52), rh = st === 1 ? Math.min(1.55, h * .5) : h * (v === n - 1 && n > 2 ? .52 : .6), ry = y + h * (st === 1 ? .36 : .25), deur = v === 0 && nr ? Math.min(nr - 1, o.deur ?? 0) : -1, bed = b / Math.max(1, nr);
      const raam = (c: V, rot: number, straat: boolean) => { const voor = straat && !B.grof; if (soort === 'dicht') { B.raam(c, rot, w, Math.min(1.3, h * .47), 'luikenDicht'); return; } const lk = voor && v === 0 && !(o.winkel ?? 0) && bed > 1.9 || (voor && v > 0 && st > 1 && !o.pilaar && bed > 2.1) || (!straat && st > 1 && !hout && !schuur && n > 0 && (v > 0 || o.nok === 'x') && w * 2 < 2.3) ? kl : undefined; if (st === 1) kruisraam(B, c, rot, w, rh, voor && bed > 1.9 && !o.winkel ? kl : v ? undefined : lk, voor && v > 0 && B.rnd() < .5, !voor); else schuifraam(B, c, rot, w, rh, st, { luik: lk, zij: !voor, bak: voor && v > 0 && st === 2 && B.rnd() < .5 }); };
      for (let i = 0; i < nr; i++) {
        const x = -X + (i + .5) * bed; if (o.poort && !v && (o.poort === 'rij' ? i !== deur : i === deur)) { /* daar hangt het gebouw zelf zijn staldeuren of poort */ } else if (i === deur) voordeur(B, x, Z, h, st, kl, rijk, o.lamp ?? 1);
        else if (v === 0 && o.winkel && i <= o.winkel) { B.raam([x, .55, Z], 0, bed * .84, 1.75, 'winkel', { diep: .05 }); if (st === 1) luifel(B, x, 2.55, Z + .03, bed * .96, 1.15, Math.floor(B.rnd() * 4)); else { const k = verf(B, kl); for (const e of [1, -1]) B.blok(x + e * bed * .45, .3, Z + .06, .16, 2.25, .14, 'stof', { ...k, zonder: 'oa' }); B.blok(x, 2.5, Z + .1, bed * .98, .42, .22, 'stof', { ...k, zonder: 'a' }); B.blok(x, .32, Z + .06, bed * .84, .24, .12, 'stof', { ...k, zonder: 'oa' }); if (!B.niv) { B.blok(x, 2.92, Z + .14, bed + .06, .07, .32, 'stof', { ...B.kleur('wit'), zonder: 'a' }); for (let q = 0; q < 7; q++) vlak(B, x - .62 + q * .19, 2.63, x - .62 + q * .19 + .11, 2.79, Z + .216, 'stof', B.kleur('goud')); } } }
        else if (o.erker === i && v > 0 && v < Math.max(2, n - 1)) { /* daar komt de erker */ } else raam([x, ry, Z], 0, true); if (B.niv === 0 || v > 0) raam([-x, ry, -Z], Math.PI, false);
      }
      const nz = nr ? Math.max(0, Math.floor(d / (st > 1 && !schuur ? 2.9 : 3.6))) : 0; if (st > 1 && v && !hout && !schuur) for (const e of [1, -1]) B.in([e * X, 0, 0], e * Math.PI / 2, () => { for (let i = 0; i <= nz; i++) anker(B, Math.max(-Z + .3, Math.min(Z - .3, -Z + i * d / nz)), y - .36, 0); }); for (let i = 0; i < nz; i++) { const z = -Z + (i + .5) * d / nz; if (v > 0 || i % 2) { raam([X, ry, -z], Math.PI / 2, false); raam([-X, ry, z], -Math.PI / 2, false); } } if (st > 1 && !schuur) sier(B, o, v, y, h, ry, bed, nr, X, Z, kl); y += h;
    }
    if (o.bord) uithangbord(B, X - .5, hl[0] + .1, Z); if (o.klim !== undefined && !hout) B.detail(() => { const [a, c] = rechthoek(b, d, 0)[o.klim!]; opWand(B, a, c, () => { const L = o.klim! % 2 ? d : b; klimop(B, L * .62, L - .2, H * .8, [], 260); }); });
  }
  // Dak.
  const over = kop ? .3 : st === 1 ? .34 : .16, gz = kop ? Z : X, gb = kop ? X : Z; let nokY = H + hoog;
  if (vorm === 'mansarde') { if (B.niv < 2) lijst(B, b, d, H, .34, .24, 'wit'); mansarde(B, b, d, H + (B.niv > 1 ? 0 : .28), hoog, dak); nokY = H + .28 + hoog; }
  else if (vorm === 'schild') { const yy = H + (B.niv > 1 ? .1 : .3), dw = d > b, L = Math.max(.3, Math.abs(b - d) + Math.min(b, d) * .18); lijst(B, b, d, H, .34, .24, 'wit'); B.in([0, 0, 0], dw ? Math.PI / 2 : 0, () => B.schild(dw ? d : b, dw ? b : d, yy + .1, hoog, L, dak, { over: .4 })); nokY = yy + hoog; }
  else {
    const y = H + (st === 3 && vorm === 'lang' && B.niv < 2 ? .22 : 0); if (st > 1 && !kop && !schuur) lijst(B, b - .02, d, H, .26, .22, 'wit', st === 2 || rijk > 1); else if (kop && st > 1 && vorm === 'fronton') lijst(B, b, d, H - .02, .24, .22, 'wit', rijk > 1);
    const kaal = B.niv < 2 || (vorm === 'trap' && !kop), gv: Laag = muur === 'plank' ? 'plank' : muur; B.zadel(b, d, y, hoog, o.nok, dak, gv, { over, kopover: vorm === 'fronton' ? .1 : kaal ? -.3 : 0, zak: st > 1 ? .04 : .1, wolf: o.wolf, tint: 1, kaal: kaal && !o.wolf, gevelO: { tint } });
    if (!o.wolf) for (const e of [1, -1]) B.in([0, 0, 0], kop ? e > 0 ? 0 : Math.PI : e * Math.PI / 2, () => {
      const v: Vorm = vorm === 'lang' ? 'tuit' : kop && e < 0 && vorm !== 'fronton' ? 'tuit' : vorm; if (B.niv > 1) { if (v === 'tuit') return; plaat(B, omtrek(v, gb, hoog, 2), y, gz + .02, .3, muur === 'baksteen' ? 'baksteen' : muur, tint, 'blok'); return; }
      plaat(B, omtrek(v, gb, hoog, B.niv), y, gz, .42, gv, tint, vorm === 'fronton' ? 'wit' : 'blok', v === 'trap'); if (!kop && B.niv && e < 0) return;
      const wh = Math.min(1.35, hoog * .32), ww = v === 'fronton' ? .9 : Math.min(.95, gb * .3); if (hoog > 2.2) { if (kop && e > 0 && n > 1 && gb > 2.6 && v !== 'fronton') for (const q of [1, -1]) (st === 1 ? kruisraam : (BB: Bouwer, c: V, r: number, w2: number, h2: number) => schuifraam(BB, c, r, w2, h2, st))(B, [q * gb * .36, y + hoog * .1, gz], 0, ww, wh); else if (st === 1) kruisraam(B, [0, y + hoog * .14, gz], 0, ww, wh); else schuifraam(B, [0, y + hoog * .14, gz], 0, ww, wh, st); }
      if (v === 'fronton') { if (!B.niv) B.in([0, y + hoog * .34, gz + .05], 0, () => { const k = B.kleur('wit'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, c = (i + 1) / 12 * 6.283, r = hoog * .22; B.drie([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(c) * r, Math.sin(c) * r, 0], 'stof', k); } }); }
      else if (kop && e > 0 && hoog > 3) { if (st === 1) kruisraam(B, [0, y + hoog * .52, gz], 0, .62, .85); else B.raam([0, y + hoog * .56, gz], 0, .7, 1, 'plankdeur', { diep: .05 }); if (st > 1 || schuur || o.winkel) { B.balk([0, y + hoog * .92, gz - .1], [0, y + hoog * .92, gz + .95], .16); if (!B.niv) B.balk([0, y + hoog * .92 - .5, gz + .82], [0, y + hoog * .92, gz + .82], .05, 'stof', { ...B.kleur('staalDonker'), kop: false }); } } // hijsbalk
      if (!B.niv && st === 1 && kop && e > 0) for (const [q, t] of [[-.62, .04], [.62, .04], [-.32, .46], [.32, .46]]) { const zw = { ...B.kleur('nacht'), kop: false }; B.balk([q * gb, y + hoog * t, gz + .03], [q * gb, y + hoog * t + .5, gz + .03], .045, 'stof', zw); B.balk([q * gb - .1, y + hoog * t + .25, gz + .03], [q * gb + .1, y + hoog * t + .25, gz + .03], .04, 'stof', zw); } // muurankers
      if (kop && e > 0) krullen(B, v, gb, y, hoog, gz);
    });
    nokY = y + hoog;
  }
  B.nok = nokY;
  if (o.top && !kop) { const w = Math.min(3.2, b * .38), dp = vorm === 'mansarde' ? 2.4 : Math.min(Z, 3.4); dakgevel(B, 0, H + (B.niv > 1 ? 0 : .3), Z - .01, w, 1.75, o.top === 'fronton' ? w * .3 : w * .62, o.top, muur, tint, dp, dak, st); }
  if (B.niv < 2 && !kop && !schuur) { // Dakkapellen aan de straat.
    const k = o.kapellen ?? (vorm === 'mansarde' ? Math.max(1, Math.round(b / 3)) : n > 1 && st < 3 ? 1 : 0), helling = hoog / (Z + .2); if (vorm === 'mansarde') for (const [r, B1, D1, m] of [[0, X, Z, k], [Math.PI / 2, Z, X, B.fijn || d > 9 ? 2 : 1], [-Math.PI / 2, Z, X, B.fijn || d > 9 ? 2 : 1]] as const) B.in([0, 0, 0], r, () => { for (let i = 0; i < m; i++) { const x = -B1 + (i + .5) * B1 * 2 / m; if (!r && o.top && Math.abs(x) < Math.min(3.2, b * .38) / 2 + .5) continue; dakhuis(B, x, H + .42, D1 - .1, 1.15, 1.3, 1.5, 3, muur, dak); } });
    else for (let i = 0; i < k; i++) { const x = -X + (i + .5) * b / k; if (o.top && Math.abs(x) < Math.min(3.2, b * .38) / 2 + .5) continue; if (st === 1 && n > 1 && k < 3) dakhuis(B, x, H - .05, Z - .02, Math.min(2.5, b / k * .56), 1.9, 2.6, 1, muur, dak); else if (st < 3 || vorm === 'schild') { const z = Z * .72, y = H + .32 + (Z - z) * helling; dakhuis(B, x, y - .35, z, 1.2, 1.35, 1.7, 2, muur, dak); } }
  }
  // Schoorstenen.
  if (o.schoorsteen) { const [sx, sz] = o.schoorsteen; if (st === 3 && !kop && !schuur) for (const e of [1, -1]) pijpen(B, e * (X - (vorm === 'mansarde' ? 1.3 : .5)), 0, H, hoog + 1.5, .62, Math.min(1.9, d * .22), 4, muur === 'pleister' ? 'baksteen' : muur); else if (vorm === 'schild') for (const e of [1, -1]) pijpen(B, d > b ? 0 : e * b * .27, d > b ? e * d * .27 : 0, nokY - 1.6, 2.7, .95, .7, 3); else pijpen(B, kop ? Math.sign(sx || 1) * Math.min(Math.abs(sx), X * .45) : sx, sz, H, hoog + 1.1 - Math.abs(kop ? sx / X : sz / Z) * hoog * .35, .8, .7, st); }
  if (rijk > 2 && st > 1 && B.niv < 2) { // Porticus met zuilen en een balkon erboven.
    const nr = o.ramen ?? 3, x = -X + (Math.min(nr - 1, o.deur ?? 0) + .5) * b / nr, h = hl[0]; for (const e of [1, -1]) zuil(B, x + e * 1.25, Z + 1.15, .1, h - .1); B.blok(x, -.6, Z + .8, 3.4, .72, 1.6, 'blok', { zonder: 'oa', tint: .1 }); B.blok(x, h, Z + .75, 3.3, .3, 1.5, 'stof', { ...B.kleur('wit'), zonder: 'a' }); if (!B.niv) { const zw = { ...B.kleur(st === 2 ? 'wit' : 'nacht'), kop: false }; for (let i = 0; i <= 12; i++) B.balk([x - 1.5 + i * .25, h + .3, Z + 1.42], [x - 1.5 + i * .25, h + 1.1, Z + 1.42], .05, 'stof', zw); for (const e of [1, -1]) for (let i = 0; i < 5; i++) B.balk([x + e * 1.5, h + .3, Z + .2 + i * .28], [x + e * 1.5, h + 1.1, Z + .2 + i * .28], .05, 'stof', zw); B.balk([x - 1.53, h + 1.12, Z + 1.42], [x + 1.53, h + 1.12, Z + 1.42], .09, 'stof', zw); for (const e of [1, -1]) B.balk([x + e * 1.5, h + 1.12, Z], [x + e * 1.5, h + 1.12, Z + 1.42], .09, 'stof', zw); } else B.blok(x, h + .3, Z + 1.42, 3.05, .8, .05, 'stof', { ...B.kleur(st === 2 ? 'wit' : 'grijsDonker'), zonder: 'o' });
  }
}
/** Sierwerk per verdieping: pilasters, guirlandes onder de ramen, erker en balkon. */
function sier(B: Bouwer, o: Huis, v: number, y: number, h: number, ry: number, bed: number, nr: number, X: number, Z: number, kl: Kl) {
  const n = o.hl.length, rijk = o.rijk ?? (n > 2 ? 2 : 1); if (o.pilaar && v === (n > 2 ? 1 : 0)) { const H = o.hl.slice(v).reduce((s, q) => s + q, 0), m = nr > 3 ? nr : 2; for (let i = 0; i <= m; i++) if (m === 2 ? i !== 1 : i === 0 || i === 1 || i >= nr - 1) pilaster(B, i === 0 ? -X + .3 : i === m ? X - .3 : -X + i * o.b / m, y + .06, y + H, Z, .46); }
  if (o.erker !== undefined && v > 0 && v < Math.max(2, n - 1)) erker(B, -X + (o.erker + .5) * bed, y + .15, Z, Math.min(bed * 1.02, 2.5), h - .55, .85, kl);
  if (o.slinger && v > 0) for (let i = 0; i < nr; i++) if (o.erker !== i && bed > 1.6) slinger(B, -X + (i + .5) * bed, ry - .2, Z, Math.min(1.2, bed * .5)); if (o.balkon && v === 1 && rijk < 3) balkon(B, -X + (Math.floor((nr - 1) / 2) + .5) * bed, y + .1, Z, nr % 2 ? bed * 1.05 : bed * 2, .75);
}
LATER.pand = pand;

// ─── Woonhuizen per stijl ────────────────────────────────────────────────────────────────────
const W: Laag[] = ['baksteen'];
const HUIZEN: Record<number, Record<string, Huis>> = {
  1: {
    h1a: { b: 6, d: 5, hl: [2.7], nok: 'x', dak: 'pannen', dakh: 3, wand: W, vorm: 'tuit', deur: 1, ramen: 3, schoorsteen: [2.3, 0], kleur: 'groen' },
    h1b: { b: 5.4, d: 6.4, hl: [2.8], nok: 'z', dak: 'pannen', dakh: 3.2, wand: W, vorm: 'tuit', deur: 0, ramen: 2, schoorsteen: [1.1, -1.4], kleur: 'bruinrood', klim: 1 },
    h2a: { b: 6.2, d: 8, hl: [3.1, 2.7], nok: 'z', dak: 'rood', dakh: 4.1, wand: W, vorm: 'trap', deur: 0, ramen: 2, schoorsteen: [1.4, -2], kleur: 'groen', klim: 3, lamp: 1 },
    h2b: { b: 7.6, d: 7, hl: [3.1, 2.7], nok: 'x', dak: 'rood', dakh: 3.8, wand: W, vorm: 'trap', deur: 1, ramen: 3, kapellen: 1, schoorsteen: [-2.6, -.8], kleur: 'bruinrood', lamp: -1 },
    h2c: { b: 5.6, d: 8.6, hl: [3.2, 2.7], nok: 'z', dak: 'rood', dakh: 3.9, wand: W, vorm: 'trap', winkel: 1, deur: 1, ramen: 2, schoorsteen: [-1.2, -2.4], bord: true, klim: 1 },
    h3a: { b: 6.4, d: 9.6, hl: [3.4, 3, 2.7], nok: 'z', dak: 'lei', dakh: 4.8, wand: W, vorm: 'trap', winkel: 1, deur: 0, ramen: 3, schoorsteen: [1.5, -2.6], bord: true, lamp: 1 },
    h3b: { b: 8.6, d: 8.6, hl: [3.4, 3, 2.7], nok: 'x', dak: 'pannen', dakh: 4.5, wand: W, vorm: 'trap', deur: 1, ramen: 4, kapellen: 2, schoorsteen: [-3, -.6], kleur: 'groen', klim: 3 },
    h3c: { b: 6, d: 10, hl: [3.4, 3, 2.7], nok: 'z', dak: 'rood', dakh: 4.8, wand: W, vorm: 'trap', deur: 0, ramen: 2, schoorsteen: [-1.4, -3], kleur: 'rood', rijk: 3, lamp: 1 },
    h4a: { b: 10, d: 11, hl: [3.8, 3.4, 3], nok: 'x', dak: 'lei', dakh: 5.4, wand: W, vorm: 'trap', deur: 1, ramen: 4, kapellen: 2, schoorsteen: [-3.6, -1], kleur: 'bruinrood', rijk: 3 },
    h4b: { b: 8.6, d: 12, hl: [3.8, 3.4, 3], nok: 'z', dak: 'lei', dakh: 6, wand: W, vorm: 'trap', deur: 1, ramen: 3, schoorsteen: [2.2, -3], kleur: 'groen', rijk: 3 },
  },
  2: {
    h1a: { b: 6, d: 5, hl: [2.9], nok: 'x', dak: 'pannen', dakh: 3, wand: W, vorm: 'tuit', deur: 1, ramen: 3, kapellen: 1, schoorsteen: [2.3, 0], kleur: 'groen' },
    h1b: { b: 5.4, d: 6.4, hl: [3], nok: 'z', dak: 'rood', dakh: 3.1, wand: W, vorm: 'klok', deur: 0, ramen: 2, schoorsteen: [1.1, -1.4], kleur: 'groen' },
    h2a: { b: 6.2, d: 8, hl: [3.3, 2.9], nok: 'z', dak: 'rood', dakh: 3.9, wand: W, vorm: 'hals', deur: 0, ramen: 3, schoorsteen: [1.4, -2], kleur: 'nacht', lamp: 1, slinger: true },
    h2b: { b: 7.6, d: 7, hl: [3.3, 2.9], nok: 'x', dak: 'pannen', dakh: 3.4, wand: W, vorm: 'tuit', top: 'klok', deur: 1, ramen: 3, kapellen: 0, schoorsteen: [-2.6, -.6], kleur: 'groen', klim: 3, lamp: -1 },
    h2c: { b: 5.6, d: 8.6, hl: [3.4, 2.9], nok: 'z', dak: 'pannen', dakh: 3.6, wand: W, vorm: 'klok', winkel: 1, deur: 1, ramen: 2, schoorsteen: [-1.2, -2.4], bord: true, kleur: 'bruinrood' },
    h3a: { b: 6.4, d: 9.6, hl: [3.7, 3.2, 2.7], nok: 'z', dak: 'lei', dakh: 4.2, wand: W, vorm: 'hals', winkel: 1, deur: 0, ramen: 3, schoorsteen: [1.5, -2.6], bord: true, kleur: 'petrol', slinger: true },
    h3b: { b: 8.6, d: 8.6, hl: [3.7, 3.2, 2.6], nok: 'x', dak: 'rood', dakh: 3.4, wand: W, vorm: 'schild', top: 'fronton', pilaar: true, deur: 1, ramen: 4, kapellen: 3, schoorsteen: [-3, 0], kleur: 'groen', lamp: -1 },
    h3c: { b: 6, d: 10, hl: [3.7, 3.2, 2.7], nok: 'z', dak: 'pannen', dakh: 4, wand: W, vorm: 'klok', deur: 0, ramen: 3, schoorsteen: [-1.4, -3], kleur: 'groen', klim: 1, lamp: 1, slinger: true },
    h4a: { b: 10, d: 11, hl: [4.1, 3.6, 2.9], nok: 'x', dak: 'lei', dakh: 4, wand: W, vorm: 'schild', top: 'klok', pilaar: true, slinger: true, deur: 2, ramen: 5, kapellen: 4, schoorsteen: [-4, 0], kleur: 'nacht', rijk: 3 },
    h4b: { b: 8.6, d: 12, hl: [4.1, 3.6, 3], nok: 'z', dak: 'lei', dakh: 5, wand: W, vorm: 'hals', slinger: true, deur: 1, ramen: 3, schoorsteen: [2.6, -3], kleur: 'groen', rijk: 3 },
  },
  3: {
    h1a: { b: 6, d: 5, hl: [2.9], nok: 'x', dak: 'rood', dakh: 2.6, wand: W, vorm: 'mansarde', deur: 0, ramen: 3, kapellen: 2, schoorsteen: [2.3, 0], kleur: 'groen' },
    h1b: { b: 5.4, d: 6.4, hl: [2.8, 2.5], nok: 'z', dak: 'pannen', dakh: 2.8, wand: W, vorm: 'klok', deur: 0, ramen: 2, schoorsteen: [1.1, -1.4], kleur: 'bruinrood' },
    h2a: { b: 6.2, d: 8, hl: [3, 2.8], nok: 'x', dak: 'lei', dakh: 2.8, wand: W, vorm: 'mansarde', erker: 2, deur: 0, ramen: 3, kapellen: 2, schoorsteen: [2, 0], kleur: 'groen', lamp: 1 },
    h2b: { b: 7.6, d: 7, hl: [3, 2.8], nok: 'x', dak: 'rood', dakh: 3, wand: W, vorm: 'mansarde', top: 'klok', balkon: true, deur: 1, ramen: 3, schoorsteen: [-2, 0], kleur: 'petrol', rijk: 1 },
    h2c: { b: 5.6, d: 8.6, hl: [3.4, 2.9], nok: 'z', dak: 'lei', dakh: 3.1, wand: W, vorm: 'klok', winkel: 1, deur: 1, ramen: 2, erker: 0, schoorsteen: [-1.2, -2], bord: true, kleur: 'groen' },
    h3a: { b: 6.4, d: 9.6, hl: [3.7, 3.2, 2.8], nok: 'x', dak: 'lei', dakh: 2.9, wand: W, vorm: 'mansarde', winkel: 1, deur: 0, ramen: 3, erker: 1, kapellen: 2, schoorsteen: [1.5, 0], bord: true, kleur: 'bruinrood' },
    h3b: { b: 8.6, d: 8.6, hl: [3.7, 3.3, 2.8], nok: 'x', dak: 'lei', dakh: 3.4, wand: W, vorm: 'mansarde', top: 'klok', balkon: true, deur: 1, ramen: 4, kapellen: 3, schoorsteen: [-3, 0], kleur: 'nacht', lamp: -1 },
    h3c: { b: 6, d: 10, hl: [3.7, 3.2, 2.8], nok: 'z', dak: 'rood', dakh: 3.6, wand: W, vorm: 'hals', balkon: true, slinger: true, deur: 0, ramen: 3, schoorsteen: [-1.4, -3], kleur: 'groen', lamp: 1 },
    h4a: { b: 10, d: 11, hl: [4.2, 3.8, 3], nok: 'x', dak: 'lei', dakh: 3.6, wand: W, vorm: 'mansarde', top: 'fronton', pilaar: true, deur: 2, ramen: 5, kapellen: 4, schoorsteen: [-4, 0], kleur: 'groen', rijk: 3 },
    h4b: { b: 8.6, d: 12, hl: [4.2, 3.8, 3], nok: 'z', dak: 'lei', dakh: 2.5, wand: W, vorm: 'fronton', pilaar: true, slinger: true, deur: 1, ramen: 3, schoorsteen: [2.6, -3], kleur: 'petrol', rijk: 3 },
  },
};
/** Werkplaatsen en voorzieningen die met hun tijd meegaan; hun eigen maker tekent ze, `pand` geeft ze een nieuwe gevel. */
const WERK = ['smidse', 'bakkerij', 'weverij', 'brouwerij', 'timmerwerf', 'herberg', 'pakhuis', 'school', 'hospitaal', 'boerderij', 'graanschuur', 'stal'];
for (const st of [1, 2, 3]) {
  for (const [k, h] of Object.entries(HUIZEN[st])) M(`${k}:${st}`, B => {
    B.stijl = st; B.bont = true; pand(B, h); if (k === 'h4a' && st === 1) { /* ronde traptoren met een peperbus */ const n = [14, 8, 5][B.niv]; B.draaibank(5, 5.4, [[1.65, -1.5], [1.65, 12.4], [1.85, 12.6], [1.85, 13]], n, 'baksteen', { tint: .35 }); B.draaibank(5, 5.4, [[2.1, 12.9], [1.7, 13.9], [1.85, 14.7], [1.2, 15.8], [.45, 16.4], [.4, 17.2], [0, 18.6]], n, 'lei', { tint: 1 }); if (B.niv < 2) for (const y of [2.4, 5.8, 9.4]) kruisraam(B, [5, y, 7.06], 0, .7, 1.2); }
  }, { bereik: 5 });
  for (const k of WERK) { const m = MODELLEN[k]; M(`${k}:${st}`, B => { B.stijl = st; B.bont = true; m.f(B); }, { bereik: m.bereik }); }
}
/** Straatverlichting: een olielantaarn op een paal en later een gaslantaarn van gietijzer. */
for (const st of [2, 3]) M(`lantaarn:${st}`, B => {
  B.stijl = st; const n = [8, 6, 4][B.niv], K = B.kleur(st === 2 ? 'leiblauw' : 'nacht'), h = st === 2 ? 2.7 : 3.1, L = .17, T = .25;
  B.draaibank(0, 0, st === 2 ? [[.14, 0], [.14, .5], [.09, .62], [.065, h - .1], [.12, h]] : [[.2, 0], [.2, .22], [.13, .34], [.15, .62], [.07, .8], [.055, h - .5], [.1, h - .42], [.055, h - .32], [.055, h - .1], [.14, h]], n, 'stof', { ...K }); if (st === 3 && B.niv < 2) B.balk([-.34, h - .42, 0], [.34, h - .42, 0], .04, 'stof', { ...K });
  const q = (r: number, y: number): V[] => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]], a = q(L, h), b = q(T, h + .5), t = q(T + .06, h + .5), licht = { ...B.kleur('vlam'), gloed: 1 }; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.vier(a[i], a[j], b[j], b[i], 'stof', licht); B.drie(t[i], t[j], [0, h + .82, 0], 'stof', K); if (B.niv < 1) B.balk(a[i], b[i], .035, 'stof', { ...K, kop: false }); } B.vier(t[3], t[2], t[1], t[0], 'stof', K); if (B.niv < 2) B.blok(0, h + .74, 0, .09, .2, .09, 'stof', { ...K, zonder: 'o' });
}, { bereik: 2 });
/** Steiger voor een gevel die vernieuwd wordt: staat op z = 0 voor de muur, zes meter breed. */
for (const st of [1, 2, 3]) M(`gevelsteiger:${st}`, B => {
  B.stijl = st; const X = [-2.9, 0, 2.9], Y = [2.1, 4.2, 6.3]; for (const y of Y) B.blok(0, y, .62, 6.2, .07, 1.05, 'plank', { zonder: '' }); if (B.niv > 1) { for (const x of [-2.9, 2.9]) B.blok(x, -.6, 1.1, .16, 8, .16, 'schors', { zonder: 'ob' }); return; }
  for (const x of X) for (const z of [.12, 1.14]) B.balk([x, -.8, z], [x, 7.5, z], .11, 'schors', { kop: false }); for (const y of Y) { B.balk([-3.2, y - .06, 1.14], [3.2, y - .06, 1.14], .09, 'schors', { kop: false }); B.balk([-3.1, y + .95, 1.16], [3.1, y + .95, 1.16], .07, 'schors', { kop: false }); }
  B.balk([-2.9, .1, 1.2], [0, 4.2, 1.2], .08, 'schors', { kop: false }); B.balk([2.9, 2.1, 1.2], [0, 6.3, 1.2], .08, 'schors', { kop: false }); const doek = { ...B.kleur('creme') }; B.blok(1.45, 4.35, 1.22, 2.7, 1.9, .03, 'stof', { ...doek, zonder: '' });
  if (B.niv) return; for (const [x, y] of [[-2.2, 0], [-1.2, 2.17], [-2.2, 4.27]]) { const a = x + 1; for (const e of [0, .42]) B.balk([x + e, y, .5], [a + e, y + 2.15, .5], .06, 'plank', { kop: false }); for (let i = 1; i < 7; i++) B.balk([x + i / 7, y + i / 7 * 2.15, .5], [x + i / 7 + .42, y + i / 7 * 2.15, .5], .04, 'plank', { kop: false }); }
  B.blok(1.6, 2.17, .6, .7, .3, .4, 'baksteen', { zonder: 'o' }); B.blok(-.9, 4.27, .6, .5, .24, .36, 'baksteen', { zonder: 'o' }); B.blok(2.2, 0, .7, 1.1, .5, .8, 'baksteen', { zonder: 'o' }); B.draaibank(.8, .7, [[.24, 0], [.3, .5], [.26, .5], [0, .42]], 8, 'plank', {});
}, { bereik: 2 });


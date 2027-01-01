import { Bouwer, V, O, plus, maal, min, nrm, len, kruis } from './bouwer';
import { DEEL, Laag, MAAT } from '../src/render/lagen';
import { bank, dakdetail, dakvlak, deklatten, deurfijn, Gat, hooi, klimop, kroonlijst, opWand, raamfijn, vakbalken } from './fijn';
Bouwer.dak = { vlak: dakvlak, detail: dakdetail };

type Maker = (b: Bouwer) => void;
/** Modellen: naam → [maker, bereik van de occlusie in m, zaad]. +z = straatkant, oorsprong = midden van het grondvlak. */
export const MODELLEN: Record<string, { f: Maker; bereik?: number; grond?: boolean; niv?: number; mens?: boolean }> = {};
export const M = (naam: string, f: Maker, o: { bereik?: number; grond?: boolean; niv?: number; mens?: boolean } = {}) => { MODELLEN[naam] = { f, ...o }; };

// ─── Huizen ─────────────────────────────────────────────────────────────────────────────────
export interface Huis {
  b: number; d: number; hl: number[]; nok: 'x' | 'z'; dak: Laag; dakh: number; wand: Laag[]; kraag?: number; kapellen?: number; schoorsteen?: [number, number] | null;
  ramen?: number; raam?: 'ruitjes' | 'kruis' | 'luikenOpen' | 'luikenDicht'; deur?: number; winkel?: number; bord?: boolean; wolf?: number; /** Overstek aan de kopgevels. */ kopover?: number; gevel?: Laag; schuur?: [number, number, number, number]; trap?: boolean; ver?: number; over?: number; tint?: number; /** Alleen op het fijnste niveau: luiken (0 groen, 1 hout, -1 geen), bloembakken, klimop op wand 0-3, lantaarn links of rechts. */ luik?: number; bloem?: boolean; klim?: number; lamp?: number;
  /** Alleen in latere stijlen (zie stijlen.ts): de vorm van de voorgevel en wat eraan hangt. */ vorm?: Vorm; muur?: Laag; kleur?: string; rijk?: number; /** Gevel in het midden boven de kroonlijst. */ top?: Vorm; /** Pilasters over de verdiepingen, guirlandes onder de ramen, een balkon, en op welke plek een erker zit. */ pilaar?: boolean; slinger?: boolean; balkon?: boolean; erker?: number; /** Laat de voordeur weg ('deur') of alles beneden behalve de voordeur ('rij'): daar komt een eigen poort. */ poort?: 'deur' | 'rij';
}
export type Vorm = 'trap' | 'tuit' | 'klok' | 'hals' | 'fronton' | 'schild' | 'mansarde' | 'lang';
/** Tekent hetzelfde gebouw in de stijl van een latere eeuw; gezet door stijlen.ts. */
export const LATER: { pand: ((B: Bouwer, o: Huis) => void) | null } = { pand: null };
/** Bouwkunst van de andere volken; gezet door landstreek.ts. Elke maker krijgt een bouwer waarvan `volk` zolang uit staat. */
export const STREEK: { huis?: (B: Bouwer, v: number, o: Huis) => void; toren?: (B: Bouwer, v: number, x: number, z: number, b: number, h: number, steen: Laag, spits: number, klok: boolean) => void; vierkant?: (B: Bouwer, v: number, x: number, z: number, b: number, h: number, steen: Laag, dak: boolean) => void; schip?: (B: Bouwer, v: number, b: number, L: number, h: number, dakh: number, steen: Laag, beren: boolean, rh: number) => void; rond?: (B: Bouwer, v: number, x: number, z: number, r: number, h: number, o: { dak?: number; steen?: Laag; van?: number; ramen?: number }) => void; muur?: (B: Bouwer, v: number, L: number, h: number, dik: number) => void } = {};
/** Laat de streek het tekenen. Geeft false als de gewone vorm geldt. */
export const streek = (B: Bouwer, f: ((v: number) => void) | null) => { const v = B.volk; if (!v || B.stijl || !f) return false; B.volk = 0; f(v); B.volk = v; return true; };
const BAAN = 1.5;
/** Wand van één verdieping; vakwerk krijgt hele vakken, andere lagen meters. */
function wand(B: Bouwer, a: V, b: V, h: number, laag: Laag, verd: number, off: number) {
  const L = len(min(b, a)), A: V = [a[0], a[1] + h, a[2]], C: V = [b[0], b[1] + h, b[2]]; const seg: [number, number] = B.niv === 0 ? [Math.max(1, Math.round(L / 3)), 2] : [1, 1];
  if (laag === 'vakwerk') { const n = Math.max(1, Math.round(L / BAAN)), u0 = off / 4, v0 = (verd % 2) * .5; B.vier(a, b, C, A, laag, { tint: 1, seg, uv: [[u0, v0], [u0 + n / 4, v0], [u0 + n / 4, v0 + .5], [u0, v0 + .5]] }); }
  else B.vier(a, b, C, A, laag, { tint: laag === 'pleister' ? 1 : .35, seg, vo: a[1] / MAAT[laag], uo: off * .37 });
}
export function rechthoek(b: number, d: number, y: number): [V, V][] { const x = b / 2, z = d / 2; return [[[-x, y, z], [x, y, z]], [[x, y, z], [x, y, -z]], [[x, y, -z], [-x, y, -z]], [[-x, y, -z], [-x, y, z]]]; }

export function huis(B: Bouwer, o: Huis) {
  if (B.stijl && LATER.pand) { LATER.pand(B, o); return; } if (streek(B, STREEK.huis ? v => STREEK.huis!(B, v, o) : null)) return;
  const { b, d } = o, kr = o.kraag ?? 0, n = o.hl.length; let y = 0; const verdH: number[] = [];
  if (B.niv === 2) { // Ver weg: dichte doos met gevelfoto en dak.
    const H = o.hl.reduce((s, x) => s + x, 0), q = o.ver ?? 0, u0 = (q & 1) * .5 + .003, u1 = u0 + .494, v1 = 1 - (q >> 1) * .5 - .003, v0 = v1 - .494;
    const kk = kr * (n - 1) * .5; for (const [i, [a, c]] of rechthoek(b + kk, d + kk, 0).entries()) { const f = i % 2 ? Math.min(1, d / b) : 1; B.vier(a, c, [c[0], H, c[2]], [a[0], H, a[2]], 'ver', { tint: 1, uv: [[u0, v0 + (n === 1 ? .247 : 0)], [u0 + (u1 - u0) * f, v0 + (n === 1 ? .247 : 0)], [u0 + (u1 - u0) * f, v1], [u0, v1]] }); }
    B.zadel(b + kk, d + kk, H, o.dakh, o.nok, o.dak, o.gevel ?? o.wand[n - 1], { over: .35, tint: 1, gevelUV: (o.gevel ?? o.wand[n - 1]) === 'vakwerk' ? (x, yy) => [x / 6, (yy - H) / 5.6] : undefined, gevelO: { tint: 1 } });
    if (o.schoorsteen) B.blok(o.schoorsteen[0], H, o.schoorsteen[1], .8, o.dakh + 1, .7, 'breuk', { zonder: 'o' });
    if (o.schuur) { const [sx, sz, sb, sd] = o.schuur; B.blok(sx, 0, sz, sb, 2.4, sd, 'plank', { top: 'leien' }); }
    return;
  }
  // Fundering tot onder het maaiveld (hellingen).
  B.blok(0, -1.8, 0, b + .16, 2.0, d + .16, 'breuk', { zonder: 'ob', tint: .2 }); B.vier([-b / 2 - .08, .2, d / 2 + .08], [b / 2 + .08, .2, d / 2 + .08], [b / 2, .24, d / 2], [-b / 2, .24, d / 2], 'breuk');
  for (let v = 0; v < n; v++) {
    const h = o.hl[v], ex = kr * v, bb = b + ex * 2 * (o.nok === 'z' ? .55 : .3), dd = d + ex * 2, laag = o.wand[v] ?? o.wand[o.wand.length - 1];
    for (const [i, [a, c]] of rechthoek(bb, dd, y).entries()) wand(B, a, c, h, laag, v, i + v * 2);
    if (B.niv === 0) {
      const X = bb / 2, Z = dd / 2;
      if (v > 0 && kr > 0) { // Uitkraging: vloerbalk, balkkoppen en onderkant.
        for (const e of [1, -1]) { B.balk([-X - .06, y + .02, e * (Z + .03)], [X + .06, y + .02, e * (Z + .03)], .24, 'balk', { dik2: .26 }); const nb = Math.round(bb / .75); for (let i = 0; i < nb; i++) B.blok(-X + (i + .5) * bb / nb, y - .22, e * (Z - kr * .5 + .06), .14, .18, kr + .16, 'balk', { zonder: e > 0 ? 'oab' : 'ovb' }); }
        for (const e of [1, -1]) B.balk([e * (X + .03), y + .02, -Z], [e * (X + .03), y + .02, Z], .22, 'balk', { kop: false });
        B.vier([-X, y - .02, -Z], [X, y - .02, -Z], [X, y - .02, Z], [-X, y - .02, Z], 'plankgrijs', { tint: 0 });
      } else if (v > 0) for (const e of [1, -1]) B.balk([-X - .05, y, e * (Z + .02)], [X + .05, y, e * (Z + .02)], .2);
      if (laag === 'vakwerk' || laag === 'pleister') for (const [ex2, ez] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) B.balk([ex2 * X, y + .1, ez * Z], [ex2 * X, y + h, ez * Z], .24, 'balk', { kop: false });
      if (laag === 'blok' || laag === 'breuk' || laag === 'baksteen') for (const [ex2, ez] of [[1, 1], [-1, 1]]) for (let q = 0; q < Math.floor(h / .55); q++) B.blok(ex2 * (X - (q % 2 ? .16 : .1)), y + q * .55, ez * Z, q % 2 ? .46 : .34, .5, .1, 'blok', { zonder: 'oa', tint: .2 });
    } else if (v > 0 && kr > 0) B.vier([-bb / 2, y - .02, -dd / 2], [bb / 2, y - .02, -dd / 2], [bb / 2, y - .02, dd / 2], [-bb / 2, y - .02, dd / 2], 'plankgrijs');
    // Ramen en deuren.
    const nr = Math.max(1, o.ramen ?? Math.round(bb / 2.3)), soort = o.raam ?? 'ruitjes', stn = laag === 'blok' || laag === 'breuk' || laag === 'baksteen', rb = soort === 'luikenOpen' ? 1.5 : .92, rh = Math.min(1.3, h * .47), ry = y + h * .33;
    const X_ = bb / 2, Z_ = dd / 2, gaten: Gat[][] = [[], [], [], []], gat = (c: V, rot: number, w: number, y0: number, y1: number) => { const i = ((Math.round(rot / (Math.PI / 2)) % 4) + 4) % 4, x = [c[0] + X_, Z_ - c[2], X_ - c[0], c[2] + Z_][i]; gaten[i].push([x - w / 2, x + w / 2, y0 - y, y1 - y]); };
    const zetRaam = (c: V, rot: number, s = soort) => { const luik = o.luik ?? -1, open = luik >= 0 && s === 'ruitjes' && !stn; gat(c, rot, rb + (open ? .24 : .22), c[1] - .1, c[1] + rh + .1); B.detail(() => B.in(c, rot, () => raamfijn(B, rb, rh, s, stn, B.rnd() < .75 ? luik : -1, !!o.bloem && rot === 0 && v > 0 && B.rnd() < .7, stn && rot === 0))); B.raam(c, rot, rb, rh, stn && s === 'ruitjes' ? 'kruis' : s); if (B.niv === 0) B.in(c, rot, () => { B.blok(0, -.1, .06, rb + .24, .1, .16, stn ? 'blok' : 'balk', { zonder: 'oa' }); B.blok(0, rh, .05, rb + .2, .1, .12, stn ? 'blok' : 'balk', { zonder: 'oa' }); if (s !== 'luikenOpen') for (const e of [1, -1]) B.blok(e * (rb / 2 + .05), 0, .055, .1, rh, .11, stn ? 'blok' : 'balk', { zonder: 'oab' }); }); };
    const deur = v === 0 ? Math.min(nr - 1, o.deur ?? 0) : -1;
    for (let i = 0; i < nr; i++) {
      const x = -bb / 2 + (i + .5) * bb / nr;
      if (i === deur) { const w = stn ? 1.25 : 1.1; gat([x, y, dd / 2], 0, w + .3, y - .2, y + 2.24); B.detail(() => B.in([x, y, dd / 2], 0, () => deurfijn(B, w, 2.05, o.lamp ?? 0))); B.raam([x, y + .02, dd / 2], 0, w, 2.05, stn ? 'beslagdeur' : 'plankdeur', { diep: .04 }); if (B.niv === 0) { B.blok(x, -.1, dd / 2 + .35, 1.5, .22, .7, 'breuk', { zonder: 'oa' }); B.blok(x, y + 2.05, dd / 2 + .06, w + .3, .16, .16, 'balk', { zonder: 'a' }); for (const e of [1, -1]) B.blok(x + e * (w / 2 + .07), y - .1, dd / 2 + .06, .14, 2.15, .15, stn ? 'blok' : 'balk', { zonder: 'oab' }); } }
      else if (v === 0 && o.winkel && i < o.winkel + 1) { gat([x, y, dd / 2], 0, bb / nr * .86, y + .6, y + 2.5); B.raam([x, y + .75, dd / 2], 0, bb / nr * .82, 1.35, 'winkel', { diep: .05 }); B.vier([x - bb / nr * .43, y + .72, dd / 2 + .55], [x + bb / nr * .43, y + .72, dd / 2 + .55], [x + bb / nr * .43, y + .8, dd / 2 + .02], [x - bb / nr * .43, y + .8, dd / 2 + .02], 'plank'); luifel(B, x, y + 2.35, dd / 2 + .03, bb / nr * .96, 1.15, Math.floor(B.rnd() * 4)); }
      else zetRaam([x, ry, dd / 2], 0);
      if (B.niv < 2 || v > 0) zetRaam([-x, ry, -dd / 2], Math.PI, 'luikenDicht');
    }
    const nz = Math.max(0, Math.floor(dd / 3.6)); for (let i = 0; i < nz; i++) { const z = -dd / 2 + (i + .5) * dd / nz; if (v > 0 || i % 2) { zetRaam([bb / 2, ry, -z], Math.PI / 2); zetRaam([-bb / 2, ry, z], -Math.PI / 2, v ? soort : 'luikenDicht'); } }
    if (B.fijn) for (const [i, [a, c]] of rechthoek(bb, dd, y).entries()) B.detail(() => opWand(B, a, c, () => {
      const L = len(min(c, a)), nv = Math.max(1, Math.round(L / BAAN)); if (laag === 'vakwerk') vakbalken(B, 0, L, h, (i + v * 2) * 1.5, (v % 2) * 2.8, L / nv / BAAN, h / 2.8, gaten[i]); else if (laag === 'plank' || laag === 'plankgrijs') deklatten(B, L, h, laag, gaten[i]);
      if (stn && v === n - 1 && n > 1) kroonlijst(B, L, h); if (o.klim === i && v === 0) { const H = kr ? h : o.hl.reduce((s, x) => s + x, 0); klimop(B, L * .6, L - .15, H * .92, [...gaten[i], ...(kr ? [] : o.hl.slice(1).flatMap((_, q) => gaten[i].map(g => [g[0], g[1], h * (q + 1) + h * .3, h * (q + 1) + h * .3 + 1.6] as Gat)))], kr ? 170 : 420); }
      if (i === 0 && v === 0 && nr > 1 && !o.winkel && o.luik !== undefined) { const j = deur === 0 ? nr - 1 : 0; B.in([(j + .5) * L / nr, .1, .02], 0, () => bank(B, 1.25)); }
    }));
    y += h; verdH.push(y);
  }
  const ex = kr * (n - 1), bb = b + ex * 2 * (o.nok === 'z' ? .55 : .3), dd = d + ex * 2, gl = o.gevel ?? (o.wand[n - 1] ?? 'vakwerk'); const off = Math.round(B.rnd() * 3);
  B.zadel(bb, dd, y, o.dakh, o.nok, o.dak, gl, { over: o.over, kopover: o.kopover, zak: o.dak === 'riet' ? .2 : .14, wolf: o.wolf, gaten: B.fijn && o.dakh > 2.4 ? (o.nok === 'z' ? [[-.52, .52, o.dakh * .22 - .08, o.dakh * .22 + 1.08], ...(o.dakh > 4 ? [[-.36, .36, o.dakh * .56 - .05, o.dakh * .56 + .65] as Gat] : [])] : [[-.45, .45, o.dakh * .22 - .08, o.dakh * .22 + .95]]) as Gat[] : [], gevelO: { tint: 1 }, gevelUV: gl === 'vakwerk' ? (x, yy) => [(x + off * 1.5) / 6, (yy - y) / 5.6 + (n % 2) * .5] : undefined });
  // Raam in de topgevel.
  if (o.nok === 'z' && o.dakh > 2.4) { B.raam([0, y + o.dakh * .22, dd / 2], 0, .8, 1, gl === 'blok' || gl === 'baksteen' ? 'kruis' : 'ruitjes'); if (B.niv === 0) B.balk([-bb / 2 * .62, y + o.dakh * .18, dd / 2 + .02], [bb / 2 * .62, y + o.dakh * .18, dd / 2 + .02], .16); if (o.dakh > 4) B.raam([0, y + o.dakh * .56, dd / 2], 0, .55, .6, 'luikenDicht'); }
  if (o.nok === 'x') for (const e of [1, -1]) if (o.dakh > 2.4) B.raam([e * bb / 2, y + o.dakh * .22, 0], e * Math.PI / 2, .7, .85, 'ruitjes');
  // Dakkapellen.
  for (let k = 0; k < (o.kapellen ?? 0); k++) {
    const kb = 1.35, kh = 1.15; if (o.nok === 'x') { const x = -bb / 2 + (k + .5) * bb / o.kapellen!, z = dd / 2 * .62, yy = y + o.dakh * .38 - .25; kapel(B, [x, yy, z], 0, kb, kh, dd / 2 * .55, o.dak); }
    else { const s = k % 2 ? 1 : -1, z = (k >> 1) * 2.6 - 1; kapel(B, [s * bb / 2 * .62, y + o.dakh * .38 - .25, z], s * Math.PI / 2, kb, kh, bb / 2 * .55, o.dak); }
  }
  if (o.schoorsteen) schoorsteen(B, o.schoorsteen[0], y - .6, o.schoorsteen[1], o.dakh + 1.5);
  if (o.bord && B.niv < 2) uithangbord(B, bb / 2 - .5, verdH[0] + .1, dd / 2);
  if (o.schuur) { const [sx, sz, sb, sd] = o.schuur; aanbouw(B, sx, sz, sb, sd, o.dak === 'riet' ? 'riet' : 'leien'); }
}
function kapel(B: Bouwer, c: V, rot: number, b: number, h: number, diep: number, dak: Laag) {
  B.in(c, rot, () => { B.blok(0, 0, -diep / 2, b, h, diep, 'pleister', { zonder: 'oab', tint: 1 }); B.raam([0, .12, 0], 0, b * .78, h * .82, 'ruitjes', { diep: .02 }); B.zadel(b, diep, h, b * .62, 'z', dak, 'plank', { over: .18, kopover: .2, zak: 0, c: [0, -diep / 2] }); });
}
export function schoorsteen(B: Bouwer, x: number, y: number, z: number, h: number, dik = .75) {
  B.detail(() => { B.blok(x, y + h - .3, z, dik + .1, .12, dik * .85 + .1, 'breuk', { zonder: '' }); for (let i = 0; i < 26; i++) { const k = i % 4, w = k % 2 ? dik * .85 : dik, d = (k % 2 ? dik : dik * .85) / 2; B.in([x, B.tussen(y + h * .25, y + h - .5), z], k * Math.PI / 2, () => B.blok(B.tussen(-.36, .36) * w, 0, d, B.tussen(.14, .3), B.tussen(.09, .16), B.tussen(.03, .07), 'breuk', { zonder: 'a', tint: .4, uo: B.rnd() })); } });
  B.blok(x, y, z, dik, h, dik * .85, 'breuk', { zonder: 'o' }); if (B.niv < 2) { B.blok(x, y + h - .1, z, dik + .22, .16, dik * .85 + .22, 'blok', { zonder: '' }); B.cil(x - dik * .18, y + h + .06, z, .13, .34, 6, 'stof', { ...B.kleur('bruin') }); B.cil(x + dik * .18, y + h + .06, z, .13, .28, 6, 'stof', { ...B.kleur('bruin') }); }
}
export function luifel(B: Bouwer, x: number, y: number, z: number, b: number, diep: number, kl: number) {
  const s = B.streep(kl), a: V = [x - b / 2, y, z], c: V = [x + b / 2, y, z], d: V = [x + b / 2, y - .5, z + diep], e: V = [x - b / 2, y - .5, z + diep];
  B.vier(e, d, c, a, 'stof', { ...s, deel: DEEL.doek, w: [.12, .12, 0, 0] }); B.vier(a, c, d, e, 'stof', { uv: [s.uv[3], s.uv[2], s.uv[1], s.uv[0]], deel: DEEL.doek, w: [0, 0, .12, .12] });
  if (B.niv < 2) { const f: V = [e[0], e[1] - .22, e[2]], g: V = [d[0], d[1] - .22, d[2]]; B.vier(f, g, d, e, 'stof', { ...s, deel: DEEL.doek, w: [.2, .2, .12, .12] }); B.vier(g, f, e, d, 'stof', { uv: [s.uv[1], s.uv[0], s.uv[3], s.uv[2]], deel: DEEL.doek, w: [.2, .2, .12, .12] }); if (B.niv === 0) for (const q of [e, d]) B.balk([q[0], q[1], q[2]], [q[0], 0, q[2]], .07, 'balk', { kop: false }); }
}
export function uithangbord(B: Bouwer, x: number, y: number, z: number) {
  B.balk([x, y, z], [x, y, z + 1.05], .07); for (const e of [1, -1]) B.in([x + e * .025, y - .75, z + .6], e * Math.PI / 2, () => B.raam([0, 0, 0], 0, .75, .65, 'bord', { diep: 0 }));
}
export function aanbouw(B: Bouwer, x: number, z: number, b: number, d: number, dak: Laag) {
  const h = 2.1; B.in([x, 0, z], 0, () => { B.blok(0, -1.2, 0, b, h + 1.2, d, 'plank', { zonder: 'ob', tint: .3 }); const m = MAAT[dak]; const o = .3, hb = b / 2 + o, hd = d / 2 + o; B.vier([-hb, h - .1, hd], [hb, h - .1, hd], [hb, h + 1.2, -hd], [-hb, h + 1.2, -hd], dak, { tint: 1, uv: [[0, 0], [2 * hb / m, 0], [2 * hb / m, 2 * hd / m], [0, 2 * hd / m]] }); B.vier([b / 2, h, -d / 2], [-b / 2, h, -d / 2], [-b / 2, h + 1.12, -d / 2], [b / 2, h + 1.12, -d / 2], 'plank'); for (const e of [1, -1]) { const p: V = [e * b / 2, h, d / 2], q: V = [e * b / 2, h, -d / 2], r: V = [e * b / 2, h + 1.12, -d / 2]; if (e > 0) B.drie(p, q, r, 'plank'); else B.drie(q, p, r, 'plank'); } B.raam([0, 0, d / 2], 0, 1.1, 1.9, 'plankdeur'); });
}

const HUIZEN: Record<string, Huis> = {
  // Stand 1: hutten van leem, hout en riet.
  h1a: { b: 6, d: 5, hl: [2.3], nok: 'x', dak: 'riet', dakh: 3.1, wand: ['pleister'], raam: 'luikenDicht', deur: 1, ramen: 3, wolf: .55, over: .55, schoorsteen: null, ver: 3 },
  h1b: { b: 5.4, d: 6.4, hl: [2.4], nok: 'z', dak: 'riet', dakh: 3.3, wand: ['vakwerk'], raam: 'luikenDicht', deur: 0, ramen: 2, over: .5, schoorsteen: [1.2, -1.6], ver: 0, luik: 1, klim: 1 },
  h1c: { b: 6.4, d: 4.8, hl: [2.4], nok: 'x', dak: 'leien', dakh: 2.9, wand: ['plank'], raam: 'luikenDicht', deur: 0, ramen: 3, schoorsteen: [-2.4, 0], schuur: [4.1, -.4, 1.9, 3.6], ver: 3, luik: 1 },
  h1d: { b: 5.6, d: 5.2, hl: [2.3], nok: 'x', dak: 'riet', dakh: 3, wand: ['breuk'], raam: 'luikenDicht', deur: 1, ramen: 2, wolf: .4, over: .5, schoorsteen: [2.1, 0], ver: 1, klim: 3, luik: 1 },
  // Stand 2: vakwerkhuizen met uitkraging.
  h2a: { b: 6, d: 8, hl: [2.7, 2.6], nok: 'z', dak: 'leien', dakh: 4, wand: ['breuk', 'vakwerk'], kraag: .45, schoorsteen: [1.6, -2], ramen: 2, ver: 0, luik: 0, bloem: true, klim: 0, lamp: 1 },
  h2b: { b: 7.4, d: 7, hl: [2.7, 2.6], nok: 'x', dak: 'pannen', dakh: 3.7, wand: ['vakwerk', 'vakwerk'], kraag: .4, kapellen: 2, schoorsteen: [-2.4, -.6], ramen: 3, ver: 0, luik: 1, bloem: true, lamp: -1 },
  h2c: { b: 5.6, d: 8.6, hl: [2.7, 2.6], nok: 'z', dak: 'pannen', dakh: 4.3, wand: ['vakwerk', 'vakwerk'], kraag: .5, winkel: 1, ramen: 2, deur: 1, schoorsteen: [-1.4, -2.4], bord: true, ver: 0, luik: 0, bloem: true, klim: 1, lamp: 1 },
  h2d: { b: 8, d: 6.6, hl: [2.7, 2.5], nok: 'x', dak: 'rood', dakh: 3.6, wand: ['breuk', 'vakwerk'], kraag: .35, kapellen: 1, schoorsteen: [2.8, 0], ramen: 3, deur: 1, raam: 'luikenOpen', ver: 0, bloem: true, klim: 1, lamp: 1 },
  h2e: { b: 6.4, d: 7.4, hl: [2.7, 2.5], nok: 'z', dak: 'leien', dakh: 4.1, wand: ['breuk', 'plank'], kraag: .3, schoorsteen: [1.8, .6], ramen: 2, raam: 'luikenOpen', ver: 3, schuur: [0, -5, 4, 2.6], bloem: true, klim: 3 },
  // Stand 3: burgerhuizen, drie lagen.
  h3a: { b: 6.4, d: 9.6, hl: [3, 2.7, 2.6], nok: 'z', dak: 'leien', dakh: 5, wand: ['breuk', 'vakwerk', 'vakwerk'], kraag: .42, ramen: 3, deur: 0, winkel: 1, schoorsteen: [1.8, -2.6], bord: true, ver: 0, luik: 0, bloem: true, lamp: 1 },
  h3b: { b: 8.6, d: 8.6, hl: [3, 2.7, 2.6], nok: 'x', dak: 'pannen', dakh: 4.6, wand: ['blok', 'vakwerk', 'vakwerk'], kraag: .38, kapellen: 3, ramen: 4, deur: 1, schoorsteen: [-3, 0], ver: 0, luik: 1, bloem: true, klim: 3, lamp: -1 },
  h3c: { b: 6, d: 10, hl: [3, 2.8, 2.6], nok: 'z', dak: 'rood', dakh: 5.2, wand: ['baksteen', 'baksteen', 'vakwerk'], kraag: .25, ramen: 2, deur: 0, schoorsteen: [-1.6, -3], ver: 2, luik: 0, bloem: true, klim: 1, lamp: 1 },
  h3d: { b: 9, d: 8, hl: [3, 2.7, 2.5], nok: 'x', dak: 'leien', dakh: 4.8, wand: ['breuk', 'vakwerk', 'vakwerk'], kraag: .4, kapellen: 2, ramen: 4, deur: 2, winkel: 1, raam: 'luikenOpen', schoorsteen: [3.2, -.4], ver: 0, bloem: true, klim: 1, lamp: 1 },
  // Stand 4: patriciërs, steen.
  h4a: { b: 10, d: 11, hl: [3.4, 3.2, 3], nok: 'x', dak: 'lei', dakh: 5.6, wand: ['blok', 'blok', 'blok'], kapellen: 3, ramen: 4, deur: 1, raam: 'kruis', schoorsteen: [-4, 0], ver: 1, klim: 3, lamp: 1 },
  h4b: { b: 8.6, d: 12, hl: [3.4, 3.2, 3], nok: 'z', dak: 'lei', dakh: 6.4, wand: ['blok', 'baksteen', 'baksteen'], ramen: 3, deur: 1, raam: 'kruis', kapellen: 2, schoorsteen: [2.6, -3], ver: 2, klim: 0, lamp: -1 },
};
for (const [k, h] of Object.entries(HUIZEN)) M(k, B => {
  huis(B, h);
  if (k === 'h4a') { B.draaibank(5, 5.4, [[1.7, -1.5], [1.7, 11.2]], [12, 8, 5][B.niv], 'blok', { tint: .3 }); B.kegel(5, 11.2, 5.4, 1.75, 5); if (B.niv < 2) for (const y of [2, 5.2, 8.4]) B.raam([5, y, 7.1], 0, .7, 1.2, 'kruis'); }
}, { bereik: 5 });
M('schuur1', B => { huis(B, { b: 5, d: 4.2, hl: [2.2], nok: 'x', dak: 'leien', dakh: 2, wand: ['plank'], ramen: 1, deur: 0, ver: 3, schoorsteen: null }); });
M('schuur2', B => { huis(B, { b: 4.2, d: 5.2, hl: [2.4], nok: 'z', dak: 'riet', dakh: 2.4, wand: ['vakwerk'], ramen: 2, deur: 0, raam: 'luikenDicht', ver: 0, schoorsteen: null }); });
M('schuur3', B => { huis(B, { b: 4.4, d: 6, hl: [2.6, 2.2], nok: 'z', dak: 'pannen', dakh: 2.8, wand: ['breuk', 'vakwerk'], kraag: .2, ramen: 2, deur: 0, raam: 'luikenDicht', ver: 0, schoorsteen: [1, 0] }); });

// ─── Ambacht ────────────────────────────────────────────────────────────────────────────────
export const vat = (B: Bouwer, x: number, y: number, z: number, r = .32, h = .85) => { B.draaibank(x, z, B.niv ? [[r, y], [r, y + h]] : [[r * .82, y], [r, y + h * .5], [r * .82, y + h]], B.niv ? 6 : 10, 'plank', { tint: .2 }); B.schijf(x, y + h, z, B.niv ? r : r * .82, B.niv ? 6 : 10, 'plank'); if (!B.niv) for (const t of [.18, .82]) B.draaibank(x, z, [[r * .93, y + h * t - .03], [r * .94, y + h * t + .03]], 10, 'stof', { ...B.kleur('staalDonker') }); };
export const krat = (B: Bouwer, x: number, y: number, z: number, s = .8, rot = 0) => B.in([x, y, z], rot, () => { for (let i = 0; i < 4; i++) B.raam([Math.sin(i * Math.PI / 2) * s / 2, 0, Math.cos(i * Math.PI / 2) * s / 2], i * Math.PI / 2, s, s * .85, 'krat', { diep: 0 }); B.vier([-s / 2, s * .85, s / 2], [s / 2, s * .85, s / 2], [s / 2, s * .85, -s / 2], [-s / 2, s * .85, -s / 2], 'plank'); });
export const stapel = (B: Bouwer, x: number, z: number, L: number, n: number, rot = 0, r = .2) => B.in([x, 0, z], rot, () => { for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) { const zz = (i - (n - j - 1) / 2) * r * 2, y = r + j * r * 1.75; B.balk([-L / 2 + B.tussen(-.1, .1), y, zz], [L / 2 + B.tussen(-.1, .1), y, zz], r * 1.75, 'schors'); } });
M('smidse', B => {
  huis(B, { b: 7, d: 7, hl: [3], nok: 'x', dak: 'leien', dakh: 3.4, wand: ['breuk'], ramen: 3, deur: 0, ver: 1, schoorsteen: null }); schoorsteen(B, -2.2, 0, -2, 7.8, 1.3);
  if (B.niv === 2) return; for (const x of [1.2, 5.6]) B.balk([x, 0, 6.2], [x, 2.6, 6.2], .22); B.vier([.8, 2.5, 6.6], [6, 2.5, 6.6], [6, 3.4, 3.4], [.8, 3.4, 3.4], 'leien', { tint: 1 }); B.vier([.8, 3.36, 3.4], [6, 3.36, 3.4], [6, 2.46, 6.6], [.8, 2.46, 6.6], 'plankgrijs');
  B.blok(2.2, 0, 4.4, 1.2, .9, .9, 'breuk', { zonder: 'o' }); B.blok(2.2, .9, 4.4, .8, .1, .55, 'stof', { ...B.kleur('vuur'), gloed: 1 }); B.blok(4, 0, 5, .4, .6, .4, 'balk', { zonder: 'o' }); B.blok(4, .6, 5, .75, .22, .3, 'stof', { ...B.kleur('staalDonker') }); vat(B, 5.2, 0, 4.2); stapel(B, -5, 1, 2.6, 4, Math.PI / 2, .13);
}, { bereik: 4 });
M('bakkerij', B => {
  huis(B, { b: 7, d: 8, hl: [2.8, 2.5], nok: 'z', dak: 'pannen', dakh: 4, wand: ['breuk', 'vakwerk'], kraag: .3, ramen: 3, deur: 0, winkel: 1, ver: 0, schoorsteen: [2, -2.6], bord: true });
  if (B.niv < 2) B.draaibank(-4.6, -1.6, [[1.7, -1], [1.7, 1], [1.45, 1.8], [.8, 2.35], [0, 2.5]], 10, 'baksteen'); schoorsteen(B, -4.6, 1.6, -2.6, 3.2, .6);
}, { bereik: 4 });
M('weverij', B => {
  huis(B, { b: 9.4, d: 7, hl: [2.8, 2.6], nok: 'x', dak: 'leien', dakh: 3.8, wand: ['breuk', 'vakwerk'], kraag: .3, ramen: 4, deur: 1, kapellen: 2, ver: 0, schoorsteen: [3.6, 0], raam: 'kruis' });
  if (B.niv < 2) for (let i = 0; i < 3; i++) { const z = 5.2 + i * 1.5; for (const x of [-4, 0, 4]) B.balk([x, 0, z], [x, 2.2, z], .1, 'balk', { kop: false }); B.balk([-4, 2.15, z], [4, 2.15, z], .07, 'balk', { kop: false }); for (const [j, x] of [-2, 2].entries()) { const k = B.kleur((['rood', 'blauw', 'goud', 'linnen', 'groen', 'petrol'] as const)[i * 2 + j]); for (const e of [1, -1]) B.vier([x - e * 1.6, .5, z + e * .01], [x + e * 1.6, .5, z + e * .01], [x + e * 1.6, 2.15, z + e * .01], [x - e * 1.6, 2.15, z + e * .01], 'stof', { ...k, deel: DEEL.doek, w: [.35, .35, 0, 0], seg: [4, 2] }); } }
}, { bereik: 4 });
M('brouwerij', B => {
  huis(B, { b: 9, d: 9, hl: [3.2, 2.6], nok: 'x', dak: 'pannen', dakh: 4.4, wand: ['baksteen', 'vakwerk'], kraag: .25, ramen: 3, deur: 1, kapellen: 2, ver: 2, schoorsteen: null, bord: true }); schoorsteen(B, 3, 0, -2, 12, 1.4);
  if (B.niv < 2) { for (let i = 0; i < 5; i++) vat(B, -3.6 + i * .75, 0, 5.5, .34, .9); for (let i = 0; i < 3; i++) vat(B, -3.2 + i * .75, .9, 5.5, .34, .9); }
}, { bereik: 4 });
M('timmerwerf', B => {
  huis(B, { b: 8, d: 6, hl: [3], nok: 'x', dak: 'leien', dakh: 2.8, wand: ['plank'], ramen: 3, deur: 1, ver: 3, schoorsteen: null, raam: 'luikenDicht' });
  if (B.niv < 2) { stapel(B, -3, 5.4, 5, 4, .1, .24); stapel(B, 3.4, 5.2, 4, 3, -.15, .2); for (let i = 0; i < 6; i++) B.blok(5.8, .15 + i * .16, -1 + (i % 2) * .1, .3 + 1.4, .1, 4, 'plank', { zonder: 'o' }); }
}, { bereik: 4 });

// ─── Boerderij en winning ───────────────────────────────────────────────────────────────────
M('boerderij', B => {
  huis(B, { b: 9, d: 6.6, hl: [2.6], nok: 'x', dak: 'riet', dakh: 4.4, wand: ['vakwerk'], ramen: 4, deur: 1, wolf: .45, over: .6, schoorsteen: [2.6, 0], ver: 0 });
  B.in([11, 0, -3], Math.PI / 2, () => { huis(B, { b: 13, d: 8, hl: [3.2], nok: 'x', dak: 'riet', dakh: 5.4, wand: ['plank'], ramen: 0, wolf: .4, over: .7, schoorsteen: null, ver: 3 }); if (B.niv < 2) { B.raam([0, 0, 4], 0, 3.2, 3, 'poort', { diep: .05 }); B.raam([0, 0, -4], Math.PI, 3.2, 3, 'poort', { diep: .05 }); } });
  if (B.niv < 2) { hooiberg(B, -8, -4, 2.1, 3.4); vat(B, 5.6, 0, 3.8); }
}, { bereik: 5 });
export function hooiberg(B: Bouwer, x: number, z: number, r: number, h: number) { if (B.fijn) B.detail(() => hooi(B, x, z, r, h)); else B.draaibank(x, z, [[r * .92, 0], [r, h * .3], [r * .85, h * .6], [r * .4, h * .9], [0, h]], [12, 8, 5][B.niv], 'riet', { tint: 1 }); }
M('hooiberg', B => hooiberg(B, 0, 0, 1.6, 2.8));
M('graanschuur', B => { huis(B, { b: 12, d: 8, hl: [3.6], nok: 'x', dak: 'leien', dakh: 4.8, wand: ['plank'], ramen: 0, ver: 3, schoorsteen: null }); if (B.niv < 2) B.raam([0, 0, 4], 0, 3, 3, 'poort', { diep: .05 }); }, { bereik: 5 });
M('molen', B => {
  const n = [16, 10, 6][B.niv]; B.draaibank(0, 0, [[4.4, -2], [4.2, .6], [3.1, 9.6]], n, 'breuk', { tint: .2 }); B.draaibank(0, 0, [[3.1, 9.6], [3.5, 9.7], [3.5, 9.95], [3, 10]], n, 'balk');
  B.draaibank(0, 0, [[3.05, 10], [2.9, 11], [1.8, 12.9], [0, 13.6]], n, 'leien', { tint: 1 });
  if (B.niv < 2) { B.raam([0, 0, 4.25], 0, 1.4, 2.3, 'beslagdeur', { diep: .12 }); for (const [a, y] of [[1.2, 3.4], [-1.5, 5], [2.8, 6.4], [.3, 7]] as const) { const r = 4.2 - (y - .6) / 9 * 1.1; B.raam([Math.sin(a) * r, y, Math.cos(a) * r], a, .7, 1, 'kruis', { diep: .02 }); } const k = 10; for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2; B.balk([Math.sin(a) * 3.5, 4.4, Math.cos(a) * 3.5], [Math.sin(a) * 5.2, 5, Math.cos(a) * 5.2], .16); } B.draaibank(0, 0, [[3.6, 5], [5.4, 5], [5.4, 5.12], [3.6, 5.12]], n, 'plank'); }
  B.balk([0, 11.3, 1.5], [0, 11.7, 4.3], .5);
}, { bereik: 6 });
M('wieken', B => { // Draait om de z-as; oorsprong = as.
  B.cil(0, -.35, 0, .35, .7, 6, 'balk'); for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), R = (x: number, y: number, z: number): V => [x * c - y * s, x * s + y * c, z], o = { deel: DEEL.wiek };
    B.balk(R(0, 0, .1), R(0, 9.6, .1), .3, 'balk', o); const W = B.niv ? 1 : 1; void W;
    B.vier(R(.1, 1.8, .16), R(1.9, 1.8, .42), R(1.9, 9.5, .3), R(.1, 9.5, .16), 'stof', { ...B.kleur('zeil'), deel: DEEL.wiek }); B.vier(R(1.9, 1.8, .4), R(.1, 1.8, .14), R(.1, 9.5, .14), R(1.9, 9.5, .28), 'stof', { ...B.kleur('zeil'), deel: DEEL.wiek });
    if (B.niv === 0) { for (let k = 0; k < 9; k++) { const y = 1.8 + k * .96; B.balk(R(-.35, y, .15), R(1.95, y, .4), .07, 'balk', { ...o, kop: false }); } B.balk(R(1.92, 1.8, .42), R(1.92, 9.5, .3), .08, 'balk', o); }
  }
}, { grond: false, bereik: 2 });
M('houthakker', B => { huis(B, { b: 5.6, d: 4.8, hl: [2.4], nok: 'x', dak: 'leien', dakh: 2.6, wand: ['plankgrijs'], ramen: 2, deur: 0, ver: 3, schoorsteen: [2, 0], raam: 'luikenDicht' }); if (B.niv < 2) { stapel(B, -5.4, 0, 5, 5, Math.PI / 2, .24); stapel(B, 5.6, 1, 4, 4, Math.PI / 2 + .2, .22); B.cil(0, 0, 4.4, .4, .6, 8, 'schors'); } }, { bereik: 4 });
M('steengroeve', B => {
  huis(B, { b: 5.2, d: 4.4, hl: [2.4], nok: 'x', dak: 'leien', dakh: 2.2, wand: ['breuk'], ramen: 2, deur: 0, ver: 1, schoorsteen: null, raam: 'luikenDicht' }); if (B.niv === 2) return;
  for (let i = 0; i < 16; i++) { const x = B.tussen(-9, 9), z = B.tussen(4, 11), s = B.tussen(.7, 1.5); B.in([x, -.1, z], B.rnd() * 3, () => B.blok(0, 0, 0, s * 1.4, s * .8, s, 'blok', { zonder: 'o', tint: .3 })); }
  B.in([5, 0, 8], .4, () => { for (const e of [1, -1]) { B.balk([e * 1.6, 0, 0], [0, 7, 0], .32); B.balk([e * 1.2, 0, -3], [0, 7, 0], .26); } B.balk([0, 5.6, -2.4], [0, 8.4, 4.6], .3); B.balk([0, 8.2, 4.4], [0, 3, 4.4], .06, 'stof', { ...B.kleur('leer'), kop: false }); B.blok(0, 2.2, 4.4, 1.2, .8, .9, 'blok'); });
}, { bereik: 4 });
M('ijzermijn', B => {
  huis(B, { b: 5.6, d: 5, hl: [2.6], nok: 'x', dak: 'leien', dakh: 2.6, wand: ['breuk'], ramen: 2, deur: 0, ver: 1, schoorsteen: [2, 0], raam: 'luikenDicht' }); if (B.niv === 2) return;
  B.in([-9, 0, 2], .3, () => { B.draaibank(0, -2, [[5.4, -1], [4.8, 1.6], [3.2, 3.6], [0, 4.4]], 9, 'rots'); B.blok(0, 0, 2.6, 3.4, 3, 2.2, 'balk', { zonder: 'oa' }); B.raam([0, 0, 3.75], 0, 2.6, 2.5, 'winkel', { diep: 0 }); });
  for (let i = 0; i < 3; i++) B.draaibank(6 + i * 2.2, 4.4 - i, [[1.4, 0], [.9, .9], [0, 1.5]], 7, 'grind', { tint: 0 }); for (const e of [-.4, .4]) B.balk([-8 + e, .05, 6], [4 + e, .05, 6.4], .1, 'stof', { ...B.kleur('staalDonker') });
}, { bereik: 4 });
M('visserij', B => {
  huis(B, { b: 5.6, d: 5, hl: [2.4], nok: 'x', dak: 'riet', dakh: 2.9, wand: ['plankgrijs'], ramen: 2, deur: 0, ver: 3, schoorsteen: [-2, 0], raam: 'luikenDicht', over: .5 }); if (B.niv === 2) return;
  for (let i = 0; i < 2; i++) { const z = 4 + i * 1.8; for (const x of [-3, 3]) B.balk([x, 0, z], [x, 2, z], .1); B.balk([-3, 1.95, z], [3, 1.95, z], .07); const k = B.kleur('leer'); for (const e of [1, -1]) B.vier([-e * 2.8, .4, z + e * .01], [e * 2.8, .4, z + e * .01], [e * 2.8, 1.95, z + e * .01], [-e * 2.8, 1.95, z + e * .01], 'stof', { ...k, deel: DEEL.doek, w: [.25, .25, 0, 0], seg: [4, 1] }); } vat(B, 3.6, 0, 2.4); vat(B, 4.2, 0, 2.9); krat(B, -3.8, 0, 2.6);
}, { bereik: 4 });
M('schaapskooi', B => { huis(B, { b: 11, d: 6.4, hl: [2], nok: 'x', dak: 'riet', dakh: 3.8, wand: ['plank'], ramen: 0, wolf: .5, over: .7, ver: 3, schoorsteen: null }); if (B.niv < 2) B.raam([0, 0, 3.2], 0, 2.6, 1.9, 'poort', { diep: .04 }); }, { bereik: 4 });

// ─── Voorzieningen ──────────────────────────────────────────────────────────────────────────
M('put', B => { const n = [12, 8, 6][B.niv]; B.draaibank(0, 0, [[1.15, -.5], [1.15, .95], [.85, .95], [.85, .3]], n, 'breuk'); B.schijf(0, .4, 0, .86, n, 'stof', { ...B.kleur('nacht') }); if (B.niv < 2) { for (const e of [1, -1]) B.balk([e * 1.05, .3, 0], [e * 1.05, 2.5, 0], .16); B.balk([-1.05, 1.9, 0], [1.05, 1.9, 0], .16); B.zadel(2.7, 1.9, 2.4, 1, 'x', 'leien', 'plank', { over: .15, kopover: .1, zak: .04, open: true }); B.cil(0, 1, 0, .16, .3, 6, 'plank'); B.balk([0, 1.3, 0], [0, 1.9, 0], .03, 'stof', { ...B.kleur('leer'), kop: false }); } else { B.zadel(2.7, 1.9, 2.4, 1, 'x', 'leien', 'plank', { over: .15, open: true }); for (const e of [1, -1]) B.balk([e * 1.05, .3, 0], [e * 1.05, 2.5, 0], .18, 'balk', { kop: false }); } });
function kraam(B: Bouwer, kl: number, waren: string[]) {
  const b = 3.4, d = 2.2; for (const [x, z, h] of [[-1, 1, 2.03], [1, 1, 2.03], [-1, -1, 2.6], [1, -1, 2.6]]) B.balk([x * b / 2, 0, z * d / 2], [x * b / 2, h, z * d / 2], .1, 'balk', { kop: false }); const s = B.streep(kl), a = b / 2 + .3, z0 = d / 2 + .5, z1 = -d / 2 - .3;
  B.vier([-a, 1.95, z0], [a, 1.95, z0], [a, 2.75, z1], [-a, 2.75, z1], 'stof', { ...s, deel: DEEL.doek, w: [.1, .1, 0, 0], seg: B.niv ? undefined : [4, 2] }); B.vier([a, 1.95, z0], [-a, 1.95, z0], [-a, 2.75, z1], [a, 2.75, z1], 'stof', { uv: [s.uv[1], s.uv[0], s.uv[3], s.uv[2]], deel: DEEL.doek, w: [.1, .1, 0, 0] });
  B.vier([-a, 1.7, z0], [a, 1.7, z0], [a, 1.95, z0], [-a, 1.95, z0], 'stof', { ...s, deel: DEEL.doek, w: [.2, .2, .1, .1] }); B.vier([a, 1.7, z0], [-a, 1.7, z0], [-a, 1.95, z0], [a, 1.95, z0], 'stof', { uv: [s.uv[1], s.uv[0], s.uv[3], s.uv[2]], deel: DEEL.doek, w: [.2, .2, .1, .1] });
  B.blok(0, .72, d / 2 - .4, b, .1, .95, 'plank', { zonder: '' }); if (B.niv < 2) { B.blok(0, 0, d / 2 - .4, b - .1, .72, .8, 'plankgrijs', { zonder: 'ob' }); const nn = 6; for (let i = 0; i < nn; i++) { const x = -b / 2 + .32 + (b - .64) * i / (nn - 1), k = B.kleur(waren[i % waren.length] as 'rood'), z = d / 2 - .4 + (i % 2 ? -.17 : .2); if (!B.niv) B.blok(x, .82, z, .42, .13, .34, 'plank', { zonder: 'o' }); B.draaibank(x, z, [[.17, .93], [.13, 1.0], [0, 1.05]], 6, 'stof', { ...k }); if (!B.niv) for (let q = 0; q < 6; q++) { const a = q * 1.05, r = q ? .11 : 0; B.draaibank(x + Math.cos(a) * r, z + Math.sin(a) * r, [[.03, .97], [.05, 1.01], [0, 1.06]], 4, 'stof', { ...k }); } } krat(B, -b / 2 + .4, 0, -d / 2 + .3, .6, .2); vat(B, b / 2 - .4, 0, -d / 2 + .4, .26, .7); }
}
M('kraam1', B => kraam(B, 0, ['appelgroen', 'pompoen', 'rood', 'stro'])); M('kraam2', B => kraam(B, 1, ['stro', 'lichthout', 'hooi', 'zand'])); M('kraam3', B => kraam(B, 2, ['blauw', 'rood', 'goud', 'linnen'])); M('kraam4', B => kraam(B, 3, ['zilver', 'grijs', 'leiblauw', 'staal']));
M('herberg', B => {
  huis(B, { b: 12, d: 9, hl: [3, 2.7, 2.5], nok: 'x', dak: 'pannen', dakh: 4.8, wand: ['breuk', 'vakwerk', 'vakwerk'], kraag: .35, kapellen: 3, ramen: 5, deur: 2, ver: 0, schoorsteen: [-4.6, 0], bord: true, raam: 'luikenOpen' });
  B.in([8.4, 0, -2.4], 0, () => huis(B, { b: 6, d: 10, hl: [2.8, 2.5], nok: 'z', dak: 'pannen', dakh: 3.8, wand: ['breuk', 'vakwerk'], kraag: .25, ramen: 2, deur: 1, ver: 0, schoorsteen: [1.5, -2] })); if (B.niv < 2) for (let i = 0; i < 3; i++) { vat(B, -5 + i * .8, 0, 5.6); }
}, { bereik: 5 });

function steunbeer(B: Bouwer, x: number, z: number, h: number, dx: number, dz: number) { B.blok(x + dx * .45, -1.5, z + dz * .45, dx ? 1.3 : .9, h * .55 + 1.5, dz ? 1.3 : .9, 'blok', { zonder: 'o', tint: .2 }); B.blok(x + dx * .2, h * .55, z + dz * .2, .8, h * .35, .8, 'blok', { zonder: 'o', tint: .2 }); if (B.niv === 0) B.draaibank(x + dx * .2, z + dz * .2, [[.5, h * .9], [0, h * .9 + 1.6]], 4, 'blok'); }
export function schip(B: Bouwer, b: number, L: number, h: number, dakh: number, steen: Laag, dak: Laag, beren: boolean, rh: number) {
  if (streek(B, STREEK.schip ? v => STREEK.schip!(B, v, b, L, h, dakh, steen, beren, rh) : null)) return; void dak;
  for (const [a, c] of rechthoek(b, L, -1.8)) { const l = len(min(c, a)); B.vier(a, c, [c[0], h, c[2]], [a[0], h, a[2]], steen, { tint: .25, seg: B.niv ? undefined : [Math.max(2, Math.round(l / 3)), 3] }); }
  B.zadel(b, L, h, dakh, 'z', dak, steen, { over: .4, kopover: .15, zak: 0, tint: 1 }); const n = Math.max(2, Math.round(L / 4)); for (let i = 0; i < n; i++) { const z = -L / 2 + (i + .5) * L / n; for (const e of [1, -1]) if (B.niv < 2) { B.raam([e * b / 2, h * .25, z], e * Math.PI / 2, Math.min(2, L / n * .5), rh, 'gotisch', { diep: .04 }); if (beren && i < n - 1) steunbeer(B, e * b / 2, z + L / n / 2, h, e, 0); } }
}
export function toren(B: Bouwer, x: number, z: number, b: number, h: number, steen: Laag, spits: number, dak: Laag, klok = true) {
  if (streek(B, STREEK.toren ? v => STREEK.toren!(B, v, x, z, b, h, steen, spits, klok) : null)) return;
  B.in([x, 0, z], 0, () => { for (const [a, c] of rechthoek(b, b, -1.8)) B.vier(a, c, [c[0], h, c[2]], [a[0], h, a[2]], steen, { tint: .25, seg: B.niv ? undefined : [2, 6] }); if (B.niv < 2) { for (const y of [h * .36, h * .68, h - .3]) B.blok(0, y, 0, b + .4, .35, b + .4, 'blok', { zonder: '' }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; B.raam([Math.sin(a) * b / 2, h * .74, Math.cos(a) * b / 2], a, b * .46, h * .2, klok ? 'gotisch' : 'kruis', { diep: .05 }); if (i !== 2) B.raam([Math.sin(a) * b / 2, h * .46, Math.cos(a) * b / 2], a, b * .3, h * .13, 'gotisch', { diep: .05 }); } for (const [ex, ez] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { B.blok(ex * b / 2, -1.5, ez * b / 2, .9, h * .7 + 1.5, .9, 'blok', { zonder: 'o' }); if (B.niv === 0) B.draaibank(ex * b / 2, ez * b / 2, [[.55, h], [.5, h + .8], [0, h + 3]], 4, 'blok'); } }
    B.draaibank(0, 0, [[b * .72, h], [b * .62, h + spits * .06], [0, h + spits]], [8, 8, 4][B.niv], dak, { tint: 1 }); if (B.niv < 2) { B.balk([0, h + spits - .4, 0], [0, h + spits + 1.8, 0], .1, 'stof', { ...B.kleur('goud') }); B.balk([-.5, h + spits + 1.1, 0], [.5, h + spits + 1.1, 0], .1, 'stof', { ...B.kleur('goud') }); } });
}
M('kapel', B => { schip(B, 6.4, 11, 5, 4.4, 'breuk', 'leien', false, 2.4); B.raam([0, 0, 5.5], 0, 1.7, 2.7, 'beslagdeur', { diep: .06 }); B.raam([0, 4.6, 5.5], 0, 1.4, 1.4, 'roos', { diep: .05 }); B.blok(0, 8.6, 4, 1.5, 2, 1.5, 'plank', { zonder: 'ob' }); B.draaibank(0, 4, [[1.2, 10.6], [0, 13.6]], B.niv < 2 ? 4 : 4, 'leien', { tint: 1 }); }, { bereik: 5 });
M('kerk', B => {
  schip(B, 10, 22, 9.5, 7, 'breuk', 'lei', true, 5); B.in([0, 0, -13], 0, () => { B.draaibank(0, 2, [[5, -1.8], [5, 8.5]], [10, 8, 5][B.niv], 'breuk', { van: Math.PI / 2, tot: Math.PI * 1.5, tint: .25 }); B.draaibank(0, 2, [[5.4, 8.4], [0, 13]], [10, 8, 5][B.niv], 'lei', { van: Math.PI / 2, tot: Math.PI * 1.5, tint: 1 }); });
  toren(B, 0, 13.4, 6.4, 22, 'breuk', 17, 'lei'); B.raam([0, 0, 16.6], 0, 2.6, 4, 'poort', { diep: .08 }); if (B.niv < 2) B.raam([0, 5.4, 16.6], 0, 2.4, 2.4, 'roos', { diep: .06 }); if (B.niv === 0) for (const e of [1, -1]) B.balk([e * 1.6, 0, 16.8], [e * 1.6, 4.2, 16.8], .4, 'blok');
}, { bereik: 8 });
M('kathedraal', B => {
  schip(B, 14, 44, 18, 10, 'blok', 'lei', true, 10); for (const e of [1, -1]) B.in([e * 10, 0, 2], 0, () => { for (const [a, c] of rechthoek(7, 34, -1.8)) B.vier(a, c, [c[0], 8, c[2]], [a[0], 8, a[2]], 'blok', { tint: .25, seg: B.niv ? undefined : [6, 2] }); const m = MAAT.lei; const A: V = [e * 3.9, 7.9, 17.3], Bb: V = [e * 3.9, 7.9, -17.3], C: V = [-e * 3.5, 12, -17.3], D: V = [-e * 3.5, 12, 17.3]; if (e > 0) B.vier(A, Bb, C, D, 'lei', { tint: 1, uv: [[0, 0], [34 / m, 0], [34 / m, 8 / m], [0, 8 / m]] }); else B.vier(Bb, A, D, C, 'lei', { tint: 1, uv: [[0, 0], [34 / m, 0], [34 / m, 8 / m], [0, 8 / m]] }); if (B.niv < 2) for (let i = 0; i < 7; i++) B.raam([e * 3.5, 1.6, -14 + i * 4.7], e * Math.PI / 2, 1.9, 4.6, 'gotisch', { diep: .04 }); });
  if (B.niv < 2) for (const e of [1, -1]) for (let i = 0; i < 8; i++) { const z = -14 + i * 4.7 - 2.3; B.balk([e * 13.8, 9, z], [e * 7.2, 15, z], .6, 'blok'); B.blok(e * 14, -1.5, z, 1.4, 12.5, 1.1, 'blok', { zonder: 'o' }); if (B.niv === 0) B.draaibank(e * 14, z, [[.7, 11], [0, 14]], 4, 'blok'); }
  B.in([0, 0, -4], Math.PI / 2, () => schip(B, 13, 38, 18, 9.6, 'blok', 'lei', false, 9)); B.draaibank(0, -22, [[7, -1.8], [7, 17]], [12, 8, 5][B.niv], 'blok', { van: Math.PI / 2, tot: Math.PI * 1.5, tint: .25 }); B.draaibank(0, -22, [[7.5, 16.9], [0, 26]], [12, 8, 5][B.niv], 'lei', { van: Math.PI / 2, tot: Math.PI * 1.5, tint: 1 });
  for (const e of [1, -1]) toren(B, e * 8.6, 25, 8.4, 38, 'blok', 24, 'lei'); toren(B, 0, -4, 5.4, 34, 'blok', 26, 'lei'); B.raam([0, 0, 22.2], 0, 4.4, 6.4, 'poort', { diep: .1 }); B.raam([0, 9, 22.2], 0, 6.6, 6.6, 'roos', { diep: .08 });
}, { bereik: 12 });
M('raadhuis', B => {
  huis(B, { b: 16, d: 11, hl: [4, 3.6, 3], nok: 'x', dak: 'lei', dakh: 6, wand: ['blok', 'blok', 'vakwerk'], kapellen: 5, ramen: 7, deur: 3, raam: 'kruis', ver: 1, schoorsteen: [-6.6, 0] }); toren(B, 0, 2, 5, 17, 'blok', 12, 'lei');
  if (B.niv < 2) { for (let i = 0; i < 8; i++) B.balk([-7 + i * 2, 0, 7.6], [-7 + i * 2, 3.2, 7.6], .45, 'blok'); B.blok(0, 3.2, 6.6, 15.6, .5, 2.6, 'blok', { zonder: '' }); B.in([0, 3.7, 0], 0, () => B.kantelen([[-7.8, 0, 7.8], [7.8, 0, 7.8]], .25, .9, 'blok', { stap: 1 })); }
}, { bereik: 6 });
M('hospitaal', B => { huis(B, { b: 14, d: 8.6, hl: [3.2, 2.8], nok: 'x', dak: 'pannen', dakh: 4.6, wand: ['breuk', 'pleister'], ramen: 6, deur: 2, raam: 'kruis', kapellen: 3, ver: 1, schoorsteen: [5.6, 0] }); B.in([-5, 0, -8], 0, () => schip(B, 6, 9, 5, 3.6, 'breuk', 'pannen', false, 2.4)); }, { bereik: 5 });
M('school', B => { huis(B, { b: 10, d: 8, hl: [3, 2.7], nok: 'x', dak: 'pannen', dakh: 4.2, wand: ['baksteen', 'baksteen'], ramen: 4, deur: 1, raam: 'kruis', kapellen: 2, ver: 2, schoorsteen: [4, 0] }); if (B.niv < 2) { const y = B.stijl ? B.nok - .8 : 9.4; B.blok(0, y, 0, 1.4, 1.6, 1.4, 'plank', { zonder: 'ob' }); B.draaibank(0, 0, [[1.2, y + 1.6], [0, y + 3.6]], 4, 'lei', { tint: 1 }); } }, { bereik: 5 });
M('universiteit', B => {
  for (const [x, z, r, L] of [[0, 14, 0, 34], [0, -14, Math.PI, 34], [14, 0, Math.PI / 2, 18], [-14, 0, -Math.PI / 2, 18]] as const) B.in([x, 0, z], r, () => { huis(B, { b: L, d: 8, hl: [4, 3.4], nok: 'x', dak: 'lei', dakh: 4.8, wand: ['blok', 'blok'], ramen: Math.round(L / 3), deur: Math.round(L / 6), raam: 'kruis', kapellen: Math.round(L / 6), ver: 1, schoorsteen: [L / 2 - 2, 0] }); if (B.niv < 2) for (let i = 0; i < Math.round(L / 2.4); i++) B.raam([-L / 2 + 1.2 + i * 2.4, .3, -4], Math.PI, 1.8, 3.2, 'gotisch', { diep: .05 }); });
  toren(B, 0, 16, 6.4, 22, 'blok', 12, 'lei', false); for (const [x, z] of [[17, 17], [-17, 17], [17, -17], [-17, -17]]) { B.draaibank(x, z, [[2.4, -1.8], [2.4, 12]], [12, 8, 5][B.niv], 'blok'); B.kegel(x, 12, z, 2.45, 6); } B.raam([0, 0, 19.3], 0, 3, 4.2, 'poort', { diep: .1 });
}, { bereik: 8 });
M('kazerne', B => {
  huis(B, { b: 16, d: 8, hl: [3.2, 2.8], nok: 'x', dak: 'leien', dakh: 4.2, wand: ['breuk', 'breuk'], ramen: 6, deur: 2, raam: 'kruis', ver: 1, schoorsteen: [-6, 0] }); torenVierkant(B, 10, 0, 5, 11, 'breuk'); if (B.niv < 2) for (let i = 0; i < 4; i++) { const x = -6 + i * 3; B.balk([x, 0, 8], [x, 1.9, 8], .14); B.balk([x - .6, 1.35, 8], [x + .6, 1.35, 8], .1); B.draaibank(x, 8, [[.24, .7], [.3, 1.2], [.2, 1.6], [0, 1.9]], 6, 'riet'); }
}, { bereik: 5 });
export function torenVierkant(B: Bouwer, x: number, z: number, b: number, h: number, steen: Laag, dak = false) {
  if (steen !== 'plank' && streek(B, STREEK.vierkant ? v => STREEK.vierkant!(B, v, x, z, b, h, steen, dak) : null)) return;
  B.in([x, 0, z], 0, () => { for (const [a, c] of rechthoek(b, b, -3)) B.vier(a, c, [c[0], h, c[2]], [a[0], h, a[2]], steen, { tint: .2, seg: B.niv ? undefined : [2, 5] }); const e = b + .9; if (B.niv < 2) { for (let i = 0; i < 4; i++) { const n = Math.round(b / 1.1), a = i * Math.PI / 2; B.in([Math.sin(a) * b / 2, h - .7, Math.cos(a) * b / 2], a, () => { for (let k = 0; k < n; k++) B.blok(-b / 2 + (k + .5) * b / n, 0, .2, .35, .7, .45, 'blok', { zonder: 'ab' }); }); B.raam([Math.sin(a) * b / 2, h * .62, Math.cos(a) * b / 2], a, .8, 1.5, 'schietgat', { diep: .03 }); B.raam([Math.sin(a) * b / 2, h * .32, Math.cos(a) * b / 2], a, .8, 1.5, 'schietgat', { diep: .03 }); } }
    B.blok(0, h, 0, e, .5, e, steen, { zonder: '', top: 'grind' }); const q = e / 2 - .22; B.in([0, h + .5, 0], 0, () => B.kantelen([[-q, 0, q], [q, 0, q], [q, 0, -q], [-q, 0, -q]], .45, 1.7, steen, { stap: 1.6, dicht: true })); if (dak) B.schild(b - .6, b - .6, h + 1.4, b * .85, 0, 'lei', { over: .1 }); });
}
M('wachttoren', B => { torenVierkant(B, 0, 0, 5.4, 13, 'breuk', true); B.raam([0, 0, 2.7], 0, 1.3, 2.2, 'beslagdeur', { diep: .06 }); }, { bereik: 6 });
M('pakhuis', B => { huis(B, { b: 9, d: 14, hl: [3.4, 3, 2.8], nok: 'z', dak: 'pannen', dakh: 5.4, wand: ['breuk', 'plank', 'plank'], ramen: 3, deur: 1, raam: 'luikenDicht', poort: 'deur', ver: 3, schoorsteen: null }); if (B.niv < 2) { B.raam([0, 0, 7], 0, 2.6, 2.9, 'poort', { diep: .08 }); const y = B.stijl === 3 ? B.nok - 2.6 : B.stijl ? B.nok - 1.6 : 13.6; B.balk([0, y, 7], [0, y, 9.2], .24); B.balk([0, y - .1, 8.9], [0, y - 5.6, 8.9], .05, 'stof', { ...B.kleur('leer'), kop: false }); krat(B, -3.4, 0, 8.2, 1); krat(B, -2.3, 0, 8.4, .8, .3); krat(B, -3.2, .85, 8.2, .7, .5); vat(B, 3, 0, 8); vat(B, 3.7, 0, 8.3); } }, { bereik: 5 });
M('haven', B => { // Handelskade: +z = water.
  B.blok(0, -3, 7, 26, 3.35, 8, 'plank', { zonder: 'o' }); if (B.niv < 2) for (let i = 0; i < 9; i++) { B.cil(-12 + i * 3, -4, 11.1, .2, 5, 6, 'schors'); } B.in([-7, 0, -3], 0, () => huis(B, { b: 10, d: 11, hl: [3.4, 3], nok: 'z', dak: 'pannen', dakh: 5, wand: ['breuk', 'plank'], ramen: 3, deur: 1, raam: 'luikenDicht', ver: 3, schoorsteen: null })); B.in([5, 0, -3], 0, () => huis(B, { b: 9, d: 9, hl: [3, 2.8], nok: 'x', dak: 'leien', dakh: 4, wand: ['breuk', 'vakwerk'], kraag: .3, ramen: 3, deur: 1, ver: 0, schoorsteen: [3, 0] }));
  if (B.niv === 2) return; B.in([9, .35, 8], 0, () => { B.cil(0, 0, 0, 1.6, 3.4, 8, 'plankgrijs'); B.balk([0, 3, 0], [0, 7.5, 0], .4); B.balk([0, 6.6, -2], [0, 8.6, 6], .34); B.balk([0, 7.4, 0], [0, 8.2, 5], .1); B.balk([0, 8.4, 5.6], [0, 3, 5.6], .06, 'stof', { ...B.kleur('leer'), kop: false }); krat(B, 0, 2.2, 5.6, .9); });
  for (let i = 0; i < 7; i++) krat(B, -9 + (i % 4) * 1.2 + B.tussen(-.2, .2), .35 + (i > 3 ? .8 : 0), 6 + B.tussen(-.2, .2), .95, B.rnd()); for (let i = 0; i < 6; i++) vat(B, 1 + (i % 3) * .8, .35, 6 + (i > 2 ? .9 : 0));
}, { bereik: 5 });


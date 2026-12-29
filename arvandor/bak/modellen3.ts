import { DEEL } from '../src/render/lagen';
import type { Bouwer, V } from './bouwer';
import { M } from './modellen';
import { stadspoort } from './modellen2';

// Latere modellen staan achteraan, zodat het zaad (en dus de vorm) van alle eerdere gelijk blijft.
M('stadspoortopen', stadspoort(true), { bereik: 6 });

// ─── Achtererven ─────────────────────────────────────────────────────────────────────────────
/** Moestuin: een bak van planken met rijen kool en prei. */
M('moestuin', B => {
  for (const e of [1, -1]) { B.blok(0, -.2, e * 1, 3.2, .42, .07, 'plankgrijs', { zonder: 'o' }); B.blok(e * 1.57, -.2, 0, .07, .42, 1.95, 'plankgrijs', { zonder: 'o' }); } B.vier([-1.55, .15, 1], [1.55, .15, 1], [1.55, .15, -1], [-1.55, .15, -1], 'aarde', { tint: 0 }); if (B.niv === 2) return;
  const dub = (a: V, b: V, c: V, d: V, kl: Parameters<Bouwer['kleur']>[0]) => { B.vier(a, b, c, d, 'stof', { ...B.kleur(kl) }); B.vier(b, a, d, c, 'stof', { ...B.kleur(kl) }); }; // blad heeft twee kanten
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const x = -1.2 + r * .8 + B.tussen(-.06, .06), z = -.78 + i * .31, s = B.tussen(.75, 1.15); if (r % 2) { if (B.niv) { B.blok(x, .15, z, .06, .4 * s, .06, 'stof', { ...B.kleur('appelgroen'), zonder: 'o' }); continue; } for (let k = 0; k < 4; k++) { const a = k * 1.57 + i, c = Math.cos(a), t = Math.sin(a); dub([x - t * .03, .15, z + c * .03], [x + t * .03, .15, z - c * .03], [x + t * .02 + c * .2, .15 + .42 * s, z - c * .02 + t * .2], [x - t * .02 + c * .2, .15 + .42 * s, z + c * .02 + t * .2], k % 2 ? 'appelgroen' : 'blad'); } }
    else { const n = B.niv ? 4 : 7; B.draaibank(x, z, [[.03, .15], [.17 * s, .24], [.15 * s, .36], [0, .42]], n, 'stof', { ...B.kleur('blad') }); if (!B.niv) for (let k = 0; k < 6; k++) { const a = k * 1.047 + r + i, c = Math.cos(a), t = Math.sin(a), q = .3 * s; dub([x + c * .08 - t * .09, .2, z + t * .08 + c * .09], [x + c * .08 + t * .09, .2, z + t * .08 - c * .09], [x + c * q + t * .1, .3, z + t * q - c * .1], [x + c * q - t * .1, .3, z + t * q + c * .1], k % 3 ? 'blad' : 'groen'); } } }
}, { bereik: 1.5 });
/** Waslijn met lakens en een hemd. */
M('waslijn', B => {
  for (const e of [1, -1]) { B.balk([e * 1.9, -.2, 0], [e * 1.9, 2.05, 0], .1); if (B.niv < 2) B.balk([e * 1.9, 1.7, 0], [e * 2.45, 0, 0], .07, 'balk', { kop: false }); } if (B.niv < 2) B.balk([-1.9, 1.95, 0], [1.9, 1.95, 0], .025, 'stof', { ...B.kleur('zeil'), kop: false });
  for (const [x, b, h, kl] of [[-1.15, 1.1, 1.15, 'wit'], [.05, .8, .85, 'linnen'], [.95, .7, .95, 'leiblauw']] as const) for (const e of [1, -1]) B.vier([x - e * b / 2, 1.94 - h, e * .003], [x + e * b / 2, 1.94 - h, e * .003], [x + e * b / 2, 1.96, e * .003], [x - e * b / 2, 1.96, e * .003], 'stof', { ...B.kleur(kl), deel: DEEL.doek, w: [.3, .3, 0, 0], seg: B.niv ? [1, 1] : [4, 4] });
}, { bereik: 1.5 });
/** Kippenhok met een ren van wilgentenen. */
M('kippenhok', B => {
  B.blok(-.8, .25, 0, 1.2, .9, 1.1, 'plank', { zonder: 'b', tint: .3 }); for (const [x, z] of [[-1.3, .45], [-.3, .45], [-1.3, -.45], [-.3, -.45]]) B.blok(x, -.2, z, .09, .5, .09, 'balk', { zonder: 'ob' }); B.zadel(1.2, 1.1, 1.15, .5, 'x', 'leien', 'plank', { over: .16, kopover: .14, zak: 0, c: [-.8, 0] }); if (B.niv === 2) return;
  B.blok(-.19, .32, 0, .02, .42, .34, 'stof', { ...B.kleur('nacht'), zonder: 'ol' }); B.balk([-.2, .3, 0], [.55, 0, 0], .2, 'plank', { dik2: .04 });
  for (let i = 0; i < 9; i++) { const x = -.1 + i * .22; for (const z of [.95, -.95]) B.balk([x, -.1, z], [x + .02, .62, z], .045, 'schors', { kop: false }); } for (let i = 0; i < 8; i++) B.balk([1.72, -.1, -.85 + i * .24], [1.72, .6, -.85 + i * .24], .045, 'schors', { kop: false }); for (const y of [.18, .46]) { for (const z of [.95, -.95]) B.balk([-.15, y, z], [1.74, y, z], .04, 'schors', { kop: false }); B.balk([1.72, y, -.95], [1.72, y, .95], .04, 'schors', { kop: false }); }
  for (const [x, z, a, kl] of [[.9, .3, .6, 'wit'], [1.2, -.4, 2.4, 'bruinrood'], [.5, -.5, 4, 'roestrood']] as const) B.in([x, 0, z], a, () => { B.draaibank(0, 0, [[.01, .1], [.09, .16], [.1, .24], [.02, .31]], B.niv ? 4 : 6, 'stof', { ...B.kleur(kl) }); B.balk([0, .26, .05], [0, .4, .11], .06, 'stof', { ...B.kleur(kl) }); B.blok(0, .4, .11, .02, .05, .06, 'stof', { ...B.kleur('rood') }); B.balk([0, .25, -.06], [0, .36, -.17], .07, 'stof', { ...B.kleur(kl) }); for (const e of [1, -1]) B.blok(e * .03, 0, 0, .012, .12, .012, 'stof', { ...B.kleur('goud'), zonder: 'ob' }); });
}, { bereik: 1.5 });
/** Haardhout onder een afdakje. */
M('haardhout', B => {
  for (const x of [-1.2, 1.2]) for (const z of [.4, -.4]) B.balk([x, -.2, z], [x, z > 0 ? 1.45 : 1.75, z], .09, 'balk', { kop: false }); B.vier([-1.45, 1.36, .65], [1.45, 1.36, .65], [1.45, 1.86, -.6], [-1.45, 1.86, -.6], 'leien', { tint: 1 }); B.vier([1.45, 1.32, .65], [-1.45, 1.32, .65], [-1.45, 1.82, -.6], [1.45, 1.82, -.6], 'plankgrijs'); B.vier([-1.45, 1.32, .65], [1.45, 1.32, .65], [1.45, 1.36, .65], [-1.45, 1.36, .65], 'plankgrijs');
  if (B.niv) { B.blok(0, 0, 0, 2.2, 1.05, .62, 'schors', { zonder: 'o' }); return; } B.blok(0, 0, 0, 2.2, 1, .5, 'schors', { zonder: 'o' }); for (let j = 0; j < 7; j++) for (let i = 0; i < 14; i++) { const r = B.tussen(.055, .085), x = -1.03 + i * .158 + (j % 2) * .07, y = .08 + j * .15; for (const e of [1, -1]) B.in([x, y, e * .25], e > 0 ? 0 : Math.PI, () => { const z = B.tussen(.05, .12), p = (k: number): V => { const a = k / 5 * 6.283 + i; return [Math.cos(a) * r, Math.sin(a) * r, z]; }; for (let k = 0; k < 5; k++) { const q = p(k), t = p(k + 1); B.vier([q[0], q[1], 0], [t[0], t[1], 0], t, q, 'schors'); B.drie([0, 0, z], q, t, 'stof', { ...B.kleur(i % 3 ? 'lichthout' : 'leer') }); } }); }
}, { bereik: 1.5 });

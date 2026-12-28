import { Bouwer, O } from './bouwer';
import { M } from './modellen';
import { TUIG } from '../src/render/lagen';

// ─── Ophaalbrug: één klap met portaal, balans en contragewicht. Scharnier in de oorsprong, de klap wijst naar +z ───
const klap = (L: number, W: number, H: number) => (B: Bouwer) => {
  for (const e of [1, -1]) { B.balk([e * (W + .22), -3.2, -.1], [e * (W + .22), H + .5, -.1], .42, 'balk'); if (B.niv < 2) { B.balk([e * (W + .22), H * .62, -.1], [e * (W * .45), H + .1, -.1], .2, 'balk', { kop: false }); B.balk([e * (W + .22), .3, -2.6], [e * (W + .22), H * .6, -.1], .24, 'balk', { kop: false }); } } B.balk([-W - .7, H + .1, -.1], [W + .7, H + .1, -.1], .38, 'balk');
  const d: O = { deel: TUIG.arm, w: .02 }; B.vier([-W, .05, .05], [-W, .05, L], [W, .05, L], [W, .05, .05], 'plank', { uv: [[0, 0], [0, L / 1.7], [W * 2 / 1.7, L / 1.7], [W * 2 / 1.7, 0]], ...d }); B.vier([W, -.22, .05], [W, -.22, L], [-W, -.22, L], [-W, -.22, .05], 'plankgrijs', d); for (const e of [1, -1]) { B.balk([e * W, -.08, .05], [e * W, -.08, L], .36, 'balk', d); if (B.niv < 2) { B.balk([e * (W - .08), 1, .25], [e * (W - .08), 1, L - .2], .12, 'balk', { ...d, kop: false }); for (let i = 0; i < 4; i++) { const z = .3 + (L - .6) * i / 3; B.balk([e * (W - .08), 0, z], [e * (W - .08), 1.05, z], .13, 'balk', { ...d, kop: false }); } } } B.balk([-W - .1, -.08, L - .16], [W + .1, -.08, L - .16], .34, 'balk', d); if (B.niv < 2) for (const z of [L * .33, L * .66]) B.balk([-W, -.3, z], [W, -.3, z], .2, 'balk', { ...d, kop: false });
  const a: O = { deel: TUIG.arm, w: 4 * Math.min(1, H / 4) }; for (const e of [1, -1]) B.balk([e * (W + .22), H + .55, -L * .52], [e * (W + .22), H + .55, L - .5], .34, 'balk', { ...a, dik2: .2 }); B.balk([-W - .3, H + .55, -L * .3], [W + .3, H + .55, -L * .3], .22, 'balk', a); B.blok(0, H + .1, -L * .5, W * 1.7, .9, .9, 'balk', { ...a, zonder: '' });
};
M('t-klap', klap(9.02, 3.5, 4), { bereik: 3, grond: false }); M('t-klapstad', klap(6.92, 3.1, 4), { bereik: 3, grond: false }); M('t-klaphout', klap(6.92, 1.95, 4), { bereik: 3, grond: false });
/** Ketting van de balansarm naar de klap, een meter lang; wordt op maat gezet. */
M('t-ketting', B => { const n = B.niv ? 1 : 9; for (let i = 0; i < n; i++) B.balk([i % 2 ? .035 : -.035, i / n * 4.5, 0], [i % 2 ? -.035 : .035, (i + 1) / n * 4.5, 0], .07, 'stof', { ...B.kleur('staalDonker'), kop: false }); }, { bereik: .5, grond: false });

import { clamp, smoothstep } from './math';
import { hash01 } from './rng';

// ════════════════════════════════════════════════════════════════════════════════════
// WEER: buien trekken over, in de herfst vaker dan in de zomer. Het weer volgt helemaal uit de
// tijd en het jaargetijde, dus er hoeft niets bewaard te worden. Alleen voor oog en oor: het
// verandert niets aan oogst of oorlog (daarvoor zijn er de gebeurtenissen).
// ════════════════════════════════════════════════════════════════════════════════════

export interface Weer { bewolkt: number; regen: number; /** Hoe nat straten en daken zijn; droogt na een bui langzaam op. */ nat: number; wind: number; /** Trekt er onweer over? */ onweer: number }
export const HELDER: Weer = { bewolkt: 0, regen: 0, nat: 0, wind: .25, onweer: 0 };
export const WEERSOORTEN: Record<string, Weer> = { helder: HELDER, bewolkt: { bewolkt: .8, regen: 0, nat: 0, wind: .4, onweer: 0 }, regen: { bewolkt: 1, regen: .8, nat: 1, wind: .55, onweer: 0 }, onweer: { bewolkt: 1, regen: 1, nat: 1, wind: .9, onweer: 1 } };

const golf = (t: number, z: number) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash01(i, z, 61) * (1 - u) + hash01(i + 1, z, 61) * u; };
/** Zo ver staat een front (0-1); hoog is slecht weer. */
const front = (t: number, z: number) => golf(t / 78, z) * .64 + golf(t / 31, z + 7) * .36;
/** Vanaf welk front het regent: in november het vaakst, in juni het minst. */
export const grens = (jaarT: number) => .655 - .075 * Math.cos((jaarT - .86) * 6.2832);
const bui = (t: number, z: number, g: number) => smoothstep(g, g + .11, front(t, z));
/** Het weer na `t` seconden spelen. De eerste anderhalve minuut is het altijd mooi. */
export function weerOp(t: number, zaad: number, jaarT: number): Weer {
  const g = grens(jaarT), in_ = smoothstep(70, 120, t), f = front(t, zaad), regen = bui(t, zaad, g) * in_; let nat = regen; for (let k = 1; k <= 6; k++) nat = Math.max(nat, bui(t - k * 7, zaad, g) * smoothstep(70, 120, t - k * 7) * (1 - k / 7));
  const zomer = smoothstep(.34, .46, jaarT) * (1 - smoothstep(.66, .76, jaarT)); return { bewolkt: smoothstep(g - .17, g + .02, f) * in_, regen, nat: clamp(nat * 1.25, 0, 1), wind: clamp(.18 + f * .5 + regen * .3, 0, 1), onweer: regen > .55 && hash01(Math.floor(t / 78), zaad, 62) < .22 + zomer * .55 ? smoothstep(.55, .8, regen) : 0 };
}

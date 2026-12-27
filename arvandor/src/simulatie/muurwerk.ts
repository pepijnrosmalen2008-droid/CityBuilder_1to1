import { dist2, lerp } from '../core/math';
import type { Muur, Wereld } from './wereld';

/** Eén bouwdeel van een muur, zoals het in beeld staat en op het slagveld kapot kan. */
export interface MuurModule { sleutel: string; model: 'muur' | 'muurtoren1' | 'muurtoren2' | 'stadspoort'; x: number; z: number; rot: number; b: number }
export function muurModules(w: Wereld, m: Muur): MuurModule[] {
  const D = w.muurDelen(m), uit: MuurModule[] = [], zet = (model: MuurModule['model'], x: number, z: number, rot: number, b: number) => uit.push({ sleutel: `${m.id}:${uit.length}`, model, x, z, rot, b });
  for (const s of D.stukken) { const L = dist2(s.a, s.b), n = Math.max(1, Math.ceil(L / 7.9)), rot = Math.atan2(-(s.b.z - s.a.z), s.b.x - s.a.x), om = w.muurBuiten(m, s.a, s.b); for (let i = 0; i < n; i++) { const t = (i + .5) / n; zet('muur', lerp(s.a.x, s.b.x, t), lerp(s.a.z, s.b.z, t), rot + om, L / n); } }
  D.torens.forEach((p, i) => zet(i % 3 ? 'muurtoren1' : 'muurtoren2', p.x, p.z, 0, 7)); for (const p of D.poorten) zet('stadspoort', p.x, p.z, p.rot, 13); return uit;
}

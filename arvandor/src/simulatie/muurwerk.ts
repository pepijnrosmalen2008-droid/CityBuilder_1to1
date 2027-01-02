import { dist2, lerp } from '../core/math';
import type { Muur, Wereld } from './wereld';

/** Eén bouwdeel van een muur, zoals het in beeld staat en op het slagveld kapot kan. */
export interface MuurModule { sleutel: string; soort: 'muur' | 'toren' | 'poort'; model: 'muur' | 'muurtoren1' | 'muurtoren2' | 'stadspoort' | 'palissade' | 'palissadekort' | 'palissadetoren' | 'palissadehoek' | 'palissadepoort'; /** Van boomstammen. */ hout: boolean; x: number; z: number; rot: number; b: number }
export function muurModules(w: Wereld, m: Muur): MuurModule[] {
  const D = w.muurDelen(m), uit: MuurModule[] = [], h = !!m.hout, zet = (soort: MuurModule['soort'], model: MuurModule['model'], x: number, z: number, rot: number, b: number) => uit.push({ sleutel: `${m.id}:${uit.length}`, soort, model, hout: h, x, z, rot, b });
  /* stammen schuiven niet in elkaar zoals metselwerk: hele stukken van acht meter, en aan het eind een half */ if (h) for (const s of D.stukken) { const L = dist2(s.a, s.b), k = Math.max(1, Math.ceil(L / 3.95)), rot = Math.atan2(-(s.b.z - s.a.z), s.b.x - s.a.x) + w.muurBuiten(m, s.a, s.b); for (let i = 0; i < k; i += 2) { const d = Math.min(2, k - i), t = (i + d / 2) / k; zet('muur', d > 1 ? 'palissade' : 'palissadekort', lerp(s.a.x, s.b.x, t), lerp(s.a.z, s.b.z, t), rot, L / k * d); } }
  else for (const s of D.stukken) { const L = dist2(s.a, s.b), n = Math.max(1, Math.ceil(L / 7.9)), rot = Math.atan2(-(s.b.z - s.a.z), s.b.x - s.a.x), om = w.muurBuiten(m, s.a, s.b); for (let i = 0; i < n; i++) { const t = (i + .5) / n; zet('muur', 'muur', lerp(s.a.x, s.b.x, t), lerp(s.a.z, s.b.z, t), rot + om, L / n); } }
  D.torens.forEach((p, i) => zet('toren', h ? i % 2 ? 'palissadehoek' : 'palissadetoren' : i % 3 ? 'muurtoren1' : 'muurtoren2', p.x, p.z, 0, h ? 4 : 7)); for (const p of D.poorten) zet('poort', h ? 'palissadepoort' : 'stadspoort', p.x, p.z, p.rot, 13); return uit;
}

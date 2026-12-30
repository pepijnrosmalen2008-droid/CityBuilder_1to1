import { readFileSync } from 'node:fs';
import { inDeMode, modeVan } from '../../src/core/stijl';
import { Straat } from '../../src/simulatie/straat';
import { Spel } from '../../src/spel';
// Kleding, wagens en schepen per eeuw: elk figuur gaat in één keer over, het juiste model bestaat, en koetsen rijden pas vanaf de zeventiende eeuw.
let fout = 0; const ok = (t: string, w: boolean, extra: unknown = '') => { if (!w) fout++; console.log(w ? '  goed  ' : '  FOUT  ', t, extra); };
const wie = ['man', 'vrouw', 'edelman', 'edelvrouw', 'kind', 'monnik', 'soldaat', 'kar', 'koets', 'kogge', 'vissersboot'], pak = [0, 1, 2, 3].map(s => new Set(Object.keys(JSON.parse(readFileSync(`public/bak/${s ? `stijl${s}` : 'modellen'}.json`, 'utf8')).modellen)));
ok('alles staat op de lijst', wie.every(inDeMode)); ok('in 1254 en 1360 loopt iedereen middeleeuws', wie.every(n => !modeVan(n, 0) && !modeVan(n, .18)));
ok('een volle stand kleedt iedereen in dezelfde eeuw', [1, 2, 3].every(s => wie.every(n => modeVan(n, s) === s)));
let terug = 0; for (const n of wie) for (let v = 0, o = 0; v <= 3; v += .01) { const m = modeVan(n, v); if (m < o) terug++; o = m; } ok('niemand kleedt zich terug in de tijd', !terug, terug); ok('het hof loopt voorop, de boerenkar volgt', modeVan('edelman', 1.5) === 2 && modeVan('kar', 1.5) === 1);
const kwijt: string[] = []; for (const n of wie) for (const s of [1, 2, 3]) if (n !== 'koets' || s > 1) { let q = s; while (q > 0 && !pak[q].has(`${n}:${q}`)) q--; if (q < s - 1 && !(n === 'kind' || n === 'monnik' || n === 'vissersboot')) kwijt.push(`${n}:${s}`); } ok('elk figuur heeft een model voor zijn eeuw', !kwijt.length, kwijt.join()); ok('koets voor de zeventiende en de achttiende eeuw', pak[2].has('koets:2') && pak[3].has('koets:3')); ok('trekpaard in de vaste set', pak[0].has('trekpaard'));
for (const stand of [1.3, 3]) {
  const s = Spel.nieuw('stad', 7), w = s.w; w.stijl = stand; w.uur = 11; const st = new Straat(w), m = [...w.gebouwen.values()].find(g => g.type === 'markt')!; st.max = 170; let top = 0, sprong = 0, weg = 0; const gezien = new Set<object>(), oud = new Map<object, { x: number; z: number }>();
  for (let i = 0; i < 20 * 300; i++) { st.stap(1 / 20, m, 170, 1); let n = 0; for (const l of st.lopers) if (l.soort === 'koets') { n++; gezien.add(l); const o = oud.get(l); if (o) { const d = Math.hypot(l.x - o.x, l.z - o.z); if (d > .6) sprong++; weg += d; } oud.set(l, { x: l.x, z: l.z }); } top = Math.max(top, n); }
  if (stand < 1.6) ok('in 1540 rijdt er nog geen koets', !gezien.size); else { ok('later rijden er koetsen', gezien.size > 0, gezien.size); ok('nooit meer dan drie tegelijk', top <= 3, top); ok('een koets rijdt vloeiend door', sprong === 0 && weg > 80, `${sprong} sprongen, ${weg.toFixed(0)} m`); const k = st.lopers.find(l => l.soort === 'koets') ?? [...gezien][0] as never; ok('een koets heeft een naam', st.beschrijf(k).naam === 'Koets', st.beschrijf(k).regel); }
}
console.log(fout ? `${fout} fout` : 'goed'); process.exit(fout ? 1 : 0);

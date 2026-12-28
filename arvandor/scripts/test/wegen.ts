// Controles op wegen en poorten: node scripts/draai.mjs scripts/test/wegen.ts <zaad> …
import { Wereld } from '../../src/simulatie/wereld';
import { hoofdstad } from '../../src/simulatie/steden';
import { Straat } from '../../src/simulatie/straat';
import { naarWereld, overlap } from '../../src/core/kavels';
import { V2, dist2, snijLijnstukken } from '../../src/core/math';
import { WEGEN } from '../../src/core/wegen';
let fout = 0; const ok = (n: string, v: boolean, uit: unknown = '') => { if (!v) fout++; console.log(v ? '  goed ' : '  MIS  ', n, uit); };

// ─── De hoofdstad ───
for (const zaad of process.argv.slice(2).map(Number)) {
  const w = new Wereld(zaad); hoofdstad(w); const N = w.net, C = w.kaart.burcht; console.log(`zaad ${zaad}`);
  const gezien = new Set<number>(); let delen = 0; for (const s of N.knopen.values()) { if (gezien.has(s.id) || !s.wegen.length) continue; delen++; const rij = [s.id]; gezien.add(s.id); while (rij.length) { const k = N.knopen.get(rij.pop()!)!; for (const i of k.wegen) { const g = N.wegen.get(i)!, o = g.a === k.id ? g.b : g.a; if (!gezien.has(o)) { gezien.add(o); rij.push(o); } } } }
  ok('alle wegen hangen aan elkaar', delen === 1, delen); ok('vijf poorten', w.poorten.length === 5, w.poorten.length);
  let dood = 0, kort = 0; for (const k of N.knopen.values()) if (k.wegen.length === 1 && w.binnenMuur(k) && Math.hypot(k.x - C.x, k.z - C.z) > 70) dood++; for (const g of N.wegen.values()) if (g.L < 2) kort++; ok('geen doodlopende straat binnen de muur', dood === 0, dood); ok('geen snippers', kort === 0, kort);
  let zonder = 0, scheef = 0; for (const m of w.muren) for (let i = 0; i < m.punten.length; i++) { const a = m.punten[i], b = m.punten[(i + 1) % m.punten.length]; for (const id of N.bijGebied(a, b, 2)) { const g = N.wegen.get(id)!, p = N.knopen.get(g.a)!, q = N.knopen.get(g.b)!, t = snijLijnstukken(a, b, p, q); if (t === null) continue; const x = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; if (!w.poorten.some(o => dist2(o, x) < 2)) zonder++; if (Math.abs((b.x - a.x) * (q.z - p.z) - (b.z - a.z) * (q.x - p.x)) / dist2(a, b) / g.L < .85) scheef++; } }
  ok('elke weg door de muur heeft een poort', zonder === 0, zonder); ok('poorten staan haaks op de weg', scheef === 0, scheef);
  const inpoort = [...w.gebouwen.values()].filter(g => w.poorten.some(p => overlap(w.blok(g), { x: p.x, z: p.z, rot: p.rot, b: 14, d: 36 }, .1))); ok('plein bij de poort is vrij', !inpoort.length, inpoort.map(g => `${g.type}@${g.x | 0},${g.z | 0}`).join(' '));
  ok('elke poort leidt naar de burcht en naar buiten', w.poorten.every(g => { const bin = naarWereld(g, 0, -20), bui = naarWereld(g, 0, 20), a = N.wegBij(bin, 9), b = N.wegBij(bui, 9), c = N.wegBij({ x: C.x, z: C.z + 60 }, 20); return !!a && !!b && !!c && !!N.route(a.weg.a, c.weg.a, 3000) && !!N.route(b.weg.a, c.weg.a, 3000); }));
  // Dichte poorten: niemand krijgt nog een route door de muur.
  const st = new Straat(w); w.uur = 12; w.stat.bewoners ||= 20000; for (let i = 0; i < 80; i++) st.stap(.1, w.poorten[0], 200, 1); const buiten = st.lopers.length; w.alarm = true; for (let i = 0; i < 600; i++) st.stap(.1, w.poorten[0], 200, 1); const door = st.lopers.filter(l => { const nu = w.binnenMuur(l); return l.p.slice(l.i + 1).some(p => w.binnenMuur(p) !== nu); }).length; ok('dichte poort houdt iedereen tegen', buiten > 0 && door === 0, `${buiten} onderweg, ${door} erdoor`);
}

// ─── De speler bouwt ───
{ const w = new Wereld(11), K = w.kaart; let c: V2 | null = null; for (let x = -900; x < 900 && !c; x += 40) for (let z = -900; z < 900; z += 40) { let lo = 1e9, hi = -1e9; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const h = K.hoogte(x + i * 20, z + j * 20); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (lo > 3 && hi - lo < 9) { c = { x, z }; break; } } const { x, z } = c!, P = (a: number, b: number): V2 => ({ x: x + a, z: z + b });
  const vier = [P(-50, -50), P(50, -50), P(50, 50), P(-50, 50)]; ok('muur bouwen', w.legMuur(vier, true, true).ok); ok('nog geen poort', w.poorten.length === 0);
  ok('voorbeeld meldt een poort', w.poortKeur([P(0, 0), P(0, 80)]).poorten.length === 1); ok('weg recht door de muur mag', w.legWeg([P(0, 0), P(0, 20), P(0, 40), P(0, 60), P(0, 80)], 'weg', true).ok); ok('daar staat nu een poort', w.poorten.length === 1);
  const h = w.legWeg([P(46, 0), P(46, 80)], 'weg', true); ok('weg door een hoek wordt geweigerd', !h.ok, h.reden); const s = w.legWeg([P(-30, -30), P(30, -70)], 'weg', true); ok('schuin door de muur wordt geweigerd', !s.ok, s.reden); const n = w.legWeg([P(10, 20), P(10, 80)], 'weg', true); ok('twee poorten naast elkaar worden geweigerd', !n.ok, n.reden);
  const nog = w.legWeg([P(0, 40), P(0, 60)], 'straat', true); ok('weg nog eens over dezelfde poort mag', nog.ok && w.poorten.length === 1, `${nog.reden} ${w.poorten.length}`); ok('niet bouwen voor de poort', w.keur('put', x + 6, z + 60, 0) !== null, w.keur('put', x + 6, z + 60, 0)); ok('geen kavels op het poortplein', ![...w.kavels.alle.values()].some(k => w.poortRaakt(k)));
  const v = new Wereld(11); v.legWeg([P(0, 0), P(0, 80)], 'weg', true); const m = v.legMuur([P(-50, 50), P(1, 50), P(50, 30)], false, true); ok('muurhoek op een weg wordt geweigerd', !m.ok, m.reden); ok('muur ernaast mag', v.legMuur([P(-50, 50), P(50, 50)], false, true).ok && v.poorten.length === 1);
  ok('straatbreedte past door de poort', WEGEN.straat.b <= 7); }
if (fout) process.exitCode = 1;

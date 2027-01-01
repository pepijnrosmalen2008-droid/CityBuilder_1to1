// Controles op de simulatie zonder scherm: node scripts/draai.mjs scripts/test/kern.ts <deel>
import { Spel } from '../../src/spel';
import { Wereld } from '../../src/simulatie/wereld';
import { Rijk } from '../../src/simulatie/rijk';
import { Straat } from '../../src/simulatie/straat';
import { naarWereld } from '../../src/core/kavels';
import { Tempo } from './tempo';
const deel = process.argv[2] ?? 'dorp'; let fout = 0; const ok = (n: string, v: boolean, uit: unknown = '') => { if (!v) fout++; console.log(v ? '  goed ' : '  MIS  ', n, uit); };
const maanden = (s: Spel, n: number) => { for (let i = 0; i < n * 300; i++) { s.w.stap(); s.r.stap(); if (s.w.gebeurtenissen.length) s.w.gebeurtenissen.length = 0; } };
const gezond = (s: Spel) => { const w = s.w; ok('geen kapotte getallen', Number.isFinite(w.goud) && Object.values(w.voorraad).every(v => Number.isFinite(v) && v >= -1e-6) && [...w.gebouwen.values()].every(g => Number.isFinite(g.x + g.z + g.y + g.voortgang))); let los = 0; for (const k of w.kavels.alle.values()) if (k.gebouw && !w.gebouwen.has(k.gebouw)) los++; ok('kavels verwijzen naar bestaande gebouwen', los === 0, los); let mis = 0; for (const [id, l] of w.burgers.leden) if (l.length && !w.gebouwen.has(id)) mis++; ok('bewoners wonen in bestaande huizen', mis === 0, mis); };
if (deel === 'dorp') {
  const s = Spel.nieuw('dorp', 11), w = s.w, n0 = w.stat.bewoners; w.goud = 4000; for (const g of ['hout', 'steen', 'ijzer'] as const) w.voorraad[g] = 600;
  // Speel als een redelijke speler: kavels, voedsel, water en een kapel.
  for (const k of w.kavels.alle.values()) if (!k.zone && Math.hypot(k.x - s.begin.x, k.z - s.begin.z) < 260) k.zone = (k.id % 6) ? 'wonen' : 'ambacht'; let gebouwd = 0; for (const t of ['boerderij', 'boerderij', 'visserij', 'molen', 'houthakker', 'put', 'put', 'kapel', 'markt'] as const) { let klaar = false; for (let r = 30; r < 420 && !klaar; r += 9) for (let a = 0; a < 6.28 && !klaar; a += .22) { const q = w.richt(t, { x: s.begin.x + Math.sin(a) * r, z: s.begin.z + Math.cos(a) * r }, 0, false); if (!w.keur(t, q.x, q.z, q.rot) && w.plaats(t, q.x, q.z, q.rot).ok) { klaar = true; gebouwd++; } } }
  ok('speler kan alles plaatsen', gebouwd >= 8, gebouwd); maanden(s, 24); ok('dorp groeit in twee jaar', w.stat.bewoners > n0 * 2.2, `${n0} → ${w.stat.bewoners}`); ok('niet failliet', w.goud > 0, Math.round(w.goud)); ok('er is eten', w.stat.voedselMnd > .5, w.stat.voedselMnd.toFixed(1)); gezond(s);
} else if (deel === 'stad') {
  const s = Spel.nieuw('stad', 7), w = s.w, tempo = new Tempo(); /* de gedeelde bouwmachine is soms trager: de limiet rekent dat mee */ let som = 0; for (let i = 0; i < 9; i++) { const t0 = performance.now(); maanden(s, 1); som += performance.now() - t0; tempo.tik(); } const ms = som / 2700 / tempo.factor(); ok('stad blijft een stad', w.stat.bewoners > 60000 && w.stat.bewoners < 95000, w.stat.bewoners); ok('tel rekent vlot (< 4 ms)', ms < 4, `${ms.toFixed(2)} ms, machine ${tempo.factor().toFixed(1)}x`); gezond(s);
  // Beleg: een kamp buiten de muren, met de blijden naar de stad gericht.
  const st = new Straat(w); st.beleg = { huis: 1, sterkte: 900 }; st.stap(.1, w.kaart.burcht, 200, 1); const k = st.kamp; ok('kamp voor de muren', !!k && k.delen.length > 20 && k.mannen.length > 40, k && `${k.delen.length} delen, ${k.mannen.length} man`); if (k) { const v = naarWereld(k, 0, 40), b = w.kaart.burcht; ok('kamp kijkt naar de stad', Math.hypot(v.x - b.x, v.z - b.z) < Math.hypot(k.x - b.x, k.z - b.z)); } st.beleg = null; st.stap(.1, w.kaart.burcht, 200, 1); ok('kamp weg na het beleg', !st.kamp);
} else if (deel === 'zelfde') {
  const a = Spel.nieuw('dorp', 3), b = Spel.nieuw('dorp', 3); maanden(a, 8); maanden(b, 8); ok('zelfde zaad, zelfde verloop', a.w.stat.bewoners === b.w.stat.bewoners && Math.abs(a.w.goud - b.w.goud) < 1e-6 && a.w.gebouwen.size === b.w.gebouwen.size, `${a.w.stat.bewoners} ${a.w.goud.toFixed(2)}`);
  const j = structuredClone(a.w.naarJson()), rj = JSON.parse(JSON.stringify(a.r.naarJson())), v = Wereld.vanJson(j), r = new Rijk(v, false); v.technieken = new Set(j.technieken); r.vanJson(rj); ok('bewaren en laden', v.burgers.n === a.w.burgers.n && v.gebouwen.size === a.w.gebouwen.size && v.net.wegen.size === a.w.net.wegen.size && v.goud === a.w.goud && v.kavels.alle.size === a.w.kavels.alle.size); let d = 0; for (let i = 0; i < a.w.kaart.h.length; i++) d = Math.max(d, Math.abs(a.w.kaart.h[i] - v.kaart.h[i])); ok('land identiek', d < .01, d.toFixed(4)); const l = new Spel(v, r, false); maanden(l, 3); gezond(l);
} else { // rijk: jaren oorlog en vrede
  const s = Spel.nieuw('stad', 19), w = s.w; for (let i = 0; i < 6; i++) { for (let q = 0; q < 300; q++) s.r.stap(); w.tel += 300; } ok('alle provincies hebben een eigenaar', s.r.prov.every(p => p.zee ? p.eigenaar === -1 : p.eigenaar >= 0 && p.eigenaar < s.r.huizen.length)); ok('legers niet negatief', s.r.o.legers.every(l => Object.values(l.troep).every(n => n >= 0))); gezond(s);
}
console.log(fout ? `${deel}: ${fout} FOUT` : `${deel}: alles goed`); process.exitCode = fout ? 1 : 0;

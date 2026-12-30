import { Loper, Straat } from '../../src/simulatie/straat';
import { Spel } from '../../src/spel';
// Leven op straat: vloeiend draaien en stilstaan, voeten die niet glijden, praatjes, samen lopen, spelende kinderen en kringetjes.
let fout = 0; const ok = (t: string, w: boolean, extra: unknown = '') => { if (!w) fout++; console.log(w ? '  goed  ' : '  FOUT  ', t, extra); };
const s = Spel.nieuw('stad', +(process.argv[2] ?? 7)), w = s.w, st = new Straat(w), m = [...w.gebouwen.values()].find(g => g.type === 'markt')!, dt = 1 / 30, R = 170; w.uur = 11; st.max = 170;
let draai = 0, stoot = 0, glij = 0, telDraai = 0, praat = 0, samen = 0, spel = 0, ver = 0, ms = 0, n = 0, los = 0; const duo = new Set<Loper>(), gesprek = new Set<Loper>(), oud = new Map<Loper, { x: number; z: number; rot: number; f: number; t: number }>();
for (let i = 0; i < 30 * 240; i++) {
  const a = performance.now(); st.stap(dt, m, R, 1); ms = Math.max(ms, i > 300 ? performance.now() - a : 0); n += st.lopers.length;
  for (const l of st.lopers) {
    const o = oud.get(l), M = l.soort === 'mens'; if (o && M && i > 5) {
      const d = Math.hypot(l.x - o.x, l.z - o.z), dr = Math.abs(Math.atan2(Math.sin(l.rot - o.rot), Math.cos(l.rot - o.rot))) / dt; telDraai++; if (dr > 12) draai++; if (Math.abs(l.tempo - o.t) > .35) stoot++;
      // Een volle pas (2π) hoort bij de afstand die de benen halen: 2·,62 m voor een volwassene.
      const f = l.fase - o.f; const been = l.figuur === 'kind' ? .665 : 1; if (l.tempo > .5 && l.tempo < 1.1 && d > .02) { const pas = d / f * 6.2832, hoort = 1.244 * l.tempo * been * l.schaal; if (Math.abs(pas / hoort - 1) > .3) glij++; }
      if (l.tempo === 0 && d > .02) los++;
    }
    oud.set(l, { x: l.x, z: l.z, rot: l.rot, f: l.fase, t: l.tempo }); if (l.praat > .9) gesprek.add(l); if (l.met) { duo.add(l); if (i % 60 === 0) { samen++; if (Math.hypot(l.x - l.met.x, l.z - l.met.z) > 2.6) ver++; } } if (l.naar.startsWith('Speelt')) spel++;
  }
}
praat = gesprek.size; const K = new Map<string, number>(); for (const p of st.staanders) K.set(p.actief + '', (K.get(p.actief + '') ?? 0) + 1);
ok('mensen draaien vloeiend', draai / telDraai < .002, `${draai} van ${telDraai}`); ok('stoppen en optrekken gaat geleidelijk', stoot === 0, stoot); ok('de voeten glijden niet', glij / telDraai < .02, `${glij} van ${telDraai}`); ok('wie stilstaat, staat stil', los === 0, los);
ok('bekenden maken een praatje', praat >= 6, praat); ok('sommigen lopen samen op', duo.size >= 5 && ver / Math.max(1, samen) < .1, `${duo.size} duo's, ${ver}/${samen} te ver`); ok('kinderen spelen', spel > 300, spel); ok('op de markt staan mensen in kringetjes', (K.get('2') ?? 0) >= 6, [...K]);
ok('het blijft licht', n / 7200 > 60 && ms < 25, `${(n / 7200).toFixed(0)} lopers, langste stap ${ms.toFixed(1)} ms`);
const kring = st.staanders.filter(p => p.actief === 2), alleen = kring.filter(p => !kring.some(q => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 2.2 && Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.rot) > .2)).length; ok('wie praat, kijkt iemand aan', alleen <= kring.length * .1, `${alleen} van ${kring.length}`);
w.alarm = true; for (let i = 0; i < 30; i++) st.stap(dt, m, R, 1); const L = st.lopers.filter(l => l.soort === 'mens' && l.figuur !== 'soldaat'); ok('bij alarm rent iedereen', L.length > 0 && L.every(l => l.tempo > 1.2), L.length);
console.log(fout ? `${fout} fout` : 'goed'); process.exit(fout ? 1 : 0);

// De open wereld: node scripts/draai.mjs scripts/test/wereld.ts <zaad> …
// Steden, legers en vloten hebben altijd een geldige plek in één doorlopend landschap, trekken zonder
// sprongen over de kaart en vechten hun slagen uit op de plek zelf.
import { Spel } from '../../src/spel';
import { Slag } from '../../src/simulatie/slag/slag';
import { SlagPlan, maakSlag, proefLeger } from '../../src/simulatie/slag/opzet';
import { Leger, Strijd } from '../../src/simulatie/oorlog';
import { DT } from '../../src/simulatie/slag/slag';
import { troepTel } from '../../src/core/eenheden';
let fout = 0; const ok = (n: string, v: boolean, x: unknown = '') => { if (!v) fout++; console.log(v ? '  goed ' : '  MIS  ', n, x); };
const speel = (S: Slag) => { S.begint(); while (S.winnaar === null && S.klok < 700) S.stap(); return S.winnaar; };

for (const zaad of process.argv.slice(2).map(Number)) {
  const s = Spel.nieuw('stad', zaad), r = s.r, v = r.v, o = r.o, K = v.C.kaart; console.log(`zaad ${zaad}`);
  // ─── Landschap en steden ───
  ok('de hoofdstad ligt aan zee', K.hoogte(K.kustX(0) - 260, 0) < -1.5 && K.hoogte(s.w.kaart.burcht.x, s.w.kaart.burcht.z) > 2); while (v.bouwVerder(0, 0)); const st = [...v.gebouwd()], land = r.prov.filter(p => !p.zee && p.id !== r.thuis.id);
  ok('elke provincie heeft een echte stad', st.length === land.length, `${st.length} van ${land.length}`); const nat = st.filter(({ w }) => [...w.gebouwen.values()].some(g => w.kaart.hoogte(g.x, g.z) < .8 && g.type !== 'haven' && g.type !== 'visser')); ok('geen huizen in het water', !nat.length, nat.map(q => r.prov[q.prov].naam).join()); ok('vestingen hebben muren en een poort', st.every(({ prov, w }) => r.prov[prov].fort < 3 || (w.muren.length > 0 && w.poorten.length > 0)));
  // ─── Legers en vloten staan er altijd, en trekken zonder sprongen ───
  const goed = (l: Leger) => { const p = v.plek(l), h = K.hoogte(p.x, p.z); return Number.isFinite(p.x + p.z) && (l.vloot ? h < -.4 : h > .3 || l.pad.length > 0); }; ok('elk leger op het land, elke vloot op zee', o.legers.length > 5 && o.legers.every(goed), o.legers.filter(l => !goed(l)).map(l => `${l.naam}@${r.prov[l.prov].naam}`).join());
  let sprong = 0, nat2 = 0, stappen = 0, tochten = 0; const oud = new Map(o.legers.map(l => [l.id, v.plek(l)])); for (const l of o.legers.filter(l => !l.huis)) { const d = r.prov[l.prov].buren.find(b => r.prov[b].zee === l.vloot && !o.magHeen(l, b)); if (d !== undefined && !o.stuur(l, d)) tochten++; }
  for (let i = 0; i < 2400; i++) { r.stap(); if (i === 1200) for (const l of o.legers) if (!l.huis && l.pad.length) o.stuur(l, l.prov); for (const l of o.legers) { const p = v.plek(l), q = oud.get(l.id); if (q) { stappen++; sprong = Math.max(sprong, Math.hypot(p.x - q.x, p.z - q.z)); } if (!goed(l)) nat2++; oud.set(l.id, p); } }
  ok('eigen legers trekken eropuit', tochten > 0, tochten); ok('geen sprongen onderweg, ook niet bij omkeren', sprong < 40, `${sprong.toFixed(1)} m per tel`); ok('onderweg nooit op de verkeerde ondergrond', nat2 === 0, `${nat2} van ${stappen}`);
  // ─── Slagen op de plek zelf ───
  for (const soort of ['veld', 'beleg', 'landing', 'zee'] as const) {
    const zee = soort === 'zee', l = o.legers.find(q => !q.huis && q.vloot === (zee || soort === 'landing')) ?? o.legers.find(q => q.vloot === (zee || soort === 'landing'))!, vl = o.legers.find(q => q.huis && q.vloot && q !== l) ?? l; l.pad = []; vl.pad = []; const P = r.prov.filter(p => zee ? p.zee : !p.zee && p.id !== r.thuis.id && (soort === 'beleg' ? p.fort > 1 : soort === 'landing' ? p.buren.some(b => r.prov[b].zee) : true)).slice(0, 3); let klaar = 0, plek = 0; const uit: string[] = [];
    for (const p of P) { l.prov = p.id; if (zee) vl.prov = p.id; const T = v.toneel({ id: 1, soort, prov: p.id, a: { huis: 0, legers: [l.id], garnizoen: false }, v: { huis: 1, legers: zee ? [vl.id] : [], garnizoen: !zee }, wij: 0, sinds: 0 } as unknown as Strijd); if (!T) { uit.push(`${p.naam}: geen toneel`); continue; } const q = soort === 'landing' ? v.strand(p.id) : v.zetel(p.id); if (zee || (q && Math.hypot(T.mid.x - q.x, T.mid.z - q.z) < 700)) plek++;
      const S = maakSlag({ soort: T.soort, land: p.aard, naam: p.naam, partijen: [0, 1].map(i => ({ huis: i, naam: `${i}`, kleur: '#fff', teken: 'x', moreel: 78, mult: 1, muurMult: 1 })), troepen: [proefLeger(zee ? 0 : 260, 'eigen' as never, 1, { tuig: T.soort === 'beleg' ? 4 : 1, schepen: zee || soort === 'landing' ? 7 : 0, landing: soort === 'landing' }), proefLeger(zee ? 0 : 200, 'krijgshaftig' as never, 1, { schepen: zee ? 7 : 0, garnizoen: T.soort === 'beleg' })], aanvaller: 0, speler: null, zaad: 5 + p.id, figMax: 90, fort: p.fort, toneel: T } as unknown as SlagPlan), w = speel(S), rest = S.uitslag().rest; if (w !== null) klaar++; uit.push(`${p.naam} ${w === null ? 'onbeslist' : w ? 'verdediger' : 'aanvaller'} ${S.klok | 0} s (${troepTel(rest[0]) | 0}-${troepTel(rest[1]) | 0})`); }
    ok(`${soort}: gevochten in het echte landschap en beslist`, klaar === P.length && plek === P.length, uit.join(' · ')); }
}
process.exit(fout ? 1 : 0);

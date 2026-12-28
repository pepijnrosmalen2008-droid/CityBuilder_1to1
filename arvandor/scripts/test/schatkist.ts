import { soldij } from '../../src/core/eenheden';
import { Spel } from '../../src/spel';
import { MAAND } from '../../src/simulatie/wereld';
// Schatkist: hof en leger houden het goud van de hoofdstad in toom, een dorp merkt er niets van, en de kathedraal die er al stond is geen wereldwonder.
let fout = 0; const eis = (ok: boolean, t: string) => { if (!ok) { fout++; console.log('FOUT', t); } else console.log('ok  ', t); };
const soort = (process.argv[2] ?? 'stad') as 'stad' | 'dorp', S = Spel.nieuw(soort, +(process.argv[3] || 7)), { w, r } = S, k = r.k, maanden = (n: number, s = S) => { for (let i = 0; i < MAAND * n; i++) { s.w.stap(); s.r.stap(); s.r.keuze = null; } };
const kathedralen = () => [...w.gebouwen.values()].filter(g => g.type === 'kathedraal'); let laagst = w.goud; const g0 = w.goud;
if (soort === 'dorp') {
  for (let i = 0; i < 24; i++) { maanden(1); laagst = Math.min(laagst, w.goud); } eis(w.hofstaat() === 0, 'een klein hof kost niets extra'); eis(laagst > 0 && w.goud > g0 * .8, `het dorp redt zich: ${Math.round(g0)} naar ${Math.round(w.goud)} goud, laagst ${Math.round(laagst)}`); eis(!w.oudWonder, 'in een dorp telt elke kathedraal');
  r.o.garnizoen = { speer: 50 }; r.o.tel(); eis(w.soldij <= 30, `vijftig speerdragers blijven betaalbaar (${w.soldij} per maand)`);
} else {
  const relatie = r.vorsten().map(h => h.relatie).join(); eis(kathedralen().length === 1 && w.oudWonder === kathedralen()[0].id, 'de oude kathedraal is bekend'); eis(r.behaald.has('g1') && r.behaald.has('g5') && !r.lijstDoelen().some(d => d.id === 'g1' || d.id === 'g5'), 'wat er al stond is geen doel meer');
  maanden(2); eis(!w.boek.in.Doelen && !w.vorigeMaand.in.Doelen, 'en levert dus geen goud op'); eis(k.wonder === 0 && !w.meldingen.some(m => m.titel === 'Een wonder van steen'), `de oude kathedraal telt niet als wonder (betrekkingen ${relatie})`); eis(k.uitleg('wonder').startsWith('De oude kathedraal'), 'het paneel legt dat uit');
  eis(soldij('ridder') > soldij('zwaard') && soldij('zwaard') > soldij('speer') && soldij('kraak') > soldij('kogge'), 'zwaardere troepen kosten meer soldij'); eis(Math.abs(w.soldij - r.o.soldij()) < 1 && w.soldij > w.soldaten, `het leger kost ${Math.round(w.soldij)} per maand voor ${w.soldaten} man`);
  // Een spel van voor deze regel: dezelfde kathedraal, zonder merkje.
  const nieuw = structuredClone(S.pak('auto', { x: 0, z: 0 } as never)); eis(nieuw.wereld.oudWonder === w.oudWonder && Spel.van(structuredClone(nieuw)).w.oudWonder === w.oudWonder, 'het merkje wordt bewaard'); delete (nieuw.wereld as { oudWonder?: number }).oudWonder; nieuw.rijk.kroon.wonder = 20; const T = Spel.van(nieuw); eis(T.w.oudWonder === w.oudWonder && Math.abs(T.w.soldij - w.soldij) < 1, 'een oud spel krijgt de regel ook'); maanden(1.1, T); eis(T.r.k.wonder === 0, 'en de teller van de oude kathedraal vervalt');
  for (let i = 2; i < 24; i++) { maanden(1); laagst = Math.min(laagst, w.goud); } eis(laagst > g0 * .7, `geen kale start (laagst ${Math.round(laagst)})`); eis(w.goud > g0 && w.goud < 24000, `na twee jaar stilzitten ${Math.round(w.goud)} goud (was ruim 57.000)`); eis(w.hofstaat() > 1000, `het hof groeit mee: ${Math.round(w.hofstaat())} per maand`);
  // Zelf een kathedraal bouwen kan wel, en die wint.
  w.goud = 9e4; w.stat.opslag = 1e4; w.voorraad.steen = w.voorraad.hout = w.voorraad.ijzer = 3000; const K = kathedralen()[0]; let q: ReturnType<typeof w.plaats> | null = null; for (let a = 0; a < 900 && !q?.ok; a++) { const R = 200 + a * 1.6, h = a * 2.4, x = K.x + Math.cos(h) * R, z = K.z + Math.sin(h) * R; if (w.keur('kathedraal', x, z, 0) === null) q = w.plaats('kathedraal', x, z, 0); }
  eis(!!q?.ok, 'een tweede kathedraal mag'); const N = kathedralen().find(g => g.id !== w.oudWonder)!; eis(!!w.keur('kathedraal', N.x + 400, N.z + 400, 0), 'een derde niet'); maanden(1.1); eis(k.wonder === 0, 'in aanbouw telt nog niet'); N.staat = 'klaar'; w.versie++; maanden(1.1); eis(k.wonder >= 1, 'eenmaal klaar loopt de teller'); k.wonder = 35; maanden(1.1); eis(k.gewonnen.includes('wonder'), 'drie jaar later is het een overwinning');
}
if (fout) process.exit(1);

// Sluit het land overal aan? Meet de sprong op de rand van het speelveld, de steilste hellingen en of wegen op de grond liggen.
import { CSTAP, opLijn } from '../../src/core/continent';
import { HALF, Kaart, N, STAP } from '../../src/core/kaart';
import { Continent } from '../../src/core/continent';
import { kiesThuis, maakLandkaart } from '../../src/core/landkaart';
const zaden = (process.argv[2] ?? '7,1,42').split(',').map(Number); let fout = 0; const eis = (n: string, v: number, max: number) => { if (v > max) { fout++; console.log(`  FOUT ${n}: ${v.toFixed(2)} > ${max}`); } };
for (const zaad of zaden) for (const land of [2, 1] as const) {
  const K = new Kaart(zaad, null, land), V = maakLandkaart(zaad), C = new Continent(K, V, kiesThuis(V, land).id); K.wijd = C; let sprong = 0, sx = 0, sz = 0, n2 = 0, knik = 0;
  // De rand: binnenste rasterlijn tegen de lijn een stap verder naar buiten, vergeleken met de helling binnen.
  for (let i = 4; i < N - 4; i++) for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = i * STAP - HALF, x = ux ? ux * HALF : t, z = uz ? uz * HALF : t, h = (d: number) => K.hoogte(x + ux * d, z + uz * d), s = Math.abs(h(.02) - h(-.02)); if (s > sprong) { sprong = s; sx = x; sz = z; } if (s > 1) n2++; const k = Math.abs((h(24) - h(.02)) - (h(-.02) - h(-24))) / 24; if (k > knik) knik = k; }
  // Steilste stap op het raster van 12 m, buiten het speelveld, op land beneden het gebergte.
  let steil = 0, tx = 0, tz = 0, over = 0, tot = 0; for (let j = 1; j < C.nz - 1; j++) for (let i = 1; i < C.nx - 1; i++) { const k = j * C.nx + i, y = C.h[k]; if (y < 1 || y > 90 || Math.max(Math.abs(C.x0 + i * CSTAP), Math.abs(C.z0 + j * CSTAP)) <= HALF) continue; const s = Math.max(Math.abs(C.h[k + 1] - y), Math.abs(C.h[k + C.nx] - y)) / CSTAP; tot++; if (s > .7) over++; if (s > steil) { steil = s; tx = C.x0 + i * CSTAP; tz = C.z0 + j * CSTAP; } }
  // Wegen: helling per stap en het verschil tussen twee kanten van de baan.
  let wh = 0, dw = 0, wx = 0, wz = 0, n = 0, st = 0; for (const w of C.wegen) for (let d = 6; d < w.L - 6; d += 6) { const p = opLijn(w, d), q = opLijn(w, d + 6), a = K.hoogte(p.x, p.z), b = K.hoogte(q.x, q.z); if (a < 1.3 || b < 1.3) continue; n++; const s = Math.abs(a - b) / 6; if (s > .35) st++; if (s > wh) { wh = s; wx = p.x; wz = p.z; } const c = Math.cos(p.rot), e = Math.sin(p.rot); dw = Math.max(dw, Math.abs(K.hoogte(p.x + c * 3.4, p.z - e * 3.4) - K.hoogte(p.x - c * 3.4, p.z + e * 3.4))); }
  console.log(`zaad ${zaad} land ${land}: rand ${sprong.toFixed(2)} m bij ${sx},${sz} (${n2} punten > 1 m), knik ${knik.toFixed(2)}; steil ${steil.toFixed(2)} bij ${tx},${tz} (${(over / tot * 100).toFixed(2)}% > 0,7); weg max ${wh.toFixed(2)} bij ${wx.toFixed(0)},${wz.toFixed(0)} (${(st / n * 100).toFixed(1)}% > 0,35), dwars ${dw.toFixed(1)} m; ${C.wegen.length} wegen`);
  eis('sprong op de rand', sprong, .25); eis('steilste plek', steil, 1.9); eis('deel van het land dat te steil is (%)', over / tot * 100, .3); eis('helling van wegen', wh, .75); eis('dwarshelling van wegen', dw, 3.6);
}
if (fout) { console.log(`${fout} fouten`); process.exit(1); } console.log('Land: alles sluit aan');

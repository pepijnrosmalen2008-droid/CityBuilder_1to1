// Zijn alle modellen dicht? Bekijkt elk model op elk detailniveau van 36 kanten en telt de beeldpunten waar je als eerste
// tegen de achterkant van een vlak aankijkt. De videokaart tekent die niet, dus daar kijk je door het gebouw heen.
// Mensen, soldaten en dieren tellen niet mee: die tekent het spel dubbelzijdig. Dubbel doek (zeil, luifel) mag een kier van een halve meter hebben: dat zijn twee vlakken met een andere vouw.
// Gebruik: node scripts/check-dicht.mjs [pakket] [regex] [--alles] [--waar] [--eis=1.5]   (--waar noemt de vlakken die het gat maken, --eis keurt af boven dat percentage)
import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const arg = process.argv.slice(2).filter(a => !a.startsWith('--')), alles = process.argv.includes('--alles'), waar = process.argv.includes('--waar'), pakket = arg[0] ?? 'modellen', wil = new RegExp(arg[1] ?? '.');
const map = fileURLToPath(new URL('../public/bak/', import.meta.url)), J = JSON.parse(readFileSync(`${map}${pakket}.json`, 'utf8')), buf = readFileSync(`${map}${pakket}.bin`), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const P = new Int16Array(ab, 0, J.vc * 4), E = new Uint8Array(ab, J.vc * 16, J.vc * 4), I = new Uint32Array(ab, J.vc * 20, J.ic), F = J.schaal / 32767, N = 90;
const boom = new Set(Object.keys(J.bomen ?? {})), rij = [], levend = /^(s-|(man|vrouw|monnik|soldaat|kind|edelman|edelvrouw|paard|trekpaard|koe|schaap)(:\d)?$)/, eis = +(process.argv.find(a => a.startsWith('--eis='))?.slice(6) ?? 0);
for (const [naam, m] of Object.entries(J.modellen)) {
  if (boom.has(naam) || levend.test(naam) || !wil.test(naam)) continue; const uit = [];
  for (const [niv, { is, ic }] of m.niv.entries()) {
    let slecht = 0, open = 0, tot = 0; const R = Math.max(m.r, .5), zb = new Float32Array(N * N), zv = new Float32Array(N * N), zt = new Int32Array(N * N), telt = new Map(); let ergst = [0, 0, 0];
    for (const el of [8, 28, 55]) for (let a = 0; a < 12; a++) {
      const A = (a * 30 + 7) * Math.PI / 180, e = el * Math.PI / 180, d = [Math.sin(A) * Math.cos(e), Math.sin(e), Math.cos(A) * Math.cos(e)], r = [Math.cos(A), 0, -Math.sin(A)], u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
      zb.fill(-1e9); zv.fill(-1e9); const q = N / (2 * R);
      for (let t = is; t < is + ic; t += 3) {
        const X = [], Y = [], Z = [], H = []; for (let k = 0; k < 3; k++) { const i = I[t + k] * 4, x = P[i] * F, y = P[i + 1] * F, z = P[i + 2] * F; X.push((x * r[0] + z * r[2] + R) * q); Y.push((x * u[0] + (y - m.h / 2) * u[1] + z * u[2] + R) * q); Z.push(x * d[0] + y * d[1] + z * d[2]); H.push(y); }
        const op = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(op) < 1e-7) continue; const voor = op > 0;
        const x0 = Math.max(0, Math.ceil(Math.min(...X) - .5)), x1 = Math.min(N - 1, Math.floor(Math.max(...X) - .5)), y0 = Math.max(0, Math.ceil(Math.min(...Y) - .5)), y1 = Math.min(N - 1, Math.floor(Math.max(...Y) - .5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5, py = y + .5, w1 = ((px - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (py - Y[0])) / op, w2 = ((X[1] - X[0]) * (py - Y[0]) - (px - X[0]) * (Y[1] - Y[0])) / op, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue; if (w0 * H[0] + w1 * H[1] + w2 * H[2] < .03 && m.y0 < -.3) continue; const z = w0 * Z[0] + w1 * Z[1] + w2 * Z[2], j = y * N + x; if (voor) { if (z > zv[j]) zv[j] = z; } else if (z > zb[j]) { zb[j] = z; zt[j] = t; } }
      }
      let s = 0, n = 0; for (let j = 0; j < N * N; j++) { if (zv[j] < -1e8 && zb[j] < -1e8) continue; n++; if (zb[j] > zv[j] + (E[I[zt[j]] * 4 + 1]  < 3 && E[I[zt[j]] * 4 + 1] > 0 ? .9 : .06)) { s++; if (zv[j] < -1e8) open++; if (waar) telt.set(zt[j], (telt.get(zt[j]) ?? 0) + 1); } } slecht += s; tot += n; if (n && s / n > ergst[0]) ergst = [s / n, el, a * 30 + 7];
    }
    if (waar) for (const [t, k] of [...telt].sort((a, b) => b[1] - a[1]).slice(0, 7)) console.log('  ', naam, 'niv', niv, k, 'laag', E[I[t] * 4], [0, 1, 2].map(q => { const i = I[t + q] * 4; return `(${[0, 1, 2].map(c => (P[i + c] * F).toFixed(2))})`; }).join(' '));
    uit.push({ p: tot ? slecht / tot * 100 : 0, o: tot ? open / tot * 100 : 0, ergst });
  }
  rij.push({ naam, uit, max: Math.max(...uit.map(q => q.p)) });
}
rij.sort((a, b) => b.max - a.max); const f = v => v.toFixed(1).padStart(5); const lijst = rij.filter(q => alles || q.max > .4);
for (const q of lijst) console.log(q.naam.padEnd(18), q.uit.map(v => `${f(v.p)}% (lucht ${f(v.o)}%)`).join('  '), ' ergst', q.uit.map(v => `${(v.ergst[0] * 100).toFixed(0)}%@${v.ergst[1]}/${v.ergst[2]}`).join(' '));
console.log(`${rij.length} modellen, ${lijst.length} met een zichtbare achterkant, gemiddeld ${(rij.reduce((s, q) => s + q.max, 0) / rij.length).toFixed(2)}%`);
if (eis) { const fout = rij.filter(q => q.max > eis); if (fout.length) { console.log('Niet dicht genoeg: ' + fout.map(q => q.naam).join(', ')); process.exit(1); } console.log(`Alle modellen zijn dicht (hooguit ${eis}% achterkant in beeld).`); }

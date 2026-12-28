// Bomenbak: node bak/bomen.mjs <werkmap> [--fijn] [soort ...]; --fijn maakt alleen de modellen voor stand Ultra. Werkmap bevat bomen/<bron>/… (Poly Haven, CC0).
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const fijn = process.argv.includes('--fijn'), [werk, ...kies] = process.argv.slice(2).filter(x => x !== '--fijn');
export const SOORTEN = [
  { naam: 'eik', bron: 'jacaranda_tree', knopen: null, blad: 'leaves', hoogte: 13, naald: false, K: [105, 34], kaart: .105, k: .5 },
  { naam: 'linde', bron: 'tree_small_02', knopen: null, blad: 'leaves', hoogte: 10.5, naald: false, K: [90, 30], kaart: .13, k: .5 },
  { naam: 'wilg', bron: 'island_tree_02', knopen: null, blad: 'leaves', hoogte: 8.5, naald: false, K: [90, 30], kaart: .13, k: .5 },
  { naam: 'spar', bron: 'fir_tree_01', knopen: ['fir_tree_01_a'], blad: 'twig', hoogte: 18, naald: true, K: [120, 40], kaart: .085, k: .5 },
  { naam: 'den', bron: 'fir_tree_01', knopen: ['fir_tree_01_c'], blad: 'twig', hoogte: 14.5, naald: true, K: [80, 28], kaart: .1, k: .6 },
  { naam: 'struik', bron: 'shrub_02', knopen: ['shrub_02_a'], blad: 'shrub', hoogte: 2.6, naald: false, K: [22, 9], kaart: .24, k: .4 },
];
const uit = `${werk}/bomen-uit`; mkdirSync(uit, { recursive: true });
const js = await build({ entryPoints: [fileURLToPath(new URL('./bomen-pagina.ts', import.meta.url))], bundle: true, write: false, format: 'iife', target: 'es2022' });
const srv = http.createServer((q, a) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/') { a.setHeader('content-type', 'text/html'); a.end('<!doctype html><script src="/p.js"></script>'); return; }
  if (u.pathname === '/p.js') { a.end(js.outputFiles[0].text); return; }
  if (u.pathname.startsWith('/uit/')) {
    const d = []; q.on('data', c => d.push(c)); q.on('end', () => {
      const naam = u.pathname.slice(5), b = Buffer.concat(d);
      if (naam.endsWith('.rgba')) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${u.searchParams.get('w')}x${u.searchParams.get('h')}`, '-i', '-', `${uit}/${naam.replace('.rgba', '.png')}`], { input: b });
      else writeFileSync(`${uit}/${naam}`, b);
      a.end('ok');
    }); return;
  }
  const p = `${werk}/bomen${decodeURIComponent(u.pathname)}`;
  if (!existsSync(p) || !statSync(p).isFile()) { a.statusCode = 404; a.end(); return; }
  createReadStream(p).pipe(a);
}).listen(0);
const poort = srv.address().port;
const br = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const s of SOORTEN.filter(s => !kies.length || kies.includes(s.naam))) {
  const pg = await br.newPage(); pg.on('console', m => console.log(m.text())); pg.on('pageerror', e => console.log('FOUT', e.message));
  await pg.goto(`http://localhost:${poort}/`); pg.setDefaultTimeout(0);
  await pg.evaluate(o => window.bak(o), { ...s, url: `/${s.bron}/${s.bron}.gltf`, alfa: `/${s.bron}/alfa.png`, frame: 256, fijn, fijnK: s.fijnK ?? 420 });
  await pg.close();
}
await br.close(); srv.close();

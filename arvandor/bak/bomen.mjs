// Bomenbak: node bak/bomen.mjs <werkmap> [--fijn] [soort ...]; --fijn maakt alleen de modellen voor stand Ultra, --blad alleen de bladkaarten. Werkmap bevat bomen/<bron>/… (Poly Haven, CC0).
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const fijn = process.argv.includes('--fijn'), blad2 = process.argv.includes('--blad'), [werk, ...kies] = process.argv.slice(2).filter(x => !x.startsWith('--'));
export const SOORTEN = [
  { naam: 'eik', bron: 'jacaranda_tree', knopen: null, blad: 'leaves', hoogte: 13, naald: false, K: [105, 34], kaart: .105, k: .5 },
  { naam: 'linde', bron: 'tree_small_02', knopen: null, blad: 'leaves', hoogte: 10.5, naald: false, K: [90, 30], kaart: .13, k: .5 },
  { naam: 'wilg', bron: 'island_tree_02', knopen: null, blad: 'leaves', hoogte: 8.5, naald: false, K: [90, 30], kaart: .13, k: .5 },
  { naam: 'spar', bron: 'fir_tree_01', knopen: ['fir_tree_01_a'], blad: 'twig', hoogte: 18, naald: true, K: [120, 40], kaart: .085, k: .5 },
  { naam: 'den', bron: 'fir_tree_01', knopen: ['fir_tree_01_c'], blad: 'twig', hoogte: 14.5, naald: true, K: [80, 28], kaart: .1, k: .6 },
  // Ondergroei voor stand Ultra: alleen bladkaarten en fijne modellen, zie natuur.mjs.
  { naam: 'struik1', bron: 'searsia_lucida', knopen: ['searsia_lucida_a'], blad: 'lucida_', hoogte: 2.5, naald: false, K: [40, 14], kaart: .17, k: .35, hout: [360, 90], fijnK: 95 },
  { naam: 'struik2', bron: 'searsia_lucida', knopen: ['searsia_lucida_c'], blad: 'lucida_', hoogte: 1.6, naald: false, K: [40, 14], kaart: .19, k: .35, hout: [260, 70], fijnK: 70 },
  { naam: 'jongespar', bron: 'fir_sapling', knopen: ['fir_sapling_a'], blad: 'twigs', hoogte: 2.4, naald: true, K: [40, 14], kaart: .16, k: .4, hout: [160, 50], fijnK: 85 },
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
  await pg.evaluate(o => window.bak(o), { ...s, url: `/${s.bron}/${s.bron}.gltf`, alfa: `/${s.bron}/alfa.png`, frame: 256, fijn, blad2, fijnK: s.fijnK ?? 420 });
  await pg.close();
}
await br.close(); srv.close();

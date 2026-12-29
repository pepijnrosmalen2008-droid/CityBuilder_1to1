// Modellenbak: node bak/modellen.mjs <werkmap>  → public/bak/{modellen,oorlog,bomen,fijn,natuur}.{json,bin}
import { build } from 'esbuild'; import { fileURLToPath } from 'node:url'; import { spawn } from 'node:child_process'; import { cpus } from 'node:os';
const uit = fileURLToPath(new URL('../node_modules/.cache/modellenbak.mjs', import.meta.url)), deel = process.argv.find(a => a.startsWith('--deel='))?.slice(7);
if (deel !== undefined) { const [i, n] = deel.split('/').map(Number); (await import(uit)).vooraf(i, n); }
else {
  await build({ entryPoints: [fileURLToPath(new URL('./pak.ts', import.meta.url))], bundle: true, platform: 'node', format: 'esm', outfile: uit, logLevel: 'error' });
  // De schaduw is het zware werk: eerst verdeeld over de kernen, daarna alles inpakken uit de tussenopslag.
  const n = Math.max(1, Math.min(8, cpus().length)); await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ja, nee) => spawn(process.execPath, [fileURLToPath(import.meta.url), `--deel=${i}/${n}`], { stdio: 'inherit' }).on('exit', c => c ? nee(new Error('deel ' + i)) : ja()))));
  await (await import(uit)).pak(process.argv[2], fileURLToPath(new URL('../public/bak/', import.meta.url)));
}

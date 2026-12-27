// Modellenbak: node bak/modellen.mjs <werkmap>  → public/bak/modellen.{json,bin}
import { build } from 'esbuild'; import { fileURLToPath } from 'node:url';
const uit = fileURLToPath(new URL('../node_modules/.cache/modellenbak.mjs', import.meta.url));
await build({ entryPoints: [fileURLToPath(new URL('./pak.ts', import.meta.url))], bundle: true, platform: 'node', format: 'esm', outfile: uit, logLevel: 'error' });
await (await import(uit)).pak(process.argv[2], fileURLToPath(new URL('../public/bak/', import.meta.url)));

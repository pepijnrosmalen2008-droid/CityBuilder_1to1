// Draait een TypeScript-testscript met Node (gebundeld met esbuild, dat Vite al meebrengt).
import { rmSync } from 'node:fs';
import { build } from 'esbuild';
const [bestand, ...rest] = process.argv.slice(2);
const uit = new URL('../node_modules/.cache/' + bestand.replace(/\W+/g, '_') + '_' + process.pid + '.mjs', import.meta.url).pathname;
await build({ entryPoints: [bestand], bundle: true, platform: 'node', format: 'esm', outfile: uit, logLevel: 'error' });
process.on('exit', () => rmSync(uit, { force: true })); // elk proces een eigen bestand, zodat tests naast elkaar kunnen draaien
process.argv = [process.argv[0], uit, ...rest];
await import(uit + '?' + Date.now());

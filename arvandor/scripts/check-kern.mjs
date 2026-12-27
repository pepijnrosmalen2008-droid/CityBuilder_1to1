// De kern (src/core, src/simulatie, src/spel.ts, src/opslag.ts) weet niets van three.js, de browser of de interface.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const VERBODEN = [/from ['"]three/, /from ['"](\.\.\/)+(render|ui)\//, /\bdocument\./, /\bwindow\./, /\bHTMLElement\b/];
let fout = 0;
const kijk = p => { const t = readFileSync(p, 'utf8'); for (const r of VERBODEN) if (r.test(t)) { console.error(`mag niet in de kern: ${r} in ${p}`); fout++; } };
const loop = dir => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) { loop(p); continue; } if (p.endsWith('.ts')) kijk(p); } };
for (const m of ['core', 'simulatie']) loop(new URL('../src/' + m, import.meta.url).pathname); for (const f of ['spel.ts', 'opslag.ts']) kijk(new URL('../src/' + f, import.meta.url).pathname);
if (fout) process.exit(1);
console.log('kern is los van graphics en browser');

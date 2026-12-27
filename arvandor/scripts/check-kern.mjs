// De kern (src/core, src/simulatie, src/opslag) weet niets van three.js, de browser of de interface.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const VERBODEN = [/from ['"]three/, /from ['"](\.\.\/)+(render|ui)\//, /\bdocument\./, /\bwindow\./, /\bHTMLElement\b/];
let fout = 0;
const loop = dir => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) { loop(p); continue; } if (!p.endsWith('.ts')) continue; const t = readFileSync(p, 'utf8'); for (const r of VERBODEN) if (r.test(t)) { console.error(`mag niet in de kern: ${r} in ${p}`); fout++; } } };
for (const m of ['core', 'simulatie', 'opslag']) loop(new URL('../src/' + m, import.meta.url).pathname);
if (fout) process.exit(1);
console.log('kern is los van graphics en browser');

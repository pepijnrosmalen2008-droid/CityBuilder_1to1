// Alle lagen van één textuurreeks moeten dezelfde maat, mips en kanalen hebben. Op een pc valt een verschil niet op
// (alles wordt BC7), maar een iPhone kiest per laag: zonder doorzichtigheid ETC2 RGB, ermee ETC2 RGBA. Dan laadt de reeks niet.
import { readdirSync, openSync, readSync, closeSync } from 'node:fs';
const map = new URL('../public/bak/tex/', import.meta.url), reeksen = new Map();
for (const f of readdirSync(map).filter(f => f.endsWith('.ktx2'))) {
  const b = Buffer.alloc(4096), fd = openSync(new URL(f, map), 'r'); readSync(fd, b, 0, 4096, 0); closeSync(fd);
  const d = b.readUInt32LE(48), n = (b.readUInt16LE(d + 10) - 24) / 16, kan = Array.from({ length: n }, (_, i) => b[d + 4 + 24 + 16 * i + 3] & 15), soort = `${b.readUInt32LE(20)}x${b.readUInt32LE(24)}, ${b.readUInt32LE(40)} mips, model ${b[d + 12]}, kanalen ${kan}`;
  // dezelfde indeling als in src/render/texturen.ts
  const naam = f.slice(0, -5), eind = naam.split('-').slice(-2).join('-'), r = /^\d\d-/.test(naam) ? `materialen-${eind}` : naam.startsWith('nat-') ? `natuur-${eind}` : /-blad-|^kruid-/.test(naam) ? `blad-${eind}` : /-imp-/.test(naam) ? `impostors-${eind}` : naam;
  if (!reeksen.has(r)) reeksen.set(r, new Map()); const m = reeksen.get(r); m.set(soort, [...(m.get(soort) ?? []), naam]);
}
let mis = 0; for (const [r, m] of reeksen) if (m.size > 1) { mis++; console.log(`MIS ${r}: lagen verschillen`); for (const [s, l] of m) console.log(`   ${s}: ${l.join(' ')}`); }
console.log(`${reeksen.size} reeksen, ${mis} met verschillende lagen`); process.exit(mis || reeksen.size < 12 ? 1 : 0);

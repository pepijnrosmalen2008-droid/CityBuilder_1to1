import type { Laag } from '../src/render/lagen';
import { Bouwer } from './bouwer';
import { M, rechthoek } from './modellen';
import { vlag } from './modellen2';
import { arkel, kanon, kanongat, krans, rondeel, trans } from './pracht';

// ═══════════════════════════════════════════════════════════════════════════════
// TORENS DIE ZIJN UITGEBOUWD: wachttoren2 (gaanderij), wachttoren3 (donjon) en wachttoren4 (geschut)
// Elk in natuursteen, in baksteen met witte banden (:1) en in gladde baksteen met lijsten (:2).
// Ze staan op hetzelfde erf van 7 bij 7 m. Hoe hoger de stand, hoe zwaarder de voet: dat zie je van ver.
// ═══════════════════════════════════════════════════════════════════════════════
const PI = Math.PI, keus = (B: Bouwer, k: [number, number, number]) => k[B.niv];
const muur = (st: number): Laag => st ? 'baksteen' : 'breuk', tint = (st: number) => st ? .35 : .2;
/** Een schuine voet waar stenen op afketsen. */
function talud(B: Bouwer, b: number, uit: number, h: number, L: Laag) { const o = rechthoek(b + uit * 2, b + uit * 2, -3), i = rechthoek(b, b, h); o.forEach(([a, c], k) => { const [p, q] = i[k]; B.vier(a, c, q, p, L, { tint: .2 }); }); }
/** Smal schietgat: een donkere gleuf in een stenen lijst. */
function gleuf(B: Bouwer, y: number, z: number, h = 1.3) { if (B.niv > 1) return; B.in([0, y, z], 0, () => { B.blok(0, 0, .01, .2, h, .06, 'stof', { ...B.kleur('nacht'), zonder: 'a' }); if (!B.niv) for (const e of [1, -1]) B.blok(e * .22, -.1, .02, .2, h + .2, .1, 'blok', { zonder: 'a', tint: .1 }); }); }
/** Een rij kantelen rondom, op de rand van een vloer. */
const kroon = (B: Bouwer, b: number, y: number, L: Laag, h = 1.7) => { const q = b / 2 - .22; B.in([0, y, 0], 0, () => B.kantelen([[-q, 0, q], [q, 0, q], [q, 0, -q], [-q, 0, -q]], .45, h, L, { stap: 1.5, dicht: true })); };
/** Uitkragende stenen onder een verdieping. */
const kraag = (B: Bouwer, b: number, y: number, n: number, uit: number, L: Laag = 'blok') => { if (B.niv > 1) return; krans(B, 0, 0, 4, () => { for (let k = 0; k < n; k++) { const x = -b / 2 + (k + .5) * b / n; B.blok(x, y - .9, b / 2 + uit * .28, .36, .5, uit * .56, L, { zonder: 'ba', tint: .1 }); B.blok(x, y - .45, b / 2 + uit * .5, .36, .46, uit, L, { zonder: 'ba', tint: .1 }); } }); };

/** Versterkte toren: de stenen schacht van de wachttoren met een houten gaanderij eromheen. */
const gaanderij = (st: number) => (B: Bouwer) => {
  const L = muur(st), h = 16.4, b = 5.6, g = 8.1, y = 14.8; if (st) trans(B, b, -3, h, 'baksteen', { lijst: 'blok', band: 2.7, hoek: true }); else { for (const [a, c] of rechthoek(b, b, -3)) B.vier(a, c, [c[0], h, c[2]], [a[0], h, a[2]], L, { tint: .2, seg: B.niv ? undefined : [2, 5] }); }
  talud(B, b + .1, .7, 2.4, 'blok'); B.raam([0, 0, b / 2 + .55], 0, 1.3, 2.2, 'beslagdeur', { diep: .7 }); krans(B, 0, 0, 4, i => { gleuf(B, 4.2, b / 2); gleuf(B, 7.6, b / 2); gleuf(B, 11, b / 2); if (i && !B.niv) for (const y of [6.1, 9.6]) B.blok(0, y, b / 2 + .08, b + .2, .22, .16, 'blok', { zonder: 'ba', tint: .1 }); });
  /* de gaanderij hangt op schuine balken en heeft gaten in de vloer */ krans(B, 0, 0, 4, () => { if (B.niv > 1) return; for (const x of [-2.4, -.8, .8, 2.4]) { B.balk([x, y - 1.9, b / 2], [x, y - .1, g / 2 - .1], .24, 'balk'); if (!B.niv) B.balk([x, y - .1, b / 2 - .2], [x, y - .1, g / 2 + .25], .24, 'balk'); } });
  B.blok(0, y, 0, g, .24, g, 'plank', { zonder: '' }); krans(B, 0, 0, 4, () => { const z = g / 2 - .08; if (B.niv) { B.blok(0, y + .24, z, g, 1.25, .16, 'plank', { zonder: 'o' }); B.blok(0, y + 2, z, g, .5, .16, 'plank', { zonder: '' }); if (B.niv < 2) for (const x of [-g / 2 + .1, 0, g / 2 - .1]) B.balk([x, y, z], [x, y + 2.6, z], .2, 'balk'); return; } const n = 15; for (let i = 0; i < n; i++) { const x = -g / 2 + (i + .5) * g / n; B.blok(x, y + .24, z, g / n * .95, 1.2 + B.tussen(-.06, .06), .1, 'plankgrijs', { zonder: 'o', tint: .3 }); B.blok(x, y + 1.95, z, g / n * .95, .62, .1, 'plankgrijs', { zonder: '', tint: .3 }); } for (const x of [-g / 2 + .1, -1.35, 1.35, g / 2 - .1]) B.balk([x, y, z - .04], [x, y + 2.7, z - .04], .22, 'balk'); B.balk([-g / 2, y + 1.55, z], [g / 2, y + 1.55, z], .14, 'balk', { kop: false }); });
  B.schild(g - .2, g - .2, y + 2.6, 4.6, 0, st ? 'lei' : 'leien', { over: .5 }); if (B.niv < 2) vlag(B, 0, y + 7, 0, 2.6, 'blauw', 1.9);
};
/** Donjon: een hoge woontoren met steunberen, uitkragende kantelen en een hoektorentje op elke hoek. */
const donjon = (st: number) => (B: Bouwer) => {
  const L = muur(st), b = 6.9, h = 20.4, t = tint(st); if (st) trans(B, b, -3, h, 'baksteen', { lijst: 'blok', band: 3.4 }); else for (const [a, c] of rechthoek(b, b, -3)) B.vier(a, c, [c[0], h, c[2]], [a[0], h, a[2]], 'breuk', { tint: .2, seg: B.niv ? undefined : [3, 7] });
  talud(B, b + .1, .75, 2.8, 'blok'); for (const ex of [1, -1]) for (const ez of [1, -1]) { B.blok(ex * (b / 2 - .35), 0, ez * (b / 2 - .35), 1.5, 15.4, 1.5, 'blok', { zonder: 'o', tint: .12 }); }
  krans(B, 0, 0, 4, i => { if (B.niv > 1) return; if (i) gleuf(B, 3.6, b / 2, 1.5); for (const x of [-1.25, 1.25]) { if (st) B.raam([x, 7, b / 2 + .02], 0, 1, 1.9, 'kruis', { diep: .08 }); else B.raam([x, 7, b / 2 + .02], 0, .8, 1.7, 'gotisch', { diep: .08 }); } for (const y of [11.4, 15.6]) B.raam([0, y, b / 2 + .02], 0, 1.1, 1.9, 'kruis', { diep: .08 }); if (!B.niv) for (const y of [10.3, 14.5]) B.blok(0, y, b / 2 + .06, b - .6, .24, .14, 'blok', { zonder: 'ba', tint: .1 }); });
  B.raam([0, 2.5, b / 2 + .06], 0, 1.3, 2.3, 'beslagdeur', { diep: .1 }); if (B.niv < 2) for (let k = 0; k < 5; k++) B.blok(.1 + (4 - k) * .46, 0, b / 2 + .75, .5, .5 * (k + 1), 1.1, 'blok', { zonder: 'o', tint: .15 }); /* een trap langs de gevel naar de deur op de verdieping */
  const g = b + 1.5; kraag(B, b, h, 7, .75, st ? 'blok' : 'blok'); B.blok(0, h, 0, g, .5, g, L, { zonder: '', top: 'grind', tint: t }); kroon(B, g, h + .5, L); for (const ex of [1, -1]) for (const ez of [1, -1]) { const x = ex * (g / 2 - .3), z = ez * (g / 2 - .3), n = keus(B, [10, 7, 5]); B.draaibank(x, z, B.niv > 1 ? [[.3, h - 1.6], [1.05, h], [1.05, h + 3.4]] : [[.18, h - 2.2], [.8, h - .9], [1.05, h - .2], [1.05, h + 3.4]], n, L, { tint: t }); B.kegel(x, h + 3.4, z, 1.3, 2.9, st ? 'lei' : 'leien', { n }); }
  B.schild(b - 1.6, b - 1.6, h + .5, 4.2, 0, st ? 'lei' : 'leien', { over: .2 }); if (B.niv < 2) vlag(B, 0, h + 4.6, 0, 4, 'blauw', 2.8);
};
/** Geschuttoren: laag en dik, met kanonnen in twee lagen en op het dak. */
const geschut = (st: number) => (B: Bouwer) => {
  const H = 12.2; rondeel(B, 0, 0, 3.75, H, { dak: 'plat', muur: st ? 'baksteen' : 'blok', kanon: 0, lagen: 1, band: st > 1 ? 3.1 : 2.4 }); krans(B, 0, 0, 6, i => { kanongat(B, [0, 2.9, 3.78], 0, 1); if (i) { kanongat(B, [0, 6, 3.78], 0, .9); kanongat(B, [0, 9, 3.78], 0, .9); } }, PI / 6); if (B.niv < 2) { krans(B, 0, 0, 6, () => { kanon(B, 0, H + .06, 2, 0); }, 0); if (!B.niv) krans(B, 0, 0, 6, i => { if (i % 2) B.balk([0, 3.15, 3.4], [0, 3.25, 4.5], .28, 'stof', B.kleur('staalDonker')); }, PI / 6); }
  B.raam([0, 0, 4.02], 0, 1.4, 2.3, 'beslagdeur', { diep: .3 }); /* traptoren met een kap, en de vlag */ const n = keus(B, [9, 7, 5]); B.draaibank(0, -.2, [[1.15, H], [1.15, H + 3]], n, st ? 'baksteen' : 'blok', { tint: tint(st) }); B.draaibank(0, -.2, [[1.15, H + 2.8], [1.4, H + 3], [1.4, H + 3.2]], n, 'blok', { tint: .1 }); B.kegel(0, H + 3.2, -.2, 1.5, 2.6, 'lei', { n }); if (B.niv < 2) { krans(B, 0, -.2, 4, () => gleuf(B, H + 1, 1.14, 1.1)); vlag(B, 0, H + 5.4, -.2, 3.4, 'blauw', 2.6); arkel(B, 2.9, H - 2, 2.9, .8, st > 1 ? 'petrol' : 'lei'); }
};
for (const [n, f] of [['wachttoren2', gaanderij], ['wachttoren3', donjon], ['wachttoren4', geschut]] as const) for (const st of [0, 1]) M(st ? `${n}:${st}` : n, B => { B.stijl = st; f(st)(B); }, { bereik: 6 });

import { Continent, Zetel } from '../core/continent';
import type { GebouwType } from '../core/gebouwen';
import { Kaart } from '../core/kaart';
import { V2, dist2, puntInPolygoon } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import { Wegennet } from '../core/wegen';
import { zoekPlek } from './steden';
import { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// NEDERZETTINGEN: de stadjes van de andere provincies, in hetzelfde landschap als de hoofdstad
// Elk stadje is een kleine Wereld op dezelfde Kaart. Daardoor kan er gewoon in gevochten worden
// en tekent het beeld hem met dezelfde gebouwen, muren en straten als de eigen stad.
// ════════════════════════════════════════════════════════════════════════════════════

/** De grote kaart, gezien vanuit een stadje: andere burchtheuvel, eigen grenzen. */
function plaatselijk(K: Kaart, x: number, z: number, r: number): Kaart { return Object.create(K, { burcht: { value: { x, z } }, binnen: { value: (px: number, pz: number, m = 0) => Math.hypot(px - x, pz - z) < r - m }, vuil: { value: null, writable: true }, bosVuil: { value: [], writable: true } }) as Kaart; }
/** Kale wereld zonder gebouwen: open zee, of een veld ver van alles. */
export const leegLand = (K: Kaart, x: number, z: number, r = 900) => new Wereld(K.seed, null, K.land, plaatselijk(K, x, z, r));

/** Aan welke kant van de weg de boerderijen liggen; aan de andere kant is plaats voor een legerkamp. */
export const boerenkant = (seed: number, prov: number) => new Rng((prov + seed) * 77).kans(.5) ? 1 : -1;
export function bouwStadje(C: Continent, q: Zetel, fort: number, bevolking: number): Wereld {
  const w = new Wereld((C.kaart.seed * 131 + q.prov * 17) >>> 0, null, C.kaart.land, plaatselijk(C.kaart, q.x, q.z, 760)), s = q.prov + C.kaart.seed, P = (x: number, z: number) => C.bij(q, x, z), muurd = fort > 1, rx = 112 + fort * 8, rz = 100 + fort * 6, mz = 22; w.vrijOntgrendeld = true;
  w.zet('kasteel', q.x, q.z, q.rot, 0, 1, fort > 2 ? 1 : 0); const ring = (f: number, a: number) => P(Math.sin(a) * rx * f, mz + Math.cos(a) * rz * f), muur: V2[] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + .2, g = 1 + .05 * Math.sin(a * 3 + s); muur.push(ring(g, a)); }
  const leg = (p: V2[], t: 'straat' | 'weg' | 'pad') => w.legWeg(p, t, true), voor = fort > 2 ? 34 : 25; leg(Wegennet.lijn(P(0, voor), P((hash01(s, 1) - .5) * 26, 90), P(0, q.r + 64)), 'weg'); const boog = (f: number, van: number, tot: number, n: number) => { const p: V2[] = []; for (let i = 0; i <= n; i++) p.push(ring(f, van + (tot - van) * i / n)); return p; }; const b1 = boog(.64, -1.75, 1.75, 22); leg(b1, 'weg'); leg(boog(.86, -1 - hash01(s, 2) * .4, 1 + hash01(s, 3) * .4, 14), 'weg'); if (bevolking > 4500) leg([b1[4], ring(.84, -1.3)], 'weg'); if (bevolking > 6000) leg([b1[18], ring(.84, 1.3)], 'weg'); if (muurd) w.legMuur(muur, true, true);
  const in_ = (p: V2) => puntInPolygoon(p, muur), C0 = P(0, mz), zet = (t: GebouwType, bij: V2, r = 110, ok: (p: V2) => boolean = in_) => { const p = zoekPlek(w, t, bij, r, ok); if (!p) return; w.zet(t, p.x, p.z, p.rot, 0, 1); w.kavels.ruim(w.blok([...w.gebouwen.values()].pop()!)); }; zet(fort > 2 ? 'kerk' : 'kapel', P(-60, 62)); if (fort > 2) zet('markt', P(30, 90)); if (muurd) zet('wachttoren', P(70, 82)); zet('put', P(20, 72)); zet('herberg', P(40, 62));
  // Buiten de poort: boerderijen en een molen langs een veldweg, dwars op de hoofdweg.
  const r = new Rng(s * 77), uit = (p: V2) => !in_(p) && dist2(p, C0) > rx + 34; const zij = r.kans(.5) ? 1 : -1, dw = q.r + 40; leg(Wegennet.lijn(P(0, dw), P(zij * 120, dw + 6 - 30 * r.next()), P(zij * 270, dw - 40 - 80 * r.next())), 'pad'); zet('boerderij', P(zij * 215, dw - 30), 150, uit); zet('boerderij', P(zij * 130, dw), 150, uit); zet('molen', P(zij * 250, dw), 160, uit);
  let n = 0; const max = 26 + bevolking / 170; for (const k of [...w.kavels.alle.values()].sort((a, b) => hash01(a.id, 5) - hash01(b.id, 5))) { const bin = in_(k) && dist2(k, C0) < rx * .97; if (n >= max || k.gebouw || (!bin && hash01(k.id, 8) > .3) || hash01(k.id, 9) > .93) continue; k.zone = 'wonen'; if (w.bouwOp(k, 'huis', 1, hash01(k.id, 3) < .3 + fort * .12 ? 1 : 0)) n++; } for (const k of [...w.kavels.alle.values()]) if (!k.gebouw) w.kavels.weg(k.id); return w;
}

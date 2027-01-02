import { Eenheid, Troepen, deel, samenstel, samenstelVloot, troepBij } from '../../core/eenheden';
import type { VeldSoort } from '../../core/kaart';
import type { Aard as Landschap } from '../../core/landkaart';
import { V2, dist2, lerp, puntInPolygoon } from '../../core/math';
import { Rng, hash01 } from '../../core/rng';
import { Wegennet } from '../../core/wegen';
import { zoekPlek } from '../steden';
import { Wereld } from '../wereld';
import { Partij, Slag, SlagOpzet, SlagSoort, Opstelling } from './slag';
import type { Kant } from './terrein';

// ════════════════════════════════════════════════════════════════════════════════════
// SLAGVELDEN: bouwt het landschap van een slag. De aanvaller komt uit het zuiden, behalve
// voor de eigen stad: daar komt hij uit de richting met het beste open veld.
// ════════════════════════════════════════════════════════════════════════════════════

export interface SlagPlan { soort: SlagSoort; land: Landschap | 'zee'; naam: string; partijen: [Partij, Partij]; troepen: [Troepen, Troepen]; aanvaller: Kant; speler: Kant | null; zaad: number; figMax: number; fort: number; /** De muur is een palissade. */ hout?: boolean; /** De hoofdstad van de speler zelf. */ stad?: Wereld; /** De plek in de wereld waar deze slag om gaat; zonder toneel komt er een los slagveld. */ toneel?: Toneel }
/** Een slagveld in het landschap van het rijk zelf, gezien vanuit aanvaller (a) en verdediger (v). */
export interface Toneel { w: Wereld; soort: SlagSoort; mid: V2; R: number; C: number; a: Opstelling; v: Opstelling; vlootA?: Opstelling; vlootV?: Opstelling; doel: V2 | null; /** Muren in beeld die niet bij deze slag horen: obstakel, geen doelwit. */ muurDicht: boolean }

/** Ommuurde stad met burcht op een heuvel. */
function vesting(w: Wereld, fort: number, hout = false): V2[] {
  const b = w.kaart.burcht, C = { x: 0, z: b.z + 26 }, s = w.seed, rx = 128 + fort * 9, rz = 112 + fort * 6; w.vrijOntgrendeld = true; w.zet('kasteel', b.x, b.z, 0, 0, 1, fort > 2 ? 1 : 0);
  const muur: V2[] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + .2, g = 1 + .05 * Math.sin(a * 3 + s); muur.push({ x: C.x + Math.sin(a) * rx * g, z: C.z + Math.cos(a) * rz * g }); }
  const leg = (p: V2[], t: 'straat' | 'weg') => w.legWeg(p, t, true), zuid = Wegennet.lijn({ x: 0, z: b.z + (fort > 2 ? 34 : 25) }, { x: 14, z: 0 }, { x: 0, z: 250 }); leg(zuid, 'weg'); const ring: V2[] = []; for (let i = 0; i <= 22; i++) { const a = -1.75 + i / 22 * 3.5; ring.push({ x: C.x + Math.sin(a) * rx * .64, z: C.z + Math.cos(a) * rz * .64 }); } leg(ring, 'weg'); leg([ring[ring.length - 1], { x: rx + 30, z: C.z - 14 }, { x: rx + 150, z: C.z + 10 }], 'weg'); leg([ring[5], { x: -rx * .84, z: C.z + rz * .3 }], 'weg'); const ring2: V2[] = []; for (let i = 0; i <= 12; i++) { const a = -.95 + i / 12 * 1.9; ring2.push({ x: C.x + Math.sin(a) * rx * .84, z: C.z + Math.cos(a) * rz * .84 }); } leg(ring2, 'weg'); w.legMuur(muur, true, true, hout);
  const zet = (t: 'kerk' | 'markt' | 'put' | 'wachttoren' | 'herberg', bij: V2, r = 110) => { const p = zoekPlek(w, t, bij, r, q => puntInPolygoon(q, muur)); if (p) { w.zet(t, p.x, p.z, p.rot, 0, 1); w.kavels.ruim(w.blok([...w.gebouwen.values()].pop()!)); } }; zet('kerk', { x: -60, z: C.z + 40 }); if (fort > 1) zet('wachttoren', { x: 70, z: C.z + 60 }); zet('put', { x: 20, z: C.z + 50 }); zet('herberg', { x: 40, z: C.z + 40 }); huizen(w, k => puntInPolygoon(k, muur) && dist2(k, C) < rx * .96, .92); return muur;
}
function huizen(w: Wereld, ok: (p: V2) => boolean, kans: number, max = 90) { let n = 0; for (const k of [...w.kavels.alle.values()].sort((a, b) => hash01(a.id, 5) - hash01(b.id, 5))) { if (n >= max || k.gebouw || !ok(k) || hash01(k.id, 9) > kans) continue; k.zone = 'wonen'; if (w.bouwOp(k, 'huis', 1, hash01(k.id, 3) < .55 ? 1 : 0)) n++; } }
/** Een weg en een paar boerderijen, zodat een open veld geen leegte is. */
function gehucht(w: Wereld, r: Rng) { w.vrijOntgrendeld = true; const z = -30 + r.next() * 60, p = Wegennet.lijn({ x: -470, z: z + 60 * r.next() }, { x: 0, z: z - 46 + 90 * r.next() }, { x: 470, z: z - 60 * r.next() }); w.legWeg(p, 'pad', true); const kant = r.kans(.5) ? 1 : -1, b = zoekPlek(w, 'boerderij', { x: kant * 215, z }, 90); if (b) w.zet('boerderij', b.x, b.z, b.rot, 0, 1); const m = zoekPlek(w, 'molen', { x: -kant * 250, z }, 120); if (m) w.zet('molen', m.x, m.z, m.rot, 0, 1); huizen(w, k => Math.abs(k.x) > 190 && Math.abs(k.x) < 330, .5, 7); }

/** Zoekt buiten de stad een droog en open veld voor het leger van de belegeraar. */
export function legerplaats(w: Wereld, niet: number | null = null): { start: Opstelling; doel: V2; mid: V2; R: number; burcht: { x: number; z: number; r: number } } {
  const K = w.kaart, pt = w.muren.flatMap(m => m.punten), kas = [...w.gebouwen.values()].find(g => g.type === 'kasteel'), c = kas ?? K.burcht, half = kas ? w.blok(kas).d / 2 : 20; let best: { x: number; z: number; r: number; a: number } | null = null, bs = 1e9;
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, sx = Math.sin(a), sz = Math.cos(a); if (niet !== null && Math.cos(a - niet) > .35) continue; let r = pt.length ? 120 : 150; for (const p of pt) { const dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx * sz - dz * sx) < 70) r = Math.max(r, dx * sx + dz * sz); } for (let d = r + 150; d < r + 290; d += 20) { const x = c.x + sx * d, z = c.z + sz * d; if (!K.binnen(x, z, 130)) break; let s = (d - r) * .06, nat = 0; for (let u = -90; u <= 90 && nat < 2 && s < bs; u += 30) for (let v = -60; v <= 30; v += 30) { const px = x + sz * u - sx * v, pz = z - sx * u - sz * v, h = K.hoogte(px, pz); if (h < 1.5) nat++; s += K.helling(px, pz) * 9 + K.bosBij(px, pz) * 3; } if (nat > 1 || s >= bs) continue; /* wordt nooit meer de beste */ for (let q = r + 10; q < d && nat < 2; q += 14) if (K.hoogte(c.x + sx * q, c.z + sz * q) < 1.2) nat += 3; if (nat > 1) continue; s += w.gebouwenBij(x, z, 100).length * 4 + nat * 8; if (s < bs) { bs = s; best = { x, z, r: d, a }; } } }
  best ??= { x: c.x, z: c.z - 460, r: 460, a: Math.PI }; const doel = { x: c.x + Math.sin(kas?.rot ?? 0) * (half + 14), z: c.z + Math.cos(kas?.rot ?? 0) * (half + 14) }, R = Math.min(640, best.r * .56 + 200); return { start: { x: best.x, z: best.z, rot: best.a + Math.PI }, doel, mid: { x: lerp(c.x, best.x, .46), z: lerp(c.z, best.z, .46) }, R, burcht: { x: c.x, z: c.z, r: half + 30 } };
}

export function maakSlag(p: SlagPlan): Slag {
  const r = new Rng(p.zaad ^ 0x51a9), A = p.aanvaller, V = (1 - A) as Kant, paar = <T>(a: T, v: T): [T, T] => A === 0 ? [a, v] : [v, a], basis = { partijen: p.partijen, troepen: p.troepen, aanvaller: A, speler: p.speler, zaad: p.zaad, figMax: p.figMax }; let o: SlagOpzet; void V;
  if (p.toneel) { const T = p.toneel, land = T.soort === 'veld' || T.soort === 'zee'; return new Slag({ ...basis, troepen: land ? [deel(p.troepen[0], T.soort === 'zee'), deel(p.troepen[1], T.soort === 'zee')] : p.troepen, w: T.w, soort: T.soort, mid: T.mid, R: T.R, C: T.C, start: paar(T.a, T.v), vloot: T.vlootA && T.vlootV ? paar(T.vlootA, T.vlootV) : undefined, doel: T.doel, muurDicht: T.muurDicht }); }
  const veld: VeldSoort = p.soort === 'zee' ? 'zee' : p.soort === 'landing' ? 'kust' : p.soort === 'beleg' ? 'beleg' : p.land === 'woud' ? 'woud' : p.land === 'gebergte' ? 'gebergte' : 'vlakte';
  if (p.soort === 'stad' && p.stad) { const l = legerplaats(p.stad), a = Math.atan2(l.start.x - l.burcht.x, l.start.z - l.burcht.z); o = { ...basis, w: p.stad, soort: 'stad', mid: l.mid, R: l.R, C: 4, start: paar<Opstelling>(l.start, { x: l.burcht.x + Math.sin(a) * l.burcht.r, z: l.burcht.z + Math.cos(a) * l.burcht.r, rot: a }), doel: l.doel }; return new Slag(o); }
  const w = new Wereld(p.zaad, veld); if (p.soort === 'beleg') { vesting(w, p.fort, p.hout); const b = w.kaart.burcht; o = { ...basis, w, soort: 'beleg', mid: { x: 0, z: -40 }, R: 370, C: 4, start: paar<Opstelling>({ x: 0, z: 172, rot: Math.PI }, { x: 0, z: b.z + 84, rot: 0 }), doel: { x: 0, z: b.z + (p.fort > 2 ? 46 : 38) } }; }
  else if (p.soort === 'zee') o = { ...basis, troepen: [deel(p.troepen[0], true), deel(p.troepen[1], true)], w, soort: 'zee', mid: { x: 0, z: 0 }, R: 600, C: 8, start: paar<Opstelling>({ x: 0, z: 270, rot: Math.PI }, { x: 0, z: -270, rot: 0 }), doel: null };
  else if (p.soort === 'landing') { gehucht2(w); o = { ...basis, w, soort: 'landing', mid: { x: 0, z: 70 }, R: 420, C: 5, start: paar<Opstelling>({ x: 0, z: -10, rot: Math.PI }, { x: 0, z: -95, rot: 0 }), vloot: paar<Opstelling>({ x: 0, z: 330, rot: Math.PI }, { x: -210, z: 170, rot: 1.2 }), doel: null }; }
  else { gehucht(w, r); const d = p.land === 'gebergte' ? 125 : 140; o = { ...basis, troepen: [deel(p.troepen[0], false), deel(p.troepen[1], false)], w, soort: 'veld', mid: { x: 0, z: 0 }, R: 330, C: 4, start: paar<Opstelling>({ x: 0, z: d, rot: Math.PI }, { x: 0, z: -d, rot: 0 }), doel: null }; }
  return new Slag(o);
}
function gehucht2(w: Wereld) { w.vrijOntgrendeld = true; const p = Wegennet.lijn({ x: -430, z: -190 }, { x: 0, z: -150 }, { x: 430, z: -205 }); w.legWeg(p, 'weg', true); huizen(w, k => Math.abs(k.x) > 60 && Math.abs(k.x) < 260, .4, 14); const m = zoekPlek(w, 'molen', { x: 150, z: -190 }, 120); if (m) w.zet('molen', m.x, m.z, m.rot, 0, 1); }

/** Een verzonnen leger voor een losse slag. */
export function proefLeger(n: number, aard: Parameters<typeof samenstel>[1], tijdperk: number, o: { tuig?: number; garnizoen?: boolean; schepen?: number; landing?: boolean; eigen?: Eenheid } = {}): Troepen { const t = n > 0 ? samenstel(n, aard, tijdperk, o) : {}; if (o.schepen) troepBij(t, samenstelVloot(o.schepen, aard, tijdperk, o.landing)); return t; }

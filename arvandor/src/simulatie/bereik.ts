import { DEKKINGEN, Dekking, Gebouw, GebouwType, heeftDek, info, opKade } from '../core/gebouwen';
import { Blok, naarWereld } from '../core/kavels';
import type { V2 } from '../core/math';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// BEREIK: wie zit er zonder, en waar helpt een nieuw gebouw het meest?
// Zonder kan twee dingen betekenen: te ver lopen, of een volle markt om de hoek. Dat is een ander probleem met
// dezelfde oplossing, maar op een andere plek. Dezelfde regels als `Wereld.dekkingRonde`.
// ════════════════════════════════════════════════════════════════════════════════════

/** Het gebouw dat de raadsheer aanraadt als een voorziening tekortschiet. */
export const HELPT: Record<Dekking, GebouwType> = { water: 'put', markt: 'markt', geloof: 'kapel', vermaak: 'herberg', zorg: 'hospitaal', onderwijs: 'school', veiligheid: 'wachttoren' };

/** Hoeveel mensen het zonder doen, en hoeveel daarvan wel dichtbij wonen maar voor een volle deur staan. */
export function tekort(w: Wereld, d: Dekking): { mist: number; vol: number } { const mist = w.stat.bewoners * (1 - (w.stat.dekking[d] ?? 0)); return { mist, vol: Math.min(mist, w.stat.vol[d] ?? 0) }; }

const knoopVoor = (w: Wereld, t: GebouwType, p: V2 & { rot: number }) => { const m = w.maten(t, info(t).modellen[0]), e = w.net.wegBij(naarWereld(p, 0, (opKade(t) ? -1 : 1) * m.d / 2), 34) ?? w.net.wegBij(p, Math.hypot(m.b, m.d) / 2 + 40); return e ? e.t < .5 ? e.weg.a : e.weg.b : 0; };

/** Hoeveel mensen er op deze plek voor het eerst bij kunnen. */
export function erbij(w: Wereld, t: GebouwType, p: V2 & { rot: number }, weg: readonly Gebouw[] = []): number {
  const D = info(t).dekt, k = D && knoopVoor(w, t, p); if (!D || !k) return 0; const d = w.net.afstanden([k], D.bereik / 1.35); let n = 0; for (const g of w.gebouwenBij(p.x, p.z, D.bereik)) if (g.type === 'huis' && g.bewoners && !heeftDek(g, D.soort) && !weg.includes(g)) { const s = d.get(g.knoop); if (s !== undefined && s * 1.35 < D.bereik) n += g.bewoners; } return Math.min(D.cap, n);
}

export interface Voorstel { x: number; z: number; rot: number; /** Mensen die er eindelijk bij kunnen. */ n: number; /** Uitkoop van huizen die in de weg staan. */ goud: number; huizen: number }
/** De plek waar dit gebouw de meeste mensen helpt die het nu zonder doen. Huizen die in de weg staan tellen mee in de prijs. */
export function bestePlek(w: Wereld, t: GebouwType): Voorstel | null {
  const D = info(t).dekt; if (!D) return null; const cel = new Map<string, { x: number; z: number; n: number }>(), C = Math.max(50, D.bereik / 5); for (const g of w.gebouwen.values()) if (g.type === 'huis' && g.bewoners && !heeftDek(g, D.soort)) { const s = `${Math.round(g.x / C)}|${Math.round(g.z / C)}`, q = cel.get(s) ?? { x: Math.round(g.x / C) * C, z: Math.round(g.z / C) * C, n: 0 }; q.n += g.bewoners; cel.set(s, q); }
  const R = D.bereik / 1.35 * .75, L = [...cel.values()], druk = L.map(a => ({ ...a, som: L.reduce((s, b) => s + (Math.hypot(a.x - b.x, a.z - b.z) < R ? b.n : 0), 0) })).sort((a, b) => b.som - a.som), kern: typeof druk = []; for (const q of druk) if (kern.length < 5 && kern.every(o => Math.hypot(o.x - q.x, o.z - q.z) > R * .5)) kern.push(q);
  let best: Voorstel | null = null, bw = 0; for (const q of kern) { const kand: (Voorstel & { v: number })[] = [], m = w.maten(t, info(t).modellen[0]); for (const id of w.net.bijGebied(q, q, R * .6)) { const g = w.net.wegen.get(id)!; if (g.brug) continue; const a = w.net.knopen.get(g.a)!, b = w.net.knopen.get(g.b)!, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, d = Math.hypot(mx - q.x, mz - q.z); if (d > R * .6) continue; for (const k of [1, -1]) { const p = w.richt(t, { x: mx - (b.z - a.z) / g.L * k * (m.d / 2 + 4), z: mz + (b.x - a.x) / g.L * k * (m.d / 2 + 4) }, 0); if (w.keur(t, p.x, p.z, p.rot, 0, true)) continue; const u = w.uitkoop({ ...p, ...m } as Blok); kand.push({ ...p, n: 0, goud: u.goud, huizen: u.weg.length, v: d + u.goud * .35 }); } }
    kand.sort((a, b) => a.v - b.v); for (const k of kand.slice(0, 7)) { k.n = erbij(w, t, k); const v = k.n - k.goud * 2 - k.huizen * 12; if (v > bw) { bw = v; best = { x: k.x, z: k.z, rot: k.rot, n: k.n, goud: k.goud, huizen: k.huizen }; } } } return best;
}
export const naamVan = (d: Dekking) => DEKKINGEN[d].naam;

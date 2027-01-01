import type { GebouwType } from '../core/gebouwen';
import { V2, dist2, lerp } from '../core/math';
import { hash01 } from '../core/rng';
import { WegType } from '../core/wegen';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// STADSPLAN: hoe een middeleeuwse stad gegroeid zou zijn
//  1. een poort per hoofdweg naar buiten, plus de rivierpoort bij de brug;
//  2. hoofdstraten van de burcht naar die poorten, die buiten als landweg doorlopen;
//  3. de muurstraat achter de muur langs, en buiten de muur een kade aan het water;
//  4. ringen en zijstraten daartussen, per stuk tussen twee kruispunten. Een stuk dat niet past
//     vervalt in zijn geheel, dus geen enkele straat loopt dood.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Plan { punt: (a: number, r: number) => V2; muur: V2[]; poorten: { a: number; p: V2 }[]; /** Grootste straal binnen de muur op een hoek. */ rand: (a: number) => number; uit: V2[][]; over: V2; zuid: (x: number, d: number) => V2; kade: V2[] }
const TAU = Math.PI * 2, RINGEN = [96, 137, 178, 219, 260, 301], MUUR = 368;
/** Hoofdwegen naar het land: hoek en neiging om te buigen. */
const LANDWEG: [number, number][] = [[1.62, -.06], [2.45, .1], [3.5, -.08], [4.35, .1]];

export function stadsplan(w: Wereld): Plan {
  const K = w.kaart, C = { x: K.burcht.x, z: K.burcht.z }, s = w.seed, golf = (a: number) => 11 * Math.sin(3 * a + s) + 6 * Math.sin(5 * a + s * 2.3), punt = (a: number, r: number): V2 => ({ x: C.x + Math.sin(a) * (r + golf(a)) * 1.16, z: C.z + Math.cos(a) * (r + golf(a)) });
  const oever = (p: V2) => p.z > K.rivierZ(p.x) ? -99 : K.rivierD(p.x, p.z) - K.rivierBreedte(p.x), droog = (p: V2, m = 30) => K.hoogte(p.x, p.z) > 2.2 && Math.abs(K.rivierD(p.x, p.z)) > K.rivierBreedte(p.x) + m && K.binnen(p.x, p.z, 40);
  // ─── Omtrek: hooguit 368 m, en 40 m van het water zodat er een kade voor de muur past ───
  const M = 144, ruw: number[] = []; for (let i = 0; i < M; i++) { const a = i / M * TAU; let r = 140; while (r < MUUR && oever(punt(a, r + 3)) > 40 && K.hoogte(punt(a, r + 3).x, punt(a, r + 3).z) > 2) r += 3; ruw.push(r); }
  const laag = ruw.map((_, i) => Math.min(ruw[(i + M - 1) % M], ruw[i], ruw[(i + 1) % M])), glad = laag.map((_, i) => { let t = 0, n = 0; for (let k = -3; k <= 3; k++) { const g = 4 - Math.abs(k); t += Math.min(laag[(i + k + M) % M], laag[i] + 8) * g; n += g; } return Math.min(t / n, laag[i] + 1); });
  const rmuur = (a: number) => { const f = ((a / TAU % 1) + 1) % 1 * M, i = Math.floor(f); return lerp(glad[i % M], glad[(i + 1) % M], f - i); }, rand = (a: number) => rmuur(a) - 26;
  // ─── Bouwen in hele stukken ───
  const kan = (p: V2[], type: WegType) => { const u = w.net.keur(p, type); if (u.fout && u.fout !== 'Te kort') return false; for (let i = 1; i < p.length; i++) { if (w.botst({ x: (p[i].x + p[i - 1].x) / 2, z: (p[i].z + p[i - 1].z) / 2, rot: Math.atan2(-(p[i].z - p[i - 1].z), p[i].x - p[i - 1].x), b: dist2(p[i - 1], p[i]), d: 8 }, 0, .2)) return false; } return true; }, leg = (p: V2[], type: WegType) => { if (p.length < 2 || !kan(p, type)) return false; return w.legWeg(p, type, true).ok; };
  // ─── Hoeken: hoofdstraten naar de poorten, daartussen zijstraten ───
  const hoofd = [0, ...LANDWEG.map(l => l[0])], spaken: { a: number; hoofd: boolean }[] = []; hoofd.forEach((a, i) => { const b = hoofd[i + 1] ?? TAU, n = Math.max(1, Math.round((b - a) / .5)); spaken.push({ a, hoofd: true }); for (let k = 1; k < n; k++) spaken.push({ a: lerp(a, b, k / n), hoofd: false }); });
  const S = spaken.length, hoek = (i: number, r: number) => { const q = spaken[(i + S) % S]; return q.a + (i >= S ? TAU : 0) + (q.hoofd ? 0 : .07 * Math.sin(r / 58 + q.a * 9)); }, op = (i: number, r: number) => punt(hoek(i, r), r);
  // ─── Grote gebouwen midden in een blok, met de voordeur naar een straat ───
  const midden = (i: number, r: number) => (hoek(i, r) + hoek(i + 1, r)) / 2, zet = (t: GebouwType, p: V2, rot: number) => { if (!w.keur(t, p.x, p.z, rot)) w.zet(t, p.x, p.z, rot, 0, 1); }, nr = (a: number) => spaken.reduce((b, q, i) => Math.abs(q.a - a) < Math.abs(spaken[b].a - a) ? i : b, 0);
  /* Probeert blokken rond de gewenste spaak en straal tot het gebouw past; op een steile helling kan dat verderop zijn. */
  { const zoek = (t: GebouwType, van: number, r0: number, bezet: number) => { for (const di of [0, -1, 1, 2, -2, 3, -3]) for (const r of [r0, r0 + 41, r0 - 41]) { const i = (van + di + S) % S; if (i === bezet) continue; const a = midden(i, r), p = punt(a, r); if (r > rand(a) - 30 || w.keur(t, p.x, p.z, a)) continue; w.zet(t, p.x, p.z, a, 0, 1); return i; } return -1; }; const k = zoek('kathedraal', nr(4.35), 217, -1); zoek('universiteit', nr(1.62) - 1, 224, k); for (const [h, r] of [[2.45, 280], [3.5, 239], [.0, 157], [1.62, 280]] as const) { const j = nr(h), q = hoek(j, r), p = punt(q + 26 / (r * 1.04), r); zet('kerk', punt(q + (18 + 8) / (r * 1.04), r), Math.atan2(punt(q, r).x - p.x, punt(q, r).z - p.z)); } }
  // ─── De muurstraat, de ringen en de zijstraten ───
  /** Een ring tussen twee spaken; waar de muurstraat hem kruist houdt hij daar op, als de hoek ruim genoeg is. */
  const ring = (i: number, r: number, type: WegType) => { const a = hoek(i, r), b = hoek(i + 1, r), N = 24, ruim = (f: number) => rand(lerp(a, b, f)) - r; let f0 = 0, f1 = 1; if (ruim(0) < 27 && ruim(1) < 27) return; if (ruim(0) < 27) while (f0 < 1 && ruim(f0) < 1) f0 += 1 / N / 4; if (ruim(1) < 27) while (f1 > 0 && ruim(f1) < 1) f1 -= 1 / N / 4; for (let k = 1; k < N; k++) { const f = k / N; if (f > f0 && f < f1 && ruim(f) < 0) return; } const eind = ruim(0) < 27 ? f0 : ruim(1) < 27 ? f1 : -1; if (eind >= 0) { const h = lerp(a, b, eind), hel = Math.abs(rand(h + .06) - rand(h - .06)) / .12 / (r * 1.08); if (hel < .5 || (f1 - f0) * (b - a) * r < 45) return; }
    const A = lerp(a, b, f0), B = lerp(a, b, f1), n = Math.max(2, Math.round((B - A) * r * 1.08 / 13.5)), p: V2[] = []; for (let k = 0; k <= n; k++) p.push(punt(lerp(A, B, k / n), r)); leg(p, type); };
  for (let i = 0; i < S; i++) { const r = RINGEN[0], a = hoek(i, r), e = rand(a); /* begin: de hoofdstraten sluiten aan op de burchtring, zijstraten op een ring verder */ const van = spaken[i].hoofd ? 0 : i % 2 ? 1 : 2; let vorig = -1; const R = [...RINGEN.filter((q, j) => j >= van && q < e - 27)]; for (const q of [...R, rand(hoek(i, e))]) { if (vorig > 0) { const n = Math.max(1, Math.round((q - vorig) / 13.7)), p: V2[] = []; for (let k = 0; k <= n; k++) p.push(op(i, lerp(vorig, q, k / n))); leg(p, 'straat'); } vorig = q; } }
  for (let i = 0; i < S; i++) { const e = rand(spaken[i].a), a = hoek(i, e), b = hoek(i + 1, rand(hoek(i + 1, e))), n = Math.max(2, Math.round((b - a) * e * 1.08 / 13.5)), p: V2[] = []; for (let k = 0; k <= n; k++) { const h = lerp(a, b, k / n); p.push(punt(h, rand(h))); } leg(p, 'straat'); }
  RINGEN.forEach((r, j) => { for (let i = 0; i < S; i++) ring(i, r, j % 2 && j > 2 ? 'weg' : 'straat'); });
  // Stegen breken de lange blokken, om en om tussen twee ringen.
  for (let i = 0; i < S; i++) RINGEN.forEach((r, j) => { if (j < 2 || hash01(s, i, j) > .8) return; const f = lerp(.34, .66, hash01(s, j, i)), a = lerp(hoek(i, r), hoek(i + 1, r), f), e = rand(a), q = RINGEN[j + 1] ?? 1e9, tot = q < e - 27 ? q : e; if (e - r < 27 || tot - r > 90 || !w.net.wegBij(punt(a, r), 3) || !w.net.wegBij(punt(a, tot), 3)) return; const n = Math.max(1, Math.round((tot - r) / 13.7)), p: V2[] = []; for (let k = 0; k <= n; k++) p.push(punt(a, lerp(r, tot, k / n))); leg(p, 'weg'); });
  // ─── Hoofdstraat: burchtpoort, rivierpoort, brug ───
  const voor: V2 = { x: C.x - 1, z: C.z + 49 }, ring0 = punt(0, RINGEN[0]); leg([voor, { x: (voor.x + ring0.x) / 2, z: (voor.z + ring0.z) / 2 }, ring0], 'straat'); const qz = (x: number) => K.rivierZ(x) - (K.rivierBreedte(x) + 27) * Math.hypot(1, (K.rivierZ(x + 8) - K.rivierZ(x - 8)) / 16), Q = { x: C.x, z: qz(C.x) }, over: V2 = { x: C.x + 8, z: K.rivierZ(C.x + 8) + K.rivierBreedte(C.x + 8) + 34 };
  const poorten = hoofd.map(a => ({ a, p: punt(a, rmuur(a)) })); { const van = op(0, rand(0)), n = Math.max(1, Math.round(dist2(van, Q) / 13)), p: V2[] = []; for (let k = 0; k <= n; k++) p.push({ x: lerp(van.x, Q.x, k / n), z: lerp(van.z, Q.z, k / n) }); w.legWeg(p, 'straat', true); const nb = Math.round(dist2(Q, over) / 14), br: V2[] = []; for (let k = 0; k <= nb; k++) br.push({ x: lerp(Q.x, over.x, k / nb), z: lerp(Q.z, over.z, k / nb) }); w.legWeg(br, 'straat', true); }
  // ─── De muur: recht en haaks op de weg bij elke poort, daartussen vloeiend ───
  const muur: V2[] = [], bij = (p: V2, m: number) => muur.some(q => dist2(q, p) < m); const P: { a: number; p: V2; vast: boolean }[] = []; for (const g of poorten) { const ux = Math.sin(g.a) * 1.16, uz = Math.cos(g.a), L = Math.hypot(ux, uz), nx = uz / L, nz = -ux / L; for (const e of [-17, 17]) P.push({ a: g.a + e / (rmuur(g.a) * 1.08), p: { x: g.p.x + nx * e, z: g.p.z + nz * e }, vast: true }); }
  const N = 84; for (let i = 0; i < N; i++) { const a = i / N * TAU; if (poorten.some(g => Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))) * rmuur(a) < 40)) continue; P.push({ a, p: punt(a, rmuur(a)), vast: false }); } P.sort((a, b) => ((a.a % TAU) + TAU) % TAU - ((b.a % TAU) + TAU) % TAU);
  for (let i = 0; i < P.length; i++) { const q = P[i]; if (!q.vast) { const v = muur[muur.length - 1] ?? P[P.length - 1].p, n = P[(i + 1) % P.length].p, L = dist2(v, n) || 1, uitwijk = Math.abs((q.p.x - v.x) * (n.z - v.z) - (q.p.z - v.z) * (n.x - v.x)) / L; if (bij(q.p, 23) || (uitwijk < 1.6 && dist2(v, n) < 64)) continue; } muur.push(q.p); }
  w.legMuur(muur, true, true);
  // ─── Kade langs de rivier, voor de muur ───
  const nat: number[] = []; for (let i = 0; i < 360; i++) { const a = i / 360 * TAU, r = rmuur(a); if (r < MUUR - 14 && Math.cos(a) > -.2) nat.push(punt(a, r).x); } const x0 = Math.min(C.x - 60, ...nat), x1 = Math.max(C.x + 60, ...nat), kade: V2[] = []; const nk = (van: number, tot: number) => { const n = Math.max(1, Math.round(Math.abs(tot - van) / 13.5)); for (let k = 1; k <= n; k++) { const x = lerp(van, tot, k / n); kade.push({ x, z: qz(x) }); } }; kade.push({ x: x0, z: qz(x0) }); nk(x0, C.x); nk(C.x, x1); for (const kant of [kade.filter(p => p.x <= C.x + .1).reverse(), kade.filter(p => p.x >= C.x - .1)]) { const p: V2[] = [Q]; for (const q of kant.slice(1)) { if (!kan([p[p.length - 1], q], 'straat')) break; p.push(q); } if (p.length > 2) w.legWeg(p, 'straat', true); }
  // ─── Landwegen: van de poort het land in ───
  const uit: V2[][] = []; for (const [a, bocht] of LANDWEG) { const van = punt(a, rand(a)), ux = Math.sin(a) * 1.16, uz = Math.cos(a), L = Math.hypot(ux, uz), p: V2[] = [van]; let q = van, h = Math.atan2(ux, uz); for (let i = 1; i <= 5; i++) { q = { x: van.x + ux / L * 13.6 * i, z: van.z + uz / L * 13.6 * i }; p.push(q); } w.legWeg(p, 'straat', true); uit.push(landweg(w, q, h, bocht, 'weg')); }
  // ─── Voorstad aan de overkant: straten van kruispunt tot kruispunt, en drie wegen verder ───
  const zuid = (x: number, d: number): V2 => ({ x, z: K.rivierZ(x) + K.rivierBreedte(x) + d }), D = [34, 75, 116, 157], kr = (i: number, d: number) => { const x = over.x + i * 82 + (d - 34) * .06; return zuid(x, d + (d > 34 ? 5 * Math.sin(x / 60) : 0)); }, tussen = (a: V2, b: V2, volg: ((x: number) => V2) | null) => { const n = Math.max(1, Math.round(dist2(a, b) / 13.5)), p: V2[] = [a]; for (let k = 1; k < n; k++) { const x = lerp(a.x, b.x, k / n); p.push(volg ? volg(x) : { x, z: lerp(a.z, b.z, k / n) }); } p.push(b); return p; };
  for (const d of D) for (let i = -3; i < 3; i++) leg(tussen(kr(i, d), kr(i + 1, d), x => zuid(x, d + (d > 34 ? 5 * Math.sin(x / 60) : 0))), d === 34 ? 'straat' : 'weg'); for (let i = -3; i <= 3; i++) for (let k = 0; k < 3; k++) leg(tussen(kr(i, D[k]), kr(i, D[k + 1]), null), i ? 'weg' : 'straat');
  const ver = (van: V2, h: number, volg: ((x: number, i: number) => V2) | null) => { const p: V2[] = [van]; let q = van; for (let i = 1; i < 80; i++) { h += .05 * Math.sin(i / 7); q = volg ? volg(van.x + Math.sign(h) * 14 * i, i) : { x: q.x + Math.sin(h) * 14, z: q.z + Math.cos(h) * 14 }; if (!K.binnen(q.x, q.z, 60) || !droog(q, 22)) break; p.push(q); } if (p.length > 1) w.legWeg(p, 'weg', true); uit.push(p); }; ver(kr(0, 157), 0, null); ver(kr(3, 75), 1, (x, i) => zuid(x, 75 + 5 * Math.sin(kr(3, 75).x / 60) + i * 1.5)); ver(kr(-3, 75), -1, (x, i) => zuid(x, 75 + 5 * Math.sin(kr(-3, 75).x / 60) + i * 1.4));
  snoei(w, p => { for (const g of poorten) if (dist2(g.p, p) < 60) return true; return dist2(p, voor) < 6; }); return { punt, muur, poorten, rand, uit, over, zuid, kade };
}

/** Haalt straatjes weg die in de stad nergens op uitkomen (na het vervallen van een stuk). */
function snoei(w: Wereld, houd: (p: V2) => boolean) {
  const N = w.net, C = w.kaart.burcht; for (let n = 0; n < 40; n++) { const weg: number[] = []; for (const k of N.knopen.values()) if (k.wegen.length === 1 && Math.hypot((k.x - C.x) / 1.16, k.z - C.z) < 380 && w.binnenMuur(k) && !houd(k)) weg.push(k.wegen[0]); if (!weg.length) break; for (const id of weg) N.verwijder(id); } w.naWegen();
}

/** Een weg het land in tot de rand van de kaart: zoekt de flauwste helling en blijft weg van het water. */
export function landweg(w: Wereld, van: V2, h: number, bocht: number, type: WegType): V2[] {
  const K = w.kaart, droog = (p: V2, m: number) => K.hoogte(p.x, p.z) > 1.8 && Math.abs(K.rivierD(p.x, p.z)) > K.rivierBreedte(p.x) + m, l: V2[] = [van]; let q = van; for (let i = 0; i < 110; i++) { h += bocht * .06 * Math.sin(i / 9); let best = 1e9, bh = h; for (const d of [-.5, -.25, 0, .25, .5]) { const t = { x: q.x + Math.sin(h + d) * 14, z: q.z + Math.cos(h + d) * 14 }, k = K.helling(t.x, t.z) * 5 + Math.abs(d) * .9 + (droog(t, 30) ? 0 : 50); if (k < best) { best = k; bh = h + d; } } q = { x: q.x + Math.sin(bh) * 14, z: q.z + Math.cos(bh) * 14 }; if (!K.binnen(q.x, q.z, 30) || !droog(q, 18)) break; l.push(q); } if (l.length > 1 && !w.legWeg(l, type, true).ok) for (let i = 0; i + 1 < l.length; i++) if (!w.legWeg([l[i], l[i + 1]], type, true).ok) return l.slice(0, i + 1); return l;
}

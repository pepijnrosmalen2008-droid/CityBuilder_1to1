import * as THREE from 'three';
import { opLijn } from '../core/continent';
import { Eenheid, eenheid, isStuk, troepLijst, troepTel } from '../core/eenheden';
import { clamp } from '../core/math';
import { hash01 } from '../core/rng';
import type { Leger } from '../simulatie/oorlog';
import { ROMP } from '../simulatie/slag/slag';
import type { Mars, Plek, Veldtocht } from '../simulatie/veldtocht';
import type { Beeld } from './beeld';
import { Bieb, Emmers, STAP_I, Verzameling, strijdMaterialen } from './bieb';
import { DEK, TWEEDE, Vlakken, lineair } from './slagbeeld';
import { DOET, HOUDING, UITERLIJK } from './strijd';

// ════════════════════════════════════════════════════════════════════════════════════
// LEGERS EN VLOTEN IN DE WERELD
// Elk leger van elk huis staat ergens: in zijn kamp, op mars over de weg of voor anker. Hoe dichterbij,
// hoe meer man; elke figuur loopt zelf naar zijn plaats, dus opbreken en opstellen gaan vanzelf.
// ════════════════════════════════════════════════════════════════════════════════════

interface Fig { e: Eenheid; /** Plaats in de slagorde, in meters. */ lx: number; lz: number; /** Plaats in de marscolonne. */ kx: number; achter: number; x: number; z: number; rot: number; v: number; fase: number; zaad: number; vaan: boolean; /** Zit bij het vuur. */ rust: boolean }
export interface Groep { l: Leger; sl: string; F: Fig[]; /** Lengte van de colonne. */ lang: number; plek: Plek & { loopt: boolean }; mars: Mars | null; d: number; v: number; x: number; y: number; z: number; r: number; dicht: boolean; kamp: string }
/** Zoveel meter blijft een leger als figuren te zien. */
const VER = { laag: 650, midden: 1000, hoog: 1500, ultra: 1900 }, MAN = { laag: 26, midden: 46, hoog: 78, ultra: 104 };
const HUIZENTAL = 6;

export class LegersBeeld {
  readonly groepen = new Map<number, Groep>(); gekozen = -1; wijst = -1; readonly kampen: Verzameling; private E: Emmers; private Es: Emmers | null = null; private vl: Vlakken; private ringen: Vlakken; private nr: Record<string, number> = {}; private d = new Float32Array(STAP_I); private bol = new THREE.Sphere(new THREE.Vector3(), 2); /** Legers die nu op een slagveld staan. */ readonly weg = new Set<number>();
  constructor(private B: Beeld, readonly v: Veldtocht, bieb: Bieb) {
    const k = B.k, uHuis = { value: v.rijk.huizen.flatMap((h, i) => [lineair(h.kleur), lineair(TWEEDE[i] ?? '#ece5d6')]) }, m = strijdMaterialen(k, B.tex, bieb, uHuis, HUIZENTAL), mens = new Set<number>(); for (const [n, i] of bieb.nr) { this.nr[n] = i; if (n.startsWith('s-')) mens.add(i); } const kies = (q: number) => mens.has(q) ? 0 : 1; this.E = new Emmers(bieb, k.scene, [m.mens, m.tuig], kies, 1); if (B.q.hdr) this.Es = new Emmers(bieb, k.sch[0], [m.diepteMens, m.diepteTuig], kies);
    const kl = [new THREE.Vector3(1, .95, .8), new THREE.Vector3(1, .72, .22), new THREE.Vector3(.9, .1, .06), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(.35, .85, .3)]; this.vl = new Vlakken(k, kl, 700); this.ringen = new Vlakken(k, kl, 180, true); this.kampen = new Verzameling(B.bieb); B.extra.push((dt, fr) => this.teken(dt, fr)); if (this.Es) B.schaduwExtra.push(() => { this.Es!.begin(); for (const g of this.groepen.values()) if (g.dicht && Math.hypot(g.x - B.kijk.x, g.z - B.kijk.z) < 260) this.vul(this.Es!, g, null, null, 1); this.Es!.eind(); });
  }

  // ─── Samenstelling en opstelling ───
  private stelOp(g: Groep) {
    const l = g.l, T = troepLijst(l.troep).filter(([, n]) => n >= .5), man = T.filter(([e]) => !isStuk(e)), tot = man.reduce((s, [, n]) => s + n, 0), max = MAN[this.B.q.stand] * Math.min(1, Math.sqrt(tot / 260)), oud = g.F; g.F = []; let nr = 0; const nieuw = (e: Eenheid, lx: number, lz: number, kx: number, achter: number, vaan = false, rust = false) => { const o = oud[nr], z = hash01(l.id, nr, 3); g.F.push({ e, lx, lz, kx, achter, x: o?.x ?? NaN, z: o?.z ?? 0, rot: o?.rot ?? 0, v: 0, fase: z * 6.28, zaad: z, vaan, rust }); nr++; };
    if (l.vloot) { const S = T.filter(([e]) => eenheid(e).zee).sort((a, b) => eenheid(b[0]).hp - eenheid(a[0]).hp).flatMap(([e, n]) => new Array<Eenheid>(Math.min(6, Math.max(1, Math.round(n)))).fill(e)).slice(0, 12); S.forEach((e, i) => { const rij = Math.ceil(i / 2), kant = i ? (i % 2 ? 1 : -1) : 0; nieuw(e, kant * (20 + rij * 26), -rij * 34, kant * 24, i * 40); }); g.lang = Math.max(0, S.length - 1) * 40; g.r = 40 + S.length * 14; return; }
    // Marscolonne: ruiters voorop, dan voetvolk, schutters en geestelijken, en achteraan de wagens met tuig.
    const rang = (e: Eenheid) => { const q = eenheid(e); return q.klasse === 'ruiter' ? 0 : e === 'monnik' ? 3 : q.schot ? 2 : 1; }; let achter = 0; const blok: { e: Eenheid; n: number; kol: number; dx: number; dz: number }[] = []; for (const [e, n] of [...man].sort((a, b) => rang(a[0]) - rang(b[0]))) { const q = Math.max(1, Math.round(n / Math.max(1, tot) * max)), ruiter = rang(e) === 0; blok.push({ e, n: q, kol: Math.max(2, Math.ceil(Math.sqrt(q * (ruiter ? 1.6 : 2.4)))), dx: ruiter ? 2.1 : 1.35, dz: ruiter ? 3.4 : 1.7 }); }
    // Slagorde: blokken naast elkaar in rijen van ruim veertig meter breed.
    let z0 = 0; for (let i = 0; i < blok.length;) { let b = 0, j = i; while (j < blok.length && (j === i || b + blok[j].kol * blok[j].dx + 4 < 44)) { b += blok[j].kol * blok[j].dx + (j > i ? 4 : 0); j++; } let x = -b / 2, diep = 0; for (let k = i; k < j; k++) { const q = blok[k], rijen = Math.ceil(q.n / q.kol), ruiter = rang(q.e) === 0, br = ruiter ? 2 : 4; for (let m = 0; m < q.n; m++) { const rust = !ruiter && q.n > 5 && hash01(l.id, k, m) < .16, r = Math.floor(m / br); if (rust) nieuw(q.e, (hash01(l.id, m, 7) - .5) * 44, -34 - hash01(l.id, m, 8) * 26, (m % br - (br - 1) / 2) * (ruiter ? 1.7 : 1.15), achter + r * (ruiter ? 3.5 : 1.9), false, true); else nieuw(q.e, x + (m % q.kol + .5) * q.dx, z0 - Math.floor(m / q.kol) * q.dz, (m % br - (br - 1) / 2) * (ruiter ? 1.7 : 1.15), achter + r * (ruiter ? 3.5 : 1.9), m === Math.floor(q.kol / 2) && q.e !== 'monnik'); } achter += Math.ceil(q.n / br) * (ruiter ? 3.5 : 1.9) + 4; diep = Math.max(diep, rijen * q.dz); x += q.kol * q.dx + 4; } z0 -= diep + 3; i = j; }
    const tuig = T.filter(([e]) => isStuk(e)).flatMap(([e, n]) => new Array<Eenheid>(Math.min(3, Math.max(1, Math.round(n)))).fill(e)).slice(0, 8); tuig.forEach((e, i) => nieuw(e, (i - (tuig.length - 1) / 2) * 9, z0 - 7, 0, achter + 5 + i * 11)); g.lang = achter + tuig.length * 11; g.r = 30;
  }
  /** Tenten, vuren en vaandels achter een leger dat stilligt. */
  private kamp(g: Groep) {
    const l = g.l, P = g.plek, tenten = clamp(Math.round(troepTel(l.troep) / 26), 4, 15), sl = l.vloot || P.loopt || this.weg.has(l.id) ? '' : `${Math.round(P.x)}|${Math.round(P.z)}|${tenten}`; if (sl === g.kamp) return; if (g.kamp) { const [x, z] = g.kamp.split('|').map(Number); this.kampen.haal(-l.id, x, z, 110); } g.kamp = sl; this.B.k.schVuil[0] = this.B.k.schVuil[1] = true; if (!sl) return;
    const K = this.v.C.kaart, w = this.v.rijk.w, co = Math.cos(P.rot), si = Math.sin(P.rot), M = this.B.bieb, zet = (n: string, lx: number, lz: number, rot: number, s = 1) => { const x = P.x + co * lx + si * lz, z = P.z - si * lx + co * lz, y = K.hoogte(x, z), nr = M.nr.get(n); if (nr === undefined || y < 1.4 || (Math.max(Math.abs(x), Math.abs(z)) < 1536 && (w.net.wegBij({ x, z }, 5) || w.gebouwenBij(x, z, 16).length))) return; this.kampen.voeg(nr, x, y, z, P.rot + rot, s, (l.huis * .19 + .07) % 1, 0, 999, -l.id); };
    for (let i = 0; i < tenten; i++) { const kol = i % 5, rij = Math.floor(i / 5), h = hash01(l.id, i, 5); zet('tent', (kol - 2) * 10.5 + (h - .5) * 3, -40 - rij * 11 + (h * 7 % 1 - .5) * 2.4, (h - .5) * .9 + (rij % 2 ? Math.PI : 0), .95 + h * .3); if (h > .7) zet(h > .85 ? 'kratten' : 'vaten', (kol - 2) * 10.5 + 5, -40 - rij * 11 - 2, h * 9); } for (const [x, z] of [[-16, -33], [2, -34.5], [19, -33]]) zet('fakkel', x, z, 0); zet('banier', -7, -35, 0, 1.15); zet('banier', 9, -35, 0, 1.15); zet('kar', 30, -44, 1.1); zet('houtstapel', -30, -40, .4, .8);
  }

  // ─── Per beeld ───
  /** Loopvlak: de grond, of het dek van een brug waar de weg water kruist. */
  private y(x: number, z: number) { const h = this.v.C.kaart.hoogte(x, z); if (h > 1.5) return h; const w = this.v.rijk.w; if (Math.max(Math.abs(x), Math.abs(z)) < 1536) { const q = w.net.wegBij({ x, z }, 12); if (q?.weg.brug) { const a = w.net.knopen.get(q.weg.a)!, b = w.net.knopen.get(q.weg.b)!; return (a.y + b.y) / 2 + .3; } } return Math.max(h, 2.6); }
  private stap(g: Groep, dt: number, oog: THREE.Vector3) {
    const v = this.v, l = g.l, P = g.plek = v.plek(l), m = v.mars(l); if (m) { const zelfde = g.mars?.l === m.l; if (!zelfde || Math.abs(m.d - g.d) > 400) { g.d = zelfde ? m.d : Math.max(0, m.d - 30); g.v = 0; } const d0 = g.d; g.d += (m.d - g.d) * (1 - Math.exp(-dt * 2.2)); if (dt > 0) g.v += ((g.d - d0) / dt - g.v) * Math.min(1, dt * 5); const q = opLijn(m.l, g.d); P.x = q.x; P.z = q.z; P.rot = q.rot; } else g.v = 0; g.mars = m; g.x = P.x; g.z = P.z; g.y = l.vloot ? 0 : v.C.kaart.hoogte(P.x, P.z);
    const sl = `${troepLijst(l.troep).map(([e, n]) => `${e}${isStuk(e) ? Math.round(n) : Math.round(n / 12)}`).join()}`; if (sl !== g.sl) { g.sl = sl; this.stelOp(g); } this.kamp(g); const af = Math.hypot(g.x - oog.x, g.y - oog.y, g.z - oog.z), dicht = af < VER[this.B.q.stand] + (l.vloot ? 900 : 0); const spring = dicht && !g.dicht; g.dicht = dicht; if (!dicht) return;
    const co = Math.cos(P.rot), si = Math.sin(P.rot), max = Math.abs(g.v) * 1.5 + (l.vloot ? 9 : 7); for (const f of g.F) {
      let x: number, z: number, rot = P.rot; if (m) { const d = g.d + g.lang * .5 - f.achter, q = opLijn(m.l, d), over = d < 0 ? d : d > m.l.L ? d - m.l.L : 0, c = Math.cos(q.rot), s = Math.sin(q.rot); x = q.x + c * f.kx + s * over; z = q.z - s * f.kx + c * over; rot = q.rot; } else { x = P.x + co * f.lx + si * f.lz; z = P.z - si * f.lx + co * f.lz; if (f.rust) rot = P.rot + f.zaad * 6.28; else if (l.vloot) rot = P.rot + (f.zaad - .5) * .3; }
      const dx = x - f.x, dz = z - f.z, D = Math.hypot(dx, dz); if (spring || !(D < 160)) { f.x = x; f.z = z; f.rot = rot; f.v = Math.abs(g.v); continue; } const st = Math.min(D, Math.min(max, D * 2.6) * dt), nu = dt > 0 ? st / dt : 0; if (D > .01) { f.x += dx / D * st; f.z += dz / D * st; } if (dt > 0) f.v += (nu - f.v) * Math.min(1, dt * 6); const wil = f.v > .7 && D > .3 && !(m && D < 3) ? Math.atan2(dx, dz) : rot, dr = Math.atan2(Math.sin(wil - f.rot), Math.cos(wil - f.rot)); f.rot += dr * Math.min(1, dt * (l.vloot ? .9 : 5)); f.fase += Math.min(f.v, eenheid(f.e).klasse === 'ruiter' ? 9 : 4) * dt * (l.vloot ? .7 : eenheid(f.e).klasse === 'ruiter' ? 1.15 : 2.3);
    }
  }
  private zet(E: Emmers, n: string, x: number, y: number, z: number, rot: number, a: number, b: number, c: number, e: number, oog: THREE.Vector3 | null, groot = 1) { const d = this.d; d[0] = x; d[1] = y; d[2] = z; d[3] = rot; d[4] = a; d[5] = b; d[6] = c; d[7] = e; const l = oog ? Math.hypot(x - oog.x, y - oog.y, z - oog.z) / (this.B.q.lod * groot) : 40; E.zet(this.nr[n], l < 19 ? 0 : l < 52 ? 1 : 2, d, 0); }
  private vul(E: Emmers, g: Groep, fr: THREE.Frustum | null, oog: THREE.Vector3 | null, S: number) {
    const l = g.l, H = l.huis, K = this.v.C.kaart, B = this.B, t = B.tijd, vlek = !!oog && (!this.Es || B.afstand >= 160), beleg = !!l.beleg, V = this.vl; for (const f of g.F) {
      const U = UITERLIJK[f.e], x = g.x + (f.x - g.x) * S, z = g.z + (f.z - g.z) * S; if (l.vloot) { this.schip(E, g, f, x, z, fr, oog); continue; } const y = this.y(x, z); if (fr) { this.bol.center.set(x, y + 1, z); this.bol.radius = 3 * S + 2; if (!fr.intersectsSphere(this.bol)) continue; } const ruiter = eenheid(f.e).klasse === 'ruiter', code = U.houding * HUIZENTAL + H + f.zaad * .98;
      if (U.mens) { const tempo = f.v > .35 ? clamp(f.v / (ruiter ? 9 : 5), .45, 1) : 0; this.zet(E, U.model, x, y, z, f.rot, S * (1 + (f.zaad - .5) * .07), code, f.fase, DOET.loop * 2 + tempo, oog, (ruiter ? 1.25 : 1) * S); if (vlek) V.zet(x, y + .06, z, f.rot, (ruiter ? .8 : .55) * S, (ruiter ? 1.5 : .6) * S, .45, 0, 0); if (f.vaan) { const c = Math.cos(f.rot), s = Math.sin(f.rot); this.zet(E, 's-vaandel', x + c * .42 * S, y + (ruiter ? 1 : .1) * S, z - s * .42 * S, f.rot + 1.2 + Math.sin(t * .4 + f.zaad * 9) * .2, S * 1.1, H + .3, 0, 0, oog, 2 * S); } }
      else { this.zet(E, U.model, x, y, z, f.rot, 0, H + f.zaad * .98, 0, f.fase * .4, oog, 3); if (vlek) V.zet(x, y + .06, z, f.rot, 2.1, 3, .45, 0, 0); if (oog && Math.hypot(x - oog.x, z - oog.z) < 170 * B.q.lod) for (let q = 0; q < 3; q++) { const c = Math.cos(f.rot), s = Math.sin(f.rot), lx = q ? (q === 1 ? 2 : -2) : .4, lz = q ? .8 - q * .6 : -3.6; this.zet(E, 's-knecht', x + c * lx + s * lz, y, z - s * lx + c * lz, f.rot, 1, HOUDING.vrij * HUIZENTAL + H + ((f.zaad + q * .377) % 1) * .98, f.fase + q, f.v > .35 ? .6 : beleg && q === 1 ? DOET.slag * 2 + (t * .8 + f.zaad) % 1 : 0, oog); } }
    } void K;
  }
  private schip(E: Emmers, g: Groep, f: Fig, x: number, z: number, fr: THREE.Frustum | null, oog: THREE.Vector3 | null) {
    const [L, W] = ROMP[f.e]!, H = g.l.huis, t = this.B.tijd; if (fr) { this.bol.center.set(x, 8, z); this.bol.radius = L + 14; if (!fr.intersectsSphere(this.bol)) return; } const y = Math.sin(t * .9 + f.zaad * 9) * .09; this.zet(E, UITERLIJK[f.e].model, x, y, z, f.rot, 0, H + f.zaad * .98, Math.sin(t * .5 + f.zaad * 7) * .03, 1000 + f.fase % 6.28318, oog, 5); if (!oog) return;
    this.vl.zet(x, .04, z, f.rot, W * 1.5, L * 1.08, .5, 0, 0); const V = Math.min(1, f.v / 9); if (V > .06) this.vl.zet(x - Math.sin(f.rot) * L * .7, .05, z - Math.cos(f.rot) * L * .7, f.rot, W * 2.2 + V * 3, L * 1.75, .95 * V, 2, 0);
    if (Math.hypot(x - oog.x, z - oog.z) < 170 * this.B.q.lod) { const c = Math.cos(f.rot), s = Math.sin(f.rot); (DEK[f.e] ?? []).forEach(([lx, ly, lz], q) => { const z0 = (f.zaad + q * .377) % 1; this.zet(E, q % 3 === 1 ? 's-boog' : 's-knecht', x + lx * c + lz * s, y + ly, z - lx * s + lz * c, f.rot + z0 * 6.28, 1, (q % 3 === 1 ? HOUDING.boog : HOUDING.vrij) * HUIZENTAL + H + z0 * .98, 0, q % 4 === 2 ? DOET.slag * 2 + (t * .5 + z0) % 1 : 0, oog); }); }
  }
  /** Zoveel groter staan figuren van ver, zodat een leger ook uitgezoomd te volgen is. */
  private maat(g: Groep, oog: THREE.Vector3) { const d = Math.hypot(g.x - oog.x, g.y - oog.y, g.z - oog.z); return g.l.vloot ? 1 : 1 + clamp((d - 160) / 700, 0, 2) * 1.5; }
  private teken(dt: number, fr: THREE.Frustum) {
    const o = this.v.rijk.o, oog = this.B.k.cam.position, V = this.vl, E = this.E, Rg = this.ringen; V.begin(); Rg.begin(); E.begin(); const er = new Set<number>(); for (const l of o.legers) { er.add(l.id); let g = this.groepen.get(l.id); if (!g || g.l !== l) this.groepen.set(l.id, g = { l, sl: '', F: g?.F ?? [], lang: 0, plek: { x: 0, z: 0, rot: 0, loopt: false }, mars: null, d: 0, v: 0, x: 0, y: 0, z: 0, r: 30, dicht: g?.dicht ?? false, kamp: g?.kamp ?? '' }); this.stap(g, dt, oog); if (this.weg.has(l.id)) continue; const S = this.maat(g, oog); if (g.dicht) this.vul(E, g, fr, oog, S); const af = Math.hypot(g.x - oog.x, g.y - oog.y, g.z - oog.z);
      // Van ver: één groot vaandel boven het leger.
      if (af > 330 && !l.vloot) { const s = Math.min(15, af / 105); this.zet(E, 's-vaandel', g.x, g.y, g.z, this.B.k.cam.rotation.y * .0 + .6 + Math.sin(this.B.tijd * .3 + l.id) * .15, s, l.huis + .3, 0, 0, oog, 2 * s); }
      if (l.id === this.gekozen || l.id === this.wijst) { const R = Math.max(g.r * Math.max(1, S * .8), af * .028), kl = l.huis === 0 ? 0 : o.isVijand(0, l.huis) ? 2 : 1; Rg.zet(g.x, g.y + .5, g.z, 0, R, R, l.id === this.gekozen ? .95 : .5, 4, kl); if (l.id === this.gekozen && g.mars) this.route(g, af); } }
    if (this.Es?.opdrachten && this.B.afstand >= 160) { this.Es.begin(); this.Es.eind(); }
    for (const [id, g] of this.groepen) if (!er.has(id)) { if (g.kamp) { const [x, z] = g.kamp.split('|').map(Number); this.kampen.haal(-id, x, z, 110); } this.groepen.delete(id); } E.eind(); V.eind(); Rg.eind();
  }
  /** Stippen langs de weg die een gekozen leger nog te gaan heeft. */
  private route(g: Groep, af: number) { const m = g.mars!, st = Math.max(16, af * .035), s = Math.max(1.4, af * .0045), t = (this.B.tijd * 8) % st; for (let d = g.d + st - t, n = 0; d < m.l.L && n < 160; d += st, n++) { const p = opLijn(m.l, d); this.ringen.zet(p.x, (g.l.vloot ? 0 : this.y(p.x, p.z)) + .4, p.z, 0, s, s, .9, 1, g.l.huis ? 2 : 0); } const e = m.l.pts[m.l.pts.length - 1]; this.ringen.zet(e.x, (g.l.vloot ? 0 : this.y(e.x, e.z)) + .5, e.z, 0, s * 4, s * 4, .9, 3, g.l.huis ? 2 : 5); }
  /** Welk leger staat het dichtst bij dit punt op het scherm (in beeldpunten binnen het doek)? */
  bij(sx: number, sy: number, b: number, h: number, ruim: number): Leger | null { const c = this.B.k.cam, p = new THREE.Vector3(); let best: Leger | null = null, bd = 1e9; for (const g of this.groepen.values()) { if (this.weg.has(g.l.id)) continue; p.set(g.x, g.y + 1, g.z).project(c); if (p.z > 1) continue; const af = Math.hypot(g.x - c.position.x, g.y - c.position.y, g.z - c.position.z), r = Math.max(ruim, g.r * .8 / af * h / (2 * Math.tan(c.fov * Math.PI / 360))), d = Math.hypot((p.x * .5 + .5) * b - sx, (.5 - p.y * .5) * h - sy) / r; if (d < 1 && d < bd) { bd = d; best = g.l; } } return best; }
}

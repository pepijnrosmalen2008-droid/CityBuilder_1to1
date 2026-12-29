import * as THREE from 'three';
import { HALF, Rand } from '../core/kaart';
import { clamp, smoothstep } from '../core/math';
import { hash01 } from '../core/rng';
import type { Wereld } from '../simulatie/wereld';
import { Bieb, Emmers, STAP_I } from './bieb';
import { naarWereld } from '../core/kavels';
import { BLAD_LICHT, plekruis } from './bomen';
import { ZON_OP } from './gras';
import { Kern } from './kern';
import { LAGEN_GLSL, LICHT_GLSL, PREC, RUIS_GLSL, UNIFORMS_GLSL } from './shaders';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// ONDERGROEI EN STENEN (alleen stand Ultra)
// Varens, brandnetels, struiken, jonge sparren, stronken, omgevallen stammen, takken en keien uit
// fotoscans. Elke plek krijgt wat er thuishoort: bosbodem, bosrand, weide, oever of rotshelling. Alles
// ligt vast per plek (geen toeval per beeld) en wordt per vak rond de camera bewaard.
// ════════════════════════════════════════════════════════════════════════════════════

const VS = PREC + UNIFORMS_GLSL + ZON_OP + /* glsl */`in vec4 p; in vec4 n; in vec2 u; in vec4 e; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix;
out vec3 vW; out vec3 vN; out vec2 vU; out vec2 vAz; flat out vec3 vE;
void main() {
  vec3 q = p.xyz * SCHAAL * iB.x; float z = p.w * 4., t = uTijd.x, s = iB.y * 6.28, c = cos(iA.w), sn = sin(iA.w);
  q += (sin(t * 1.3 + iA.x * .09 + s) * vec3(1., 0., .6) * .05 + sin(t * 3.4 + vec3(q.y, q.z, q.x) * 3.1 + s) * .022) * z * min(1., q.y * 1.4);
  mat3 R = mat3(c, 0., -sn, 0., 1., 0., sn, 0., c); vec3 w = R * q; w.y += q.x * iB.z + q.z * iB.w; vW = w + iA.xyz; vec3 m = n.xyz; m.x -= iB.z * m.y; m.z -= iB.w * m.y; vN = R * m; vU = u; vE = vec3(e.xy, iB.y);
#if DIEP == 1
  vAz = vec2(1.); // de schaduwkaart mag zichzelf niet lezen
#else
  vAz = vec2(n.w * .5 + .5, e.y > .5 ? zonOp(vW + vec3(0., .1, 0.)) : 1.);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + RUIS_GLSL + BLAD_LICHT + /* glsl */`uniform mediump sampler2DArray uNatK, uNatN; in vec3 vW; in vec3 vN; in vec2 vU; in vec2 vAz; flat in vec3 vE; out vec4 uit;
void main() {
  vec4 t = texture(uNatK, vec3(vU, vE.x)); bool blad = vE.y > .5; float a = 1.; if (blad) { a = (t.a - .4) / max(fwidth(t.a), 1e-4) + .5; if (a < .05) discard; } vec3 k = t.rgb * t.rgb, n = normalize(vN); if (blad && vE.x < 9.5 && !gl_FrontFacing) n = -n;
  // Reliëf uit de fotoscan, met de raakrichting uit de textuurloop.
  vec3 dx = dFdx(vW), dy = dFdy(vW); vec2 ux = dFdx(vU), uy = dFdy(vU); vec3 px = cross(dy, n), py = cross(n, dx), T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); vec3 tn = leesN(texture(uNatN, vec3(vU, vE.x))); if (vE.x < 9.5) n = normalize(T * m * tn.x + B * m * -tn.y + n * tn.z);
  float ao = vAz.x, sch;
  if (blad) { float groen = vE.x > 9.5 ? 1. : smoothstep(-.004, .012, k.g - max(k.r * .92, k.b)); k = mix(k, mix(k, dot(k, vec3(.3, .6, .1)) * vec3(.84, 1.2, .46), .5) * mix(vec3(.8, .95, .85), vec3(1.25, 1.15, .85), fract(vE.z * 7.7)) * 1.15, groen); float g = dot(k, vec3(.3, .6, .1)); k *= 1.18; k = mix(k, g * (vE.x > 11.5 ? vec3(.9, 1.1, .6) : fract(vE.z * 3.3) < .5 ? vec3(2.3, 1.3, .4) : vec3(1.9, 1.5, .5)), uSeizoen.y * (vE.x > 11.5 ? .2 : .75)); sch = vAz.y; }
  else { sch = schaduw(vW, n); vec4 r = ruisB(vW.xz * 2.3 + vW.y); float mos = smoothstep(.35, .85, n.y + (r.r - .5) * .9) * smoothstep(.3, .7, r.g) * .8; k *= mix(vec3(.82, .84, .88), vec3(1.12, 1.06, .98), fract(vE.z * 5.1)); if (vE.x < 6.5) k = mix(k, vec3(dot(k, vec3(.3, .6, .1))), .35); else k = mix(k, dot(k, vec3(.3, .6, .1)) * vec3(1.12, .98, .8), .72) * .85; /* hout vergrijst */ k = mix(k, k * vec3(.55, .85, .28) + vec3(.012, .022, .004), mos); }
  uit = uitvoer(nevel(boomlicht(k, n, ao, sch * wolkSch(vW), vW, blad ? 1. : 0.), vW)); uit.a = clamp(a, 0., 1.);
}`;
const DFS = PREC + `uniform mediump sampler2DArray uNatK; in vec2 vU; flat in vec3 vE; out vec4 uit; void main() { if (vE.y > .5 && texture(uNatK, vec3(vU, vE.x)).a < .38) discard; uit = pakDiep(gl_FragCoord.z); }`;

/** Tot hoe ver elke soort te zien is, en in welk jaargetijde (deel van het jaar). */
const SOORT = {
  varen1: { v: 62 }, varen2: { v: 54 }, netel1: { v: 48, j: [.2, .86] }, zuring: { v: 34, j: [.18, .84] }, kool: { v: 60, j: [.2, .69] }, paardenbloem: { v: 30, j: [.22, .62] }, paarsbloem: { v: 34, j: [.3, .72] }, steen3: { v: 60 }, takken: { v: 46 },
  struik1: { v: 250 }, struik2: { v: 210 }, jongespar: { v: 250 }, stronk: { v: 110 }, stam: { v: 150 }, steen1: { v: 170 }, steen2: { v: 170 }, rots1a: { v: 420 }, rots2a: { v: 380 },
} as Record<string, { v: number; j?: [number, number] }>;
interface Vak { x: number; z: number; y0: number; y1: number; m: string[]; d: Float32Array; n: number; oud: boolean }
const ruis = plekruis;

export class Ondergroei {
  mat: THREE.RawShaderMaterial; diep: THREE.RawShaderMaterial; private E: Emmers; private S: Emmers; private lagen = [{ C: 16, R: 66, v: new Map<number, Vak>(), groot: false }, { C: 48, R: 270, v: new Map<number, Vak>(), groot: true }]; private wacht: [number, number, number][] = []; private plek = new THREE.Vector3(1e9, 0, 0); aantal = 0; private nr: Record<string, number> = {}; private los = new Float32Array(STAP_I); /** Rekentijd per beeld (ms); na een grote sprong even meer. */ private ruim = 1.5;
  constructor(k: Kern, t: Texturen, b: Bieb, private w: Wereld, private kaal: (x: number, z: number) => number) {
    const u = { uNatK: { value: t.natK }, uNatN: { value: t.natN } }, def = { SCHAAL: b.schaal.toFixed(1) as never, DIEP: 0 }; this.mat = k.mat({ vs: VS, fs: FS, u, def, kant: THREE.DoubleSide }); this.mat.alphaToCoverage = true; this.diep = k.mat({ vs: VS, fs: DFS, u, def: { ...def, DIEP: 1 }, kant: THREE.DoubleSide }); this.E = new Emmers(b, k.scene, this.mat, undefined, 2); this.S = new Emmers(b, k.sch[0], this.diep); for (const n of b.namen) this.nr[n] = b.nr.get(n)!; this.nr.kool = this.nr.zuring;
  }
  /** Er is gebouwd, gekapt of een weg gelegd: de vakken daar opnieuw bekijken. */
  vuil(r: Rand) { for (const L of this.lagen) for (const c of L.v.values()) if (c.x + L.C / 2 > r.x0 - 6 && c.x - L.C / 2 < r.x1 + 6 && c.z + L.C / 2 > r.z0 - 6 && c.z - L.C / 2 < r.z1 + 6) c.oud = true; this.plek.x = 1e9; }
  /** Vult de vakken rond de camera aan, het dichtstbij eerst; geeft waar als er iets nieuws staat. */
  stap(oog: THREE.Vector3, haast: boolean): boolean {
    const hoog = oog.y - this.w.kaart.hoogte(oog.x, oog.z); const ver = this.plek.distanceTo(oog); if (ver > 5) {
      if (ver > 90) this.ruim = 40;
      this.plek.copy(oog); this.wacht = []; this.lagen.forEach((L, i) => { const R = Math.sqrt(Math.max(0, L.R * L.R - hoog * hoog)), l: [number, number, number, number][] = []; if (R > 0) for (let b = Math.floor((oog.z - R) / L.C); b <= (oog.z + R) / L.C; b++) for (let a = Math.floor((oog.x - R) / L.C); a <= (oog.x + R) / L.C; a++) { const d = Math.hypot((a + .5) * L.C - oog.x, (b + .5) * L.C - oog.z); if (d > R + L.C * .7) continue; const c = L.v.get(this.sl(a, b)); if (!c || c.oud) l.push([d - (c ? 0 : 60), i, a, b]); } l.sort((p, q) => q[0] - p[0]); for (const q of l) this.wacht.push([q[1], q[2], q[3]]); for (const [s, c] of L.v) if (Math.hypot(c.x - oog.x, c.z - oog.z) > L.R * 1.5 + L.C) L.v.delete(s); });
    }
    const t0 = performance.now(); let n = 0; while (this.wacht.length && (haast || performance.now() - t0 < this.ruim)) { const [i, a, b] = this.wacht.pop()!; this.maak(this.lagen[i], a, b); n++; } this.ruim = Math.max(1.5, this.ruim * .5); return n > 0;
  }
  private sl(a: number, b: number) { return (a + 4096) * 8192 + b + 4096; }
  private maak(L: Ondergroei['lagen'][0], a: number, b: number) {
    const m: string[] = [], d: number[] = [], K = this.w.kaart, C = L.C, S = L.groot ? 4 : 1.6, N = Math.round(C / S), x0 = a * C, z0 = b * C; let y0 = 1e9, y1 = -1e9;
    const zet = (naam: string, x: number, z: number, y: number, s: number, h: number, gx: number, gz: number, diep = .04) => { const rot = h * 6.2832, c = Math.cos(rot), q = Math.sin(rot); m.push(naam); d.push(x, y - diep * s, z, rot, s, hash01(m.length, a, b), clamp(gx * c - gz * q, -.8, .8), clamp(gx * q + gz * c, -.8, .8)); y0 = Math.min(y0, y - 1); y1 = Math.max(y1, y + 3.5); };
    const akkers = L.groot ? this.w.gebouwenBij(x0 + C / 2, z0 + C / 2, C + 90).flatMap(g => g.akkers ?? []) : [];
    // Moestuinen: rijen kool en biet op de rug van elke tweede vore.
    if (!L.groot) for (const g of this.w.gebouwenBij(x0 + C / 2, z0 + C / 2, C + 90)) for (const q of g.akkers ?? []) { if (q.gewas !== 1 || Math.hypot(q.x - x0 - C / 2, q.z - z0 - C / 2) > C + Math.hypot(q.b, q.d) / 2) continue; for (let lx = Math.ceil((-q.b / 2 + 1.2) / 1.24) * 1.24; lx < q.b / 2 - 1; lx += 1.24) for (let lz = -q.d / 2 + 1.2; lz < q.d / 2 - 1; lz += .85) { const p = naarWereld(q, lx, lz); if (p.x < x0 || p.x >= x0 + C || p.z < z0 || p.z >= z0 + C) continue; const r = hash01(Math.round(p.x * 9), Math.round(p.z * 9), 3); if (r < .06) continue; zet('kool', p.x, p.z, K.hoogte(p.x, p.z) + .05, .85 + r * .4, r * 13 % 1, 0, 0, 0); } }
    // Onkruid langs muren en schuren, waar geen voet komt.
    if (!L.groot) for (const g of this.w.gebouwenBij(x0 + C / 2, z0 + C / 2, C + 30)) { const q = this.w.blok(g); if (g.type === 'markt' || g.type === 'plantsoen') continue; for (let kant = 1; kant < 4; kant++) { const l = kant === 2 ? q.b : q.d; for (let t = .3; t < l; t += .55) { const e = hash01(g.id, kant, Math.round(t * 20)); if (e > .34) continue; const o = .15 + hash01(g.id, kant + 4, Math.round(t * 20)) * .4, p = naarWereld(q, kant === 2 ? t - l / 2 : (kant === 1 ? 1 : -1) * (q.b / 2 + o), kant === 2 ? -q.d / 2 - o : t - l / 2); if (p.x < x0 || p.x >= x0 + C || p.z < z0 || p.z >= z0 + C || this.w.gebouwOp(p) || this.w.net.wegBij(p, 2.6)) continue; zet(e < .13 ? 'netel1' : e < .2 ? 'zuring' : e < .25 ? 'paardenbloem' : e < .29 ? 'varen2' : 'steen3', p.x, p.z, K.hoogte(p.x, p.z), .45 + e * 1.4, e * 31 % 1, 0, 0, .02); } } }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const I = a * N + i, J = b * N + j, k = L.groot ? 71 : 31, h = hash01(I, J, k); if (h > (L.groot ? .5 : .62)) continue; const x = x0 + (i + .1 + hash01(I, J, k + 1) * .8) * S, z = z0 + (j + .1 + hash01(I, J, k + 2) * .8) * S; if (Math.max(Math.abs(x), Math.abs(z)) < HALF && !K.binnen(x, z, 3)) continue; const y = K.hoogte(x, z); if (y < .12) continue; const kaal = this.kaal(x, z); if (kaal > .42) continue;
      const bos = K.bosBij(x, z), gx = (K.hoogte(x + 1.5, z) - K.hoogte(x - 1.5, z)) / 3, gz = (K.hoogte(x, z + 1.5) - K.hoogte(x, z - 1.5)) / 3, hel = Math.hypot(gx, gz), s = hash01(I, J, k + 3), r = hash01(I, J, k + 4);
      if (!L.groot) {
        // ── Klein spul ──
        if (y < 1.25) { if (h < .07 + .16 * ruis(x, z, 7, 3) && kaal < .2) zet('steen3', x, z, y, .35 + s * s * 1.1, r, gx, gz, .1); continue; }
        if (hel > .75) { if (h < .1) zet('steen3', x, z, y, .5 + s, r, gx, gz, .1); continue; }
        if (bos > .2) { const v = ruis(x, z, 8, 5), dicht = Math.min(1, bos * 1.5); if (h < smoothstep(.36, .62, v) * .5 * dicht) zet(r < .6 ? 'varen1' : 'varen2', x, z, y, .75 + s * .75, r * 7 % 1, gx, gz); else if (h > .5 && h < .5 + .05 * dicht) zet('takken', x, z, y, .7 + s * .7, r, gx, gz, .02); else if (h > .56 && h < .6 && v < .5) zet('zuring', x, z, y, .7 + s * .6, r, gx, gz, .02); else if (h > .6 && h < .612) zet('steen3', x, z, y, .5 + s * .9, r, gx, gz, .1); continue; }
        const rand = Math.max(K.bosBij(x + 9, z), K.bosBij(x - 9, z), K.bosBij(x, z + 9), K.bosBij(x, z - 9)), net = ruis(x, z, 9, 7);
        if ((rand > .2 || kaal > .06) && net > .55) { if (h < .3 * smoothstep(.55, .75, net)) { zet(r < .72 ? 'netel1' : 'zuring', x, z, y, .75 + s * .7, r * 9 % 1, gx, gz); continue; } }
        if (h < .2 * smoothstep(.62, .8, ruis(x, z, 13, 9))) zet('paarsbloem', x, z, y, .7 + s * .6, r, gx, gz); else if (h > .3 && h < .3 + .13 * smoothstep(.55, .75, ruis(x, z, 17, 11))) zet('paardenbloem', x, z, y, .75 + s * .5, r, gx, gz, .02); else if (h > .5 && h < .52) zet('zuring', x, z, y, .7 + s * .7, r, gx, gz, .02); else if (h > .6 && h < .604) zet('steen3', x, z, y, .5 + s, r, gx, gz, .1);
      } else {
        // ── Struiken, stammen en rotsen ──
        if (y < 1.3) { if (h < .05) zet(r < .5 ? 'steen1' : 'steen2', x, z, y, .3 + s * .5, r * 5 % 1, gx, gz, .25); continue; }
        if (hel > .5 || y > 120) { const p = .05 + .1 * smoothstep(.5, 1, hel); if (h < p) { zet(r < .3 ? 'rots1a' : r < .5 ? 'rots2a' : r < .75 ? 'steen1' : 'steen2', x, z, y, .6 + s * 1.1, r * 9 % 1, gx, gz, .35); continue; } }
        if (kaal > .16) continue; const heg = akkers.some(q => { const X = x - q.x, Z = z - q.z, c = Math.cos(q.rot), t = Math.sin(q.rot), u = Math.abs(X * c - Z * t) - q.b / 2, v = Math.abs(X * t + Z * c) - q.d / 2, o = Math.max(u, v); return o > .6 && o < 3.4 && hash01(Math.round(q.x), Math.round(q.z), u > v ? (X * c - Z * t > 0 ? 1 : 2) : X * t + Z * c > 0 ? 3 : 4) < .4; });
        if (heg) { if (h < .42) zet(r < .45 ? 'struik1' : 'struik2', x, z, y, .7 + s * .5, r * 7 % 1, gx, gz); continue; }
        if (bos > .2) { const naald = clamp((y - 26) / 46, 0, .85); if (h < .07) zet(r < .3 + naald ? 'jongespar' : r < .75 ? 'struik1' : 'struik2', x, z, y, .5 + s * .8, r * 7 % 1, gx, gz); else if (h > .2 && h < .222) zet('stronk', x, z, y, .7 + s * .6, r, gx, gz, .06); else if (h > .3 && h < .315) zet('stam', x, z, y, .8 + s * .7, r, gx, gz, .1); else if (h > .4 && h < .416) zet(r < .5 ? 'steen1' : 'steen2', x, z, y, .4 + s * .7, r * 5 % 1, gx, gz, .25); continue; }
        const rand = Math.max(K.bosBij(x + 12, z), K.bosBij(x - 12, z), K.bosBij(x, z + 12), K.bosBij(x, z - 12)), tros = ruis(x, z, 34, 13);
        if (rand > .2 ? h < .06 + .24 * smoothstep(.35, .6, tros) : h < .11 * smoothstep(.7, .88, tros)) zet(r < .5 ? 'struik1' : 'struik2', x, z, y, .5 + s * .7, r * 7 % 1, gx, gz); else if (h > .45 && h < .4525) zet(r < .5 ? 'steen1' : 'steen2', x, z, y, .35 + s * .6, r * 5 % 1, gx, gz, .25);
      }
    }
    const s = this.sl(a, b), oud = L.v.get(s); if (oud) this.aantal -= oud.n; L.v.set(s, { x: x0 + C / 2, z: z0 + C / 2, y0, y1, m, d: new Float32Array(d), n: m.length, oud: false }); this.aantal += m.length;
  }
  voorCamera(fr: THREE.Frustum, oog: THREE.Vector3) {
    const E = this.E, B = new THREE.Box3(), jt = this.w.jaarT, D = this.los; E.begin();
    for (const L of this.lagen) for (const c of L.v.values()) { if (!c.n) continue; const r = L.C / 2 + 2; B.min.set(c.x - r, c.y0, c.z - r); B.max.set(c.x + r, c.y1, c.z + r); if (!fr.intersectsBox(B)) continue;
      for (let i = 0; i < c.n; i++) { const o = i * STAP_I, q = SOORT[c.m[i]], sc = c.d[o + 4], ver = q.v * clamp(.55 + sc * .5, .6, 1.25), e = Math.hypot(c.d[o] - oog.x, c.d[o + 1] - oog.y, c.d[o + 2] - oog.z); if (e > ver || (q.j && (jt < q.j[0] || jt > q.j[1]))) continue; for (let t = 0; t < STAP_I; t++) D[t] = c.d[o + t]; D[4] = sc * clamp((ver - e) / (ver * .22), .05, 1); const g = L.groot ? 1 : .62; E.zet(this.nr[c.m[i]], e < 17 * g ? 0 : e < 48 * g ? 1 : 2, D, 0); } }
    E.eind();
  }
  /** Wat hoog genoeg is om een schaduw te werpen, voor de dichte schaduwkaart. */
  schaduw(mx: number, mz: number, R: number) { this.S.begin(); if (R < 260) for (const c of this.lagen[1].v.values()) { if (Math.hypot(c.x - mx, c.z - mz) > R + 34) continue; for (let i = 0; i < c.n; i++) this.S.zet(this.nr[c.m[i]], R < 90 ? 1 : 2, c.d, i * STAP_I); } this.S.eind(); }
}

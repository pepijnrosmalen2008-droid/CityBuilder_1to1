import * as THREE from 'three';
import { Mistlaag } from './mist';
import { CSTAP, Continent, TEGEL, opLijn } from '../core/continent';
import { HALF, Rand, STAP, N } from '../core/kaart';
import { LAP, LN, Lap } from '../core/lappen';
import { clamp } from '../core/math';
import type { V2 } from '../core/math';
import { hash01 } from '../core/rng';
import { stijlVan } from '../core/stijl';
import { opKlap } from '../simulatie/bruggen';
import type { Veldtocht } from '../simulatie/veldtocht';
import type { Wereld } from '../simulatie/wereld';
import { Bieb, Emmers, Verzameling } from './bieb';
import { Deklaag, lijnStrook } from './dek';
import { Kern, naarGpu } from './kern';
import { LAGEN_GLSL, LICHT_GLSL, PREC, SHADE_GLSL, UNIFORMS_GLSL } from './shaders';
import { Taferelen, toestandVan } from '../simulatie/tafereel';
import { Stad, modelNaam } from './stad';
import { GROND_GLSL, Terrein } from './terrein';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// DE WIJDE WERELD IN BEELD
// Zelfde aanpak als het speelveld, met een raster van 12 m: tegels van 192 tot 1536 m, een eigen
// hoogte-, hellings- en grondtextuur, wegen en stadjes. Voorbij de rand van de kaart wordt het land gespiegeld.
// ════════════════════════════════════════════════════════════════════════════════════

const V = (n: number) => n.toFixed(3);
const uvG = (C: Continent) => `((vW.xz - vec2(${V(C.x0 - CSTAP / 2)}, ${V(C.z0 - CSTAP / 2)})) / vec2(${V(C.nx * CSTAP)}, ${V(C.nz * CSTAP)}))`;
const VS = (C: Continent) => PREC + UNIFORMS_GLSL + /* glsl */`
in vec3 position; in vec3 iT; uniform highp sampler2D uHoogte; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW;
int spiegel(int t, int n) { int p = 2 * (n - 1); t = ((t % p) + p) % p; return t >= n ? p - t : t; }
float lees(ivec2 t) { return texelFetch(uHoogte, ivec2(spiegel(t.x, ${C.nx}), spiegel(t.y, ${C.nz})), 0).r; }
void main() { vec2 xz = iT.xy + position.xz * iT.z; vec2 q = (xz - vec2(${V(C.x0)}, ${V(C.z0)})) / ${V(CSTAP)}, f = fract(q); ivec2 t = ivec2(floor(q)); float h = lees(t); if (f.x + f.y > .001) h = mix(mix(h, lees(t + ivec2(1, 0)), f.x), mix(lees(t + ivec2(0, 1)), lees(t + ivec2(1, 1)), f.x), f.y); h -= position.y * iT.z * .04; vW = vec3(xz.x, h, xz.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS = (C: Continent) => PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + GROND_GLSL + /* glsl */`
in vec3 vW; out vec4 uit; uniform vec3 uKroonW;
#ifdef LAP
uniform mediump sampler2D uLapI, uLapM; uniform vec2 uLapP;
#endif
void main() { vec2 uv = ${uvG(C)}; vec4 i = texture(uInfo, uv), m = texture(uMasker, uv); gAkker = m.b; vec2 vast = vec2(0.);
#ifdef LAP
  { vec2 lu = (vW.xz - uLapP) / ${V(LN * STAP)} + ${V(.5 / LN)}; vec4 li = texture(uLapI, lu), lm = texture(uLapM, lu); float f = 1. - smoothstep(700., 1300., distance(vW, uOog)); i = mix(i, li, f); m.rg = mix(m.rg, lm.rg, f); vast = lm.ba * f; }
#endif
  vec3 n; n.xz = i.rg * 2. - 1.; n.y = sqrt(max(.04, 1. - dot(n.xz, n.xz))); gKroon = smoothstep(uKroonW.z * .72, uKroonW.z, distance(vW.xz, uKroonW.xy) + 1.); Grond g = grond(vW, n, vec4(m.rg, vast), i.a); vec3 k = belicht(g.k, g.n, n, g.ao, schaduw(vW, n) * wolkSch(vW), g.ruw, vW); uit = uitvoer(nevel(rijkKleur(k, vW.xz), vW)); }`;

/** Een lap fijne grond: zelfde grond, maar met een hoogtepunt per 3 m. */
const LVS = PREC + UNIFORMS_GLSL + /* glsl */`
in vec3 position; in vec3 iT; uniform highp sampler2D uLapH; uniform vec2 uLapP; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW;
void main() { vec2 xz = iT.xy + position.xz * iT.z; ivec2 t = clamp(ivec2((xz - uLapP) / ${V(STAP)} + .5), ivec2(0), ivec2(${LN - 1})); vW = vec3(xz.x, texelFetch(uLapH, t, 0).r - position.y * iT.z * .05, xz.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
/** Voorbij deze afstand is het grove land goed genoeg. */
const LAP_VER = 3400;
interface LapBeeld { L: Lap; I: Uint8Array; M: Uint8Array; ao: Float32Array; h: THREE.DataTexture; i: THREE.DataTexture; m: THREE.DataTexture; mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; inst: THREE.InstancedBufferAttribute; n: number }

/** Een verre stad: per gebouw een blokje met een dak. Dichterbij klapt het in en staat het echte model er. */
const HVS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec3 normal; in vec4 a; in vec4 b; uniform mat4 viewMatrix, projectionMatrix; uniform float uVanaf; out vec3 vW; out vec3 vN; flat out vec3 vK; flat out float vZ;
/** Per volk: dak, rieten dak, gevel en stadsmuur. */ const vec3 KL[24] = vec3[24](vec3(.33, .13, .07), vec3(.24, .19, .11), vec3(.44, .38, .29), vec3(.36, .34, .3), vec3(.13, .14, .17), vec3(.24, .19, .11), vec3(.5, .45, .36), vec3(.46, .42, .34), vec3(.36, .16, .085), vec3(.33, .16, .09), vec3(.62, .58, .5), vec3(.5, .44, .33), vec3(.13, .12, .085), vec3(.19, .16, .1), vec3(.14, .095, .065), vec3(.2, .2, .16), vec3(.15, .155, .165), vec3(.17, .17, .17), vec3(.32, .15, .1), vec3(.29, .14, .095), vec3(.19, .185, .175), vec3(.19, .185, .175), vec3(.28, .18, .11), vec3(.27, .27, .27));
void main() { int volk = int(b.w / 4. + .01); float so = b.w - float(volk) * 4.; float d = distance(a.xyz, uOog), aan = step(uVanaf, d); vec3 q = vec3(position.x * b.x, position.y < .5 ? 0. : position.y < 1.5 ? b.z * .58 : b.z, position.z * b.y); if (position.y > 1.5) q.x *= so > 2.5 ? 1. : .92; float c = cos(a.w), s = sin(a.w); vW = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c) * aan + a.xyz; vN = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c); vK = position.y > .5 && normal.y > .1 ? (so > 2.5 ? KL[volk * 4 + 3] * .82 : so > 1.5 && volk == 0 ? vec3(.12, .13, .15) : so > .5 ? KL[volk * 4] : KL[volk * 4 + 1]) : KL[volk * 4 + (so > 2.5 ? 3 : 2)]; vZ = fract(a.x * .37 + a.z * .73); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const HFS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec3 vW; in vec3 vN; flat in vec3 vK; flat in float vZ; out vec4 uit; void main() { vec3 n = normalize(vN), k = vK * mix(.75, 1.2, vZ); if (uSeizoen.x > .01 && n.y > .3) k = mix(k, vec3(.72, .77, .85), uSeizoen.x * .85); float sch = schaduw(vW, n) * wolkSch(vW); vec3 c = k * (uZonKl * max(dot(n, uZon), 0.) * sch + mix(uGrond, uHemel, n.y * .5 + .5) * .9 + stadslicht(vW) * .4); c += vec3(1., .55, .2) * uTijd.z * step(n.y, .1) * step(.55, vZ) * .22; uit = uitvoer(nevel(c, vW)); }`;

interface Plaats { prov: number; w: Wereld; stad: Stad; dek: Deklaag; huizen: THREE.Mesh; /** Stand van het stadje toen het beeld voor het laatst is bijgewerkt. */ v: string; beurt?: number; x: number; z: number; r: number; /** Hun eigen bouwkunst is nog niet opgehaald, omdat je er nog niet bij was. */ wacht: boolean }
/** Binnen deze afstand haalt een stadje de huizen van zijn eigen volk op. */ const NABIJ = 2100;

export class Wijd {
  readonly u: Record<string, THREE.IUniform>; mat: THREE.RawShaderMaterial; readonly plaatsen = new Map<number, Plaats>(); private T: { hoogte: THREE.DataTexture; info: THREE.DataTexture; mask: THREE.DataTexture }; private I: Uint8Array; private M: Uint8Array; private geo: THREE.InstancedBufferGeometry[] = []; private inst: THREE.InstancedBufferAttribute[] = []; private huisMat: THREE.RawShaderMaterial; private stadHuizen: THREE.Mesh; private wegMat: Deklaag; private wegen: THREE.Mesh[] = []; private wegV = -1; private rijkV = ''; private rijkT: THREE.DataTexture | null = null; readonly brug: Verzameling; versie = 0; readonly C: Continent; tegels = 0; private bouwT = 0;
  /** Wolkendek boven land waar niemand van ons kijkt. */ readonly mist: Mistlaag;
  constructor(private k: Kern, private t: Texturen, private bieb: Bieb, readonly v: Veldtocht, private w: Wereld, private terrein: Terrein) {
    this.mist = new Mistlaag(k, v);
    const C = this.C = v.C, G = C.nx * C.nz; this.I = new Uint8Array(G * 4); this.M = new Uint8Array(G * 4); const f = (d: Float32Array | Uint8Array, fl: boolean) => { const x = new THREE.DataTexture(d as never, C.nx, C.nz, fl ? THREE.RedFormat : THREE.RGBAFormat, fl ? THREE.FloatType : THREE.UnsignedByteType); x.minFilter = fl ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; x.magFilter = fl ? THREE.NearestFilter : THREE.LinearFilter; x.generateMipmaps = !fl; x.unpackAlignment = 1; x.wrapS = x.wrapT = THREE.MirroredRepeatWrapping; x.anisotropy = fl ? 1 : 4; x.needsUpdate = true; return x; };
    this.reken(); this.T = { hoogte: f(C.h, true), info: f(this.I, false), mask: f(this.M, false) }; this.u = { uHoogte: { value: this.T.hoogte }, uInfo: { value: this.T.info }, uMasker: { value: this.T.mask }, uKl: t.U.uKl, uNo: t.U.uNo, uRooster: { value: new THREE.Vector4() }, uKroonW: { value: new THREE.Vector3(0, 0, 900) }, uRijk: { value: null }, uRijkV: terrein.u.uRijkV, uRijkA: terrein.u.uRijkA }; this.rijkskaart();
    this.mat = k.mat({ vs: VS(C), fs: FS(C), u: this.u, def: { WIJD: 1 } as never, kant: THREE.DoubleSide /* de randen die naden dichten zijn van beide kanten te zien */ }); for (const [n, max] of [[terrein.raster, 700], [terrein.raster / 2, 700]] as const) { const g = rooster(n), a = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', a); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 6; k.scene.add(m); this.geo.push(g); this.inst.push(a); }
    this.huisMat = k.mat({ vs: HVS, fs: HFS, u: { uVanaf: { value: 2600 } } }); this.stadHuizen = this.blokjes(w, v.rijk.af.nr(0)); this.wegMat = new Deklaag(k, t, this.u.uInfo, null, this.uvVeld()); this.brug = new Verzameling(bieb);
  }
  get materialen() { return [this.mat, this.wegMat.mat]; } get wegmat() { return this.wegMat.mat; }

  // ─── Lappen: fijne grond waar buiten het speelveld gebouwd is ───
  private lappen: LapBeeld[] = [];
  private maakLap(L: Lap): LapBeeld {
    const f = (d: Float32Array | Uint8Array, fl: boolean) => { const x = new THREE.DataTexture(d as never, LN, LN, fl ? THREE.RedFormat : THREE.RGBAFormat, fl ? THREE.FloatType : THREE.UnsignedByteType); x.minFilter = fl ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; x.magFilter = fl ? THREE.NearestFilter : THREE.LinearFilter; x.generateMipmaps = !fl; x.unpackAlignment = 1; return x; }, I = new Uint8Array(LN * LN * 4), M = new Uint8Array(LN * LN * 4), h = f(L.h, true), i = f(I, false), m = f(M, false);
    const mat = this.k.mat({ vs: LVS, fs: FS(this.C), u: { ...this.u, uLapH: { value: h }, uLapI: { value: i }, uLapM: { value: m }, uLapP: { value: new THREE.Vector2(L.x0, L.z0) } }, def: { WIJD: 1, LAP: 1 } as never, kant: THREE.DoubleSide }), geo = rooster(this.terrein.raster), inst = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3); inst.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iT', inst); geo.instanceCount = 0; const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; this.k.scene.add(mesh); return { L, I, M, ao: new Float32Array(LN * LN), h, i, m, mesh, geo, inst, n: 0 };
  }
  /** Schildert het gewijzigde stuk van een lap opnieuw: het bos van het rijk, met de erven en wegen van de stad erin. */
  private schilderLap(b: LapBeeld, r: Rand) {
    const { L, I, M, ao } = b, C = this.C, h = L.h, c = (v: number, op: boolean) => clamp(op ? Math.ceil(v / STAP) + 2 : Math.floor(v / STAP) - 2, 0, LN - 1), i0 = c(r.x0 - L.x0, false), i1 = c(r.x1 - L.x0, true), j0 = c(r.z0 - L.z0, false), j1 = c(r.z1 - L.z0, true), F = CSTAP / STAP, a0 = (L.x0 - C.x0) / CSTAP, c0 = (L.z0 - C.z0) / CSTAP;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = (i % F) / F, v = (j % F) / F, g = (c0 + Math.floor(j / F)) * C.nx + a0 + Math.floor(i / F), l = (A: Uint8Array) => (A[g] * (1 - u) + (A[g + 1] ?? 0) * u) * (1 - v) + ((A[g + C.nx] ?? 0) * (1 - u) + (A[g + C.nx + 1] ?? 0) * u) * v, k = j * LN + i, q = k * 4, bos = l(C.bos); M[q] = l(C.aarde); M[q + 1] = bos; M[q + 2] = M[q + 3] = 0; ao[k] = 1 - .3 * bos / 255; }
    const idx = (x: number, z: number) => { const i = Math.round((x - L.x0) / STAP), j = Math.round((z - L.z0) / STAP); return i < i0 || i > i1 || j < j0 || j > j1 ? -1 : j * LN + i; }; this.schilder({ x0: L.x0 + i0 * STAP, z0: L.z0 + j0 * STAP, x1: L.x0 + i1 * STAP, z1: L.z0 + j1 * STAP }, (x, z, k, v) => { const o = idx(x, z); if (o >= 0 && k !== 4) M[o * 4 + k] = Math.max(M[o * 4 + k], v * 255); }, (x, z, v) => { const o = idx(x, z); if (o >= 0) ao[o] = Math.min(ao[o], v); });
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * LN + i, a = Math.max(0, i - 1), d = Math.min(LN - 1, i + 1), e = Math.max(0, j - 1), f = Math.min(LN - 1, j + 1), dx = (h[j * LN + d] - h[j * LN + a]) / ((d - a) * STAP), dz = (h[f * LN + i] - h[e * LN + i]) / ((f - e) * STAP), l = Math.hypot(dx, 1, dz); I[k * 4] = (-dx / l * .5 + .5) * 255; I[k * 4 + 1] = (-dz / l * .5 + .5) * 255; I[k * 4 + 2] = clamp(.5 - h[k] / 16, 0, 1) * 255; I[k * 4 + 3] = clamp(ao[k], 0, 1) * 255; }
    b.h.needsUpdate = b.i.needsUpdate = b.m.needsUpdate = true;
  }
  /** Tekent wat de stad op de grond zet (erven, wegen); ingevuld door het beeld. */ schilder: Terrein['schilder'] = () => {};
  /** Er is gebouwd rond deze plek: de lappen daar krijgen nieuwe verf. */
  rond(x: number, z: number, r: number) { this.C.kaart.lappen?.raakGebied({ x0: x - r, z0: z - r, x1: x + r, z1: z + r }); }
  /** Neemt gewijzigde grond over: fijne lappen, het grove land eronder en de rijkswegen die erover lopen. */
  private grond() {
    const Q = this.C.kaart.lappen; if (Q) for (let i = 0; i < Q.alle.length; i++) { const L = Q.alle[i]; if (!this.lappen[i]) { this.lappen[i] = this.maakLap(L); L.vuil = { x0: L.x0, z0: L.z0, x1: L.x0 + LAP, z1: L.z0 + LAP }; } if (!L.vuil) continue; const r = L.vuil; L.vuil = null; this.schilderLap(this.lappen[i], r); this.tilOp(r); this.versie++; }
    const v = this.C.vuil; if (!v) return; this.C.vuil = null; if (this.eerst) return; /* de eerste keer is alles net berekend */ const C = this.C, c = (q: number, o: number, n: number, op: boolean) => clamp(op ? Math.ceil((q - o) / CSTAP) + 1 : Math.floor((q - o) / CSTAP) - 1, 0, n - 1), i0 = c(v.x0, C.x0, C.nx, false), i1 = c(v.x1, C.x0, C.nx, true), j0 = c(v.z0, C.z0, C.nz, false), j1 = c(v.z1, C.z0, C.nz, true); this.reken(i0, j0, i1, j1); const T = this.T; naarGpu(this.k.r, [[T.hoogte, C.h], [T.info, this.I], [T.mask, this.M]], C.nx, i0, j0, i1 - i0 + 1, j1 - j0 + 1);
  }
  private eerst = true;
  /** Legt de rijkswegen en de straten van stadjes op de nieuwe grond. */
  private tilOp(r: Rand) {
    const K = this.C.kaart; for (const m of this.wegen) { const s = m.geometry.boundingSphere!; if (s.center.x + s.radius < r.x0 || s.center.x - s.radius > r.x1 || s.center.z + s.radius < r.z0 || s.center.z - s.radius > r.z1) continue; const a = m.geometry.getAttribute('position') as THREE.BufferAttribute, d = a.array as Float32Array; let n = 0; for (let i = 0; i < d.length; i += 3) { const x = d[i], z = d[i + 2]; if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue; const y = K.hoogte(x, z); if (y < 1.3) continue; if (Math.abs(d[i + 1] - y - .06) > .01) { d[i + 1] = y + .06; n++; } } if (n) a.needsUpdate = true; }
    for (const p of this.plaatsen.values()) if (p.x + 420 > r.x0 && p.x - 420 < r.x1 && p.z + 420 > r.z0 && p.z - 420 < r.z1) p.dek.opnieuw();
  }
  /** Van wereldplek naar textuur: beginpunt en schaal. */
  uvVeld() { const C = this.C; return new THREE.Vector4(C.x0 - CSTAP / 2, C.z0 - CSTAP / 2, 1 / (C.nx * CSTAP), 1 / (C.nz * CSTAP)); }
  static readonly VELD = new THREE.Vector4(-HALF - STAP / 2, -HALF - STAP / 2, 1 / (N * STAP), 1 / (N * STAP));
  private reken(i0 = 0, j0 = 0, i1 = this.C.nx - 1, j1 = this.C.nz - 1) { const { h, nx, nz, bos, erf, aarde } = this.C, I = this.I, M = this.M; for (let j = j0; j <= j1; j++) { const c = j ? -nx : 0, d = j + 1 < nz ? nx : 0, sz = 1 / ((d - c) / nx * CSTAP); for (let i = i0; i <= i1; i++) { const k = j * nx + i, y = h[k], a = i ? -1 : 0, b = i + 1 < nx ? 1 : 0, dx = (h[k + b] - h[k + a]) / ((b - a) * CSTAP), dz = (h[k + d] - h[k + c]) * sz, l = .5 / Math.sqrt(1 + dx * dx + dz * dz), q = k * 4; I[q] = (.5 - dx * l) * 255; I[q + 1] = (.5 - dz * l) * 255; I[q + 2] = y > 8 ? 0 : y < -8 ? 255 : (.5 - y / 16) * 255; const o = erf[k] ? 0 : bos[k]; I[q + 3] = 255 - o * .3; M[q] = aarde[k]; M[q + 1] = o; M[q + 2] = erf[k] > 200 ? erf[k] : 0; } } }

  // ─── Steden en wegen ───
  private blokjes(w: Wereld, volk = 0): THREE.Mesh {
    const d: number[] = []; for (const g of w.gebouwen.values()) { if (g.staat === 'bouw' || g.type === 'plantsoen' || g.type === 'fontein' || g.type === 'put' || g.type === 'markt') continue; const m = w.maten(g.type, g.model), nr = this.bieb.nr.get(modelNaam(this.bieb, g, w.stijl, volk)), st = stijlVan(g, w.stijl), puin = g.staat === 'puin', H = puin ? 1.4 : nr === undefined ? 6 : this.bieb.info[nr].h, groot = g.type === 'kasteel' || g.type === 'kathedraal'; if (groot) continue; d.push(g.x, g.y, g.z, g.rot, m.b, m.d, H, volk * 4 + (g.type === 'wachttoren' || puin ? 3 : g.type === 'huis' ? st || g.stand > 1 ? 1 + (hash01(g.id, 6) < .5 ? 1 : 0) : g.stand : 1)); }
    for (const m of w.muren) for (const u of w.muurDelen(m).stukken) { const L = Math.hypot(u.b.x - u.a.x, u.b.z - u.a.z); d.push((u.a.x + u.b.x) / 2, w.kaart.hoogte((u.a.x + u.b.x) / 2, (u.a.z + u.b.z) / 2) - 1, (u.a.z + u.b.z) / 2, Math.atan2(-(u.b.z - u.a.z), u.b.x - u.a.x), L, m.hout ? .9 : 3.2, m.hout ? 5 : 10, m.hout ? 0 : volk * 4 + 3); } for (const m of w.muren) for (const t of w.muurDelen(m).torens) d.push(t.x, w.kaart.hoogte(t.x, t.z) - 1, t.z, 0, m.hout ? 3 : 8, m.hout ? 3 : 8, m.hout ? 7 : 15, m.hout ? 0 : volk * 4 + 3);
    const g = new THREE.InstancedBufferGeometry(), p: number[] = [], n: number[] = [], v = (a: number[], nn: number[]) => { p.push(...a); n.push(...nn); }, q = (a: number[], b: number[], c: number[], e: number[], nn: number[]) => { v(a, nn); v(b, nn); v(c, nn); v(a, nn); v(c, nn); v(e, nn); }, h = .5; q([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], [0, 0, 1]); q([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], [0, 0, -1]); q([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], [1, 0, 0]); q([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], [-1, 0, 0]); q([-h, 1, h], [h, 1, h], [h, 2, 0], [-h, 2, 0], [0, .75, .66]); q([h, 1, -h], [-h, 1, -h], [-h, 2, 0], [h, 2, 0], [0, .75, -.66]);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(d), 8); g.setAttribute('a', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('b', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = d.length / 8; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < d.length; i += 8) { x0 = Math.min(x0, d[i]); x1 = Math.max(x1, d[i]); z0 = Math.min(z0, d[i + 2]); z1 = Math.max(z1, d[i + 2]); } g.boundingSphere = d.length ? new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2) : new THREE.Sphere(new THREE.Vector3(128, 0, 50), 1300); const m = new THREE.Mesh(g, this.huisMat); m.frustumCulled = false; m.renderOrder = 7; m.visible = false; this.k.scene.add(m); return m;
  }
  /** De tekening van een stad buiten de hoofdstad, om muren te laten breken of poorten te sluiten. */
  private stadVan(w: Wereld) { for (const p of this.plaatsen.values()) if (p.w === w) return p.stad; return null; }
  breek(w: Wereld, sleutel: string) { const s = this.stadVan(w); if (s) { s.breek(sleutel); s.werkBij(); this.versie++; } }
  belegerd(w: Wereld, aan: boolean) { const s = this.stadVan(w); if (s) { s.beleg = aan; if (!aan) s.herstel(); s.werkBij(); this.versie++; } }
  private plaats(prov: number, w: Wereld) { const B = this.bieb; B.ver = true; B.gemist = false; const oud = this.plaatsen.get(prov); if (oud?.w === w) return; if (oud) { this.k.scene.remove(oud.huizen); oud.huizen.geometry.dispose(); oud.dek.weg(); } const stad = new Stad(this.k, this.bieb, w, null), q = this.v.zetel(prov)!; stad.vanHuis(this.heer(prov)); stad.volk = this.v.rijk.af.streek(prov); stad.taf = new Taferelen(w, () => toestandVan(this.v.rijk, this.v.rijk.prov[prov]), prov + 1); stad.werkBij(); const dek = new Deklaag(this.k, this.t, this.u.uInfo, w, this.uvVeld(), this.wegMat.mat); dek.werkBij(); this.plaatsen.set(prov, { prov, w, stad, dek, huizen: this.blokjes(w, stad.volk), v: this.stand(w, prov), x: q.x, z: q.z, r: 330, wacht: B.gemist }); B.ver = false; this.versie++; }
  private heer(prov: number) { return Math.max(0, this.v.rijk.prov[prov].eigenaar); }
  private stand(w: Wereld, prov: number) { return `${this.heer(prov)}|${w.versie}|${w.muurVersie}|${w.net.versie}|${this.bieb.versie}`; }
  /** In de stadjes waar je bij bent, zie je hoe het ermee gaat. */
  private taferelen(x: number, z: number) { for (const p of this.plaatsen.values()) if (Math.hypot(p.x - x, p.z - z) < p.r + 700 && p.stad.taf!.stap() && p.stad.werkBij()) this.versie++; }
  /** Het stadje op deze plek. */ bij(x: number, z: number, ruim = 0): Plaats | null { for (const p of this.plaatsen.values()) if (Math.hypot(p.x - x, p.z - z) < p.r + ruim) return p; return null; }
  /** Stadjes groeien door: wat er veranderde wordt bijgewerkt, het dichtstbijzijnde eerst en nooit alles tegelijk. */
  private groei(x: number, z: number) {
    let b: Plaats | null = null, bs = 1e9; for (const p of this.plaatsen.values()) { const d = Math.hypot(p.x - x, p.z - z), nieuw = p.v !== this.stand(p.w, p.prov) || p.stad.kapot || p.wacht && d < NABIJ, s = d + (nieuw ? 0 : 1e5) + (p.beurt ?? 0); if (!nieuw && (d > 1500 || !p.stad.bouwers.length)) continue; if (s < bs) { bs = s; b = p; } } if (!b) return; for (const p of this.plaatsen.values()) p.beurt = p === b ? 6000 : (p.beurt ?? 0) * .7;
    const B = this.bieb; B.ver = Math.hypot(b.x - x, b.z - z) >= NABIJ; B.gemist = false; if (!B.ver && b.wacht) { b.stad.opnieuw(); b.wacht = false; }
    if (b.v !== this.stand(b.w, b.prov)) { b.v = this.stand(b.w, b.prov); b.stad.vanHuis(this.heer(b.prov)); this.k.scene.remove(b.huizen); b.huizen.geometry.dispose(); const aan = b.huizen.visible; b.huizen = this.blokjes(b.w, b.stad.volk); b.huizen.visible = aan; b.dek.werkBij(); this.versie++; } if (b.stad.werkBij()) this.versie++; if (B.gemist) b.wacht = true; B.ver = false;
  }
  /** De wegen tussen de steden, met een brug waar ze water kruisen. */
  private legWegen() {
    const C = this.C; if (this.wegV === C.versie) return; this.wegV = C.versie; for (const m of this.wegen) { this.k.scene.remove(m); m.geometry.dispose(); } this.wegen = []; this.brug.leeg(); const K = C.kaart, M = new Map<number, { p: number[]; e: number[]; i: number[] }>(), nr = this.bieb.nr.get('brugboog')!; const inStad = (p: V2) => [...this.v.zetels].some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 4); /* de weg begint waar de hoofdstraat van het stadje ophoudt */
    const Kl = this.v.bruggen; for (const w of C.wegen) { let stuk: (V2 & { y: number; brug: boolean; l: number })[] = []; const klaar = () => { if (stuk.length > 1) lijnStrook(M, stuk, 1, 3.4, (x, z) => K.hoogte(x, z)); stuk = []; }; let at = 0; const n = Math.ceil(w.L / 9), dubbel = (l: number) => { while (at + 1 < w.cum.length && w.cum[at + 1] <= l + .01) at++; while (at && w.cum[at] > l) at--; return w.over[at] === 1 && w.over[Math.min(at + 1, w.over.length - 1)] === 1; }; let vorig: (V2 & { y: number; brug: boolean; l: number; samen: boolean }) | null = null; for (let i = 0; i <= n; i++) { const l = i / n * w.L, p = opLijn(w, l); if ((Math.abs(p.x) < HALF - 2 && Math.abs(p.z) < HALF - 2) || inStad(p) || dubbel(l)) { if (dubbel(l) && stuk.length) stuk.push({ x: p.x, z: p.z, y: Math.max(1.3, K.hoogte(p.x, p.z)), brug: false, l }); klaar(); vorig = { x: p.x, z: p.z, y: Math.max(1.3, K.hoogte(p.x, p.z)), brug: false, l, samen: dubbel(l) }; continue; } if (vorig?.samen && !stuk.length) stuk.push(vorig); vorig = null; const y = K.hoogte(p.x, p.z), brug = y < 1.3; if (brug) { const b = opKlap(Kl, p.x, p.z); if (b) { const s = (p.x - b.x) * Math.cos(b.rot) - (p.z - b.z) * Math.sin(b.rot) > 0 ? 1 : -1, e = { x: b.x + Math.cos(b.rot) * b.half * s, z: b.z - Math.sin(b.rot) * b.half * s, y: 2.5, brug: true, l }; if (stuk.length) { stuk.push(e); klaar(); } else stuk.push(e); continue; } } stuk.push({ x: p.x, z: p.z, y: brug ? 2.5 : y, brug, l }); if (brug) this.brug.voeg(nr, p.x, 2.5, p.z, p.rot - Math.PI / 2, 1.13, hash01(i), 0, 999, 1); } for (let q = 1; q + 1 < stuk.length; q++) if (!stuk[q].brug && (stuk[q - 1].brug || stuk[q + 1].brug)) stuk[q].y = Math.max(stuk[q].y, 1.9); klaar(); }
    for (const d of M.values()) this.wegen.push(this.wegMat.mesh_(d, 11)); this.herteken();
  }
  /** Zet gewijzigde grond opnieuw naar de videokaart (na nieuwe wegen). */
  private herteken() { this.reken(); this.C.vuil = null; this.T.hoogte.needsUpdate = this.T.info.needsUpdate = this.T.mask.needsUpdate = true; }
  /** Bouwt per keer hooguit één stadje, het dichtstbijzijnde eerst. */
  werkBij(x: number, z: number, haast = false): boolean { const v0 = this.versie; for (let n = 0; n < (haast ? 24 : 1); n++) { if (!haast && this.bouwT++ % 6) break; if (!this.v.bouwVerder(x, z)) break; } for (const { prov, w } of this.v.gebouwd()) this.plaats(prov, w); if (this.bouwT % 6 === 3) this.groei(x, z); if (this.bouwT % 50 === 7) this.taferelen(x, z); this.legWegen(); this.grond(); this.eerst = false; this.rijkskaart(); return this.versie !== v0; }

  /** Kaart van de vorstendommen: kleur van het huis en de afstand tot de dichtstbijzijnde grens. Alleen opnieuw als er land van eigenaar wisselt. */
  private rijkskaart() {
    const C = this.C, r = this.v.rijk, P = r.prov, v = P.map(p => p.eigenaar).join(); if (v === this.rijkV) return; this.rijkV = v; const { gx, gz, vak, sd } = C, G = gx * gz, D = new Float32Array(G).fill(1e4), e = (k: number) => sd[k] <= 0 ? -1 : P[vak[k]].eigenaar; const grens = (a: number, b: number, d: number) => { const p = e(a), q = e(b); if (p >= 0 && q >= 0 && p !== q) { D[a] = Math.min(D[a], d); D[b] = Math.min(D[b], d); } };
    for (let j = 0; j < gz - 1; j++) for (let i = 0; i < gx - 1; i++) { const k = j * gx + i; grens(k, k + 1, 24); grens(k, k + gx, 24); grens(k, k + gx + 1, 34); } const st = (k: number, q: number, d: number) => { if (D[q] + d < D[k]) D[k] = D[q] + d; }; for (let j = 1; j < gz - 1; j++) for (let i = 1; i < gx - 1; i++) { const k = j * gx + i; st(k, k - 1, 48); st(k, k - gx, 48); st(k, k - gx - 1, 68); st(k, k - gx + 1, 68); } for (let j = gz - 2; j > 0; j--) for (let i = gx - 2; i > 0; i--) { const k = j * gx + i; st(k, k + 1, 48); st(k, k + gx, 48); st(k, k + gx + 1, 68); st(k, k + gx - 1, 68); }
    const d = new Uint8Array(G * 4); for (let k = 0; k < G; k++) { const h = P[vak[k]].eigenaar; let s = D[k] * 4, n = 4; for (const q of [k - 1, k + 1, k - gx, k + gx]) if (q >= 0 && q < G) { s += Math.min(D[q], 700); n++; } if (h >= 0) { const c = parseInt(r.huizen[h].kleur.slice(1), 16); d[k * 4] = Math.max(8, c >> 16); d[k * 4 + 1] = Math.max(8, c >> 8 & 255); d[k * 4 + 2] = Math.max(8, c & 255); } d[k * 4 + 3] = Math.min(255, s / n / 700 * 255); }
    const t = new THREE.DataTexture(d, gx, gz, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.rijkT?.dispose(); this.rijkT = t; for (const u of [this.u, this.terrein.u]) u.uRijk.value = t; const x0 = C.gwx(0), z0 = C.gwz(0), s = C.gwx(1) - x0; (this.u.uRijkV.value as THREE.Vector4).set(x0 - s / 2, z0 - s / 2, 1 / (gx * s), 1 / (gz * s));
  }
  // ─── Kiezen wat er in beeld komt ───
  kies(fr: THREE.Frustum, oog: THREE.Vector3, ver: number, kroon: THREE.Vector3) {
    (this.u.uKroonW.value as THREE.Vector3).copy(kroon); (this.huisMat.uniforms.uVanaf as THREE.IUniform).value = ver; const C = this.C, n = [0, 0], box = new THREE.Box3(), f = this.k.q.stand === 'laag' ? .8 : 1.05 * Math.min(1.3, this.k.q.lod), A = this.inst.map(i => i.array as Float32Array);
    const K = C.kaart, Q = K.lappen, lapDicht = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(oog.x - x - LAP / 2) - LAP / 2), oog.y * .5, Math.max(0, Math.abs(oog.z - z - LAP / 2) - LAP / 2)) < LAP_VER; for (const b of this.lappen) b.n = 0;
    const lap = (b: LapBeeld, x: number, z: number, s: number) => { const mx = x + s / 2, mz = z + s / 2, y = K.hoogte(mx, mz); box.min.set(x, y - s * .3 - 20, z); box.max.set(x + s, y + s * .3 + 40, z + s); if (!fr.intersectsBox(box)) return; const d = Math.hypot(Math.max(0, Math.abs(oog.x - mx) - s / 2), Math.max(0, oog.y - y), Math.max(0, Math.abs(oog.z - mz) - s / 2)); if (s > 96 && d < s * f * 1.1) { const q = s / 2; lap(b, x, z, q); lap(b, x + q, z, q); lap(b, x, z + q, q); lap(b, x + q, z + q, q); return; } (b.inst.array as Float32Array).set([x, z, s], b.n++ * 3); };
    const ga = (x: number, z: number, s: number) => { const mx = x + s / 2, mz = z + s / 2, y = C.hoogte(mx, mz); box.min.set(x, y - s * .32 - 40, z); box.max.set(x + s, y + s * .32 + 60, z + s); if (!fr.intersectsBox(box)) return; if (Q?.alle.length) { if (s === LAP) { const l = Q.op(x / LAP, z / LAP), b = l && this.lappen[l.nr]; if (b && lapDicht(x, z)) { lap(b, x, z, s); return; } } else if (s > LAP && [0, LAP].some(a => [0, LAP].some(c => Q.op((x + a) / LAP, (z + c) / LAP) && lapDicht(x + a, z + c)))) { ga(x, z, LAP); ga(x + LAP, z, LAP); ga(x, z + LAP, LAP); ga(x + LAP, z + LAP, LAP); return; } } const d = Math.hypot(Math.max(0, Math.abs(oog.x - mx) - s / 2), Math.max(0, oog.y - y), Math.max(0, Math.abs(oog.z - mz) - s / 2)); if (s > 192 && d < s * f) { const q = s / 2; ga(x, z, q); ga(x + q, z, q); ga(x, z + q, q); ga(x + q, z + q, q); return; } const L = s >= TEGEL && d > s * 2.4 ? 1 : 0; if (n[L] < 700) { A[L].set([x, z, s], n[L]++ * 3); } };
    const x1 = C.x1, z1 = C.z1; for (let z = C.z0; z < z1; z += TEGEL) for (let x = C.x0; x < x1; x += TEGEL) if (x < -HALF || x >= HALF || z < -HALF || z >= HALF) ga(x, z, TEGEL);
    // Rand buiten de kaart: gespiegeld land in grote tegels, zodat de wereld nergens ophoudt.
    const B = TEGEL * 4; for (let z = C.z0 - B; z < z1 + B; z += B) for (let x = C.x0 - B; x < x1 + B; x += B) for (const [a, b, s] of rand(x, z, B, C.x0, C.z0, x1, z1)) { box.min.set(a, -60, b); box.max.set(a + s, 900, b + s); if (!fr.intersectsBox(box)) continue; if (n[1] < 700) A[1].set([a, b, s], n[1]++ * 3); }
    this.tegels = 0; for (let i = 0; i < 2; i++) { this.geo[i].instanceCount = n[i]; this.tegels += n[i]; this.inst[i].clearUpdateRanges(); this.inst[i].addUpdateRange(0, n[i] * 3); this.inst[i].needsUpdate = true; }
    for (const b of this.lappen) { b.mesh.visible = b.n > 0; b.geo.instanceCount = b.n; if (!b.n) continue; this.tegels += b.n; b.inst.clearUpdateRanges(); b.inst.addUpdateRange(0, b.n * 3); b.inst.needsUpdate = true; }
    const bol = new THREE.Sphere(); const zicht = (m: THREE.Mesh, x: number, z: number, r: number) => { bol.center.set(x, C.kaart.hoogte(x, z), z); bol.radius = r + 60; m.visible = Math.hypot(x - oog.x, z - oog.z) + r > ver * .98 && fr.intersectsSphere(bol); }; { const s = this.stadHuizen.geometry.boundingSphere!; zicht(this.stadHuizen, s.center.x, s.center.z, s.radius); } for (const p of this.plaatsen.values()) { zicht(p.huizen, p.x, p.z, p.r); p.dek.toon(Math.hypot(p.x - oog.x, p.z - oog.z, oog.y) < 2400); }
    for (const m of this.wegen) { const s = m.geometry.boundingSphere!; m.visible = Math.hypot(s.center.x - oog.x, s.center.z - oog.z, oog.y) - s.radius < 2000; }
  }
  voorCamera(E: Emmers, fr: THREE.Frustum, oog: THREE.Vector3, f: number, ver: number) { for (const p of this.plaatsen.values()) if (Math.hypot(p.x - oog.x, p.z - oog.z) < ver * 3 + p.r) p.stad.vast.voorCamera(E, fr, oog, f, ver); this.brug.voorCamera(E, fr, oog, f, ver); }
  schaduw(E: Emmers, x: number, z: number, R: number, niv: number, min: number, grof: boolean) { for (const p of this.plaatsen.values()) if (Math.hypot(p.x - x, p.z - z) < R + p.r) p.stad.vast.binnen(E, x, z, R, niv, min, grof); }
  /** De stad is verbouwd: verre blokjes opnieuw. */
  stadAnders() { this.k.scene.remove(this.stadHuizen); this.stadHuizen.geometry.dispose(); this.stadHuizen = this.blokjes(this.w, this.v.rijk.af.nr(0)); }
  /** Hoe kaal de grond is, voor gras en bloemen. */
  kaal(x: number, z: number) { const l = this.C.kaart.lappen?.bij(x, z), b = l && this.lappen[l.nr]; if (b) { const k = (Math.round((z - l.z0) / STAP) * LN + Math.round((x - l.x0) / STAP)) * 4; return Math.max(b.M[k], b.M[k + 2], b.M[k + 3]) / 255; } const C = this.C, i = Math.round((x - C.x0) / CSTAP), j = Math.round((z - C.z0) / CSTAP); if (i < 0 || j < 0 || i >= C.nx || j >= C.nz) return 1; const k = j * C.nx + i; return Math.max(C.aarde[k], C.erf[k] > 200 ? 255 : 0) / 255; }
}
/** De tegels van een rand rond de kaart; stukken die op de kaart zelf vallen, worden kleiner gemaakt of overgeslagen. */
function* rand(x: number, z: number, s: number, x0: number, z0: number, x1: number, z1: number): Generator<[number, number, number]> { if (x + s <= x0 || x >= x1 || z + s <= z0 || z >= z1) { yield [x, z, s]; return; } if (x >= x0 && x + s <= x1 && z >= z0 && z + s <= z1) return; if (s <= TEGEL) return; const h = s / 2; yield* rand(x, z, h, x0, z0, x1, z1); yield* rand(x + h, z, h, x0, z0, x1, z1); yield* rand(x, z + h, h, x0, z0, x1, z1); yield* rand(x + h, z + h, h, x0, z0, x1, z1); }
/** Vlak rooster van n x n vakken met een rok langs de randen. */
export function rooster(n: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), p: number[] = [], ix: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i / n, 0, j / n); const q = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, a, c, d); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if ((i + j) & 1) q(a, a + n + 1, a + n + 2, a + 1); else ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const rok = (v: (i: number) => number, om: boolean) => { const o = p.length / 3; for (let i = 0; i <= n; i++) { const a = v(i) * 3; p.push(p[a], 1, p[a + 2]); } for (let i = 0; i < n; i++) { const a = v(i), b = v(i + 1); if (om) q(a, b, o + i + 1, o + i); else q(b, a, o + i, o + i + 1); } }; rok(i => i, false); rok(i => n * (n + 1) + i, true); rok(i => i * (n + 1), true); rok(i => i * (n + 1) + n, false); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); return g;
}

import * as THREE from 'three';
import { HALF, Kaart, MAAT, N, Rand, STAP } from '../core/kaart';
import { clamp, smoothstep } from '../core/math';
import { Kern } from './kern';
import { laagNr, MAAT as TM, Laag } from './lagen';
import { LAGEN_GLSL, LICHT_GLSL, PREC, SHADE_GLSL, UNIFORMS_GLSL } from './shaders';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// TERREIN
// Hoogte staat in een textuur; één rooster van 32 x 32 vakken wordt per tegel (96 tot 768 m) gebruikt,
// dus het hele land is één tekenopdracht. Ondergrond (gras, bos, aarde, rots, kassei) komt uit een
// masker per 3 m, met ruis verstoord zodat de overgangen natuurlijk lopen.
// ════════════════════════════════════════════════════════════════════════════════════

const V = (n: number) => n.toFixed(3), Lg = (l: Laag) => laagNr(l).toFixed(1);
export const GROND_GLSL = /* glsl */`
uniform mediump sampler2D uInfo; uniform mediump sampler2D uMasker; uniform vec4 uRooster; // aan, x, z, straal
vec3 lt(float l, vec2 uv, vec2 dx, vec2 dy) { vec3 t = textureGrad(uKl, vec3(uv, l), dx, dy).rgb; return t * t; }
struct Grond { vec3 k; vec3 n; float ao; float ruw; };
Grond grond(vec3 w, vec3 ng, vec4 m, float ao) {
  vec4 r = texture(uRuis, w.xz / 190.), r2 = texture(uRuis, w.xz / 23.); float d = distance(w, uOog); vec2 dx = dFdx(w.xz), dy = dFdy(w.xz); vec2 g1 = w.xz / ${V(TM.gras)}; mat2 q = mat2(.8, .6, -.6, .8); vec2 g2 = q * w.xz / ${V(TM.weide * 1.7)};
  vec3 a = lt(${Lg('gras')}, g1, dx / ${V(TM.gras)}, dy / ${V(TM.gras)}), b = lt(${Lg('weide')}, g2, dx / ${V(TM.weide * 1.7)}, dy / ${V(TM.weide * 1.7)}); float dr = smoothstep(.3, .72, r.r * .7 + r2.g * .3); vec3 k = mix(a, b, clamp(dr * .8 + .1, 0., 1.)); float gr = dot(k, vec3(.3, .6, .1));
  k = mix(k, gr * mix(vec3(.92, 1.16, .42), vec3(1.42, 1.24, .56), dr), .55) * mix(.78, 1.16, r.b) * mix(.86, 1.14, r2.r); // van fris naar droog groen
  // Zelfde foto, veel groter: pollen en plekken die ook van honderden meters zichtbaar blijven.
  if (d > 14.) { float c1 = textureLod(uKl, vec3(w.zx / 37., ${Lg('weide')}), clamp(log2(d / 60.) + 2., 0., 7.)).g, c2 = textureLod(uKl, vec3(q * w.xz / 143., ${Lg('gras')}), clamp(log2(d / 240.) + 2., 0., 7.)).g; k *= mix(1., clamp(.42 + c1 * 1.55, .55, 1.6), .62 * smoothstep(14., 70., d)) * mix(1., clamp(.5 + c2 * 1.35, .6, 1.5), .5 * smoothstep(60., 400., d)); }
  float ruw = .95, nm = 0.; vec2 nuv = g1;
  float wb = smoothstep(.32, .68, m.g + (r2.r - .5) * .5); if (wb > .01) k = mix(k, lt(${Lg('bos')}, w.xz / ${V(TM.bos)}, dx / ${V(TM.bos)}, dy / ${V(TM.bos)}) * .85, wb);
  float stl = 1. - ng.y, oever = 1. - smoothstep(.25, .95, w.y + (r2.b - .5) * 1.1 + (r.g - .5) * .8), wa = max(smoothstep(.34, .62, m.r + (r2.g - .5) * .55), smoothstep(.12, .24, stl + (r2.b - .5) * .12) * (1. - wb) * .75); if (wa > .01 || oever > .01) { vec3 e = lt(${Lg('aarde')}, w.xz / ${V(TM.aarde)}, dx / ${V(TM.aarde)}, dy / ${V(TM.aarde)});
#ifdef ULTRA
    /* Aangestampte grond is nooit egaal: steentjes, vochtige plekken en sprieterige randen. */ { vec3 st = lt(${Lg('grind')}, q * w.xz / 3.1, dx / 3.1, dy / 3.1); vec4 r4 = texture(uRuis, w.zx / 7.3); e = mix(e, st * vec3(1.02, .92, .78), smoothstep(.42, .7, r4.r * .6 + r2.a * .4) * .75); e *= mix(1.12, .68, smoothstep(.45, .75, r2.r * .5 + r4.b * .5)); wa = clamp(wa + (.5 - smoothstep(.02, .16, gr)) * .35 * wa * (1. - wa) * 4., 0., 1.); ruw = mix(ruw, .8, wa * smoothstep(.55, .75, r2.r)); }
#endif
    k = mix(k, e, wa); k = mix(k, mix(e * vec3(1.12, 1.16, 1.14), vec3(dot(e, vec3(.33))) * vec3(1.35, 1.28, 1.1), smoothstep(.4, .7, r2.a)) * mix(.45, 1., smoothstep(-.4, .5, w.y)), oever); nuv = mix(g1, w.xz / ${V(TM.aarde)}, step(.5, wa)); }
  float wr = max(smoothstep(.17, .3, stl + (r2.r - .5) * .16), smoothstep(.4, .7, m.b + (r2.a - .5) * .5)); if (wr > .01) { vec2 u = abs(ng.x) > abs(ng.z) ? w.zy : w.xy; u = mix(u, w.xz, step(.75, ng.y)); vec2 ux = dFdx(u), uy = dFdy(u); k = mix(k, lt(${Lg('rots')}, u / ${V(TM.rots)}, ux / ${V(TM.rots)}, uy / ${V(TM.rots)}), wr); }
  if (m.a > .02) { float wp = smoothstep(.42, .55, m.a + (r2.g - .5) * .25); k = mix(k, lt(${Lg('kassei')}, w.xz / ${V(TM.kassei)}, dx / ${V(TM.kassei)}, dy / ${V(TM.kassei)}), wp); nm = wp; nuv = mix(nuv, w.xz / ${V(TM.kassei)}, step(.5, wp)); ruw = mix(ruw, .72, wp); }
  vec3 n = ng;
#if NORMAAL == 1
  if (d < 160.) { float lg = nm > .5 ? ${Lg('kassei')} : wa > .5 ? ${Lg('aarde')} : ${Lg('gras')}; vec3 t = leesN(texture(uNo, vec3(nuv, lg))); n = normalize(vec3(ng.x + t.x * .9, ng.y, ng.z + t.y * .9)); n = normalize(mix(n, ng, smoothstep(70., 160., d))); }
#endif
  // Jaargetijden: herfst dor, winter wit.
  k = mix(k, k * vec3(1.2, .96, .62), uSeizoen.y * .55 * (1. - wr)); if (uSeizoen.x > .01) { float s = smoothstep(.25, .6, uSeizoen.x * (ng.y * 1.1) + (r2.r - .5) * .55 - m.r * .22); k = mix(k, vec3(.74, .79, .87), s * .96); }
  return Grond(k, n, ao, ruw);
}
/** Bouwraster rond de muis. */
vec3 rooster(vec3 k, vec3 w) { if (uRooster.x < .01) return k; float f = uRooster.x * (1. - smoothstep(uRooster.w * .5, uRooster.w, distance(w.xz, uRooster.yz))); if (f < .01) return k; vec2 g = abs(fract(w.xz / 24. - .5) - .5) / fwidth(w.xz / 24.); float hl = abs(fract(w.y / 4. - .5) - .5) / fwidth(w.y / 4.); k = mix(k, vec3(1., .86, .5), (1. - min(min(g.x, g.y), 1.)) * .13 * f); return mix(k, vec3(1., .92, .72), (1. - min(hl, 1.)) * .3 * f); }
`;
const VS = PREC + UNIFORMS_GLSL + /* glsl */`
in vec3 position; in vec3 iT; uniform highp sampler2D uHoogte; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW;
void main() { vec2 xz = iT.xy + position.xz * iT.z; ivec2 t = clamp(ivec2((xz + ${V(HALF)}) / ${V(STAP)} + .5), ivec2(0), ivec2(${N - 1})); float h = texelFetch(uHoogte, t, 0).r - position.y * iT.z * .05; vW = vec3(xz.x, h, xz.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + GROND_GLSL + /* glsl */`
in vec3 vW; out vec4 uit;
void main() { vec2 uv = (vW.xz + ${V(HALF)}) / ${V(MAAT + STAP)} + ${V(.5 / N)}; vec4 i = texture(uInfo, uv); vec3 n; n.xz = i.rg * 2. - 1.; n.y = sqrt(max(.04, 1. - dot(n.xz, n.xz))); Grond g = grond(vW, n, texture(uMasker, uv), i.a); vec3 k = belicht(g.k, g.n, n, g.ao, schaduw(vW, n) * wolkSch(vW), g.ruw, vW); uit = uitvoer(nevel(rooster(k, vW), vW)); }`;
const BVS = PREC + UNIFORMS_GLSL + `in vec3 position; in vec3 normal; in vec2 m; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec3 vN; out vec2 vM; void main() { vW = position; vN = normal; vM = m; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const BFS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + GROND_GLSL + /* glsl */`
in vec3 vW; in vec3 vN; in vec2 vM; out vec4 uit;
void main() { vec3 n = normalize(vN); float ru = texture(uRuis, vW.xz / 330.).b, bos = smoothstep(.35, .6, vM.x + (ru - .5) * .5); Grond g = grond(vW, n, vec4(0., bos, vM.y, 0.), 1. - bos * .25); vec3 boom = mix(vec3(.028, .05, .016), vec3(.062, .085, .024), texture(uRuis, vW.xz / 41.).r) * mix(vec3(1.), vec3(1.9, 1.15, .5), uSeizoen.y * .8); g.k = mix(g.k, boom, bos * .85); if (uSeizoen.x > .01) g.k = mix(g.k, vec3(.55, .6, .68), uSeizoen.x * bos * .4); g.k = mix(g.k, vec3(.72, .77, .84), smoothstep(470., 700., vW.y + (ru - .5) * 260. + (texture(uRuis, vW.xz / 900.).g - .5) * 200.) * smoothstep(.45, .85, n.y + (ru - .5) * .3)); vec3 k = belicht(g.k, g.n, n, g.ao, wolkSch(vW), 1., vW); uit = uitvoer(nevel(k, vW)); }`;

export class Terrein {
  hoogteT: THREE.DataTexture; infoT: THREE.DataTexture; maskT: THREE.DataTexture; private info = new Uint8Array(N * N * 4); private mask = new Uint8Array(N * N * 4); private ao = new Float32Array(N * N).fill(1); mat: THREE.RawShaderMaterial; matB: THREE.RawShaderMaterial; u: Record<string, THREE.IUniform>; private geo: THREE.InstancedBufferGeometry; private inst: THREE.InstancedBufferAttribute; tegels = 0; raster: number; dieptemat: THREE.RawShaderMaterial; private geoS: THREE.InstancedBufferGeometry;
  /** Tekent een laag van het masker opnieuw binnen een gebied (door de stad ingevuld). */
  schilder: (r: Rand, zet: (x: number, z: number, kanaal: 0 | 1 | 2 | 3 | 4, v: number) => void, ao: (x: number, z: number, v: number) => void) => void = () => {};
  /** Alleen op Ultra: waar geen sprieten mogen staan (wegen, akkers, gebouwen). Halverwege de waarde ligt precies de rand. */
  private vrij: Uint8Array | null = null; private vrijT: THREE.DataTexture | null = null;
  constructor(private k: Kern, t: Texturen, readonly kaart: Kaart) {
    const f = (d: Float32Array | Uint8Array, fl: boolean) => { const x = new THREE.DataTexture(d as never, N, N, fl ? THREE.RedFormat : THREE.RGBAFormat, fl ? THREE.FloatType : THREE.UnsignedByteType); x.minFilter = fl ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; x.magFilter = fl ? THREE.NearestFilter : THREE.LinearFilter; x.generateMipmaps = !fl; x.unpackAlignment = 1; x.needsUpdate = true; return x; };
    this.hoogteT = f(kaart.h, true); this.infoT = f(this.info, false); this.maskT = f(this.mask, false); this.u = { uHoogte: { value: this.hoogteT }, uInfo: { value: this.infoT }, uMasker: { value: this.maskT }, uKl: { value: t.kleur }, uNo: { value: t.norm }, uRooster: { value: new THREE.Vector4() } }; if (k.q.ultra) { this.vrij = new Uint8Array(N * N); const x = this.vrijT = new THREE.DataTexture(this.vrij, N, N, THREE.RedFormat, THREE.UnsignedByteType); x.minFilter = x.magFilter = THREE.LinearFilter; x.unpackAlignment = 1; x.needsUpdate = true; this.u.uVrij = { value: x }; }
    const n = this.raster = k.q.stand === 'laag' ? 16 : 32; const g = this.geo = new THREE.InstancedBufferGeometry(), p: number[] = [], ix: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(i / n, 0, j / n); const q = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, a, c, d); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; if ((i + j) & 1) q(a, a + n + 1, a + n + 2, a + 1); else ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const rok = (v: (i: number) => number, om: boolean) => { const o = p.length / 3; for (let i = 0; i <= n; i++) { const a = v(i) * 3; p.push(p[a], 1, p[a + 2]); } for (let i = 0; i < n; i++) { const a = v(i), b = v(i + 1); if (om) q(a, b, o + i + 1, o + i); else q(b, a, o + i, o + i + 1); } }; rok(i => i, false); rok(i => n * (n + 1) + i, true); rok(i => i * (n + 1), true); rok(i => i * (n + 1) + n, false);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(900 * 3), 3); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', this.inst);
    this.mat = k.mat({ vs: VS, fs: FS, u: this.u }); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 5; k.scene.add(m);
    // Voor de verre schaduwkaart: het hele land in 64 grove tegels.
    this.dieptemat = k.mat({ vs: VS, fs: PREC + 'out vec4 uit; void main() { uit = pakDiep(gl_FragCoord.z); }', u: this.u, kant: THREE.DoubleSide }); this.geoS = new THREE.InstancedBufferGeometry(); this.geoS.setAttribute('position', g.getAttribute('position')); if (k.q.hdr || n < 32) this.geoS.setIndex(g.index); else { /* voor de schaduwkaart is een half zo fijn raster genoeg */ const s2: number[] = [], M = n + 1; for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) { const a = j * M + i; s2.push(a, a + 2 * M, a + 2 * M + 2, a, a + 2 * M + 2, a + 2); } this.geoS.setIndex(s2); } const s: number[] = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) s.push(i * 384 - HALF, j * 384 - HALF, 384); this.geoS.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(s), 3)); this.geoS.instanceCount = 64; const ms = new THREE.Mesh(this.geoS, this.dieptemat); ms.frustumCulled = false; k.sch[1].add(ms);
    this.matB = k.mat({ vs: BVS, fs: BFS, u: this.u }); this.buiten(); this.alles();
  }
  private buiten() {
    const as: number[] = []; for (let x = -HALF; x <= HALF; x += 96) as.push(x); for (let s = 100, x = HALF; x < 9800; s = Math.min(230, s * 1.1)) { x += s; as.push(x); as.unshift(-x); } const n = as.length, p = new Float32Array(n * n * 3), nn = new Float32Array(n * n * 3), m = new Float32Array(n * n * 2), ix: number[] = [], K = this.kaart; const h = (x: number, z: number) => K.natuur(x, z);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = as[i], z = as[j]; if (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1) continue; const y = h(x, z), e = Math.max(12, Math.hypot(x, z) * .012); p.set([x, y, z], k * 3); const a = (h(x + e, z) - y) / e, b = (h(x, z + e) - y) / e, l = Math.hypot(a, 1, b); nn.set([-a / l, 1 / l, -b / l], k * 3); m[k * 2] = Math.max(K.bosKans(x, z, y), Math.hypot(x, z) > 3000 ? smoothstep(30, 90, y) * (1 - smoothstep(260, 420, y)) * .8 : 0); m[k * 2 + 1] = smoothstep(260, 420, y); }
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { if (as[i] >= -HALF && as[i + 1] <= HALF && as[j] >= -HALF && as[j + 1] <= HALF) continue; const a = j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('m', new THREE.BufferAttribute(m, 2)); g.setIndex(ix); const q = new THREE.Mesh(g, this.matB); q.frustumCulled = false; q.renderOrder = 6; this.k.scene.add(q);
  }

  // ─── Textuur bijwerken ───
  private reken(i0: number, j0: number, i1: number, j1: number) {
    const h = this.kaart.h, I = this.info, M = this.mask, K = this.kaart, ao = this.ao, vr = this.vrij; if (vr) this.vrijT!.needsUpdate = true; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i; if (vr) vr[k] = 0; M[k * 4] = M[k * 4 + 2] = M[k * 4 + 3] = 0; const x = i * STAP - HALF, z = j * STAP - HALF, v = K.vakBij(x, z); M[k * 4 + 1] = K.bos[v]; ao[k] = 1 - .3 * K.bos[v] / 255; }
    const r: Rand = { x0: i0 * STAP - HALF, z0: j0 * STAP - HALF, x1: i1 * STAP - HALF, z1: j1 * STAP - HALF }; const idx = (x: number, z: number) => { const i = Math.round((x + HALF) / STAP), j = Math.round((z + HALF) / STAP); return i < i0 || i > i1 || j < j0 || j > j1 ? -1 : j * N + i; }; this.schilder(r, (x, z, c, v) => { const k = idx(x, z); if (k < 0) return; if (c === 4) { if (vr) vr[k] = Math.max(vr[k], v * 255); } else M[k * 4 + c] = Math.max(M[k * 4 + c], v * 255); }, (x, z, v) => { const k = idx(x, z); if (k >= 0) ao[k] = Math.min(ao[k], v); });
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i, a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(N - 1, j + 1), dx = (h[j * N + b] - h[j * N + a]) / ((b - a) * STAP), dz = (h[d * N + i] - h[c * N + i]) / ((d - c) * STAP), l = Math.hypot(dx, 1, dz); I[k * 4] = (-dx / l * .5 + .5) * 255; I[k * 4 + 1] = (-dz / l * .5 + .5) * 255; I[k * 4 + 2] = clamp(.5 - h[k] / 16, 0, 1) * 255; I[k * 4 + 3] = clamp(ao[k], 0, 1) * 255; }
  }
  /** Hoe kaal de grond is door paden, erven of kasseien (0-1). */
  kaal(x: number, z: number) { const i = Math.round((x + HALF) / STAP), j = Math.round((z + HALF) / STAP); if (i < 0 || j < 0 || i >= N || j >= N) return 1; const k = (j * N + i) * 4; return Math.max(this.mask[k], this.mask[k + 2], this.mask[k + 3]) / 255; }
  alles() { this.reken(0, 0, N - 1, N - 1); this.hoogteT.needsUpdate = this.infoT.needsUpdate = this.maskT.needsUpdate = true; }
  /** Alleen het gewijzigde stuk naar de GPU. */
  gebied(r: Rand) {
    const c = (v: number, op: boolean) => clamp(op ? Math.ceil((v + HALF) / STAP) + 2 : Math.floor((v + HALF) / STAP) - 2, 0, N - 1), i0 = c(r.x0, false), i1 = c(r.x1, true), j0 = c(r.z0, false), j1 = c(r.z1, true); this.reken(i0, j0, i1, j1); const R = this.k.r, gl = R.getContext() as WebGL2RenderingContext, P = (R as unknown as { properties: { get(t: THREE.Texture): { __webglTexture?: WebGLTexture } } }).properties; if (!P.get(this.hoogteT).__webglTexture || !P.get(this.infoT).__webglTexture) { this.hoogteT.needsUpdate = this.infoT.needsUpdate = this.maskT.needsUpdate = true; return; }
    const w = i1 - i0 + 1, h = j1 - j0 + 1; for (const [t, d, f, ty] of [[this.hoogteT, this.kaart.h, gl.RED, gl.FLOAT], [this.infoT, this.info, gl.RGBA, gl.UNSIGNED_BYTE], [this.maskT, this.mask, gl.RGBA, gl.UNSIGNED_BYTE]] as const) { R.state.activeTexture(gl.TEXTURE0); R.state.bindTexture(gl.TEXTURE_2D, P.get(t).__webglTexture!); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, N); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, i0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, j0); gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, w, h, f, ty, d as never); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); if (f === gl.RGBA) gl.generateMipmap(gl.TEXTURE_2D); }
  }

  // ─── Tegels kiezen ───
  kies(fr: THREE.Frustum, oog: THREE.Vector3) {
    let n = 0; const a = this.inst.array as Float32Array, box = new THREE.Box3(), f = this.raster === 16 ? 1.1 : (this.k.q.hdr ? 1.35 : 1.15) * Math.min(1.35, this.k.q.lod); const ga = (x: number, z: number, s: number) => { const mx = x + s / 2, mz = z + s / 2, y = this.kaart.hoogte(mx, mz); box.min.set(x, y - s * .3 - 20, z); box.max.set(x + s, y + s * .3 + 30, z + s); if (!fr.intersectsBox(box)) return; const d = Math.hypot(Math.max(0, Math.abs(oog.x - mx) - s / 2), Math.max(0, oog.y - y), Math.max(0, Math.abs(oog.z - mz) - s / 2)); if (s > 96 && d < s * f) { const q = s / 2; ga(x, z, q); ga(x + q, z, q); ga(x, z + q, q); ga(x + q, z + q, q); return; } if (n < 900) { a[n * 3] = x; a[n * 3 + 1] = z; a[n * 3 + 2] = s; n++; } };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) ga(i * 768 - HALF, j * 768 - HALF, 768); this.tegels = this.geo.instanceCount = n; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 3); this.inst.needsUpdate = true;
  }
}

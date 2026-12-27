import * as THREE from 'three';
import type { Kern } from './kern';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';

// ════════════════════════════════════════════════════════════════════════════════════
// LICHTEFFECTEN (alleen stand Hoog)
// De scène gaat eerst naar een beeld met vol lichtbereik en gladde randen. Daarna:
//  1. hoekschaduw: uit de diepte, op halve grootte, met een straal die meegroeit met de afstand;
//  2. gloed: alleen wat echt licht geeft of schittert, uitgesmeerd over een reeks steeds kleinere beelden;
//  3. samenvoegen, belichten en kleuren, met een korreltje ruis tegen kleurbanden.
// ════════════════════════════════════════════════════════════════════════════════════

const VS = PREC + 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';
/** Lichtwaarden staan samengedrukt in het beeld (zie uitvoer), zodat gladde randen ook tegen een felle lucht glad blijven. */
const OPEN = 'vec3 open(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .004); }\n';
const KORREL = 'float korrel(vec2 p) { return fract(52.9829 * fract(dot(p, vec2(.06711, .00584)))); }\n';
const DIEP = 'uniform highp sampler2D uD; uniform vec4 uLens; float ver(float d) { return uLens.x * uLens.y / (uLens.y - d * (uLens.y - uLens.x)); }\n';
/** Afstand in twee kleurkanalen (tot 1200 m), zodat vervagen en vergroten niet over randen heen loopt. */
const PAK = 'vec2 inpak(float z) { float v = min(z / 1200., .9999) * 255.; return vec2(floor(v) / 255., fract(v)); } float uitpak(vec2 e) { return (e.x * 255. + e.y) / 255. * 1200.; }\n';

export class Effect {
  /** Uit te zetten als het apparaat het niet bijhoudt. */
  hoek = true;
  private beeld!: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget[] = []; private reeks: THREE.WebGLRenderTarget[] = []; private vlak: THREE.Mesh; private sc = new THREE.Scene(); private cam = new THREE.Camera(); private b = 0; private h = 0;
  private mHoek: THREE.RawShaderMaterial; private mVaag: THREE.RawShaderMaterial; private mEerst: THREE.RawShaderMaterial; private mKlein: THREE.RawShaderMaterial; private mGroot: THREE.RawShaderMaterial; private mSlot: THREE.RawShaderMaterial;
  constructor(private k: Kern) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const v = <T>(value: T) => ({ value }), lens = v(new THREE.Vector4()), px = v(new THREE.Vector4()), diep = v<THREE.Texture | null>(null);
    const m = (fs: string, u: Record<string, THREE.IUniform>) => { const q = k.mat({ vs: VS, fs: PREC + fs, u, def: { HDR: 0 }, diepte: false }); q.depthTest = false; return q; };
    this.mHoek = m(DIEP + PAK + KORREL + /* glsl */`uniform vec4 uPx; out vec4 uit; const int N = 12; uniform vec4 uZicht;
vec3 plek(ivec2 p) { p = clamp(p, ivec2(0), ivec2(uPx.xy) - 1); float z = ver(texelFetch(uD, p, 0).r); return vec3(((vec2(p) + .5) * uPx.zw * 2. - 1.) * uLens.zw * z, z); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2; vec3 C = plek(p); if (C.z > 1100.) { uit = vec4(1., inpak(C.z), 1.); return; }
  vec3 r = plek(p + ivec2(1, 0)) - C, l = C - plek(p - ivec2(1, 0)), o = plek(p + ivec2(0, 1)) - C, b = C - plek(p - ivec2(0, 1)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(o.z) < abs(b.z) ? o : b)); if (dot(n, C) > 0.) n = -n;
  float R = clamp(C.z * .055, .5, 13.), pr = clamp(R / (C.z * uLens.w) * uPx.y * .5, 3., 160.), ruis = korrel(gl_FragCoord.xy), som = 0.;
  for (int i = 0; i < N; i++) { float f = (float(i) + .3 + ruis * .7) / float(N), a = float(i) * 2.39996 + ruis * 6.2832; vec3 q = (plek(p + ivec2(vec2(cos(a), sin(a)) * pr * f * f)) - C) / R; float d = dot(q, q), w = max(1. - d, 0.); som += w * w * max(dot(q, n) - .025 * sqrt(d) - C.z * .0009 / R, 0.) / (d + .006); }
  float ao = max(0., 1. - som * 2.1 / float(N)); /* waar daken oplossen voor de camera is de diepte een raster */ uit = vec4(mix(1., ao, smoothstep(1100., 420., C.z) * smoothstep(uZicht.w * .95, uZicht.w * 1.1, C.z)), inpak(C.z), 1.);
}`, { uD: diep, uLens: lens, uPx: px });
    this.mVaag = m(PAK + /* glsl */`uniform sampler2D uA; uniform ivec2 uR; out vec4 uit;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(uA, 0) - 1; vec4 c = texelFetch(uA, p, 0); float z = uitpak(c.gb), s = c.r, w = 1.; for (int i = -3; i <= 3; i++) if (i != 0) { vec4 t = texelFetch(uA, clamp(p + uR * i, ivec2(0), m), 0); float g = exp(-float(i * i) * .14 - abs(uitpak(t.gb) - z) / (z * .008 + .06)); s += t.r * g; w += g; } uit = vec4(s / w, c.gb, 1.); }`, { uA: v(null), uR: v(new THREE.Vector2()) });
    const dertien = (lees: string) => /* glsl */`void main() { vec2 u = gl_FragCoord.xy * uN; vec2 d = uT; vec3 a = ${lees}(u + d * vec2(-2., 2.)), b = ${lees}(u + d * vec2(0., 2.)), c = ${lees}(u + d * vec2(2., 2.)), e = ${lees}(u + d * vec2(-2., 0.)), f = ${lees}(u), g = ${lees}(u + d * vec2(2., 0.)), h = ${lees}(u + d * vec2(-2., -2.)), i = ${lees}(u + d * vec2(0., -2.)), j = ${lees}(u + d * vec2(2., -2.)); vec3 k = ${lees}(u + d * vec2(-1., 1.)) + ${lees}(u + d) + ${lees}(u - d) + ${lees}(u + d * vec2(1., -1.)); uit = vec4(k * .125 + f * .125 + (a + c + h + j) * .03125 + (b + e + g + i) * .0625, 1.); }`;
    this.mEerst = m(OPEN + `uniform sampler2D uA; uniform vec2 uN, uT; uniform vec4 uMist, uGl; out vec4 uit; vec3 fel(vec2 u) { vec3 c = min(open(textureLod(uA, u, 0.).rgb) * uMist.w, vec3(14.)); float l = max(c.r, max(c.g, c.b)), x = max(l - uGl.y, 0.); return c * (uGl.z + x * x / (x + .6) / max(l, 1e-3)); }\n` + dertien('fel'), { uA: v(null), uN: v(new THREE.Vector2()), uT: v(new THREE.Vector2()), uGl: v(new THREE.Vector4()) });
    this.mKlein = m(`uniform sampler2D uA; uniform vec2 uN, uT; out vec4 uit; vec3 lees(vec2 u) { return textureLod(uA, u, 0.).rgb; }\n` + dertien('lees'), { uA: v(null), uN: v(new THREE.Vector2()), uT: v(new THREE.Vector2()) });
    this.mGroot = m(/* glsl */`uniform sampler2D uA; uniform vec2 uN, uT; uniform float uW; out vec4 uit; vec3 t(vec2 u) { return textureLod(uA, u, 0.).rgb; }
void main() { vec2 u = gl_FragCoord.xy * uN, d = uT; uit = vec4((t(u) * 4. + (t(u + vec2(d.x, 0.)) + t(u - vec2(d.x, 0.)) + t(u + vec2(0., d.y)) + t(u - vec2(0., d.y))) * 2. + t(u + d) + t(u - d) + t(u + vec2(d.x, -d.y)) + t(u + vec2(-d.x, d.y))) / 16., uW); }`, { uA: v(null), uN: v(new THREE.Vector2()), uT: v(new THREE.Vector2()), uW: v(1) }); this.mGroot.transparent = true; this.mGroot.blending = THREE.AdditiveBlending;
    this.mSlot = m(UNIFORMS_GLSL + LICHT_GLSL + OPEN + DIEP + PAK + KORREL + /* glsl */`uniform sampler2D uA, uG, uS; uniform vec4 uGl; uniform vec4 uPx; out vec4 uit;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec3 k = open(texelFetch(uA, p, 0).rgb);
  if (uGl.w > 0.) { // De vier halve punten eromheen, gewogen naar wie even ver weg is.
    float z = ver(texelFetch(uD, p, 0).r), s = 0., w = 1e-4; vec2 h = (vec2(p) + .5) * .5 - .5; ivec2 o = ivec2(floor(h)), m = textureSize(uS, 0) - 1; vec2 f = h - vec2(o); for (int i = 0; i < 4; i++) { ivec2 d = ivec2(i & 1, i >> 1); vec4 t = texelFetch(uS, clamp(o + d, ivec2(0), m), 0); float g = (d.x == 1 ? f.x : 1. - f.x) * (d.y == 1 ? f.y : 1. - f.y) + .02; g *= 1. / (.04 + abs(uitpak(t.gb) - z) / (z * .01 + .05)); s += t.r * g; w += g; }
    float ao = z > 1100. ? 1. : mix(1., s / w, uGl.w), l = dot(k, vec3(.3, .6, .1)) * uMist.w; k *= mix(ao, 1., smoothstep(.5, 2.6, l) * .4); }
  k += textureLod(uG, (vec2(p) + .5) * uPx.zw, 0.).rgb * uGl.x / uMist.w; uit = uitvoer(k); uit.rgb += (korrel(gl_FragCoord.xy) - .5) / 255.;
}`, { uA: v(null), uG: v(null), uS: v(null), uD: diep, uLens: lens, uPx: px, uGl: this.mEerst.uniforms.uGl });
    this.vlak = new THREE.Mesh(g, this.mSlot); this.vlak.frustumCulled = false; this.sc.add(this.vlak); this.sc.matrixWorldAutoUpdate = false;
  }
  /** Kan dit apparaat lichtwaarden met vol bereik tekenen? */
  static kan() { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const j = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); g.getExtension('WEBGL_lose_context')?.loseContext(); return j; }
  private ruim() { this.beeld?.depthTexture?.dispose(); this.beeld?.dispose(); for (const t of [...this.ao, ...this.reeks]) t.dispose(); this.ao = []; this.reeks = []; }
  maat(b: number, h: number) {
    if (b === this.b && h === this.h) return; this.b = b; this.h = h; this.ruim(); const d = new THREE.DepthTexture(b, h, THREE.UnsignedIntType), pt = b * h; d.minFilter = d.magFilter = THREE.NearestFilter; const half = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
    this.beeld = new THREE.WebGLRenderTarget(b, h, { type: THREE.HalfFloatType, samples: this.k.q.aa ? pt > 4.2e6 ? 2 : 4 : 0, depthTexture: d, generateMipmaps: false }); const b2 = Math.ceil(b / 2), h2 = Math.ceil(h / 2); for (let i = 0; i < 2; i++) this.ao.push(new THREE.WebGLRenderTarget(b2, h2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }));
    let w = b2, v = h2; for (let i = 0; i < 6 && Math.min(w, v) > 5; i++) { this.reeks.push(new THREE.WebGLRenderTarget(w, v, half)); w = Math.ceil(w / 2); v = Math.ceil(v / 2); } (this.mSlot.uniforms.uPx.value as THREE.Vector4).set(b, h, 1 / b, 1 / h);
  }
  private stap(m: THREE.RawShaderMaterial, naar: THREE.WebGLRenderTarget | null, wis = true) { const r = this.k.r; this.vlak.material = m; r.setRenderTarget(naar); if (wis) r.clear(true, !naar, false); r.render(this.sc, this.cam); }
  private van(m: THREE.RawShaderMaterial, uit: THREE.WebGLRenderTarget, naar: THREE.WebGLRenderTarget) { const u = m.uniforms; u.uA.value = uit.texture; (u.uN.value as THREE.Vector2).set(1 / naar.width, 1 / naar.height); (u.uT.value as THREE.Vector2).set(1 / uit.width, 1 / uit.height); return m; }
  teken(k: Kern) {
    const r = k.r, c = k.cam, S = this.mSlot.uniforms, R = this.reeks; r.setRenderTarget(this.beeld); r.clear(); r.render(k.scene, c); const t = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)); (S.uLens.value as THREE.Vector4).set(c.near, c.far, t * c.aspect, t); S.uD.value = this.beeld.depthTexture;
    // Overdag gloeien alleen schitteringen en de lucht rond de zon; 's nachts ook ramen, fakkels en vuren.
    (S.uGl.value as THREE.Vector4).set(.2 + .5 * k.nacht, 1.25 - .55 * k.nacht, .03 - .02 * k.nacht, this.hoek ? 1 - .25 * k.nacht : 0);
    if (this.hoek) { this.stap(this.mHoek, this.ao[0]); const V = this.mVaag.uniforms; for (let i = 0; i < 2; i++) { V.uA.value = this.ao[i].texture; (V.uR.value as THREE.Vector2).set(1 - i, i); this.stap(this.mVaag, this.ao[1 - i]); } S.uS.value = this.ao[0].texture; }
    this.stap(this.van(this.mEerst, this.beeld, R[0]), R[0]); for (let i = 1; i < R.length; i++) this.stap(this.van(this.mKlein, R[i - 1], R[i]), R[i]); for (let i = R.length - 1; i > 0; i--) { this.mGroot.uniforms.uW.value = .85; this.stap(this.van(this.mGroot, R[i], R[i - 1]), R[i - 1], false); }
    S.uA.value = this.beeld.texture; S.uG.value = R[0].texture; this.stap(this.mSlot, null);
  }
}

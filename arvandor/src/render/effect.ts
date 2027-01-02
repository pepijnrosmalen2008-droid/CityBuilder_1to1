import * as THREE from 'three';
import type { Kern } from './kern';
import { HEMEL_GLSL } from './lucht';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';
import { BLIK_GLSL, GOLF_GLSL } from './water';

// ════════════════════════════════════════════════════════════════════════════════════
// LICHTEFFECTEN (stand Hoog en Ultra)
// De scène gaat eerst naar een beeld met vol lichtbereik en gladde randen. Daarna:
//  1. hoekschaduw: uit de diepte, op halve grootte, met een straal die meegroeit met de afstand;
//  2. gloed: alleen wat echt licht geeft of schittert, uitgesmeerd over een reeks steeds kleinere beelden;
//  3. samenvoegen, belichten en kleuren, met een korreltje ruis tegen kleurbanden.
// Op Ultra ook: lichtbundels door de nevel (meegerekend in stap 1) en in het water de weerspiegeling van
// wat er in beeld staat (in stap 3).
// ════════════════════════════════════════════════════════════════════════════════════

const VS = PREC + 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';
/** Lichtwaarden staan samengedrukt in het beeld (zie uitvoer), zodat gladde randen ook tegen een felle lucht glad blijven. */
const OPEN = 'vec3 open(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .004); }\n';
const KORREL = 'float korrel(vec2 p) { return fract(52.9829 * fract(dot(p, vec2(.06711, .00584)))); }\n';
const DIEP = 'uniform highp sampler2D uD; uniform vec4 uLens; float ver(float d) { return uLens.x * uLens.y / (uLens.y - d * (uLens.y - uLens.x)); }\n';
/** Afstand in twee kleurkanalen (tot 1200 m), zodat vervagen en vergroten niet over randen heen loopt. */
const PAK = 'vec2 inpak(float z) { float v = min(z / 1200., .9999) * 255.; return vec2(floor(v) / 255., fract(v)); } float uitpak(vec2 e) { return (e.x * 255. + e.y) / 255. * 1200.; }\n';

/** Lichtbundels: hoeveel van de lucht tussen oog en vlak in de zon staat, gemeten in de verre schaduwkaart. */
const BUNDEL = /* glsl */`uniform mat3 uKam;
float bundel(vec2 ndc, float z, float ruis) { vec3 rd = uKam * vec3(ndc * uLens.zw, 1.); float L = min(z, 760.), s = 0., w = 0.; for (int i = 0; i < 16; i++) { float f = (float(i) + ruis) / 16.; vec3 p = uOog + rd * (L * f * f), q = (uSch1 * vec4(p, 1.)).xyz; float g = (f + .04) * exp(-max(p.y, 0.) * .012); s += g * (uSchM.w > .5 && all(greaterThan(q.xy, vec2(.002))) && all(lessThan(q.xy, vec2(.998))) ? texture(uDiepte1, vec3(q.xy, q.z - .0015)) : 1.); w += g; } return s / w; }
`;
/** Weerspiegeling: volgt de teruggekaatste blik door de diepte van het beeld; mist hij, dan blijft de lucht staan die water.ts al spiegelt. */
const SPIEGEL = /* glsl */`uniform mat3 uKam; uniform highp sampler2D uDk;
${BLIK_GLSL}
vec3 golfN(vec3 vW, float d, float t) { ${GOLF_GLSL} return n; }
vec3 spiegel(vec2 ndc, vec3 k, float z) {
  vec3 rd = uKam * vec3(ndc * uLens.zw, 1.); if (rd.y > -.0005) return k; float tw = -uOog.y / rd.y; if (tw > z || tw > 2200.) return k; vec3 w = uOog + rd * tw, v = normalize(rd); float d = distance(w, uOog), rand = smoothstep(-.05, .35, -(uOog.y + rd.y * z)); if (rand <= 0.) return k;
  vec3 n = golfN(w, d, uTijd.x), vl = blik(v, normalize(uKam[2]), d), r = reflect(vl, n); r.y = max(abs(r.y), .015); r = normalize(r); gWolk = 1. - smoothstep(60., 300., d); float fr = .025 + .975 * pow(1. - max(dot(-vl, n), .02), 5.); vec3 P = vec3(ndc * uLens.zw * tw, tw), rv = reflect(v, normalize(vec3(n.x * .38, 1., n.z * .38))); rv.y = max(abs(rv.y), .012); /* wat ver weg staat spiegelt rustiger dan de lucht */ vec3 R = normalize(rv) * uKam; float l = 0., s = max(.5, tw * .004), ru = korrel(gl_FragCoord.xy), raak = 0.; vec2 uv = vec2(0.);
  for (int i = 0; i < 34; i++) { float vo = l; l += s * (i == 0 ? .3 + ru : 1.); s *= 1.16; vec3 q = P + R * l; if (q.z < uLens.x) break; uv = q.xy / (q.z * uLens.zw) * .5 + .5; if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) break; float zs = ver(textureLod(uDk, uv, 0.).r), dz = q.z - zs; if (dz > 0. && dz < s * 1.6 + 1.) { float a = vo, b = l; for (int j = 0; j < 5; j++) { float m = (a + b) * .5; q = P + R * m; uv = q.xy / (q.z * uLens.zw) * .5 + .5; zs = ver(textureLod(uDk, uv, 0.).r); if (q.z > zs) b = m; else a = m; } vec3 h = uOog + uKam * vec3((uv * 2. - 1.) * uLens.zw * zs, zs); if (h.y > .15 && zs < uLens.y * .8) { vec2 e = smoothstep(vec2(0.), vec2(.08), uv) * smoothstep(vec2(0.), vec2(.08), 1. - uv); raak = e.x * e.y; } break; } }
  if (raak <= 0.) return k; vec3 M = fr * rand * raak * (nevel(vec3(1.), w) - nevel(vec3(0.), w)), S = M * lucht(r, 0.) + 1e-5, q = k / S; /* nooit meer lucht weghalen dan er in de zwakste kleur zit, anders slaat het water bij tegenlicht rood of blauw uit */ return k - S * min(1., .85 * min(q.r, min(q.g, q.b))) + M * open(textureLod(uA, uv, 0.).rgb) * .92;
}
`;

export class Effect {
  /** Uit te zetten als het apparaat het niet bijhoudt. */
  hoek = true;
  private beeld!: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget[] = []; private reeks: THREE.WebGLRenderTarget[] = []; private vlak: THREE.Mesh; private sc = new THREE.Scene(); private cam = new THREE.Camera(); private b = 0; private h = 0;
  private mHoek: THREE.RawShaderMaterial; private mVaag: THREE.RawShaderMaterial; private mEerst: THREE.RawShaderMaterial; private mKlein: THREE.RawShaderMaterial; private mGroot: THREE.RawShaderMaterial; private mSlot: THREE.RawShaderMaterial;
  private kam: { value: THREE.Matrix3 };
  constructor(private k: Kern) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const v = <T>(value: T) => ({ value }), lens = v(new THREE.Vector4()), px = v(new THREE.Vector4()), diep = v<THREE.Texture | null>(null);
    const m = (fs: string, u: Record<string, THREE.IUniform>) => { const q = k.mat({ vs: VS, fs: PREC + fs, u, def: { HDR: 0 }, diepte: false }); q.depthTest = false; return q; };
    const ul = k.q.ultra, kam = this.kam = v(new THREE.Matrix3());
    this.mHoek = m((ul ? UNIFORMS_GLSL : 'uniform vec4 uZicht;') + DIEP + PAK + KORREL + (ul ? BUNDEL : '') + /* glsl */`uniform vec4 uPx; out vec4 uit; const int N = ${ul ? 20 : 12};
vec3 plek(ivec2 p) { p = clamp(p, ivec2(0), ivec2(uPx.xy) - 1); float z = ver(texelFetch(uD, p, 0).r); return vec3(((vec2(p) + .5) * uPx.zw * 2. - 1.) * uLens.zw * z, z); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) * 2; vec3 C = plek(p); float bu = ${ul ? 'bundel((vec2(p) + .5) * uPx.zw * 2. - 1., C.z, korrel(gl_FragCoord.xy + 17.))' : '1.'}; if (C.z > 1100.) { uit = vec4(1., inpak(C.z), bu); return; }
  vec3 r = plek(p + ivec2(1, 0)) - C, l = C - plek(p - ivec2(1, 0)), o = plek(p + ivec2(0, 1)) - C, b = C - plek(p - ivec2(0, 1)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(o.z) < abs(b.z) ? o : b)); if (dot(n, C) > 0.) n = -n;
  float R = clamp(C.z * .055, .5, 13.), pr = clamp(R / (C.z * uLens.w) * uPx.y * .5, 3., 160.), ruis = korrel(gl_FragCoord.xy), som = 0.;
  for (int i = 0; i < N; i++) { float f = (float(i) + .3 + ruis * .7) / float(N), a = float(i) * 2.39996 + ruis * 6.2832; vec3 q = (plek(p + ivec2(vec2(cos(a), sin(a)) * pr * f * f)) - C) / R; float d = dot(q, q), w = max(1. - d, 0.); som += w * w * max(dot(q, n) - .025 * sqrt(d) - C.z * .0009 / R, 0.) / (d + .006); }
  float ao = max(0., 1. - som * 2.1 / float(N)); /* waar een boom voor de camera wijkt is de diepte een raster */ uit = vec4(mix(1., ao, smoothstep(1100., 420., C.z) * smoothstep(uZicht.w * .3, uZicht.w * .3 + 3., C.z)), inpak(C.z), bu);
}`, { uD: diep, uLens: lens, uPx: px, uKam: kam });
    this.mVaag = m(PAK + /* glsl */`uniform sampler2D uA; uniform ivec2 uR; out vec4 uit;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(uA, 0) - 1; vec4 c = texelFetch(uA, p, 0); float z = uitpak(c.gb), s = c.r, w = 1., bs = c.a; for (int i = -${ul ? 5 : 3}; i <= ${ul ? 5 : 3}; i++) if (i != 0) { vec4 t = texelFetch(uA, clamp(p + uR * i, ivec2(0), m), 0); float g = exp(-float(i * i) * ${ul ? '.07' : '.14'} - abs(uitpak(t.gb) - z) / (z * .008 + .06)); s += t.r * g; bs += t.a * g; w += g; } uit = vec4(s / w, c.gb, bs / w); }`, { uA: v(null), uR: v(new THREE.Vector2()) });
    const dertien = (lees: string) => /* glsl */`void main() { vec2 u = gl_FragCoord.xy * uN; vec2 d = uT; vec3 a = ${lees}(u + d * vec2(-2., 2.)), b = ${lees}(u + d * vec2(0., 2.)), c = ${lees}(u + d * vec2(2., 2.)), e = ${lees}(u + d * vec2(-2., 0.)), f = ${lees}(u), g = ${lees}(u + d * vec2(2., 0.)), h = ${lees}(u + d * vec2(-2., -2.)), i = ${lees}(u + d * vec2(0., -2.)), j = ${lees}(u + d * vec2(2., -2.)); vec3 k = ${lees}(u + d * vec2(-1., 1.)) + ${lees}(u + d) + ${lees}(u - d) + ${lees}(u + d * vec2(1., -1.)); uit = vec4(k * .125 + f * .125 + (a + c + h + j) * .03125 + (b + e + g + i) * .0625, 1.); }`;
    this.mEerst = m(OPEN + `uniform sampler2D uA; uniform vec2 uN, uT; uniform vec4 uMist, uGl; out vec4 uit; vec3 fel(vec2 u) { vec3 c = min(open(textureLod(uA, u, 0.).rgb) * uMist.w, vec3(14.)); float l = max(c.r, max(c.g, c.b)), x = max(l - uGl.y, 0.); return c * (uGl.z + x * x / (x + .6) / max(l, 1e-3)); }\n` + dertien('fel'), { uA: v(null), uN: v(new THREE.Vector2()), uT: v(new THREE.Vector2()), uGl: v(new THREE.Vector4()) });
    this.mKlein = m(`uniform sampler2D uA; uniform vec2 uN, uT; out vec4 uit; vec3 lees(vec2 u) { return textureLod(uA, u, 0.).rgb; }\n` + dertien('lees'), { uA: v(null), uN: v(new THREE.Vector2()), uT: v(new THREE.Vector2()) });
    this.mGroot = m(/* glsl */`uniform sampler2D uA; uniform vec2 uN, uT; uniform float uW; out vec4 uit; vec3 t(vec2 u) { return textureLod(uA, u, 0.).rgb; }
void main() { vec2 u = gl_FragCoord.xy * uN, d = uT; uit = vec4((t(u) * 4. + (t(u + vec2(d.x, 0.)) + t(u - vec2(d.x, 0.)) + t(u + vec2(0., d.y)) + t(u - vec2(0., d.y))) * 2. + t(u + d) + t(u - d) + t(u + vec2(d.x, -d.y)) + t(u + vec2(-d.x, d.y))) / 16., uW); }`, { uA: v(null), uN: v(new THREE.Vector2()), uT: v(new THREE.Vector2()), uW: v(1) }); this.mGroot.transparent = true; this.mGroot.blending = THREE.AdditiveBlending;
    this.mSlot = m(UNIFORMS_GLSL + LICHT_GLSL + OPEN + DIEP + PAK + KORREL + (ul ? HEMEL_GLSL + 'uniform sampler2D uA;' + SPIEGEL : '') + /* glsl */`${ul ? '' : 'uniform sampler2D uA;'} uniform sampler2D uG, uS; uniform vec4 uGl; uniform vec4 uPx; out vec4 uit;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); ${ul ? /* glsl */`vec3 c0 = texelFetch(uA, p, 0).rgb, o4 = texelFetch(uA, max(p - ivec2(1, 0), ivec2(0)), 0).rgb + texelFetch(uA, min(p + ivec2(1, 0), ivec2(uPx.xy) - 1), 0).rgb + texelFetch(uA, max(p - ivec2(0, 1), ivec2(0)), 0).rgb + texelFetch(uA, min(p + ivec2(0, 1), ivec2(uPx.xy) - 1), 0).rgb;
  /* iets scherper, begrensd door de buren zodat er geen lichte randen komen */ vec3 k = open(clamp(c0 + clamp(c0 * 4. - o4, -.12, .12) * .16, 0., .996)); vec2 ndc = (vec2(p) + .5) * uPx.zw * 2. - 1.; float zp = ver(texelFetch(uD, p, 0).r), lit = 1.; k = spiegel(ndc, k, zp);` : 'vec3 k = open(texelFetch(uA, p, 0).rgb);'}
  if (uGl.w > 0.) { // De vier halve punten eromheen, gewogen naar wie even ver weg is.
    float z = ver(texelFetch(uD, p, 0).r), s = 0., w = 1e-4, bs = 0.; vec2 h = (vec2(p) + .5) * .5 - .5; ivec2 o = ivec2(floor(h)), m = textureSize(uS, 0) - 1; vec2 f = h - vec2(o); for (int i = 0; i < 4; i++) { ivec2 d = ivec2(i & 1, i >> 1); vec4 t = texelFetch(uS, clamp(o + d, ivec2(0), m), 0); float g = (d.x == 1 ? f.x : 1. - f.x) * (d.y == 1 ? f.y : 1. - f.y) + .02; g *= 1. / (.04 + abs(uitpak(t.gb) - z) / (z * .01 + .05)); s += t.r * g; bs += t.a * g; w += g; }
    ${ul ? 'lit = bs / w;' : ''} float ao = z > 1100. ? 1. : mix(1., s / w, uGl.w * exp(-1.6 * max(texelFetch(uA, p, 0).a - 1., 0.))), l = dot(k, vec3(.3, .6, .1)) * uMist.w; k *= mix(ao, 1., smoothstep(.5, 2.6, l) * .4); }
  ${ul ? /* glsl */`{ vec3 rd = normalize(uKam * vec3(ndc * uLens.zw, 1.)); float L = min(zp, 760.), fx = 1. - exp(-L * .0012 * exp(-max(uOog.y + rd.y * L * .5, 0.) * .006)), c = max(dot(rd, uZon), 0.); k *= 1. - fx * (1. - lit) * .3; k += (uZonKl * (.006 + .05 * pow(c, 3.) + .12 * pow(c, 14.)) + uGloed * .05 * c) * fx * lit; }` : ''}
  k += textureLod(uG, (vec2(p) + .5) * uPx.zw, 0.).rgb * uGl.x / uMist.w; uit = uitvoer(k); uit.rgb += (korrel(gl_FragCoord.xy) - .5) / 255.;
}`, { uA: v(null), uG: v(null), uS: v(null), uD: diep, uLens: lens, uPx: px, uGl: this.mEerst.uniforms.uGl, uKam: kam, uDk: diep });
    this.vlak = new THREE.Mesh(g, this.mSlot); this.vlak.frustumCulled = false; this.sc.add(this.vlak); this.sc.matrixWorldAutoUpdate = false;
  }
  /** Kan dit apparaat lichtwaarden met vol bereik tekenen? */
  static kan() { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const j = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); g.getExtension('WEBGL_lose_context')?.loseContext(); return j; }
  private ruim() { this.beeld?.depthTexture?.dispose(); this.beeld?.dispose(); for (const t of [...this.ao, ...this.reeks]) t.dispose(); this.ao = []; this.reeks = []; }
  maat(b: number, h: number) {
    if (b === this.b && h === this.h) return; this.b = b; this.h = h; this.ruim(); const d = new THREE.DepthTexture(b, h, THREE.UnsignedIntType), pt = b * h; d.minFilter = d.magFilter = THREE.NearestFilter; const half = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
    this.beeld = new THREE.WebGLRenderTarget(b, h, { type: THREE.HalfFloatType, samples: this.k.q.aa ? pt > 4.2e6 || this.k.q.mager ? 2 : 4 : 0, depthTexture: d, generateMipmaps: false }); const b2 = Math.ceil(b / 2), h2 = Math.ceil(h / 2); for (let i = 0; i < 2; i++) this.ao.push(new THREE.WebGLRenderTarget(b2, h2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }));
    let w = b2, v = h2; for (let i = 0; i < 6 && Math.min(w, v) > 5; i++) { this.reeks.push(new THREE.WebGLRenderTarget(w, v, half)); w = Math.ceil(w / 2); v = Math.ceil(v / 2); } (this.mSlot.uniforms.uPx.value as THREE.Vector4).set(b, h, 1 / b, 1 / h);
  }
  private stap(m: THREE.RawShaderMaterial, naar: THREE.WebGLRenderTarget | null, wis = true) { const r = this.k.r; this.vlak.material = m; r.setRenderTarget(naar); if (wis) r.clear(true, !naar, false); r.render(this.sc, this.cam); }
  private van(m: THREE.RawShaderMaterial, uit: THREE.WebGLRenderTarget, naar: THREE.WebGLRenderTarget) { const u = m.uniforms; u.uA.value = uit.texture; (u.uN.value as THREE.Vector2).set(1 / naar.width, 1 / naar.height); (u.uT.value as THREE.Vector2).set(1 / uit.width, 1 / uit.height); return m; }
  teken(k: Kern) {
    const r = k.r, c = k.cam, S = this.mSlot.uniforms, R = this.reeks; r.setRenderTarget(this.beeld); r.clear(); r.render(k.scene, c); const t = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)); (S.uLens.value as THREE.Vector4).set(c.near, c.far, t * c.aspect, t); S.uD.value = this.beeld.depthTexture; { const e = c.matrixWorld.elements; this.kam.value.set(e[0], e[4], -e[8], e[1], e[5], -e[9], e[2], e[6], -e[10]); }
    // Overdag gloeien alleen schitteringen en de lucht rond de zon; 's nachts ook ramen, fakkels en vuren.
    (S.uGl.value as THREE.Vector4).set(.2 + .5 * k.nacht, 1.25 - .55 * k.nacht, .03 - .02 * k.nacht, this.hoek ? 1 - .25 * k.nacht : 0);
    if (this.hoek) { this.stap(this.mHoek, this.ao[0]); const V = this.mVaag.uniforms; for (let i = 0; i < 2; i++) { V.uA.value = this.ao[i].texture; (V.uR.value as THREE.Vector2).set(1 - i, i); this.stap(this.mVaag, this.ao[1 - i]); } S.uS.value = this.ao[0].texture; }
    this.stap(this.van(this.mEerst, this.beeld, R[0]), R[0]); for (let i = 1; i < R.length; i++) this.stap(this.van(this.mKlein, R[i - 1], R[i]), R[i]); for (let i = R.length - 1; i > 0; i--) { this.mGroot.uniforms.uW.value = .85; this.stap(this.van(this.mGroot, R[i], R[i - 1]), R[i - 1], false); }
    S.uA.value = this.beeld.texture; S.uG.value = R[0].texture; this.stap(this.mSlot, null);
  }
}

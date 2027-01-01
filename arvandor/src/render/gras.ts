import * as THREE from 'three';
import { HALF, MAAT, N, STAP } from '../core/kaart';
import type { Kern } from './kern';
import { laagNr, MAAT as TM } from './lagen';
import { LAGEN_GLSL, LICHT_GLSL, PREC, RUIS_GLSL, UNIFORMS_GLSL } from './shaders';
import type { Terrein } from './terrein';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// GRASSPRIETEN (alleen stand Ultra)
// Echte sprieten, elk een smal gebogen blad. Tegels van 6 m worden per instantie neergezet; de videokaart
// zoekt zelf hoogte, begroeiing en grondkleur op in de kaarttexturen, dus de processor doet bijna niets.
// Verder weg staan er minder sprieten, elk wat breder, zodat het veld even dicht blijft en ongemerkt in
// de grond overgaat.
// ════════════════════════════════════════════════════════════════════════════════════

const S = 6, VER = 135, V = (n: number) => n.toFixed(4), L = (n: Parameters<typeof laagNr>[0]) => laagNr(n).toFixed(1);
/** Sprieten per m2 en stukjes per spriet, voor dichtbij, midden en ver. */
const RING = [{ tot: 20, n: 46, st: 3 }, { tot: 52, n: 17, st: 2 }, { tot: VER, n: 6, st: 1 }];
/** Zon of schaduw, goedkoop genoeg om per hoekpunt te vragen. */
export const ZON_OP = /* glsl */`float zonOp(vec3 w) { vec3 p; float s = 1.; vec2 o = vec2(.8, .3) / 4096.; if (distance(w.xz, uSchM.yz) < uSchM.x * .95) { p = (uSch0 * vec4(w, 1.)).xyz; p.z -= uSchP.w; s = .25 * (texture(uDiepte0, vec3(p.xy + o.xy, p.z)) + texture(uDiepte0, vec3(p.xy - o.xy, p.z)) + texture(uDiepte0, vec3(p.xy + vec2(-o.y, o.x), p.z)) + texture(uDiepte0, vec3(p.xy + vec2(o.y, -o.x), p.z))); } else if (uSchM.w > .5) { p = (uSch1 * vec4(w, 1.)).xyz; if (all(greaterThan(p.xy, vec2(.002))) && all(lessThan(p.xy, vec2(.998)))) s = texture(uDiepte1, vec3(p.xy, p.z - uSchP.w)); } return mix(1., s, uSchP.z); }
`;
const VS = PREC + UNIFORMS_GLSL + LAGEN_GLSL + RUIS_GLSL + ZON_OP + /* glsl */`
in vec2 position; in vec4 b; in vec2 iT; uniform float uDicht; uniform highp sampler2D uHoogte; uniform mediump sampler2D uMasker, uInfo, uVrij; uniform mat4 viewMatrix, projectionMatrix;
out vec3 vW; out vec3 vK; out vec3 vN; out vec3 vL; // plek, kleur, normaal, (hoogte langs spriet, zon, doorschijn)
float hoog(vec2 xz) { vec2 q = (xz + ${V(HALF)}) / ${V(STAP)}, f = fract(q); ivec2 i = ivec2(floor(q)); float a = texelFetch(uHoogte, i, 0).r, c = texelFetch(uHoogte, i + ivec2(1, 0), 0).r, d = texelFetch(uHoogte, i + ivec2(0, 1), 0).r, e = texelFetch(uHoogte, i + ivec2(1, 1), 0).r; return mix(mix(a, c, f.x), mix(d, e, f.x), f.y); }
vec3 kl(float l, vec2 uv) { vec3 t = textureLod(uKl, vec3(uv, l), 4.).rgb; return t * t; }
void main() {
  float hc = fract(sin(dot(iT, vec2(12.9898, 78.233))) * 43758.5453), qa = floor(hc * 4.) * 1.5708; vec2 o = b.xy - .5; o = mat2(cos(qa), sin(qa), -sin(qa), cos(qa)) * o + .5; vec2 xz = iT + o * ${V(S)}, uv = (xz + ${V(HALF)}) / ${V(MAAT + STAP)} + ${V(.5 / N)}; float y = hoog(xz), d = distance(vec3(xz.x, y, xz.y), uOog), h1 = fract(b.z + hc), h2 = b.w;
  // Dichtheid die meeloopt met de afstand; wie overblijft is breder.
  float D = clamp(${V(RING[0].n)} * pow(${V(15)} / max(d, ${V(15)}), 1.35), 1.6, ${V(RING[0].n)}), blijft = step(h1, D / uDicht) * (1. - smoothstep(${V(VER * .72)}, ${V(VER)}, d + h2 * 14.));
  vec4 m = texture(uMasker, uv), ma = macroL(xz), r = ruisA(xz), r2 = ruisB(xz), r3 = texture(uRuis, xz / 5.3); vec4 inf = texture(uInfo, uv); vec3 ng; ng.xz = inf.rg * 2. - 1.; ng.y = sqrt(max(.04, 1. - dot(ng.xz, ng.xz)));
  float kaal = max(m.r * 1.05 + (r2.g - .5) * .6, max(m.b, m.a) * 1.6), bos = m.g, vrij = texture(uVrij, uv).r, groei = (1. - smoothstep(.3, .62, kaal)) * (1. - smoothstep(.42, .52, vrij)) * smoothstep(.55, 1.15, y + (r2.b - .5) * .6) * smoothstep(.72, .84, ng.y) * (1. - uSeizoen.x * .8) * (1. - bos * .45);
  blijft *= step(h2 * .75 + r3.r * .25, groei * 1.15); float pol = smoothstep(.35, .75, r3.g * .55 + r2.r * .45), H = mix(.13, .34, h2) * mix(.7, 1.9, pol) * mix(.55, 1., groei) * mix(1., .6, smoothstep(.12, .4, m.r)); float hooi = smoothstep(.5, .64, texture(uRuis, xz / 97. + .31).g * .75 + r2.b * .25) * smoothstep(.3, .08, max(m.r, max(m.a, vrij))) * (1. - bos); H = max(H, hooi * mix(.24, .7, h2) * mix(.75, 1.1, r3.b)) * blijft; // hooiland: hoog gras in grote vlekken
  float B = .0095 * mix(.8, 1.35, h1) * sqrt(${V(RING[0].n)} / D) * 1.25; B = max(B, d * .00055); float t = position.y, ri = h2 * 40. + hc * 6.; vec2 zij = vec2(cos(ri), sin(ri)), buig = vec2(-zij.y, zij.x) * (.35 + h1 * .75);
  float wt = uTijd.x; vec2 wind = vec2(.9, .42) * (texture(uRuis, (xz - vec2(9., 4.) * wt) / 70.).r * 1.3 - .35) + vec2(sin(wt * 3.1 + ri * 3.), cos(wt * 2.6 + ri)) * .07; vec2 weg = (buig + wind * .9) * H * t * t; vec3 w = vec3(xz.x, y - .03, xz.y); w.xz += zij * position.x * B * (1. - t * t * .85) + weg; w.y += H * t * (1. - .28 * dot(buig + wind, buig + wind) * t); vW = w;
  // Kleur van de grond op deze plek (zie grond() in terrein.ts), naar de top lichter en geler.
  mat2 q = mat2(.8, .6, -.6, .8); float dr = droogte(ma, r, r2); vec3 k = mix(kl(${L('gras')}, xz / ${V(TM.gras)}), kl(${L('weide')}, q * xz / ${V(TM.weide * 1.7)}), clamp(dr * .8 + .1, 0., 1.)); float gr = dot(k, vec3(.3, .6, .1)); k = mix(k, gr * mix(vec3(.92, 1.16, .42), vec3(1.42, 1.24, .56), dr), .55) * mix(.8, 1.18, r.b * .45 + ma.g * .55) * mix(.86, 1.14, r2.r) * mix(vec3(.9, 1., .86), vec3(1.1, 1., 1.08), ma.b); k = weide(k, gr, xz, r.g, r2.g); k = mix(k, k * vec3(1.2, .96, .62), uSeizoen.y * .55); k = mix(k, k * vec3(.8, .92, .75), bos);
  float dor = step(.86, fract(h1 * 7.3 + h2)); k *= mix(vec3(.82, .95, .8), vec3(1.2, 1.1, .85), fract(h2 * 9.1)); k = mix(k, dot(k, vec3(.4)) * vec3(2.1, 1.65, .8), max(dor * .7, hooi * mix(.12, .62, t) * mix(.6, 1., h1))); vK = k * mix(.86, 1.5, t);
  vec3 vlak = normalize(vec3(-zij.y, .35, zij.x)); if (dot(vlak, uOog - w) < 0.) vlak.xz = -vlak.xz; vN = normalize(mix(ng, vlak, .42 * (1. - smoothstep(25., 90., d)))); vL = vec3(t, blijft * H > .01 ? zonOp(vec3(w.x, y + .12, w.z)) : 0., pow(max(dot(normalize(w - uOog), uZon), 0.), 3.));
  gl_Position = blijft * H > .012 ? projectionMatrix * viewMatrix * vec4(w, 1.) : vec4(0., 0., 2., 1.);
}`;
const FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec3 vW; in vec3 vK; in vec3 vN; in vec3 vL; out vec4 uit;
void main() { vec3 n = normalize(vN), v = normalize(uOog - vW), h = normalize(v + uZon); float nl = max(dot(n, uZon), 0.), sch = vL.y * wolkSch(vW), ao = mix(.66, 1.08, vL.x); vec3 k = vK * (uZonKl * sch * (nl * mix(.6, 1., vL.x) * 1.15 + vL.z * .55 * vL.x + .14) + hemel(n) * ao + stadslicht(vW) * ao) + uZonKl * sch * pow(max(dot(n, h), 0.), 26.) * .05 * vL.x; uit = uitvoer(nevel(k, vW)); }`;

export class Grasveld {
  private r: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute; n: number }[] = []; mat: THREE.RawShaderMaterial[] = []; aantal = 0;
  constructor(k: Kern, tex: Texturen, private t: Terrein) {
    RING.forEach((R, i) => {
      const n = Math.round(R.n * S * S), p: number[] = [], b: number[] = [], ix: number[] = []; let z = 7 + i; const h = () => (z = (z * 16807) % 2147483647) / 2147483647; for (let q = 0; q < n; q++) { const B = [h(), h(), h(), h()], o = p.length / 2; for (let s = 0; s <= R.st; s++) { const v = s / R.st; for (const x of s === R.st ? [0] : [-1, 1]) { p.push(x, v); b.push(...B); } } for (let s = 0; s < R.st; s++) { const a = o + s * 2; if (s === R.st - 1) ix.push(a, a + 1, a + 2); else ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 2)); g.setAttribute('b', new THREE.BufferAttribute(new Float32Array(b), 4)); g.setIndex(ix); const a = new THREE.InstancedBufferAttribute(new Float32Array(1600 * 2), 2); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iT', a); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const mat = k.mat({ vs: VS, fs: FS, kant: THREE.DoubleSide, u: { ...this.t.u, uKl: tex.U.uKl, uDicht: { value: n / S / S } } }), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 9; k.scene.add(m); this.mat.push(mat); this.r.push({ m, g, a, n: 0 });
    });
  }
  /** Tegels rond de camera die in beeld zijn en waar iets kan groeien. */
  kies(fr: THREE.Frustum, oog: THREE.Vector3) {
    for (const q of this.r) q.n = 0; const K = this.t.kaart, box = new THREE.Box3(), i0 = Math.floor((oog.x - VER) / S), i1 = Math.floor((oog.x + VER) / S), j0 = Math.floor((oog.z - VER) / S), j1 = Math.floor((oog.z + VER) / S); if (oog.y - K.hoogte(oog.x, oog.z) < VER) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i * S, z = j * S, mx = x + S / 2, mz = z + S / 2; if (Math.max(Math.abs(mx), Math.abs(mz)) > HALF - 9) continue; const y = K.hoogte(mx, mz), d = Math.hypot(mx - oog.x, y - oog.y, mz - oog.z); if (d > VER + S || y < .2) continue; box.min.set(x - .6, y - 2.5, z - .6); box.max.set(x + S + .6, y + 3.2, z + S + .6); if (!fr.intersectsBox(box) || this.t.kaal(mx, mz) > .97) continue;
      const q = this.r[d < RING[0].tot + S * .7 ? 0 : d < RING[1].tot + S * .7 ? 1 : 2]; if (q.n < 1600) { (q.a.array as Float32Array)[q.n * 2] = x; (q.a.array as Float32Array)[q.n * 2 + 1] = z; q.n++; } }
    this.aantal = 0; for (const q of this.r) { q.g.instanceCount = q.n; q.m.visible = q.n > 0; this.aantal += q.n; if (!q.n) continue; q.a.clearUpdateRanges(); q.a.addUpdateRange(0, q.n * 2); q.a.needsUpdate = true; }
  }
}

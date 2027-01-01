import * as THREE from 'three';
import { BN, BSTAP, HALF, Kaart } from '../core/kaart';
import { naarWereld } from '../core/kavels';
import { clamp, smoothstep } from '../core/math';
import { hash01 } from '../core/rng';
import type { Wereld } from '../simulatie/wereld';
import { Bieb, Emmers, INST_VS, STAP_I } from './bieb';
import { ZON_OP } from './gras';
import { Kern } from './kern';
import { laagNr } from './lagen';
import { LAGEN_GLSL, LICHT_GLSL, PREC, RUIS_GLSL, SHADE_GLSL, UNIFORMS_GLSL } from './shaders';
import { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// BOMEN EN KRUID
// Dichtbij echte modellen (twee detailniveaus), verder weg twee driehoeken met een van 64 opnamen van
// de gescande boom, belicht met eigen normalen. Zo kan een heel bos in één tekenopdracht.
// ════════════════════════════════════════════════════════════════════════════════════

export const BLAD_LICHT = /* glsl */`
vec3 bladkleur(vec3 k, float soort, float z) { float loof = step(soort, 2.5);
#ifdef ULTRA
  k = mix(k, dot(k, vec3(.3, .6, .1)) * vec3(.86, 1.16, .52), .6) * mix(vec3(.86, .98, .9), vec3(1.18, 1.14, .86), fract(z * 7.7)) * 1.12;
#else
  k = mix(k, dot(k, vec3(.3, .6, .1)) * vec3(.82, 1.2, .4), .4); k *= mix(vec3(.82, .92, .8), vec3(1.3, 1.14, .82), fract(z * 7.7));
#endif
  if (uSeizoen.y > .01 && loof > .5) { float g = dot(k, vec3(.3, .6, .1)); vec3 h = z < .3 ? vec3(3.2, 1.25, .3) : z < .65 ? vec3(2.7, 1.7, .35) : vec3(1.7, 1.2, .4); k = mix(k, g * h, min(1., uSeizoen.y * 1.3) * (.55 + .45 * fract(z * 13.1))); } return k; }
#ifdef ULTRA
vec3 boomlicht(vec3 alb, vec3 n, float ao, float sch, vec3 w, float blad) {
  vec3 v = normalize(w - uOog), h = normalize(uZon - v); float nl = dot(n, uZon), d = max(0., mix(nl, (nl + .5) / 1.5, blad)), door = blad * (pow(max(dot(v, uZon), 0.), 3.) * .7 + max(0., -nl) * .3); if (uSeizoen.x > .01) alb = mix(alb, vec3(.72, .77, .85), smoothstep(.25, .8, n.y) * uSeizoen.x * .8);
  vec3 zon = uZonKl * sch; return alb * (zon * (d * .92 + door * vec3(.95, 1.2, .5)) * mix(1., ao, .5) + hemel(normalize(n + vec3(0., .5, 0.) * blad)) * mix(ao, 1., .22) * mix(ao, 1., .35) + uZonKl * vec3(.078, .082, .036) * mix(ao, 1., .5) * (1.25 - n.y * .6) /* zonlicht dat van de grond terugkomt */ + stadslicht(w) * ao * .5) + (zon * pow(max(dot(n, h), 0.), 18.) * .05 + hemel(reflect(v, n)) * .03 * pow(1. - max(dot(-v, n), 0.), 2.)) * blad * ao;
}
#else
vec3 boomlicht(vec3 alb, vec3 n, float ao, float sch, vec3 w, float blad) { vec3 v = normalize(w - uOog); float nl = dot(n, uZon), d = max(0., mix(nl, (nl + .35) / 1.35, blad)), door = blad * pow(max(dot(v, uZon), 0.), 4.) * .55 + blad * max(0., -nl) * .16; if (uSeizoen.x > .01) alb = mix(alb, vec3(.72, .77, .85), smoothstep(.25, .8, n.y) * uSeizoen.x * .8); return alb * (uZonKl * sch * (d + door * vec3(1.15, 1.2, .5)) * mix(1., ao, .55) + hemel(normalize(n + vec3(0., .4, 0.) * blad)) * mix(ao, 1., .25) * mix(ao, 1., .5) * 1.15 + uZonKl * vec3(.085, .07, .03) * mix(ao, 1., .4) * (1.2 - n.y * .5) /* zonlicht dat van de grond terugkomt */ + stadslicht(w) * ao * .5); }
#endif
`;
const VS = PREC + UNIFORMS_GLSL + INST_VS + /* glsl */`out vec3 vW; out vec3 vN; out vec2 vU; out float vAo; flat out vec3 vS; flat out float vWijk;
#ifdef ULTRA
out vec3 vL; out vec3 vLn;
#endif
void main() { vec3 q = p.xyz * SCHAAL;
#ifdef ULTRA
  vL = q * iB.x; vLn = n.xyz;
#endif
  float z = p.w * 4., t = uTijd.x, s = iB.y * 6.28; q *= iB.x; float ws = (sin(t * 1.1 + iA.x * .07 + s) + .5 * sin(t * 2.3 + iA.z * .11)) * .035; q.xz += vec2(ws, ws * .6) * q.y * q.y * .012; q += sin(t * 3.1 + vec3(q.y, q.z, q.x) * 2.1 + s) * z * .035; float c = cos(iA.w), sn = sin(iA.w); mat3 R = mat3(c, 0., -sn, 0., 1., 0., sn, 0., c); vW = R * q + iA.xyz; vN = R * n.xyz; vU = u; vAo = n.w * .5 + .5; vS = vec3(e.x, iB.z, iB.y); vWijk = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + BLAD_LICHT + /* glsl */`uniform mediump sampler2DArray uBlad; uniform mediump sampler2DArray uBladN; in vec3 vW; in vec3 vN; in vec2 vU; in float vAo; flat in vec3 vS; flat in float vWijk; out vec4 uit;
#ifdef ULTRA
in vec3 vL; in vec3 vLn;
#endif
void main() { if (vWijk < 1. && fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) > vWijk) discard; float dek = 1.; vec3 ng = normalize(vN), n = ng, k; if (vS.x > .5) { vec4 t = texture(uBlad, vec3(vU, vS.y)); float weg = vS.y < 2.5 ? uSeizoen.x * .95 + step(.8, uSeizoen.y) * .0 : 0.;
#ifdef ULTRA
  dek = clamp((t.a - .42) / max(fwidth(t.a), 1e-4) + .5, 0., 1.); if (dek < .05) discard; t.a = 1.; // zachte bladrand: de kaart dekt een deel van elk beeldpunt
#endif
  if (t.a < .42 || weg > texture(uRuis, vU * 3.7).a + .25) discard; k = bladkleur(t.rgb * t.rgb, vS.y, vS.z); } else {
#ifdef ULTRA
    vec3 a = abs(vLn); vec2 ux = vL.zy / 1.5, uz = vL.xy / 1.5; float mx = smoothstep(.4, .6, a.x / (a.x + a.z + 1e-3)); vec3 t = mix(texture(uKl, vec3(uz, ${laagNr('schors')}.)).rgb, texture(uKl, vec3(ux, ${laagNr('schors')}.)).rgb, mx); k = t * t * .9 * mix(vec3(1.), vec3(.7, .95, .55), smoothstep(1.6, .1, vL.y) * smoothstep(.35, .7, texture(uRuis, vL.xz * .4 + vL.y * .3).g));
#else
    vec3 t = texture(uKl, vec3(vU, ${laagNr('schors')}.)).rgb; k = t * t * .9;
#endif
  } float sch = schaduw(vW, ng * .5) * wolkSch(vW);
#ifdef ULTRA
  if (vS.x > .5) sch = mix(sch, 1., .1);
#endif
  uit = uitvoer(nevel(boomlicht(k, n, vAo, sch, vW, vS.x), vW));
#ifdef ULTRA
  uit.a = dek;
#endif
}`;
const DFS = PREC + `uniform mediump sampler2DArray uBlad; in vec2 vU; flat in vec3 vS; out vec4 uit; void main() { if (vS.x > .5 && texture(uBlad, vec3(vU, vS.y)).a < .4) discard; uit = pakDiep(gl_FragCoord.z); }`;
const IVS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uMaten[5]; uniform vec3 uKijk; out vec3 vW; out vec3 vU; flat out vec4 vS; out vec3 vMid;
void main() {
  vec4 M = uMaten[int(iB.z + .5)]; float s = iB.x, c = cos(iA.w), sn = sin(iA.w); vec3 mid = iA.xyz + vec3(M.x * c + M.z * sn, M.y, -M.x * sn + M.z * c) * s; vec3 d = dot(uKijk, uKijk) > .1 ? uKijk : normalize(uOog - mid); d = vec3(d.x * c - d.z * sn, max(d.y, .0), d.x * sn + d.z * c); d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 f = clamp(floor((vec2(d.x + d.z, d.x - d.z) * .5 + .5) * 7. + .5), 0., 7.); vec2 q = f / 7. * 2. - 1.; vec3 b = vec3((q.x + q.y) * .5, 0., (q.x - q.y) * .5); b.y = max(0., 1. - abs(b.x) - abs(b.z)); b = normalize(b); vec3 up = b.y > .999 ? vec3(0., 0., -1.) : vec3(0., 1., 0.), rx = normalize(cross(up, b)), ry = cross(b, rx);
  float ws = sin(uTijd.x * 1.1 + iA.x * .07 + iB.y * 6.28) * .02; vec3 l = (rx * position.x + ry * position.y) * M.w * s; l.x += ws * (position.y + 1.) * s * 3.; vW = mid + vec3(l.x * c + l.z * sn, l.y, -l.x * sn + l.z * c); vMid = mid; vU = vec3((f + vec2(position.x * .5 + .5, .5 - position.y * .5)) / 8., iB.z); vS = vec4(iB.y, c, sn, M.w * s); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const IFS = PREC + UNIFORMS_GLSL + LICHT_GLSL + BLAD_LICHT + /* glsl */`uniform mediump sampler2DArray uImp; uniform mediump sampler2DArray uImpN; in vec3 vW; in vec3 vU; flat in vec4 vS; in vec3 vMid; out vec4 uit;
void main() { vec4 t = texture(uImp, vU); float dek = 1.;
#ifdef ULTRA
  dek = clamp((t.a - .4) / max(fwidth(t.a), 1e-4) + .5, 0., 1.); if (dek < .05) discard; t.a = 1.;
#endif
  if (t.a < .38) discard; vec3 k = t.rgb * t.rgb; float blad = smoothstep(.0, .03, k.g - k.r * .85); if (vU.z < 2.5 && uSeizoen.x > .4 && blad > .5 && fract(sin(dot(floor(vU.xy * 1400.), vec2(12.9, 78.2))) * 4375.5) < uSeizoen.x * .8) discard; vec4 nt = texture(uImpN, vU); vec3 n = nt.rgb * 2. - 1.; n = normalize(vec3(n.x * vS.y + n.z * vS.z, n.y, -n.x * vS.z + n.z * vS.y)); vec3 w = vMid + (vW - vMid) * .8 + uZon * vS.w * .85; float sch = schaduw(w, vec3(0.)) * wolkSch(vW); vec3 ko = vW - vMid; float ao = clamp(nt.a, .15, 1.) * mix(.72, 1., clamp(ko.y / vS.w * .5 + .6, 0., 1.)); uit = uitvoer(nevel(boomlicht(bladkleur(k * 1.1, vU.z, vS.x), n, ao, sch, vW, .85), vW));
#ifdef ULTRA
  uit.a = dek;
#endif
}`;
const IDFS = PREC + `uniform mediump sampler2DArray uImp; in vec3 vU; out vec4 uit; void main() { if (texture(uImp, vU).a < .45) discard; uit = pakDiep(gl_FragCoord.z); }`;
const KVS = PREC + UNIFORMS_GLSL + `\n#ifdef ULTRA\n${ZON_OP}\nout float vZon;\n#endif\n` + /* glsl */`in vec3 position; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec3 vU; flat out float vZ; out float vR; uniform float uVer;
void main() { float c = cos(iA.w), s = sin(iA.w), d = distance(iA.xyz, uOog), lim = iB.w > 1. ? uVer : min(uVer, 54.), k = (1. - smoothstep(lim * .7, lim, d)) * (iB.w > 1. ? 1. : smoothstep(.46, .26, (uOog.y - iA.y) / d)); vec3 q = vec3(position.x * iB.x * .5, position.y * iB.y * k, 0.);
#ifdef ULTRA
  q.y = position.y * iB.y * mix(.7, 1., k); // vervaagt, in plaats van plat te zakken
#endif
  float w = (sin(uTijd.x * 1.7 + iA.x * .35 + iA.z * .2) + .4 * sin(uTijd.x * 4.1 + iA.x)) * .1 * position.y * iB.y; vW = vec3(q.x * c, q.y, -q.x * s) + iA.xyz; vW.x += w; vW.z += w * .5; float cel = floor(iB.z + .5); vU = vec3((vec2(mod(cel, 2.), floor(cel * .5)) + vec2(position.x * .49 + .5, 1. - position.y * .985)) * .5, 1. - position.y); vR = position.x; vZ = iB.w;
#ifdef ULTRA
  vR = k; if (k < .12) vW.y -= 9.;
#else
  if (k < .3) vW.y -= 9.;
#endif
#ifdef ULTRA
  vZon = zonOp(vW + vec3(0., .12, 0.));
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const KFS = PREC + UNIFORMS_GLSL + LICHT_GLSL + RUIS_GLSL + /* glsl */`uniform mediump sampler2DArray uBlad; in vec3 vW; in vec3 vU; flat in float vZ; in float vR; out vec4 uit;
#ifdef ULTRA
in float vZon;
void main() {
  vec4 t = texture(uBlad, vec3(vU.xy, 5.), -.8); float dek = clamp((t.a - .36) / max(fwidth(t.a), 1e-4) + .5, 0., 1.); if (dek < .05) discard; vec3 k = t.rgb * t.rgb * mix(.82, 1.2, fract(vZ * 9.)); float jt = uSeizoen.z, h = 1. - vU.z, l = dot(k, vec3(.3, .6, .1)); bool riet = vU.x > .5 && vU.y > .5;
  dek *= smoothstep(.12, .6, vR); if (vZ > 1.) k = mix(l * mix(vec3(.62, 1.12, .3), vec3(.95, 1.15, .4), h), k * vec3(1., .85, .7), smoothstep(.32, .46, jt)); // graan: groen, dan goud
  else { float dr = droogte(macro(vW.xz), ruisA(vW.xz), ruisB(vW.xz)), wit = smoothstep(.16, .34, min(k.r, min(k.g, k.b))) * step(vU.x, .5) * step(.5, vU.y); k = mix(riet ? k * mix(vec3(.62, .86, .5), vec3(.95, .9, .6), clamp(h * .8 + dr * .3, 0., 1.)) : mix(vec3(.068, .1, .024), vec3(.112, .116, .038), dr) * clamp(l / .075, .45, 2.1), k, wit); k = mix(k, dot(k, vec3(.33)) * vec3(1.75, 1.25, .55), uSeizoen.y * (1. - wit) * .75);
    /* bloemen: witte, gele, rode en blauwe velden door elkaar */ float bv = texture(uRuis, vW.xz / 61.).b + (fract(vZ * 31.) - .5) * .22; vec3 bk = bv < .4 ? vec3(1.15, .8, .08) : bv < .56 ? vec3(1.05, 1.05, 1.) : bv < .66 ? vec3(1.05, .1, .045) : vec3(.42, .3, 1.05); k = mix(k, bk * mix(.5, .95, l), wit); }
  vec3 v = normalize(vW - uOog); float sch = vZon * wolkSch(vW), ao = mix(riet || vZ > 1. ? .6 : .82, 1., smoothstep(0., .55, h)); if (uSeizoen.x > .01) k = mix(k, vec3(.7, .75, .82), uSeizoen.x * .55 * h);
  vec3 c = k * (uZonKl * sch * (.55 * max(uZon.y, .25) + .3 + .75 * h * pow(max(dot(v, uZon), 0.), 3.)) * mix(.6, 1., ao) + hemel(vec3(0., .85, 0.)) * ao + stadslicht(vW) * ao); uit = uitvoer(nevel(c, vW)); uit.a = dek;
}
#else
void main() { vec4 t = texture(uBlad, vec3(vU.xy, 5.), -1.2); if (t.a < .4 || (vZ <= 1. && 1. - vU.z > 1.08 - vR * vR * 1.05 + (texture(uRuis, vU.xy * 5.).r - .5) * .35)) discard; vec3 k = t.rgb * t.rgb * mix(.8, 1.25, fract(vZ * 9.)); float jt = uSeizoen.z; if (vZ > 1.) { float rijp = smoothstep(.32, .46, jt); k = mix(dot(k, vec3(.33)) * vec3(.8, 1.35, .35), k * 1.15, rijp); } else { float l = clamp(dot(k, vec3(.33)) / .045, .5, 1.7); float dr = droogte(macro(vW.xz), ruisA(vW.xz), ruisB(vW.xz)); vec3 gr = mix(vec3(.078, .112, .028), vec3(.126, .128, .043), dr) * mix(.8, 1.2, clamp(1.1 - vU.z, 0., 1.)) * mix(vec3(1.), vec3(1.3, 1.08, .8), fract(vZ * 5.3)) * mix(1., l, .45); float bl = smoothstep(.16, .34, min(k.r, min(k.g, k.b))) * step(vU.x, .5) * step(.5, vU.y); /* alleen echte bloemblaadjes, geen lichte halmen */ k = mix(gr, k * 1.5, bl); k = mix(k, dot(k, vec3(.33)) * vec3(1.7, 1.2, .5), uSeizoen.y * .7); } float sch = schaduw(vW, vec3(0., .3, 0.)) * wolkSch(vW);
  vec3 v = normalize(vW - uOog); vec3 c = k * (uZonKl * sch * (.62 * max(uZon.y, .25) + .3 + (vZ > 1. ? .5 : .18) * pow(max(dot(v, uZon), 0.), 4.)) + mix(uGrond, uHemel, .7) * (1. - vU.z * .55)); uit = uitvoer(nevel(c, vW)); }
#endif
`;

const C = 8; // bosvakken per bosdeel (96 m)
const SOORT = Texturen.SOORTEN;
interface Deel { x: number; z: number; d: Float32Array; n: number; y0: number; y1: number; ver?: Float32Array[]; /** Halve breedte. */ h: number }
/** Dunnere versies van een bosdeel voor op afstand: minder bomen, elk wat breder, zodat het bos even dicht oogt. */
function verre(c: Deel, i: number) {
  c.ver ??= []; if (c.ver[i]) return c.ver[i]; const om = i ? 4 : 2, gr = i ? 1.62 : 1.3, uit = new Float32Array(Math.ceil(c.n / om) * STAP_I); let n = 0;
  for (let k = 0; k < c.n; k += om) { const o = k * STAP_I; uit.set(c.d.subarray(o, o + STAP_I), n * STAP_I); uit[n * STAP_I + 4] *= gr; uit[n * STAP_I + 1] -= gr * .8; n++; } return c.ver[i] = uit;
}
/** Vlekken in het land, 0-1. */
export const plekruis = (x: number, z: number, m: number, s: number) => { x /= m; z /= m; const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g); return (hash01(i, j, s) * (1 - u) + hash01(i + 1, j, s) * u) * (1 - w) + (hash01(i, j + 1, s) * (1 - u) + hash01(i + 1, j + 1, s) * u) * w; };
const e0 = (i: number, j: number) => hash01(i, j, 9);
export class Bomen {
  mat: THREE.RawShaderMaterial; diep: THREE.RawShaderMaterial; imp: THREE.RawShaderMaterial; impD: THREE.RawShaderMaterial; kruid: THREE.RawShaderMaterial; delen = new Map<number, Deel>(); private I: { m: THREE.Mesh; b: THREE.InstancedInterleavedBuffer; g: THREE.InstancedBufferGeometry; d: Float32Array }[] = []; private modellen: number[]; aantal = 0; private vuil = new Set<number>(); private ver = new Set<number>(); private K!: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; b: THREE.InstancedInterleavedBuffer; d: Float32Array }; private kPlek = new THREE.Vector3(1e9, 0, 0); private kVers = ''; versie = 0; uT: Record<string, THREE.IUniform>;
  constructor(private k: Kern, t: Texturen, bieb: Bieb, private w: Wereld) {
    const maten = SOORT.map(s => { const b = bieb.bomen[s]; return new THREE.Vector4(b.cen[0], b.cen[1], b.cen[2], b.R); }); this.maten = maten; const def = { SCHAAL: bieb.schaal.toFixed(1) as never, MENS: 0 }, u = this.uT = { uBlad: t.U.uBlad, uBladN: t.U.uBladN, uKl: t.U.uKl, uNo: t.U.uNo, uImp: t.U.uImp, uImpN: t.U.uImpN }; this.modellen = SOORT.map(s => bieb.nr.get(s)!);
    this.mat = k.mat({ vs: VS, fs: FS, u, def, kant: THREE.DoubleSide }); this.diep = k.mat({ vs: VS, fs: DFS, u, def, kant: THREE.DoubleSide }); const iu = { ...u, uMaten: { value: maten }, uKijk: { value: new THREE.Vector3() } }; this.imp = k.mat({ vs: IVS, fs: IFS, u: iu, kant: THREE.DoubleSide }); this.impD = k.mat({ vs: IVS, fs: IDFS, u: { ...iu, uKijk: k.U.uZon }, kant: THREE.DoubleSide }); this.kruid = k.mat({ vs: KVS, fs: KFS, u: { ...u, uVer: { value: 90 } }, kant: THREE.DoubleSide }); if (k.q.ultra) for (const m of [this.mat, this.imp, this.kruid]) m.alphaToCoverage = true;
    for (const [mat, sc] of [[this.imp, k.scene], [this.impD, k.sch[0]], [this.impD, k.sch[1]]] as const) this.I.push(this.vel(mat, sc, [[-1, -1], [1, -1], [1, 1], [-1, 1]], 2048)); this.I[0].m.renderOrder = 8; this.K = this.vel(this.kruid, k.scene, [[-1, 0], [1, 0], [1, 1], [-1, 1]], 1024); this.K.m.renderOrder = 9;
    for (let j = 0; j < BN / C; j++) for (let i = 0; i < BN / C; i++) this.maak(i, j); if (w.kaart.veld) this.buiten();
  }
  private vel(mat: THREE.Material, sc: THREE.Scene, h: number[][], n: number) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(h.flatMap(q => [q[0], q[1], 0])), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const d = new Float32Array(n * STAP_I), b = new THREE.InstancedInterleavedBuffer(d, STAP_I); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; sc.add(m); return { m, g, b, d }; }
  private groei(v: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; b: THREE.InstancedInterleavedBuffer; d: Float32Array }, n: number) { if (n * STAP_I <= v.d.length) return; const d = new Float32Array(Math.ceil(n * 1.4) * STAP_I); d.set(v.d); const g = v.g.clone() as THREE.InstancedBufferGeometry, b = new THREE.InstancedInterleavedBuffer(d, STAP_I); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); v.g.dispose(); v.g = g; v.m.geometry = g; v.b = b; v.d = d; }
  /** Zet de bomen van één bosdeel neer: vast per plek, dichtheid uit de kaart. */
  private maak(ci: number, cj: number) {
    const K: Kaart = this.w.kaart, s = K.seed, key = cj * 256 + ci, uit: number[] = []; let y0 = 1e9, y1 = -1e9; for (let j = cj * C; j < (cj + 1) * C; j++) for (let i = ci * C; i < (ci + 1) * C; i++) { const v = K.bos[j * BN + i] / 255; if (v < .02) continue; for (let q = 0; q < 4; q++) { const h = hash01(i, j, s + q * 7); if (h > v * (q ? .92 : 1)) continue; const x = (i + (q & 1) * .5 + .08 + hash01(i, j, s + q * 7 + 1) * .4) * BSTAP - HALF, z = (j + (q >> 1) * .5 + .08 + hash01(i, j, s + q * 7 + 2) * .4) * BSTAP - HALF, y = K.hoogte(x, z); if (y < 1.1) continue; this.boom(uit, x, y, z, hash01(i, j, s + q * 7 + 3), hash01(i, j, s + q * 7 + 4), K); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 20); } }
    const oud = this.delen.get(key); if (oud) this.aantal -= oud.n; if (uit.length) { this.delen.set(key, { x: (ci + .5) * C * BSTAP - HALF, z: (cj + .5) * C * BSTAP - HALF, d: new Float32Array(uit), n: uit.length / STAP_I, y0, y1, h: 48 }); this.aantal += uit.length / STAP_I; } else this.delen.delete(key); this.versie++;
  }
  /** Een bos is geen stempel: elk stuk heeft zijn eigen soorten en leeftijd (oud eikenbos met enkele reuzen, jong berkenhout, dicht dennenbos), met dunne plekken ertussen. */
  private boom(uit: number[], x: number, y: number, z: number, a: number, b: number, K: Kaart, maat = 1) {
    const aard = plekruis(x, z, 260, 61) * .7 + plekruis(x, z, 74, 62) * .3, oud = plekruis(x, z, 170, 63) * .65 + plekruis(x, z, 48, 64) * .35, dun = plekruis(x, z, 63, 65) * .6 + plekruis(x, z, 23, 66) * .4, c = hash01(Math.round(x * 7), Math.round(z * 7), 67); if (c > 1.25 - smoothstep(.56, .74, dun) * .95) return;
    const naald = clamp((y - 26) / 46, 0, .85) + .9 * smoothstep(.62, .72, aard), rv = K.rivierD(x, z) < 100, berk = smoothstep(.36, .26, aard); const so = rv ? (a < .6 ? 2 : 1) : a < naald ? (b < .72 ? 3 : 4) : c < berk * .6 ? 2 : b < .24 + .46 * smoothstep(.4, .56, aard) ? 0 : b < .9 ? 1 : 2;
    /* veel gewone bomen, een paar reuzen en wat jong hout ertussen */ const reus = c > .94 - .1 * oud ? .3 : c < .16 ? -.22 : 0; uit.push(x, y - .15, z, b * 6.2832, maat * ((so === 0 ? .74 : so === 3 ? .68 : .8) * (.72 + .5 * oud) + a * b * .42 + b * .1 + reus * (.5 + oud * .7)), a, so, 999); }
  /** Bosranden buiten het speelveld, uitdunnend met de afstand. */
  private buiten() { const f = this.k.q.buitenbomen; if (!f) return; const K = this.w.kaart, s = K.seed, B = 1100, S = 17, dl = new Map<number, number[]>(); for (let z = -HALF - B; z < HALF + B; z += S) for (let x = -HALF - B; x < HALF + B; x += S) { const m = Math.max(Math.abs(x), Math.abs(z)); if (m < HALF + 4) continue; const h = hash01(Math.round(x), Math.round(z), s); if (h > f * (1 - (m - HALF) / B * .75)) continue; const px = x + hash01(Math.round(x), Math.round(z), 5) * S, pz = z + hash01(Math.round(x), Math.round(z), 6) * S; const y = K.natuur(px, pz); if (y < 1.2 || hash01(Math.round(px), Math.round(pz), 7) > K.bosKans(px, pz, y)) continue; const c = (Math.floor(pz / 384) + 32) * 64 + Math.floor(px / 384) + 32; let l = dl.get(c); if (!l) dl.set(c, l = []); this.boom(l, px, y, pz, h, hash01(Math.round(px), 3, Math.round(pz)), K); } for (const [c, l] of dl) { const n = l.length / STAP_I; let y0 = 1e9, y1 = 0; for (let i = 0; i < n; i++) { y0 = Math.min(y0, l[i * 8 + 1]); y1 = Math.max(y1, l[i * 8 + 1] + 20); } this.delen.set(1e6 + c, { x: ((c & 63) - 32 + .5) * 384, z: ((c >> 6) - 32 + .5) * 384, d: new Float32Array(l), n, y0, y1, h: 192 }); this.aantal += n; } }
  /** Voorbij deze afstand kleurt het kroondak alleen nog de grond. */
  get wegVer() { return { laag: 2300, midden: 3000, hoog: 4600, ultra: 5400 }[this.k.q.stand]; }
  /** Tot waar het bos buiten het speelveld nu echt staat: midden en straal. */
  readonly kroon = new THREE.Vector3(0, 0, 0);
  // ─── De wijde wereld: bosdelen van 192 m die met de camera meereizen ───
  /** Tot hoe ver er buiten het speelveld bomen staan. */
  get straal() { const f = this.k.q.buitenbomen; return f ? 560 + 1000 * f : 460; }
  private wijdVak(ci: number, cj: number) {
    const K = this.w.kaart, C = K.wijd!, s = K.seed, x0 = ci * 192, z0 = cj * 192, uit: number[] = [], veel = this.k.q.buitenbomen > .3 ? 2 : 1; let y0 = 1e9, y1 = -1e9; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const x = x0 + i * 12 + 6, z = z0 + j * 12 + 6, v = C.boomBij(x, z); if (v < .04) continue; const a = Math.round(x), b = Math.round(z); for (let q = 0; q < veel; q++) { const h = hash01(a, b, s + q * 7); if (h > v * .9) continue; const px = x + (hash01(a, b, s + q * 7 + 1) - .5) * 11, pz = z + (hash01(a, b, s + q * 7 + 2) - .5) * 11, y = K.hoogte(px, pz); if (y < 1.4) continue; this.boom(uit, px, y, pz, hash01(a, b, s + q * 7 + 3), hash01(a, b, s + q * 7 + 4), K, 1.18); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 22); } }
    this.delen.set(2e6 + (cj + 512) * 1024 + ci + 512, { x: x0 + 96, z: z0 + 96, d: new Float32Array(uit), n: uit.length / STAP_I, y0, y1, h: 96 }); this.aantal += uit.length / STAP_I;
  }
  private rang: [number, number][] = []; private wijdP = new THREE.Vector3(1e9, 0, 0); private vorig = new THREE.Vector3(1e9, 0, 0);
  /** Vult het bos rond de camera aan, een paar delen per beeld; haast vult alles in één keer. */
  stroom(oog: THREE.Vector3, doel: THREE.Vector3, haast: boolean): boolean {
    const C = this.w.kaart.wijd; if (!C) return false; if (Math.hypot(doel.x - this.vorig.x, doel.z - this.vorig.z) > 450) haast = true; this.vorig.copy(doel); const R = this.straal, mx = oog.x + (doel.x - oog.x) * .4, mz = oog.z + (doel.z - oog.z) * .4; if (Math.hypot(mx - this.wijdP.x, mz - this.wijdP.z) > 70 || haast) { this.wijdP.set(mx, 0, mz); this.rang = []; if (oog.y - doel.y < R * 1.5) { const l: [number, number, number][] = []; for (let j = Math.floor((mz - R) / 192); j <= (mz + R) / 192; j++) for (let i = Math.floor((mx - R) / 192); i <= (mx + R) / 192; i++) { const x = i * 192 + 96, z = j * 192 + 96, d = Math.hypot(x - mx, z - mz); if (d > R || (Math.abs(x) < HALF && Math.abs(z) < HALF) || this.delen.has(2e6 + (j + 512) * 1024 + i + 512)) continue; l.push([d, i, j]); } l.sort((a, b) => b[0] - a[0]); this.rang = l.map(q => [q[1], q[2]]); } for (const [k, c] of this.delen) if (k >= 2e6 && Math.hypot(c.x - mx, c.z - mz) > R * 1.4) { this.aantal -= c.n; this.delen.delete(k); } }
    let n = 0; while (this.rang.length && (haast || n < 3)) { const [i, j] = this.rang.pop()!; if (this.delen.has(2e6 + (j + 512) * 1024 + i + 512)) continue; this.wijdVak(i, j); n++; } const q = this.rang[this.rang.length - 1], kr = oog.y - doel.y >= R * 1.5 ? 0 : q ? Math.max(0, Math.min(R - 100, Math.hypot(q[0] * 192 + 96 - mx, q[1] * 192 + 96 - mz) - 140)) : R - 100; const anders = Math.abs(kr - this.kroon.z) > 1; this.kroon.set(mx, mz, kr); if (n) this.versie++; return n > 0 || anders;
  }
  werkBij() { const v = this.w.kaart.bosVuil; if (v.length) { for (const r of v) for (let j = Math.floor((r.z0 + HALF) / 96); j <= (r.z1 + HALF) / 96; j++) for (let i = Math.floor((r.x0 + HALF) / 96); i <= (r.x1 + HALF) / 96; i++) if (i >= 0 && j >= 0 && i < BN / C && j < BN / C) this.vuil.add(j * 256 + i); /* bosdelen daarbuiten, voor zover ze er nu staan */ for (const r of v) for (let j = Math.floor(r.z0 / 192); j <= r.z1 / 192; j++) for (let i = Math.floor(r.x0 / 192); i <= r.x1 / 192; i++) if (this.delen.has(2e6 + (j + 512) * 1024 + i + 512)) this.ver.add((j + 512) * 1024 + i + 512); v.length = 0; } let n = 0; for (const k of this.vuil) { this.vuil.delete(k); this.maak(k & 255, k >> 8); if (++n > 40) break; } for (const k of this.ver) { this.ver.delete(k); const o = this.delen.get(2e6 + k); if (o) this.aantal -= o.n; this.wijdVak((k & 1023) - 512, (k >> 10) - 512); this.versie++; if (++n > 40) break; } if (n) this.k.schVuil[0] = this.k.schVuil[1] = true; return n > 0; }

  /** Zichtbare bomen: modellen dichtbij, opnamen verder weg. */
  /** Een boom vlak voor de camera wijkt in zijn geheel, anders blijven er losse takken en een halve stam hangen. Geeft 0 (weg) tot 1. */
  private wijk(d: Float32Array, o: number, oog: THREE.Vector3): number { const m = this.maten[d[o + 6]], s = d[o + 4], q = Math.hypot(d[o] - oog.x, d[o + 1] + m.y * s - oog.y, d[o + 2] - oog.z) - m.w * s * .85, a = (this.k.U.uZicht.value as THREE.Vector4).w * .3 - 1, t = Math.min(1, Math.max(0, (q - a) / 4)); return t * t * (3 - 2 * t); }
  private maten: THREE.Vector4[] = []; private los = new Float32Array(STAP_I);
  voorCamera(E: Emmers, fr: THREE.Frustum, oog: THREE.Vector3) {
    this.fijn?.begin(); const v = this.I[0]; let n = 0; const b = new THREE.Box3(), f = this.k.q.boomNabij, F = this.fijn, L0 = F ? 62 : 34 * f, L1 = F ? 150 : 105 * f, V0 = 620 * f, V1 = 1250 * f, VW = this.wegVer; for (const c of this.delen.values()) { if (!c.n) continue; const r = c.h; b.min.set(c.x - r - 6, c.y0, c.z - r - 6); b.max.set(c.x + r + 6, c.y1, c.z + r + 6); if (!fr.intersectsBox(b)) continue; const d = Math.hypot(Math.max(0, Math.abs(c.x - oog.x) - r), Math.max(0, oog.y - c.y1), Math.max(0, Math.abs(c.z - oog.z) - r)); if (d > VW) continue; this.groei(v, n + c.n); if (d > L1) { const q = c.n < 4 || d < V0 ? c.d : verre(c, d < V1 ? 0 : 1); v.d.set(q, n * STAP_I); n += q.length / STAP_I; continue; } for (let i = 0; i < c.n; i++) { const o = i * STAP_I, e = Math.hypot(c.d[o] - oog.x, c.d[o + 1] + 4 - oog.y, c.d[o + 2] - oog.z); if (e < L1) { let D = c.d, p = o; if (e < 34) { const g = this.wijk(c.d, o, oog); if (g < .05) continue; if (g < 1) { D = this.los; p = 0; D.set(c.d.subarray(o, o + STAP_I)); D[7] = g; } } if (F) F.zet(this.fijnNr[D[p + 6]], e < L0 ? 0 : 1, D, p); else E.zet(this.modellen[D[p + 6]], e < L0 ? 0 : 1, D, p); } else { v.d.set(c.d.subarray(o, o + STAP_I), n * STAP_I); n++; } } }
    F?.eind(); v.g.instanceCount = n; v.b.clearUpdateRanges(); v.b.addUpdateRange(0, n * STAP_I); v.b.needsUpdate = true; return n;
  }
  /** Stand Ultra: fijne modellen van dezelfde bomen, met eigen lijsten voor beeld en dichte schaduw. */
  private fijn: Emmers | null = null; private fijnS: Emmers | null = null; private fijnNr: number[] = [];
  zetFijn(b: Bieb) { this.fijn = new Emmers(b, this.k.scene, this.mat); this.fijnS = new Emmers(b, this.k.sch[0], this.diep); this.fijnNr = SOORT.map(s => b.nr.get(s)!); this.versie++; }
  schaduw(i: 0 | 1, E: Emmers | null, mx: number, mz: number, R: number) { const v = this.I[i + 1], F = i ? null : this.fijnS; F?.begin(); let n = 0; for (const c of this.delen.values()) { if (c.h > 100 || !c.n || Math.hypot(c.x - mx, c.z - mz) > R + c.h * 1.42) continue; this.groei(v, n + c.n); if (E && R < 170) { for (let q = 0; q < c.n; q++) { const o = q * STAP_I; if (Math.hypot(c.d[o] - mx, c.d[o + 2] - mz) < Math.min(R + 10, 90)) { if (F) F.zet(this.fijnNr[c.d[o + 6]], R < 70 ? 0 : 1, c.d, o); else E.zet(this.modellen[c.d[o + 6]], 1, c.d, o); } else { v.d.set(c.d.subarray(o, o + STAP_I), n * STAP_I); n++; } } } else if (i && !this.k.q.hdr) for (let q = 0; q < c.n; q += R > 1100 ? 3 : 2) { /* verre schaduwkaart: een deel van de bomen, iets groter */ const o = q * STAP_I; v.d.set(c.d.subarray(o, o + STAP_I), n * STAP_I); v.d[n * STAP_I + 4] *= R > 1100 ? 1.55 : 1.3; n++; } else { v.d.set(c.d, n * STAP_I); n += c.n; } } F?.eind(); v.g.instanceCount = n; v.b.clearUpdateRanges(); v.b.addUpdateRange(0, n * STAP_I); v.b.needsUpdate = true; }

  /** Gras, bloemen, riet en rijpend graan rond de camera. */
  gras(oog: THREE.Vector3, doel: THREE.Vector3, afstand: number) {
    const f = this.k.q.gras, w = this.w, K = w.kaart, jt = w.jaarT; if (!f) { this.K.g.instanceCount = 0; return; } const ver = clamp(260 - afstand * .25, 120, 260) * (.6 + .4 * f), vers = `${w.versie}|${Math.floor(jt * 36)}|${w.net.versie}`; if (oog.distanceTo(this.kPlek) < 7 && vers === this.kVers) return; this.kPlek.copy(oog); this.kVers = vers; let n = 0; const v = this.K; const zet = (x: number, z: number, rot: number, b: number, h: number, cel: number, zaad: number) => { this.groei(v, n + 1); v.d.set([x, K.hoogte(x, z) - .04, z, rot, b, h, cel, zaad], n * STAP_I); n++; }; const groei = clamp((jt - .16) / .18, 0, 1) * (jt < .68 ? 1 : 0); (this.kruid.uniforms.uVer as THREE.IUniform).value = ver;
    if (groei > .1) for (const g of w.gebouwenBij(oog.x, oog.z, ver + 150)) for (const q of g.akkers ?? []) { if (q.gewas === 2 || q.gewas > 3 || Math.hypot(q.x - oog.x, q.z - oog.z) > ver + 40) continue; const U = this.k.q.ultra, sz = U ? 1.3 : 1.9, sx = U ? 1.16 : 1.24; if (U && q.gewas === 1) continue; /* moestuinrijen doet ondergroei.ts */ for (let lz = -q.d / 2 + 1.5; lz < q.d / 2 - 1; lz += sz) for (let lx = -q.b / 2 + 1.2; lx < q.b / 2 - 1; lx += sx) { const p = naarWereld(q, lx + (hash01(n, 2) - .5) * .3, lz), d = Math.hypot(p.x - oog.x, p.z - oog.z); if (d > ver || (d > 70 && hash01(n, g.id) > .5 * f + 60 / d)) continue; zet(p.x, p.z, q.rot + Math.PI / 2 + (hash01(n, 3) - .5) * (U ? 1.5 : .5), U ? 1.75 : 2.5, U ? 1.25 * groei * (.9 + .2 * hash01(n, 5)) : (q.gewas === 1 ? .55 : 1.05) * groei, q.gewas === 1 ? 1 : 0, 1 + hash01(n, 4)); } }
    if (afstand < 90 && w.seizoen) {
      const R = 54 * (.62 + .38 * f), S = f > .9 ? .62 : .82, i0 = Math.floor((oog.x - R) / S), i1 = Math.ceil((oog.x + R) / S), j0 = Math.floor((oog.z - R) / S), j1 = Math.ceil((oog.z + R) / S), ak = w.gebouwenBij(oog.x, oog.z, R + 150).flatMap(g => g.akkers ?? []); void doel;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const a = hash01(i, j, 1), x = (i + a) * S, z = (j + hash01(i, j, 2)) * S, d = Math.hypot(x - oog.x, z - oog.z); if (d > R || (!K.wijd && !K.binnen(x, z, 4))) continue; const c = hash01(i, j, 3); if (d > R * .5 && c > .45 + (1 - d / R) * 1.1) continue; const y = K.hoogte(x, z), U = this.k.q.ultra; if (U && y > -.3 && y < 1.15) { /* rietkragen */ const p = plekruis(x, z, 19, 21); if (p > .5 && c < (p - .5) * 4.2 && this.kaal(x, z) < .25) zet(x, z, a * 6, 1.5 + e0(i, j) * .7, 1.7 + p * .9 + c * .5, 3, c); continue; } if (y < .12) continue; if (y < 1.1) { if (c < .16 && a < .5) zet(x, z, a * 6, 1.6, 1.3 + c * 3, 3, c); continue; }
        const pol = Math.sin(x * .19 + 3) * Math.sin(z * .23) + Math.sin(x * .53) * Math.sin(z * .47 + 1) * .6, kaal = this.kaal(x, z); if (pol + c * 1.6 < -.25 + kaal * 2.6 || kaal > .6) continue; if (ak.some(q => { const dx = x - q.x, dz = z - q.z, k = Math.cos(q.rot), s = Math.sin(q.rot); return Math.abs(dx * k - dz * s) < q.b / 2 && Math.abs(dx * s + dz * k) < q.d / 2; })) continue;
        const e = hash01(i, j, 4), g = 1 - kaal * .8, bloem = e < .07 && jt > .28 && jt < .66; if (U) { /* de korte sprieten doet gras.ts; hier hooiland en bloemenweiden in grote vlekken */ if (K.bosBij(x, z) > .2) continue; const v = plekruis(x, z, 27, 23), b = jt > .22 && jt < .7 ? plekruis(x, z, 21, 25) : 0, f = e0(i, j); if (b > .6 && f < (b - .6) * 2.6) zet(x, z, a * 6, .62 + e * .3, (.44 + e * .28) * g, 2, c); else if (v > .62 && f > .4 && f < .4 + (v - .62) * 1.1) zet(x, z, a * 6, .55 + e * .35, (.6 + e * .4) * g, 1, c); if (Math.abs(x) < HALF - 8 && Math.abs(z) < HALF - 8) continue; } zet(x, z, a * 6, .8 + e * .5, (.26 + e * e * .42 + Math.max(0, pol) * .12) * g, bloem ? 2 : 1, c);
      }
    }
    v.g.instanceCount = n; v.b.clearUpdateRanges(); v.b.addUpdateRange(0, n * STAP_I); v.b.needsUpdate = true;
  }
  kaal: (x: number, z: number) => number = () => 0;
}

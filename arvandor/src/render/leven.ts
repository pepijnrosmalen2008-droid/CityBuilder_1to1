import * as THREE from 'three';
import { inDeMode, modeVan } from '../core/stijl';
import { DRUKTE, Loper, Staander, Straat, soldaatZaad } from '../simulatie/straat';
import type { Konvooi, Waar } from '../simulatie/handel';
import type { Persoon } from '../simulatie/ambten';
import type { Veldtocht } from '../simulatie/veldtocht';
import { grondY } from './legers';
import type { Beeld } from './beeld';
import { Emmers, STAP_I } from './bieb';
import { vlagVan } from './lagen';
import { PASMAAT } from './mens';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';

// ════════════════════════════════════════════════════════════════════════════════════
// ZICHTBAAR LEVEN: mensen, karren, vee, boten, rook en vogels
// ════════════════════════════════════════════════════════════════════════════════════
const ROOK_VS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; out vec3 vW; out vec3 vK;
void main() { float t = fract(uTijd.x * .045 + iB.x), g = iA.w; vec3 c = iA.xyz + vec3(1.5, 0., .5) * (t * 9. + t * t * 9.) * g + vec3(sin(t * 9. + iB.x * 20.) * t, t * 15. * (1. - t * .32) * g, 0.); float s = (.5 + t * 3.8) * g; vec3 rx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), ry = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float a = iB.x * 40. + t * 1.4; vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; vW = c + (rx * p.x + ry * p.y) * s; vU = position.xy; vK = vec3(smoothstep(0., .08, t) * (1. - t) * (1. - t), iB.y, iB.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const ROOK_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec2 vU; in vec3 vW; in vec3 vK; out vec4 uit;
void main() { float r = dot(vU, vU); if (r > 1.) discard; 
#ifdef ULTRA
  float n = textureLod(uRuis, vU * .16 + vK.z, 1.6).r * .65 + textureLod(uRuis, vU * .34 + vK.z * 3. + uTijd.x * .01, 1.).g * .35; float a = (exp(-r * 2.6) - .074) * 1.05 * smoothstep(5., 22., distance(vW, uOog)) *
#else
  float n = texture(uRuis, vU * .16 + vK.z).r; float a = (1. - r) *
#endif
  smoothstep(.2, .75, n + .28 * (1. - r)) * vK.x * mix(.5, .85, vK.y); vec3 k = mix(vec3(.62, .6, .58), vec3(.07, .06, .06), vK.y) * (uZonKl * .24 + uHemel * .75); uit = uitvoer(nevel(k, vW)); uit.a = a; }`;
/** Een meeuw: spits lijf, geknikte vleugels en een staart (24 driehoeken). */
function meeuw(): Float32Array {
  const D: number[] = [], t = (...p: number[][]) => { for (const q of p) D.push(...q); }, ring = (z: number, r: number): number[][] => [[r, 0, z], [0, r * .9, z], [-r, 0, z], [0, -r, z]], A = ring(.2, .1), B = ring(-.16, .085), kop = [0, .02, .5], eind = [0, .02, -.42];
  for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; t(kop, A[i], A[k]); t(A[i], B[i], B[k], A[i], B[k], A[k]); t(B[i], eind, B[k]); }
  for (const s of [1, -1]) { const a = [.05 * s, .03, .2], b = [.05 * s, .03, -.12], c = [.55 * s, .03, .27], d = [.55 * s, .03, .01], e = [1.12 * s, .03, -.06]; t(a, b, c, c, b, d, c, d, e); }
  t([0, .02, -.3], [.13, .02, -.55], [-.13, .02, -.55]); return new Float32Array(D);
}
const MEEUW_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec3 vW; in vec3 vL; out vec4 uit;
void main() { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, uOog - vW) < 0.) n = -n; float a = abs(vL.x), rug = step(.0, n.y); vec3 k = mix(vec3(.86, .85, .82), vec3(.46, .49, .53), rug * smoothstep(.06, .16, a)); k = mix(k, vec3(.06), smoothstep(.86, .98, a)); k = mix(k, vec3(.85, .5, .08), smoothstep(.41, .45, vL.z)); uit = uitvoer(nevel(k * (uHemel * (.42 + .22 * n.y) + uZonKl * (max(dot(n, uZon), 0.) * .3 + .05)), vW)); }`;
const VOGEL_VS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 iA; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uMid; out vec3 vW; out vec3 vL;
void main() { float t = uTijd.x * .11 + iA.w * 6.28; vec2 c = uMid.xz + vec2(cos(iA.x * 6.28 + uTijd.x * .02), sin(iA.x * 6.28 + uTijd.x * .017)) * 70.; vec3 q = vec3(c.x + cos(t) * (40. + iA.y * 60.), uMid.y + 34. + iA.z * 26. + sin(t * 2.) * 4., c.y + sin(t) * (40. + iA.y * 60.)); vec2 d = vec2(-sin(t), cos(t)); vec3 p = position; float a = abs(p.x), f = uTijd.x * (6. + iA.y * 2.5) + iA.w * 30., zweef = smoothstep(-.3, .5, sin(uTijd.x * .35 + iA.w * 40.)); /* vleugel in twee delen: de punt loopt achter op de arm; soms glijden ze */ p.y += mix(sin(f) * .55, .16, zweef) * max(a - .07, 0.) + mix(sin(f - 1.1) * .5, -.12, zweef) * max(a - .55, 0.);
  p *= .62 * smoothstep(9., 24., distance(uOog, q)); vL = position; vW = q + vec3(d.y * p.x + d.x * p.z, p.y, -d.x * p.x + d.y * p.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;

/** Wat er op de wagen ligt. */
const OPKAR: Record<Waar, number> = { graan: 1, vis: 3, hout: 2, steen: 4, ijzer: 4, wol: 1, laken: 3, gereedschap: 3, wapens: 3, paarden: 1 };
/** Wat met benen loopt krijgt het materiaal van mensen en dieren, in welke eeuw het ook hoort. */
/** Wie zich kleedt zoals men hier doet; de wacht draagt de kleur van het huis en een monnik zijn pij. */ const KLEEDT = new Set(['man', 'vrouw', 'kind', 'edelman', 'edelvrouw']);
/** Wie er achter de baar loopt. */ const ROUWERS = ['edelvrouw', 'edelman', 'edelman', 'edelvrouw', 'monnik', 'vrouw', 'man', 'man', 'vrouw', 'vrouw'];
const LEVEND = new Set(['man', 'vrouw', 'soldaat', 'monnik', 'kind', 'edelman', 'edelvrouw', 'paard', 'trekpaard', 'koe', 'schaap']);
/** Wat groot is blijft langer in detail: een schip zie je van ver nog goed. */
const RUIM: Record<string, number> = { kogge: 2.6, vissersboot: 1.7, koets: 1.5, kar: 1.3, sloep: 1.3 };
/** Fase van een paard in stap en in draf, tegenover die van een mens; `ROL` zet een wagen neer met zijn wielen op de afgelegde meters. */
const STAP = .78, DRAF = .48, ROL = (fase: number) => 999 + (fase / PASMAAT) % 1000;
/** Een wagen of schip op reis; schuift vloeiend mee met de rekenkern. Altijd op ware grootte: van ver wijst zijn bord de plek aan. */
/** Iemand met een ambt: bij zijn gebouw, aan een vreemd hof, bij een leger of onderweg. */
export interface Mens { p: Persoon; x: number; y: number; z: number; rot: number; fase: number; loopt: boolean; zee: boolean; /** Reist mee op een schip en is dus niet te zien. */ boord: boolean }
export interface Rit { k: Konvooi; x: number; y: number; z: number; rot: number; fase: number }

export class Leven {
  /** Alles wat nu over de rijkswegen en de zee trekt. */ ritten = new Map<number, Rit>(); gekozenRit = -1; mensen = new Map<number, Mens>(); gekozenMens = -1; private wrakken: { x: number; z: number; tel: number }[] = [];
  private E: Emmers; private Es: Emmers; private d = new Float32Array(STAP_I); private rook: { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; b: THREE.InstancedInterleavedBuffer; d: Float32Array }; private vogels: THREE.Mesh; private uMid = { value: new THREE.Vector4() }; private rookSleutel = ''; private nr = new Map<string, number>(); private nrV = -1; private nrS = -1; gekozen = -1; /** Hoe ver mensen in vol detail te zien zijn. */ private get fijn() { return Math.min(1.5, this.B.q.lod * .78); }
  constructor(private B: Beeld, readonly s: Straat, private v: Veldtocht | null = null) {
    const k = B.k; s.max = k.q.mensen; const kies = (m: number) => LEVEND.has(B.bieb.namen[m].split(':')[0]) ? 1 : 0; this.E = new Emmers(B.bieb, k.scene, [B.mats.bouw, B.mats.mens], kies, 1); this.Es = new Emmers(B.bieb, k.sch[0], [B.mats.diepte, B.mats.diepteMens], kies);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const N = 1400, d = new Float32Array(N * 8), b = new THREE.InstancedInterleavedBuffer(d, 8); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; const m = new THREE.Mesh(g, k.mat({ vs: ROOK_VS, fs: ROOK_FS, blend: true })); m.frustumCulled = false; m.renderOrder = 80; k.scene.add(m); this.rook = { m, g, b, d };
    const vg = new THREE.InstancedBufferGeometry(); vg.setAttribute('position', new THREE.BufferAttribute(meeuw(), 3)); const va = new Float32Array(26 * 4); for (let i = 0; i < va.length; i++) va[i] = Math.random(); for (let i = 0; i < 26; i++) va[i * 4] = Math.floor(i / 9) / 3; vg.setAttribute('iA', new THREE.InstancedBufferAttribute(va, 4)); vg.instanceCount = 26; this.vogels = new THREE.Mesh(vg, k.mat({ vs: VOGEL_VS, fs: MEEUW_FS, u: { uMid: this.uMid }, kant: THREE.DoubleSide })); this.vogels.frustumCulled = false; k.scene.add(this.vogels);
    B.extra.push((dt, fr) => this.teken(dt, fr)); B.schaduwExtra.push(() => this.schaduw());
  }
  /** Het model van dit figuur in de kleren van nu. Is dat pakket nog onderweg, dan zolang het vorige. */
  private model(n: string): number {
    const b = this.B.bieb, st = this.B.wereld.stijl; if (this.nrV !== b.versie || this.nrS !== st) { this.nr.clear(); this.nrV = b.versie; this.nrS = st; } let m = this.nr.get(n); if (m !== undefined) return m;
    const s = modeVan(n, st); if (s && !b.nr.has(`${n}:${s}`)) b.vraag?.(s); m = b.nr.get(n) ?? -1; if (inDeMode(n)) for (let q = s; q > 0; q--) { const k = b.nr.get(`${n}:${q}`); if (k !== undefined) { m = k; break; } } this.nr.set(n, m); return m;
  }
  private zet(E: Emmers, n: string, x: number, y: number, z: number, rot: number, s: number, zaad: number, fase: number, tempo: number, oog: THREE.Vector3 | null) { const d = this.d; d[0] = x; d[1] = y; d[2] = z; d[3] = rot; d[4] = s; d[5] = KLEEDT.has(n) ? zaad % 1 + this.volk : zaad; d[6] = fase; d[7] = tempo; const a = oog ? Math.hypot(x - oog.x, y - oog.y, z - oog.z) : 60; const f = this.fijn * (RUIM[n] ?? 1), m = this.model(n); if (m < 0) return; E.zet(m, a < 21 * f ? 0 : a < 55 * f ? 1 : 2, d, 0); }
  /** Van welk volk de mensen zijn die nu getekend worden. */ private volk = 0;
  private vul(E: Emmers, fr: THREE.Frustum | null, oog: THREE.Vector3 | null) { const el = this.B.elders; if (el) { this.volk = this.B.wijd!.bij(this.B.kijk.x, this.B.kijk.z, 400)?.stad.volk ?? 0; this.vulStraat(el, E, fr, oog); } this.volk = this.B.stad.volk; this.vulStraat(this.s, E, fr, oog); }
  private vulStraat(S: Straat, E: Emmers, fr: THREE.Frustum | null, oog: THREE.Vector3 | null) {
    const vlag = vlagVan(S.huis), t = this.B.tijd, bol = new THREE.Sphere(new THREE.Vector3(), 3), zicht = (x: number, y: number, z: number, r = 2) => { if (!fr) return true; bol.center.set(x, y + 1, z); bol.radius = r; return fr.intersectsSphere(bol); }, ver = 260 * this.B.q.lod;
    for (const l of S.lopers) { if (oog && Math.hypot(l.x - oog.x, l.y - oog.y, l.z - oog.z) > ver * 1.6) continue; const c = Math.cos(l.rot), s = Math.sin(l.rot); if (!zicht(l.x, l.y, l.z, l.soort === 'mens' ? 2 : 14)) continue; if (l.soort === 'mens') this.zet(E, l.figuur, l.x, l.y, l.z, l.rot, l.schaal, l.zaad, l.fase, l.tempo < .02 ? l.praat > 0 ? -1.6 - l.praat : 0 : l.tempo, oog); else if (l.soort === 'kar') { const voor = 4.3; this.zet(E, 'trekpaard', l.x + s * voor, l.y, l.z + c * voor, l.rot, 1, l.zaad, l.fase * STAP, .7, oog); this.zet(E, 'kar', l.x, l.y, l.z, l.rot, 1, l.zaad, 0, ROL(l.fase), oog); if (l.lading) this.zet(E, 'lading' + l.lading, l.x, l.y, l.z, l.rot, 1, l.zaad, 0, 999, oog); this.zet(E, 'man', l.x + s * voor + c * 1.1, l.y, l.z + c * voor - s * 1.1, l.rot, 1, l.zaad, l.fase, 1, oog); } else if (l.soort === 'koets') { for (const e of [1, -1]) this.zet(E, 'trekpaard', l.x + s * 4.35 + c * e * .54, l.y, l.z + c * 4.35 - s * e * .54, l.rot, 1.04, (l.zaad + e * .013 + 1) % 1, l.fase * DRAF + e * .5, .9, oog); this.zet(E, 'koets', l.x, l.y, l.z, l.rot, 1, l.zaad, 0, ROL(l.fase), oog); } else if (l.soort === 'stoet') this.stoet(S, l, E, oog, vlag); else this.rijtje(S, l, 0, l.aantal, E, oog, vlag); }
    if (S.kamp && (!oog || Math.hypot(S.kamp.x - oog.x, S.kamp.z - oog.z) < 1400)) for (const q of S.kamp.delen) if (zicht(q.x, q.y, q.z, 8)) this.zet(E, q.m, q.x, q.y, q.z, q.rot, q.s, q.zaad, 0, 999, oog);
    for (const p of S.kamp ? [...S.staanders, ...S.kamp.mannen] : S.staanders) if (zicht(p.x, p.y, p.z) && (!oog || Math.hypot(p.x - oog.x, p.z - oog.z) < ver)) if (p.dans) this.dans(S, p, t, E, oog); else this.zet(E, p.figuur, p.x, p.y, p.z, p.rot, p.schaal, p.zaad, p.actief === 1 ? t * (2.7 + p.zaad * .8) + p.zaad * 99 : 0, p.actief === 1 ? -1 : p.actief === 3 ? -4 : p.actief ? -2.6 : 0, oog);
    for (const a of S.dieren) if (zicht(a.x, a.y, a.z, 3) && (!oog || Math.hypot(a.x - oog.x, a.z - oog.z) < ver)) { const u = t * .05 + a.zaad * 40, x = a.x + Math.sin(u) * a.r, z = a.z + Math.cos(u * .8) * a.r, dx = Math.cos(u), dz = -Math.sin(u * .8) * .8; this.zet(E, a.soort, x, S.w.kaart.hoogte(x, z), z, Math.atan2(dx, dz), 1, a.zaad, t * 1.4 + a.zaad * 9, .25, oog); }
    for (const b of S.boten) { if (!zicht(b.x, 4, b.z, b.soort === 'kogge' ? 24 : 9)) continue; const y = Math.sin(t * .9 + b.zaad * 9) * .06; this.zet(E, b.soort, b.x, y + (b.soort === 'sloep' ? .1 : 0), b.z, b.rot, b.soort === 'kogge' ? .86 : 1, b.zaad % 1, 0, 999, oog); if (b.soort === 'sloep') this.zet(E, 'man', b.x, y - .35, b.z, b.rot, 1, b.zaad % 1, t * 1.6, .7, oog); }
  }
  /** Soldaten twee aan twee, over dezelfde straat als wie vooroploopt. */
  private rijtje(S: Straat, l: Loper, terug: number, n: number, E: Emmers, oog: THREE.Vector3 | null, vlag: number) { for (let i = 0; i < n; i++) { const q = S.achter(l, terug + Math.floor(i / 2) * 1.5, (i % 2 - .5) * 1.25); if (!q) continue; this.zet(E, 'soldaat', q.x, q.y, q.z, q.rot, 1, S.zaad(i), l.fase + (i % 2) * .15, 1, oog); if (i === 0) this.zet(E, 'banier', q.x + Math.cos(q.rot) * 1.4, q.y, q.z - Math.sin(q.rot) * 1.4, q.rot, .72, l.zaad, 0, vlag, oog); } }
  /** Een optocht: vaandels voorop, dan de kar, dan wie meeloopt. */
  private stoet(S: Straat, l: Loper, E: Emmers, oog: THREE.Vector3 | null, vlag: number) {
    const voor = l.wat === 'pest' ? 0 : 5; if (l.wat === 'rouw') for (const e of [-1, 1]) { const q = S.achter(l, 0, e * .9); if (q) { this.zet(E, 'monnik', q.x, q.y, q.z, q.rot, 1, (l.zaad + e * .1 + 1) % 1, l.fase * 1.15, .8, oog); this.zet(E, 'd-rouw', q.x + Math.cos(q.rot) * e * .42, q.y + .3, q.z - Math.sin(q.rot) * e * .42, q.rot, .62, .5, 0, 999, oog); } } if (l.wat === 'zege') this.rijtje(S, l, 0, 6, E, oog, vlag);
    const p = S.achter(l, voor + 1), k = S.achter(l, voor + 5.3); if (p) { this.zet(E, 'trekpaard', p.x, p.y, p.z, p.rot, 1, l.wat === 'zege' ? l.zaad : .97, l.fase * STAP, .6, oog); this.zet(E, l.wat === 'rouw' ? 'edelman' : 'man', p.x + Math.cos(p.rot) * 1.1, p.y, p.z - Math.sin(p.rot) * 1.1, p.rot, 1, (l.zaad * 7) % 1, l.fase, .9, oog); } if (k) { this.zet(E, 'kar', k.x, k.y, k.z, k.rot, 1, l.zaad, 0, ROL(l.fase), oog); if (l.wat === 'zege') this.zet(E, 'lading3', k.x, k.y, k.z, k.rot, 1, l.zaad, 0, 999, oog); else this.zet(E, 'd-baar', k.x, k.y + .78, k.z, k.rot, 1, .5, 0, 999, oog); }
    if (l.wat === 'zege') { this.rijtje(S, l, voor + 9, l.aantal, E, oog, vlag); return; } const F = l.wat === 'rouw' ? ROUWERS : ['monnik', 'monnik']; for (let i = 0; i < l.aantal; i++) { const q = S.achter(l, voor + 9 + Math.floor(i / 2) * 1.35, (i % 2 - .5) * 1.2 + Math.sin(i * 2.3) * .15), n = F[i % F.length]; if (q) this.zet(E, n, q.x, q.y, q.z, q.rot, 1, (l.zaad + i * .137) % 1, l.fase * 1.2 + i * 1.7, .8, oog); }
  }
  /** Rond de meiboom: hand in hand in een kring, en af en toe de andere kant op. */
  private dans(S: Straat, p: Staander, t: number, E: Emmers, oog: THREE.Vector3 | null) { const d = p.dans!, T = 14, u = t % (T * 2), h = (u < T ? u : T * 2 - u) * .36, e = u < T ? 1 : -1, a = d.a + h, x = d.x + Math.sin(a) * d.r, z = d.z + Math.cos(a) * d.r; this.zet(E, p.figuur, x, S.w.kaart.hoogte(x, z) + .06 + Math.abs(Math.sin(t * 5 + p.zaad * 2)) * .05, z, a + e * Math.PI / 2, p.schaal, p.zaad, h * d.r * PASMAAT * 1.1 * e + p.zaad * 9, .9, oog); }
  /** Schuift alle ritten mee. */
  private volgRitten(dt: number) {
    const v = this.v; if (!v) return; const r = v.rijk, oog = this.B.k.cam.position, R = this.ritten, er = new Set<number>(); for (const k of r.h.konvooien) {
      er.add(k.id); const p = r.h.nu(k); let q = R.get(k.id); if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 420) { q = { k, x: p.x, y: 0, z: p.z, rot: p.rot, fase: 0 }; R.set(k.id, q); } q.k = k; const f = 1 - Math.exp(-dt * 7), dx = (p.x - q.x) * f, dz = (p.z - q.z) * f; q.x += dx; q.z += dz; q.fase += Math.hypot(dx, dz) * PASMAAT; let d = p.rot - q.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); q.rot += d * (1 - Math.exp(-dt * 4)); if (Math.hypot(q.x - oog.x, q.y - oog.y, q.z - oog.z) < 7000) q.y = k.zee ? 0 : grondY(v, q.x, q.z); }
    for (const id of R.keys()) if (!er.has(id)) R.delete(id); this.wrakken = r.h.geroofd.filter(g => r.w.tel - g.tel < 900);
  }
  /** Schuift alle mensen met een ambt mee. */
  private volgMensen(dt: number) {
    const v = this.v; if (!v) return; const a = v.rijk.a, M = this.mensen, oog = this.B.k.cam.position; if (M.size !== a.lijst.length || a.versie !== this.mensV) { this.mensV = a.versie; const er = new Set(a.lijst.map(p => p.id)); for (const id of M.keys()) if (!er.has(id)) M.delete(id); }
    for (const p of a.lijst) { const q = a.plek(p); let m = M.get(p.id); if (!m || Math.hypot(m.x - q.x, m.z - q.z) > 420) { m = { p, x: q.x, y: 0, z: q.z, rot: q.rot, fase: p.id, loopt: q.loopt, zee: q.zee, boord: false }; M.set(p.id, m); } m.p = p; m.zee = q.zee; m.boord = q.zee && p.leger !== undefined && !p.reis; const f = 1 - Math.exp(-dt * 7), dx = (q.x - m.x) * f, dz = (q.z - m.z) * f, st = Math.hypot(dx, dz); m.x += dx; m.z += dz; m.loopt = q.loopt || st > dt * 1.2; m.fase += st * 1.15; const wil = st > dt * 1.2 ? Math.atan2(dx, dz) : q.rot, d = Math.atan2(Math.sin(wil - m.rot), Math.cos(wil - m.rot)); m.rot += d * (1 - Math.exp(-dt * 4)); if (Math.hypot(m.x - oog.x, m.z - oog.z) < 3000) m.y = q.zee ? 0 : grondY(v, m.x, m.z); }
  }
  private mensV = -1;
  /** Te voet als ze ergens werken; wie over land reist zit te paard en wordt bij de legers getekend. */
  private vulMensen(E: Emmers, fr: THREE.Frustum | null, oog: THREE.Vector3 | null) {
    const bol = new THREE.Sphere(new THREE.Vector3(), 2), mid = this.B.kijk, t = this.B.tijd; for (const m of this.mensen.values()) { if (m.boord || m.p.cel !== undefined || (m.loopt && !m.zee)) continue; if (oog ? Math.hypot(m.x - oog.x, m.y - oog.y, m.z - oog.z) > (m.zee ? 2600 : 420 * this.B.q.lod) : Math.hypot(m.x - mid.x, m.z - mid.z) > 130) continue; if (fr) { bol.center.set(m.x, m.y + 1, m.z); bol.radius = m.zee ? 16 : 2; if (!fr.intersectsSphere(bol)) continue; } const zaad = (m.p.id * .377) % 1; if (m.zee) { this.zet(E, 'kogge', m.x, Math.sin(t * .9 + zaad * 9) * .06, m.z, m.rot, .62, zaad, 0, 999, oog); continue; } const A = m.p.ambt; this.zet(E, A === 'priester' || A === 'geleerde' || A === 'heelmeester' ? m.p.vrouw ? 'vrouw' : 'monnik' : A === 'aanvoerder' ? 'soldaat' : m.p.vrouw ? 'edelvrouw' : 'edelman', m.x, m.y, m.z, m.rot, 1.03, A === 'aanvoerder' ? soldaatZaad(.3, m.p.id) : zaad, zaad * 6, 0, oog); }
  }
  /** Wie er op dit punt staat of voorbijkomt. */
  mens(p: { x: number; z: number }, r: number): Mens | null { let best: Mens | null = null, bd = r; for (const m of this.mensen.values()) if (!m.boord && m.p.cel === undefined) { const d = Math.hypot(m.x - p.x, m.z - p.z) - (m.zee ? 7 : m.loopt ? .8 : 0); if (d < bd) { bd = d; best = m; } } return best; }
  private vulRitten(E: Emmers, fr: THREE.Frustum | null, oog: THREE.Vector3 | null) {
    const wijd = oog ? Math.min(2600, 600 + Math.max(0, oog.y - this.B.terrein.kaart.hoogte(oog.x, oog.z)) * 12) : 0; /* tussen de huizen zie je geen wagen op drie kilometer */
    const t = this.B.tijd, bol = new THREE.Sphere(), mid = this.B.kijk; for (const q of this.ritten.values()) {
      const { k } = q, af = oog ? Math.hypot(q.x - oog.x, q.y - oog.y, q.z - oog.z) : 0; if (oog ? af > (k.zee ? 7500 : wijd) : Math.hypot(q.x - mid.x, q.z - mid.z) > 130) continue; if (fr) { bol.center.set(q.x, q.y + 2, q.z); bol.radius = k.zee ? 24 : 9; if (!fr.intersectsSphere(bol)) continue; } const zaad = (k.id * .377) % 1;
      if (k.zee) { const n = Math.min(4, k.schepen ?? 1), c = Math.cos(q.rot), s = Math.sin(q.rot), g = k.soort === 'verre' ? 1.12 : .86; /* een vloot vaart schuin achter elkaar */ for (let i = 0; i < n; i++) { const a = -i * 27, b = i % 2 ? 11 : i ? -11 : 0; this.zet(E, 'kogge', q.x + s * a + c * b, Math.sin(t * .9 + (zaad + i * .31) * 9) * .06, q.z + c * a - s * b, q.rot, g, (zaad + i * .23) % 1, 0, 999, oog); } continue; }
      const c = Math.cos(q.rot), s = Math.sin(q.rot), voor = 4.3, loopt = k.wacht > 0 ? 0 : 1; this.zet(E, 'trekpaard', q.x + s * voor, q.y, q.z + c * voor, q.rot, 1, zaad, loopt ? q.fase * STAP : zaad * 6, loopt ? .7 : 0, oog); this.zet(E, 'kar', q.x, q.y, q.z, q.rot, 1, zaad, 0, ROL(q.fase), oog); if (k.n || k.goud >= 1) this.zet(E, 'lading' + (k.n && k.g ? OPKAR[k.g as Waar] ?? 3 : 3), q.x, q.y, q.z, q.rot, 1, zaad, 0, 999, oog);
      if (af < 640) this.zet(E, 'man', q.x + s * voor + c * 1.1, q.y, q.z + c * voor - s * 1.1, q.rot, 1, zaad, loopt ? q.fase : zaad * 6, loopt, oog); if (af < 420 && (k.goud > 40 || k.soort === 'proviand')) for (const m of [1, -1]) this.zet(E, 'soldaat', q.x - s * 3.4 + c * m * 1.2, q.y, q.z - c * 3.4 - s * m * 1.2, q.rot, 1, soldaatZaad(.3, m + 2), loopt ? q.fase + m : zaad, loopt, oog);
    }
    if (this.v) for (const w of this.wrakken) { const y = this.v.C.kaart.hoogte(w.x, w.z); if (y > 1 && (!oog || Math.hypot(w.x - oog.x, w.z - oog.z) < 1500)) this.zet(E, 'kar', w.x + 3, y - .25, w.z + 2, w.tel % 6.28, 1, .3, 0, 999, oog); }
  }
  /** De rit onder dit punt op de grond. */
  rit(p: { x: number; z: number }, r: number): Rit | null { let best: Rit | null = null, bd = 1e9; for (const q of this.ritten.values()) { const d = Math.hypot(q.x - p.x, q.z - p.z) - (q.k.zee ? 9 : 4.5); if (d < r && d < bd) { bd = d; best = q; } } return best; }
  /** Tijdens een slag om de eigen stad zit iedereen binnen. */ binnen = false;
  private teken(dt: number, fr: THREE.Frustum) {
    const B = this.B, oog = B.k.cam.position; this.volgRitten(dt); this.volgMensen(dt); this.E.begin(); if (this.binnen) { this.E.eind(); return; } this.volk = B.stad.volk; if (oog.y - (this.v ? grondY(this.v, oog.x, oog.z) : B.terrein.kaart.hoogte(oog.x, oog.z)) < 420 * B.q.lod) this.vul(this.E, fr, oog); else for (const b of this.s.boten) if (b.soort !== 'sloep') this.zet(this.E, b.soort, b.x, 0, b.z, b.rot, .86, b.zaad % 1, 0, 999, oog); this.vulRitten(this.E, fr, oog); this.vulMensen(this.E, fr, oog); if (this.v) for (const id of this.v.rijk.z.vuren.keys()) { const g = B.wereld.gebouwen.get(id); if (!g || Math.hypot(g.x - oog.x, g.z - oog.z) > 2600) continue; for (let i = 0; i < 4; i++) { const x = g.x + Math.sin(g.rot + i * 1.571) * 2.1, z = g.z + Math.cos(g.rot + i * 1.571) * 2.1; this.zet(this.E, 'fakkel', x, B.bouwhoogte(x, z) - 3.4, z, i, 2.6, .5, 0, 999, null); } } this.E.eind();
    const kil = !!B.stad.taf?.T.houtop, sl = `${kil}|${B.stad.rookVersie}|${Math.round(oog.x / 40)}|${Math.round(oog.z / 40)}|${B.stad.vast.versie}|${this.wrakken.map(q => q.tel).join()}|${this.v ? [...this.v.rijk.z.vuren.keys()].join() : ''}`; if (sl !== this.rookSleutel) { this.rookSleutel = sl; const max = Math.floor(1400 / 5 * B.q.rook * .6), l = B.stad.rook.filter(r => !kil || r.s > 1 || r.id % 4 === 0).map(r => ({ r, d: Math.hypot(r.x - oog.x, r.z - oog.z) })).filter(q => q.d < 1300).sort((a, b) => a.d / a.r.s - b.d / b.r.s).slice(0, max); let n = 0; const D = this.rook.d, zet = (x: number, y: number, z: number, s: number, donker: number, id: number, m: number) => { for (let i = 0; i < m && n < 1390; i++) { D.set([x, y, z, s, i / m + (id * .37) % 1, donker, (id * .73) % 1, 0], n * 8); n++; } }; if (!B.legers) for (const g of B.wereld.gebouwen.values()) if (g.staat === 'brand') zet(g.x, g.y + 5, g.z, 3.4, 1, g.id, 10); for (const id of this.v?.rijk.z.vuren.keys() ?? []) { const g = B.wereld.gebouwen.get(id); if (g) zet(g.x, B.bouwhoogte(g.x + Math.sin(g.rot) * 2.1, g.z + Math.cos(g.rot) * 2.1), g.z, 2.6, .8, g.id, 14); } for (const g of this.wrakken) if (Math.hypot(g.x - oog.x, g.z - oog.z) < 2600) zet(g.x, Math.max(1, this.v!.C.kaart.hoogte(g.x, g.z)) + 1.5, g.z, 2, .85, g.tel % 97, 8); for (const q of l) zet(q.r.x, q.r.y, q.r.z, q.r.s, .08, q.r.id, q.d < 420 ? 6 : 3); this.rook.g.instanceCount = n; this.rook.b.needsUpdate = true; }
    const c = B.kijk; this.uMid.value.set(c.x, B.terrein.kaart.hoogte(c.x, c.z), c.z, 0); this.vogels.visible = DRUKTE(B.wereld.uur) > .5 && B.afstand < 700;
  }
  private schaduw() { this.Es.begin(); if (!this.binnen) { this.vul(this.Es, null, null); this.vulRitten(this.Es, null, null); this.vulMensen(this.Es, null, null); } this.Es.eind(); }
  /** Welke loper staat het dichtst bij dit punt op de grond? */
  bij(p: { x: number; z: number }, r: number) { let best = null, bd = r; for (const l of this.B.elders ? [...this.s.lopers, ...this.B.elders.lopers] : this.s.lopers) { const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < bd) { bd = d; best = l; } } return best; }
}

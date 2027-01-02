import * as THREE from 'three';
import type { Eenheid } from '../core/eenheden';
import { DT, Fx, Man, Partij, ROMP, Slag, Vendel } from '../simulatie/slag/slag';
import type { Beeld } from './beeld';
import { Bieb, Emmers, STAP_I, strijdMaterialen } from './bieb';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';
import { DOET, HOUDING, UITERLIJK } from './strijd';

// ════════════════════════════════════════════════════════════════════════════════════
// DE SLAG IN BEELD: figuren, tuig, schepen, projectielen, rook en vuur
// De slag rekent tien keer per seconde; alles hier schuift daar vloeiend tussen. Drie extra
// tekenopdrachten dragen de sfeer: vlakken op de grond (schaduw, ringen, kielzog) en deeltjes.
// ════════════════════════════════════════════════════════════════════════════════════

/** Tweede kleur van elk huis, voor kruisen, banen en schilden. */
export const TWEEDE = ['#ead9a0', '#ece5d6', '#ece5d6', '#dcc47c', '#ecdfc4', '#f0e6cf'];
export const lineair = (h: string) => { const f = (i: number) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2); return new THREE.Vector3(f(1), f(3), f(5)); };
export const LAAT = 45; // zo lang blijft een gevallene liggen

const VLAK_VS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uKleur[6]; out vec2 vU; out vec3 vW; flat out vec4 vB; flat out vec3 vK;
void main() { float c = cos(iA.w), s = sin(iA.w); vec2 q = position.xz * iB.xy; vW = iA.xyz + vec3(c * q.x + s * q.y, 0., -s * q.x + c * q.y); vU = position.xz; vB = iB; vK = uKleur[int(iB.w + .01) - (int(iB.w + .01) / 10) * 10]; vec3 p = vW; p.y += distance(p, uOog) * .0022; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
// iB.z = sterkte, iB.w = soort*10 + kleur; soort 0 schaduw, 1 ring, 2 kielzog, 3 brede veroverkring.
const VLAK_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec2 vU; in vec3 vW; flat in vec4 vB; flat in vec3 vK; out vec4 uit;
void main() { int s = int(vB.w + .01) / 10; float r = length(vU), a = 0.; vec3 k = vec3(0.);
  if (s == 0) { a = smoothstep(1., .25, r) * vB.z; uit = vec4(uitvoer(nevel(uHemel * .02, vW)).rgb, a); return; }
  if (s == 1) { float d = abs(r - .86), w = fwidth(r); a = (smoothstep(.09 + w, .05, d) + .16 * step(r, .86)) * vB.z; }
  else if (s == 2) { float n = texture(uRuis, vW.xz / 7.3 + vec2(0., uTijd.x * .03)).r, m = texture(uRuis, vW.zx / 2.9).g, z = vU.y, x = abs(vU.x), boeg = smoothstep(1., .72, z), v = mix(.95, .3, smoothstep(-1., .9, z)); a = (smoothstep(.3, .0, abs(x - v * .8)) * .8 + smoothstep(v * .8, 0., x) * smoothstep(.25, -.45, z) * .75) * boeg * smoothstep(-1., -.35, z) * smoothstep(.32, .7, n * .6 + m * .5) * vB.z; uit = uitvoer(nevel(vec3(.8) * (uZonKl * .3 + uHemel * .8), vW)); uit.a = a; if (a < .01) discard; return; }
  else if (s == 4) { float w = fwidth(r); a = (smoothstep(w * 2.6, w * 1.2, abs(r - .96)) + .07 * step(r, .96)) * vB.z; }
  else { float w = fwidth(r) * 1.5, h = atan(vU.x, vU.y) * 14.; a = (smoothstep(.02 + w, .008, abs(r - .97)) * (.55 + .45 * step(0., sin(h + uTijd.x))) + .06 * step(r, .97)) * vB.z; }
  if (a < .01) discard; k = vK;
#if HDR == 1
  uit = uitvoer(k * 1.4);
#else
  uit = vec4(pow(k, vec3(.4545)), 1.);
#endif
  uit.a = a; }`;
const DEEL_VS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 aP; in vec4 aV; in vec4 aK; in vec4 aS; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uKlok; out vec2 vU; out vec3 vW; flat out vec4 vK; flat out vec3 vS;
void main() { float t = uKlok.x - aP.w, u = t / aV.w; vU = position.xy; vK = aK; vS = vec3(aS.z, fract(aP.w * 7.31 + aP.x), clamp(u, 0., 1.)); if (u < 0. || u > 1.) { gl_Position = vec4(2., 2., 2., 1.); vW = vec3(0.); return; }
  float rem = aS.w > .5 ? .25 : 1.9, w = (1. - exp(-rem * t)) / rem; vec3 c = aP.xyz + aV.xyz * w; c.y -= aS.w * .5 * 9.8 * t * t; if (aS.w < .5) c.xz += uKlok.yz * t * (.4 + u); float s = mix(aS.x, aS.y, sqrt(u)); vec3 rx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), ry = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float a = aS.z > 3.5 ? (vS.y - .5) * .5 : vS.y * 40. + t * (aS.w > .5 ? 7. : .5) * (vS.y - .5); vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; if (aS.z > 3.5) p = vec2(p.x, p.y * 1.4 + .9); vW = c + (rx * p.x + ry * p.y) * s; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
// Soort 0 = rook en stof, 1 = vuur (telt licht op), 2 = brok, 3 = druppels, 4 = een likkende vlam die rechtop blijft staan.
const DEEL_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec2 vU; in vec3 vW; flat in vec4 vK; flat in vec3 vS; out vec4 uit;
void main() { float r = dot(vU, vU), u = vS.z; if (r > 1. && vS.x < 3.5) discard; float n = texture(uRuis, vU * .17 + vS.y).r;
  if (vS.x < .5) { float a = (1. - r) * smoothstep(.18, .72, n + .3 * (1. - r)) * vK.a * smoothstep(0., .06, u) * (1. - u) * (1. - u * .5); vec3 k = vK.rgb * (uZonKl * (.2 + .12 * vU.y) + uHemel * .75); uit = vec4(uitvoer(nevel(k, vW)).rgb * a, a); }
  else if (vS.x < 1.5) { float a = smoothstep(1., .1, r + (n - .5) * 1.1 + u * .5) * smoothstep(1., .45, r) * vK.a * (1. - u); vec3 k = mix(vK.rgb, vec3(1., .9, .55), smoothstep(.5, 0., r) * (1. - u)) * a * 3.2; 
#if HDR == 1
    uit = vec4(uitvoer(k).rgb * a, a * .9); // in samengedrukt licht loopt optellen uit de hand, dus dekken in plaats van optellen
#else
    uit = vec4(uitvoer(k).rgb * a, a * .25);
#endif
  }
  else if (vS.x < 2.5) { if (max(abs(vU.x) * 1.3, abs(vU.y)) > .8) discard; uit = uitvoer(nevel(vK.rgb * (uZonKl * .3 + uHemel * .6), vW)); }
  else if (vS.x > 3.5) { float y = vU.y * .5 + .5, n1 = texture(uRuis, vec2(vU.x * .1 + vS.y * 3.7, vU.y * .12 - uTijd.x * .42 + vS.y)).r - .5, n2 = texture(uRuis, vec2(vU.x * .24 - vS.y, vU.y * .26 - uTijd.x * .8)).g - .5, x = vU.x + (n1 * 1.5 + n2 * .7) * (.25 + y), w = .8 * smoothstep(-.1, .3, y) * pow(max(0., 1. - y), .62) + .03, f = 1.15 - abs(x) / w * 1.1 + (n1 + n2) * 2.2 - y * .5, v = smoothstep(0., .55, f) * smoothstep(0., .18, u) * (1. - smoothstep(.35, 1., u)) * smoothstep(1., .75, abs(vU.x)) * smoothstep(0., .14, y); if (v < .01) discard; vec3 k = mix(vec3(.55, .045, .006), mix(vec3(.95, .2, .018), vec3(1., .56, .13), smoothstep(.7, 1.5, f - y * .5)), smoothstep(.1, .75, f));
#if defined(ULTRA)
    k *= vec3(1.3, 1.95, .5); k.g = min(k.g, k.r * .62); // de filmkorrel trekt oranje naar roze; dit houdt de vlam geel
#elif HDR == 1
    k *= vec3(1.1, 1.4, .6); k.g = min(k.g, k.r * .6);
#endif
    uit = vec4(uitvoer(k * mix(1.35, .62, uTijd.z)).rgb * v * vK.a, v * vK.a * .8); }
  else { float a = smoothstep(1., .2, r) * vK.a * (1. - u * u); uit = vec4(uitvoer(nevel(vK.rgb * (uZonKl * .28 + uHemel * .8), vW)).rgb * a, a); } }`;

/** Vlakken op de grond: schaduwvlekken, kiesringen en kielzog, samen in één tekenopdracht. */
export class Vlakken {
  private g = new THREE.InstancedBufferGeometry(); private b: THREE.InstancedInterleavedBuffer; private d: Float32Array; private n = 0; private mesh: THREE.Mesh;
  constructor(k: Beeld['k'], kleuren: THREE.Vector3[], readonly max: number, /** Door bomen en heuvels heen te zien. */ boven = false) { const g = this.g, d = this.d = new Float32Array(max * 8), b = this.b = new THREE.InstancedInterleavedBuffer(d, 8); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; const vm = k.mat({ vs: VLAK_VS, fs: VLAK_FS, blend: true, u: { uKleur: { value: kleuren } }, offset: -4 }), mesh = this.mesh = new THREE.Mesh(g, vm); mesh.frustumCulled = false; mesh.renderOrder = boven ? 74 : 62; if (boven) vm.depthTest = false; k.scene.add(mesh); }
  begin() { this.n = 0; }
  zet(x: number, y: number, z: number, rot: number, b: number, l: number, kracht: number, soort: number, kleur: number) { if (this.n >= this.max) return; const o = this.n++ * 8, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = rot; d[o + 4] = b; d[o + 5] = l; d[o + 6] = kracht; d[o + 7] = soort * 10 + kleur; }
  weg() { this.mesh.parent?.remove(this.mesh); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
  eind() { this.g.instanceCount = this.n; this.b.clearUpdateRanges(); this.b.addUpdateRange(0, this.n * 8); this.b.needsUpdate = true; }
}
/** Rondlopend vat met deeltjes; de videokaart rekent hun baan uit. */
export class Deeltjes {
  private geo = new THREE.InstancedBufferGeometry(); private buf: THREE.InstancedInterleavedBuffer; private d: Float32Array; private i = 0; /** Plek van de volgende vlam, als die een eigen deel van het vat hebben. */ private j: number; private van = 1e9; private tot = 0; klok = 0; readonly uKlok = { value: new THREE.Vector4() }; readonly mesh: THREE.Mesh;
  /** `rook`: zoveel van het vat is voor rook; vuur staat daarachter en wordt dus altijd over de rook heen getekend. */
  constructor(B: Beeld, readonly n: number, private rook = n) {
    this.j = rook; this.d = new Float32Array(n * 16); for (let i = 0; i < n; i++) { this.d[i * 16 + 3] = -1e4; this.d[i * 16 + 7] = 1; } const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.buf = new THREE.InstancedInterleavedBuffer(this.d, 16); this.buf.setUsage(THREE.DynamicDrawUsage); ['aP', 'aV', 'aK', 'aS'].forEach((k, j) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, j * 4))); g.instanceCount = n;
    const m = B.k.mat({ vs: DEEL_VS, fs: DEEL_FS, blend: true, u: { uKlok: this.uKlok } }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation; /* hoe dik de rook is komt boven op de 1 in alfa te staan; effect.ts haalt daar de hoekschaduw weg */ m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 90; B.k.scene.add(this.mesh);
  }
  zet(x: number, y: number, z: number, vx: number, vy: number, vz: number, leef: number, r: number, g: number, b: number, a: number, s0: number, s1: number, soort: number, zwaar = 0, wacht = 0) { const vuur = this.rook < this.n && (soort === 4 || (soort === 1 && s1 < 2)), q = vuur ? this.j : this.i, o = q * 16; this.d.set([x, y, z, this.klok + wacht, vx, vy, vz, leef, r, g, b, a, s0, s1, soort, zwaar], o); this.van = Math.min(this.van, q); this.tot = Math.max(this.tot, q + 1); if (vuur) { if (++this.j >= this.n) this.j = this.rook; } else if (++this.i >= this.rook) this.i = 0; }
  weg() { this.mesh.parent?.remove(this.mesh); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
  stap(dt: number, wx: number, wz: number) { this.klok += dt; this.uKlok.value.set(this.klok, wx, wz, 0); if (this.tot > this.van) { /* three ruimt de stukken zelf op na het versturen; tot die tijd telt elk stuk mee */ if (this.buf.updateRanges.length > 50) { this.buf.clearUpdateRanges(); this.van = 0; this.tot = this.n; } this.buf.addUpdateRange(this.van * 16, (this.tot - this.van) * 16); this.buf.needsUpdate = true; this.van = 1e9; this.tot = 0; } }
}

/** Bemanning rond tuig: plek naast en achter het toestel, en of hij meetrekt. */
const PLOEG: Partial<Record<Eenheid, [number, number, number][]>> = { ram: [[1.75, 1.2, 0], [-1.75, 1.2, 0], [1.75, -1.4, 0], [-1.75, -1.4, 0], [.5, -3.3, 0], [-.5, -3.3, 0]], katapult: [[1.7, .4, -.6], [-1.7, -.6, .8], [.8, -2.6, 0], [-1.6, -2.4, .7]], blijde: [[2.5, -2.4, -.9], [-2.4, -1.4, 1.2], [.9, -4.6, 0], [-1.2, -4.4, .4], [2.3, 1.8, -1.6]], bombarde: [[1.5, -.4, -1.2], [-1.5, .6, 1.4], [.9, -2.8, -.2], [-1.3, -2.4, .3]], veldkanon: [[1.35, -.2, -1.3], [-1.35, .5, 1.4], [.8, -2.5, -.2], [-1.1, -2.2, .3]] };
/** Dek van elk schip: [x, y, z] waar bemanning staat. */
export const DEK: Partial<Record<Eenheid, [number, number, number][]>> = {
  galei: [[.7, 2.42, 11.2], [-.8, 2.42, 11.8], [0, 2.42, 10.4], [.6, 2.5, -12.4], [-.6, 2.5, -11.6], [0, 1.15, 5], [.3, 1.1, -5]], kogge: [[1.5, 5.22, -6.6], [-1.4, 5.22, -8.2], [0, 5.22, -6], [1, 5.22, 8.6], [-1, 5.22, 7.8], [1.2, 1.9, 3], [-1.6, 1.9, -1.4], [0, 1.9, 4.4]], transport: [[1, 4.12, -7.4], [-1.2, 4.12, -8.4], [0, 1.5, -4.4]],
  brander: [[.2, 1.0, -4], [-.4, .95, 2.6]], karveel: [[1.2, 6.12, -10], [-.9, 6.12, -10.8], [1.4, 4.82, -7], [-1.5, 4.82, -6.4], [1.3, 1.85, 2.4], [-1.4, 1.85, 4], [.2, 2.1, 8]], kraak: [[2, 9.52, -13], [-1.8, 9.52, -14.4], [2.6, 7.42, -9], [-2.4, 7.42, -9.6], [1.4, 8.82, 13.6], [-1.6, 8.82, 12.6], [2.6, 3.1, 4], [-2.8, 3.1, 1], [2, 3.1, -3], [-1.4, 3.1, 6]],
  linie: [[2.4, 9.22, -12.4], [-2.2, 9.22, -13.2], [1.6, 10.72, -18.2], [-1.8, 10.72, -19.4], [1.4, 8.72, 14.8], [-1.4, 8.72, 13.8], [2.6, 4.49, 5], [-2.8, 4.41, 2], [2.2, 4.39, -4], [-2.4, 4.64, 8], [.8, 4.41, -6.4], [-1.2, 4.38, -2.6]],
};

export class SlagBeeld {
  private E: Emmers; private Es: Emmers | null = null; /** Silhouetten van wie achter een huis staat, zoals in de oude strategiespellen. */ private Ez: Emmers | null = null; private nr: Record<string, number> = {}; private d = new Float32Array(STAP_I); private u = { x: 0, y: 0, z: 0, rot: 0 }; private vl: Vlakken; readonly deel: Deeltjes; private pijlen: { x: number; y: number; z: number; rot: number; hel: number; t: number; kant: number }[] = []; private pi = 0; private stuk = new Set<number>(); private puin: { x: number; y: number; z: number; rot: number }[] = []; schok = 0; private stofT = 0; private veeg = 0; kies = new Set<number>(); wijs = -1; private alfa = 1; private loopt = true; private rook: number;
  private los: (() => void)[] = []; private inWereld = false;
  /** Haalt alles van deze slag weer uit de wereld; de wereld zelf blijft staan. */
  weg() { for (const f of this.los) f(); this.los = []; if (this.s.w === this.B.wereld) this.B.stad.herstel(); else this.B.wijd?.belegerd(this.s.w, false); }
  constructor(readonly B: Beeld, readonly s: Slag, readonly bieb: Bieb) {
    const k = B.k, P = s.partijen, uHuis = { value: P.flatMap((p: Partij) => [lineair(p.kleur), lineair(TWEEDE[p.huis] ?? '#ece5d6'), new THREE.Vector3(B.volkHuis(p.huis), 0, 0)]) }, m = strijdMaterialen(k, B.tex, bieb, uHuis), mens = new Set<number>(); for (const [n, i] of bieb.nr) { this.nr[n] = i; if (n.startsWith('s-')) mens.add(i); } const kies = (q: number) => mens.has(q) ? 0 : 1; this.E = new Emmers(bieb, k.scene, [m.mens, m.tuig], kies, 1); if (s.t.muren.length) this.Ez = new Emmers(bieb, k.scene, m.schim, kies, .5); if (B.q.stand === 'hoog') this.Es = new Emmers(bieb, k.sch[0], [m.diepteMens, m.diepteTuig], kies);
    this.vl = new Vlakken(k, [new THREE.Vector3(1, .95, .8), new THREE.Vector3(1, .72, .22), new THREE.Vector3(.9, .1, .06), lineair(P[0].kleur), lineair(P[1].kleur), new THREE.Vector3(.35, .85, .3)], 900);
    this.rook = B.q.rook; this.deel = new Deeltjes(B, B.q.stand === 'laag' ? 350 : B.q.stand === 'midden' ? 800 : 1800); this.inWereld = s.w !== B.wereld; const f = (dt: number, fr: THREE.Frustum) => this.teken(dt, fr), g = () => this.schaduw(); B.extra.push(f); if (this.Es) B.schaduwExtra.push(g);
    this.los.push(() => { B.extra = B.extra.filter(q => q !== f); B.schaduwExtra = B.schaduwExtra.filter(q => q !== g); for (const E of [this.E, this.Ez, this.Es]) E?.weg(); this.vl.weg(); this.deel.weg(); for (const q of [m.mens, m.tuig, m.diepteMens, m.diepteTuig, ...m.schim]) q.dispose(); });
  }
  /** `alfa`: hoe ver tussen de vorige en de huidige tel; `loopt`: of de tijd loopt. */
  zetTijd(alfa: number, loopt: boolean) { this.alfa = alfa; this.loopt = loopt; }

  private zet(E: Emmers, n: string, x: number, y: number, z: number, rot: number, a: number, b: number, c: number, e: number, oog: THREE.Vector3 | null, groot = 1) { const d = this.d; d[0] = x; d[1] = y; d[2] = z; d[3] = rot; d[4] = a; d[5] = b; d[6] = c; d[7] = e; const l = oog ? Math.hypot(x - oog.x, y - oog.y, z - oog.z) / (this.B.q.lod * groot) : 40; E.zet(this.nr[n], l < 19 ? 0 : l < 52 ? 1 : 2, d, 0); if (this.Ez && l * this.B.q.lod * groot < 150 && E === this.E && n !== 'pijl' && n !== 'kei') this.Ez.zet(this.nr[n], 2, d, 0); }
  private vlak(x: number, y: number, z: number, rot: number, b: number, l: number, kracht: number, soort: number, kleur: number) { this.vl.zet(x, y, z, rot, b, l, kracht, soort, kleur); }
  /** Wat doet deze figuur, en hoe ver is hij daarin? */
  private daad(m: Man): number {
    const v = m.v, i = m.i, T = DOET, na = m.daadT + this.alfa * DT; if (m.dood >= 0) return T.dood * 2 + Math.min(1, (m.dood + this.alfa * DT) / .8); if (m.daad === 'juich' || (this.s.fase === 'klaar' && v.kant === this.s.winnaar && !v.breuk)) return T.juich * 2; const vrij = Math.min(1, m.loop / Math.max(1, i.snel)), tempo = m.loop > .35 ? Math.max(.34, vrij) : 0, her = m.her - this.alfa * DT;
    if (m.daad === 'slag' && na < .55) return T.slag * 2 + .46 + na / .55 * .53; if (m.daad === 'schiet' && na < .55) return T.schiet * 2 + .52 + na / .55 * .47; const t = m.doel; if (t && t.dood < 0 && this.s.fase === 'strijd') { const D = Math.hypot(t.x - m.x, t.z - m.z); if (D < i.reik + t.i.straal + 1 && her < .5 && tempo < .4) return T.slag * 2 + (1 - Math.max(0, her) / .5) * .46; if (i.schot && D > i.reik + 2 && her < 1.1 && (tempo === 0 || i.klasse === 'ruiter')) return T.schiet * 2 + (1 - Math.max(0, her) / 1.1) * .5; }
    const fel = !v.breuk && (v.gevecht || v.rijd > .8 || (v.prooi !== null && Math.hypot(v.prooi.cx - v.cx, v.prooi.cz - v.cz) < 34)); return (fel && !i.schot ? T.geveld : T.loop) * 2 + tempo;
  }
  private vul(E: Emmers, fr: THREE.Frustum | null, oog: THREE.Vector3 | null, plat: boolean) {
    const s = this.s, u = this.u, f = this.alfa, K = s.w.kaart, B = this.B, bol = new THREE.Sphere(new THREE.Vector3(), 2), ziet = (x: number, y: number, z: number, r: number) => { if (!fr) return Math.hypot(x - B.kijk.x, z - B.kijk.z) < 210; bol.center.set(x, y + 1, z); bol.radius = r; return fr.intersectsSphere(bol); }; const zon = B.k.U.uZon.value as THREE.Vector3, zl = Math.min(2.4, Math.hypot(zon.x, zon.z) / Math.max(.25, zon.y)), zr = Math.atan2(-zon.x, -zon.z), echt = !!this.Es && B.afstand < 160, ver = B.q.stand === 'laag' ? 330 : 700, klaar = s.fase === 'klaar';
    const vaan = Math.atan2(-s.wind.z, s.wind.x);
    for (const v of s.vendels) {
      const U = UITERLIJK[v.soort], i = v.i, code = U.houding * 2 + v.kant; if (i.zee) { this.schip(E, v, ziet, oog, plat); continue; }
      const gekozen = this.kies.has(v.id), wijst = this.wijs === v.id, ruiter = i.klasse === 'ruiter'; let drager: Man | null = null;
      for (const m of v.man) {
        if (m.weg || m.aanBoord || m.dood > LAAT) continue; Slag.tussen(m, f, u); let y = u.y; if (m.dood > LAAT - 8) y -= (m.dood - LAAT + 8) * .09; if (m.dood < 0 && !drager) drager = m; if (!ziet(u.x, y, u.z, U.mens ? 2.4 : 6)) continue;
        if (U.mens) {
          const l = oog ? Math.hypot(u.x - oog.x, y - oog.y, u.z - oog.z) : 0; if (l > ver * 1.4) continue; this.zet(E, U.model, u.x, y, u.z, u.rot, 1 + (m.zaad - .5) * .07, code + m.zaad * .98, m.fase + m.loop * DT * (f - 1) * (ruiter ? 1.15 : 2.3), this.daad(m), oog, ruiter ? 1.25 : 1);
          if (plat) { if (m.dood < 0) { const h = ruiter ? 2.3 : 1.75, L = echt ? (ruiter ? 1.5 : .55) : h * zl * .55; if (!echt) this.vlak(u.x + Math.sin(zr) * L * .8, y + .06, u.z + Math.cos(zr) * L * .8, zr, ruiter ? .75 : .42, L, .5, 0, 0); this.vlak(u.x, y + .05, u.z, u.rot, ruiter ? .7 : .5, ruiter ? 1.5 : .5, .42, 0, 0); if ((gekozen || wijst) && !m.op) this.vlak(u.x, y + .1, u.z, 0, ruiter ? 1.25 : .74, ruiter ? 1.25 : .74, gekozen ? .95 : .6, 1, v.kant === s.speler || s.speler === null ? 0 : 2); } else if (m.dood > .5) this.vlak(u.x, y + .06, u.z, u.rot, ruiter ? 1.4 : .75, ruiter ? 1.5 : 1, .4 * Math.min(1, m.dood - .5), 0, 0); }
        } else {
          const sinds = i.herlaad - m.her + f * DT, dood = m.dood >= 0; let h = 0, terug = 0; if (!dood) switch (v.soort) { case 'katapult': case 'blijde': { const top = v.soort === 'blijde' ? 2.3 : 1.45, op = v.soort === 'blijde' ? .5 : .2; h = sinds < 0 ? 0 : sinds < op ? top * (sinds / op) ** 2 : sinds < op + .8 ? top + Math.sin((sinds - op) * 9) * .12 * (op + .8 - sinds) : top * (1 - Math.min(1, (sinds - op - .8) / (i.herlaad * .7 - op - .8))); if (s.fase === 'opstelling') h = 0; break; } case 'ram': h = m.daad === 'slag' && m.daadT < .9 ? 1.15 * Math.sin(Math.min(1, m.daadT / .16) * 1.57) * (1 - Math.max(0, m.daadT - .16) / .74) : m.her < .7 && v.orde.s === 'breek' && m.loop < .2 ? -(1 - Math.max(0, m.her) / .7) * .8 : 0; break; case 'bombarde': case 'veldkanon': terug = sinds < 1.6 && sinds > 0 && m.daad !== 'loop' && s.fase !== 'opstelling' ? .55 * Math.min(1, sinds / .08) * (1 - sinds / 1.6) : 0; break; }
          const si = Math.sin(u.rot), co = Math.cos(u.rot); this.zet(E, U.model, u.x - si * terug, y - (dood ? Math.min(.5, m.dood * .3) : 0), u.z - co * terug, u.rot, dood ? 1 : (1 - m.hp / i.hp) * .75, v.kant + m.zaad * .98, h, m.fase, oog, 3); if (plat) { this.vlak(u.x, y + .06, u.z, u.rot, 2.1, v.soort === 'blijde' ? 4.2 : 3, .45, 0, 0); if (gekozen || wijst) this.vlak(u.x, y + .14, u.z, 0, i.straal * 1.5 + .8, i.straal * 1.5 + .8, gekozen ? .95 : .6, 1, v.kant === s.speler || s.speler === null ? 0 : 2); }
          if (oog && Math.hypot(u.x - oog.x, u.z - oog.z) < 210 * B.q.lod) PLOEG[v.soort]!.forEach(([lx, lz, r], q) => { const x = u.x + lx * co + lz * si, z = u.z - lx * si + lz * co, z0 = (m.zaad + q * .377) % 1; this.zet(E, 's-knecht', x, Math.max(K.hoogte(x, z), y - 1), z, u.rot + (m.loop > .2 ? 0 : r), 1, HOUDING.vrij * 2 + v.kant + z0 * .98, m.fase * 2.3 + q, dood ? DOET.dood * 2 + Math.min(1, Math.max(0, m.dood - q * .12) / .7) : klaar && v.kant === s.winnaar ? DOET.juich * 2 : m.loop > .2 ? .55 : (sinds > .3 && sinds < i.herlaad * .8 && s.fase === 'strijd' && q < 2) ? DOET.slag * 2 + (s.klok * .9 + q * .4) % 1 : 0, oog); });
        }
      }
      if (drager && U.mens && v.soort !== 'monnik' && v.n0 >= 5 && !v.breuk && !drager.aanBoord) { Slag.tussen(drager, f, u); if (ziet(u.x, u.y + 2, u.z, 3)) { const co = Math.cos(u.rot), si = Math.sin(u.rot); this.zet(E, 's-vaandel', u.x + co * .42 - si * .1, u.y + (ruiter ? 1 : .1), u.z - si * .42 - co * .1, vaan, 1, v.kant + .3, 0, 0, oog, 2); } }
    }
  }
  private schip(E: Emmers, v: Vendel, ziet: (x: number, y: number, z: number, r: number) => boolean, oog: THREE.Vector3 | null, plat: boolean) {
    const s = this.s, u = this.u, m = v.man[0], i = v.i, U = UITERLIJK[v.soort]; if (m.weg || m.dood > 26) return; Slag.tussen(m, this.alfa, u); if (!ziet(u.x, 4, u.z, ROMP[v.soort]![0] + 8)) return; const dood = m.dood >= 0, q = dood ? m.dood + this.alfa * DT : 0, zin = dood ? 22 * Math.pow(q / 26, 1.35) : 0, zij = m.zaad > .5 ? 1 : -1, rol = dood ? zij * .85 * Math.min(1, q / 15) ** 1.4 : zij * (1 - m.hp / i.hp) * .07, y = Math.sin(this.B.tijd * .9 + m.zaad * 9) * .07 - zin, hp = m.hp / i.hp;
    this.zet(E, U.model, u.x, y, u.z, u.rot, dood ? .9 : (1 - hp) * .72, v.kant + m.zaad * .98, rol, 1000 + (m.fase * .62) % 6.28318, oog, 5); const [L, W] = ROMP[v.soort]!;
    if (plat) { const V = Math.min(1, m.loop / 7); if (V > .06) this.vlak(u.x - Math.sin(u.rot) * L * .7, .05, u.z - Math.cos(u.rot) * L * .7, u.rot, W * 2.2 + V * 3, L * 1.75, .95 * V, 2, 0); if (!dood) { this.vlak(u.x, .04, u.z, u.rot, W * 1.5, L * 1.08, .5, 0, 0); if (this.kies.has(v.id) || this.wijs === v.id) this.vlak(u.x, .12, u.z, 0, L + 3, L + 3, this.kies.has(v.id) ? .85 : .5, 1, v.kant === s.speler || s.speler === null ? 0 : 2); } }
    if (oog && !dood && Math.hypot(u.x - oog.x, u.z - oog.z) < 190 * this.B.q.lod + 40) { const co = Math.cos(u.rot), si = Math.sin(u.rot), naar = m.doel ? Math.atan2(m.doel.x - u.x, m.doel.z - u.z) : u.rot, boog = i.schot && !i.schot.breed, mens = (lx: number, ly: number, lz: number, n: string, h: number, rot: number, zaad: number, daad: number) => this.zet(E, n, u.x + lx * co + lz * si, y + ly, u.z - lx * si + lz * co, rot, 1, h * 2 + v.kant + zaad * .98, 0, daad, oog); (DEK[v.soort] ?? []).forEach(([x, dy, z], k) => { const z0 = (m.zaad + k * .377) % 1; if (boog && k < 5) mens(x, dy, z, 's-boog', HOUDING.boog, m.doel ? naar + (z0 - .5) * .3 : u.rot + z0 * 6, z0, m.doel ? this.daad(m) >= 2 && this.daad(m) < 6 ? this.daad(m) : 0 : 0); else mens(x, dy, z, 's-knecht', HOUDING.vrij, u.rot + z0 * 6.28, z0, s.fase === 'klaar' && v.kant === s.winnaar ? DOET.juich * 2 : m.doel && k % 2 ? DOET.slag * 2 + (s.klok * .7 + z0) % 1 : 0); }); let n = 0; for (const a of v.lading) for (const p of a.man) { if (p.dood >= 0 || n > 26 || !UITERLIJK[a.soort].mens) continue; const k = n++; mens((k % 4 - 1.5) * 1.15, 1.5, 6.6 - Math.floor(k / 4) * 1.75, UITERLIJK[a.soort].model, UITERLIJK[a.soort].houding, u.rot, p.zaad, 0); } }
  }
  private teken(dt: number, fr: THREE.Frustum) {
    const B = this.B, s = this.s, oog = B.k.cam.position, E = this.E, f = this.alfa; this.vl.begin(); E.begin(); this.Ez?.begin(); this.vul(E, fr, oog, true); this.Ez?.eind();
    for (const p of s.schoten) { const t = Math.min(1, (p.t + f * DT) / p.T), x = p.x0 + (p.x1 - p.x0) * t, z = p.z0 + (p.z1 - p.z0) * t, y = p.y0 + (p.y1 - p.y0) * t + p.boog * 4 * t * (1 - t), dx = p.x1 - p.x0, dz = p.z1 - p.z0, D = Math.hypot(dx, dz) || 1, hel = Math.atan2(p.y1 - p.y0 + p.boog * 4 * (1 - 2 * t), D), rot = Math.atan2(dx, dz); if (p.s === 'pijl' || p.s === 'bout') this.zet(E, 'pijl', x, y, z, rot, 0, .5, -hel, 0, oog, 1.6); else if (p.s !== 'kogel' || p.i.klasse === 'tuig' || p.i.zee) this.zet(E, 'kei', x, y, z, rot + t * 9, 0, .5, 0, 0, oog, 2); if (p.vlam && this.loopt && Math.random() < dt * 40) this.deel.zet(x, y, z, 0, .4, 0, .5, 1, .45, .1, .9, .5, .2, 1); }
    for (const p of this.pijlen) if (p && s.klok - p.t < 50 && Math.hypot(p.x - oog.x, p.z - oog.z) < 130 * B.q.lod) this.zet(E, 'pijl', p.x, p.y, p.z, p.rot, 0, .5, p.hel, 0, oog); for (const p of this.puin) this.zet(E, 'puin', p.x, p.y, p.z, p.rot, 0, .5, 0, 0, oog, 4); E.eind();
    if (s.doel) { const d = s.doel, y = s.w.kaart.hoogte(d.x, d.z) + .4; this.vlak(d.x, y, d.z, 0, d.r, d.r, .9, 3, d.greep > 0 ? 3 + s.aanvaller : 3 + (1 - s.aanvaller)); }
    this.vl.eind(); const loop = this.loopt ? dt : 0; if (this.loopt) this.omgeving(dt); this.deel.stap(loop, s.wind.x * 1.4, s.wind.z * 1.4); this.schok *= Math.exp(-dt * 5);
    // Gebroken muren verdwijnen uit het stadsbeeld; er blijft puin liggen.
    if ((this.veeg += dt) > .25) { this.veeg = 0; for (const m of s.t.muren) if (m.stuk && !this.stuk.has(m.id)) { this.stuk.add(m.id); if (m.sleutel) { if (this.inWereld) B.wijd?.breek(s.w, m.sleutel); else B.stad.breek(m.sleutel); } this.puin.push({ x: m.x, y: s.w.kaart.hoogte(m.x, m.z), z: m.z, rot: m.rot }); } }
  }
  private schaduw() { const E = this.Es!; E.begin(); this.vul(E, null, null, false); E.eind(); }
  /** Stof achter ruiters, rook van beschadigde schepen, water rond wrakken. */
  private omgeving(dt: number) {
    if ((this.stofT += dt) < .16) return; this.stofT = 0; const s = this.s, D = this.deel, r = Math.random; for (const v of s.vendels) { if (v.i.zee) { const m = v.man[0]; if (m.weg || m.dood > 20) continue; const hp = m.hp / v.i.hp; if (m.dood >= 0) { if (r() < .5) D.zet(m.x + (r() - .5) * 14, .2, m.z + (r() - .5) * 14, 0, .5, 0, 1.6, .85, .9, .92, .5, .5, 2.6, 0); } else if (hp < .55 && r() < (1 - hp) * .8 * this.rook) D.zet(m.x + (r() - .5) * 8, 4, m.z + (r() - .5) * 8, 0, 2.2, 0, 4.5, .1, .09, .085, .55, .9, 4.6, 0); continue; } if (!v.leeft || v.schip || s.t.zee && false) continue; const snel = v.i.klasse === 'ruiter' ? 5 : 3.2; for (let q = 0; q < v.man.length; q += v.i.klasse === 'ruiter' ? 2 : 5) { const m = v.man[Math.floor(r() * v.man.length)]; if (m.dood >= 0 || m.aanBoord || m.weg || m.loop < snel) continue; if (m.y < .1) D.zet(m.x, .15, m.z, 0, 1.6, 0, .5, .8, .86, .9, .5, .25, .8, 3, .3); else if (r() < .55 * this.rook) D.zet(m.x, m.y + .25, m.z, m.vx * .15, .6, m.vz * .15, 1.5 + r(), .4, .33, .23, .3, .4, 1.7 + r(), 0); } }
  }
  /** Zet een gebeurtenis uit de slag om in rook, vuur, water en puin. */
  gebeur(e: Fx) {
    const D = this.deel, r = Math.random, k = Math.max(.3, e.k), R = this.rook, h = Math.max(0, this.s.w.kaart.hoogte(e.x, e.z)), y = e.y || h + .3, n = (q: number) => Math.max(1, Math.round(q * R)), bij = () => Math.exp(-Math.hypot(e.x - this.B.kijk.x, e.z - this.B.kijk.z) / 120) * Math.min(1, 90 / Math.max(30, this.B.afstand));
    const stof = (m: number, s: number, kl = [.42, .36, .27]) => { for (let i = 0; i < n(m); i++) D.zet(e.x + (r() - .5) * s * 1.4, y + r() * s * .5, e.z + (r() - .5) * s * 1.4, (r() - .5) * 3 * s, r() * 1.6 * s, (r() - .5) * 3 * s, 1.6 + r() * 1.8, kl[0], kl[1], kl[2], .5, .4 * s, 1.7 * s, 0); }, brok = (m: number, v: number, s: number, kl = [.3, .28, .25]) => { for (let i = 0; i < n(m); i++) D.zet(e.x + (r() - .5), y + r(), e.z + (r() - .5), (r() - .5) * v, v * (.5 + r() * .6), (r() - .5) * v, 1.1 + r() * .7, kl[0], kl[1], kl[2], 1, s * (.5 + r()), s * .5, 2, 1); };
    switch (e.s) {
      case 'stof': stof(3 + k, Math.min(3, .6 + k * .5)); break; case 'rook': stof(4 * k, 1.4, [.5, .49, .47]); break;
      case 'vuur': for (let i = 0; i < n(3); i++) D.zet(e.x + (r() - .5) * 1.4, y + r() * .6, e.z + (r() - .5) * 1.4, 0, 2.6 + r() * 2, 0, .5 + r() * .5, 1, .32 + r() * .2, .05, .9, .9 * k, .3, 1); D.zet(e.x, y + 1.6, e.z, 0, 2.6, 0, 3.4, .05, .045, .045, .6, .8, 3.8, 0); break;
      case 'knal': { D.zet(e.x, y, e.z, 0, 0, 0, .13, 1, .6, .2, 1, .35 + k * .3, .8 + k * .45, 1); for (let i = 0; i < n(2 + k * 2.2); i++) D.zet(e.x + (r() - .5) * k * .5, y + (r() - .5) * k * .3, e.z + (r() - .5) * k * .5, (r() - .5) * 5 * Math.min(2, k), .8 + r(), (r() - .5) * 5 * Math.min(2, k), 2.6 + r() * 3, .74, .73, .7, .62, .3 + k * .25, 1.3 + k * .95, 0); if (k > 1) this.schok = Math.min(1, this.schok + .25 * k * bij()); break; }
      case 'plons': for (let i = 0; i < n(5 + k * 5); i++) D.zet(e.x + (r() - .5) * k, .1, e.z + (r() - .5) * k, (r() - .5) * 2.6, 3.4 + r() * 5 * Math.min(1.4, k + .3), (r() - .5) * 2.6, .9 + r() * .5, .82, .88, .92, .7, .18 + k * .15, .5 + k * .3, 3, 1); D.zet(e.x, .2, e.z, 0, .3, 0, 1.6, .85, .9, .92, .55, .5 + k * .5, 1.4 + k * 2.2, 0); break;
      case 'steen': brok(5, 6, .16, [.34, .31, .26]); stof(3, 1.1); break; case 'puin': brok(8 + k * 4, 5 + k * 1.6, .26); stof(4 + k * 3, 1 + k * .8, [.5, .47, .42]); if (k > 2) this.schok = Math.min(1, this.schok + .6 * bij()); break;
      case 'vonk': case 'kling': for (let i = 0; i < 2; i++) D.zet(e.x, y, e.z, (r() - .5) * 5, 1 + r() * 3, (r() - .5) * 5, .22, 1, .75, .35, .8, .09, .03, 1); break;
      case 'ram': brok(5, 5, .13, [.3, .2, .11]); stof(2, .9); this.schok = Math.min(1, this.schok + .15 * k * bij()); break; case 'slinger': stof(2, .8); break; case 'val': stof(1, .55); break;
      case 'zink': for (let i = 0; i < n(12); i++) D.zet(e.x + (r() - .5) * 16, .3, e.z + (r() - .5) * 16, 0, 1 + r() * 2, 0, 2.4 + r() * 2, .85, .9, .92, .6, 1, 4, 0, 0, r() * 5); break;
      case 'pijlen': if (e.k === 0) { const max = this.B.q.stand === 'laag' ? 50 : 220; this.pijlen[this.pi++ % max] = { x: e.x, y: h > .05 ? h + .18 : -9, z: e.z, rot: r() * 6.28, hel: 1.1 + r() * .35, t: this.s.klok, kant: 0 }; } break;
    }
  }
}
/** Hoogte boven de grond waar het schildje van een vendel hangt. */
export const schildHoogte = (v: Vendel) => v.i.zee ? (v.soort === 'linie' ? 42 : v.soort === 'kraak' ? 32 : v.soort === 'galei' ? 17 : 22) : v.i.klasse === 'tuig' ? 7.5 : v.i.klasse === 'ruiter' ? 5.6 : 4.8;

import * as THREE from 'three';
import type { Kaart } from '../core/kaart';
import { naarWereld } from '../core/kavels';
import { clamp, lerp } from '../core/math';
import { hash01 } from '../core/rng';
import { Knoop, WEGEN, Weg } from '../core/wegen';
import { inKlap, stadsbruggen } from '../simulatie/bruggen';
import type { Wereld } from '../simulatie/wereld';
import { Kern } from './kern';
import { laagNr, MAAT as TM } from './lagen';
import { LAGEN_GLSL, LICHT_GLSL, PREC, RUIS_GLSL, SHADE_GLSL, UNIFORMS_GLSL } from './shaders';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// DEKLAGEN: wegen, akkers en erven als dunne vellen over het terrein. De textuur ligt in
// wereldmaten, zodat wegen op kruispunten naadloos in elkaar overlopen; de rand rafelt met ruis.
// ════════════════════════════════════════════════════════════════════════════════════

const VS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 e; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; out vec3 vE; flat out float vL; void main() { vW = position; float d = distance(position, uOog); vW.y += min(d * .0035, 2.5); vE = e.yzw; vL = e.x; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + RUIS_GLSL + /* glsl */`
uniform mediump sampler2D uInfo; uniform vec4 uVeld; uniform vec3 uTop; in vec3 vW; in vec3 vE; flat in float vL; out vec4 uit;
void main() {
  vec2 uv = (vW.xz - uVeld.xy) * uVeld.zw; vec4 i = texture(uInfo, uv), ma = macro(vW.xz), r = meng2(texture(uRuis, Rb * vW.xz / 17.), texture(uRuis, Ra * vW.xz / 29.3 + .2)), r3 = ruisA(vW.xz); vec3 n; n.xz = i.rg * 2. - 1.; n.y = sqrt(max(.04, 1. - dot(n.xz, n.xz))); float ao = i.a, kr = step(9.5, vL), soort = vL - kr * 10., dw = vE.y, alf, ruw = .9; vec3 k, ng = n;
  vec2 wU = vW.xz;
#ifdef ULTRA
  /* Reliëf: bolle keien met diepe voegen, kiezels en wagensporen in zand. */ float bol = .7; if (soort < 2.5) { float dO = distance(vW, uOog), lm = soort > 1.5 ? ${TM.kassei.toFixed(2)} : ${TM.grind.toFixed(2)}, ll = soort > 1.5 ? ${laagNr('kassei')}.0 : soort > .5 ? ${laagNr('grind')}.0 : ${laagNr('aarde')}.0; if (dO < 70.) { vec3 V = normalize(uOog - vW); vec2 s = V.xz / max(V.y, .25) * .05 * smoothstep(70., 35., dO); float mp = clamp(log2(max(length(dFdx(vW.xz)), length(dFdy(vW.xz))) / lm * 1024.), 0., 6.), h = 1., H = 0.; for (int i = 0; i < 8; i++) { H = smoothstep(.12, .6, textureLod(uKl, vec3(wU / lm, ll), mp).g); if (h <= H) break; h -= .125; wU -= s * .125; } bol = mix(.7, H, smoothstep(70., 35., dO)); } }
#endif
  if (soort < 2.5) { // wegen: 0 pad, 1 landweg, 2 kassei
    float lg = soort > 1.5 ? ${laagNr('kassei')}.0 : soort > .5 ? ${laagNr('grind')}.0 : ${laagNr('aarde')}.0, m = soort > 1.5 ? ${TM.kassei.toFixed(2)} : ${TM.grind.toFixed(2)}; vec3 t = texture(uKl, vec3(wU / m, lg)).rgb; k = t * t; float spoor = exp(-pow((abs(dw) - .34) * 7., 2.)) * (1. - kr) + kr * .35, mid = exp(-pow(dw * 4.5, 2.)) * (1. - kr);
    if (soort < 1.5) { vec3 a = texture(uKl, vec3(vW.zx / 4.3, ${laagNr('aarde')}.0)).rgb; a *= a; k = mix(k, a, .35 + spoor * .55); k *= 1. - spoor * .2; } else { vec3 a = texture(uKl, vec3(vW.xz / 4.1, ${laagNr('aarde')}.0)).rgb; k = mix(k * .92, a * a, smoothstep(.55, .8, r.g) * .4 + smoothstep(.7, 1., abs(dw)) * .45); k *= 1. - spoor * .13; ruw = .6; }
    k *= mix(.86, 1.12, r3.g); alf = smoothstep(1., soort > 1.5 ? .8 : .62, abs(dw) + (r.r - .5) * .34) * min(vE.x, 1.);
#ifdef ULTRA
    if (soort > 1.5) { /* aan de rand liggen losse keien in het zand, elk half weggezakt */ float weg = smoothstep(.62, 1.02, abs(dw) + (r.r - .5) * .42); vec3 zd = texture(uKl, vec3(vW.xz / ${TM.grind.toFixed(2)}, ${laagNr('grind')}.0)).rgb; k = mix(k, zd * zd * mix(.8, 1.05, r.g), smoothstep(-.12, .12, weg * 1.5 - .32 - bol)); alf = smoothstep(1., .86, abs(dw) + (r.r - .5) * .2) * min(vE.x, 1.); }
#endif
    if (soort < .5) alf *= .82 - mid * .35 * r.b;
  } else { // akkers: 3 graan, 4 groen, 5 braak, 6 gerst
    float g = soort - 3., jt = uSeizoen.z; vec2 a2 = vec2(dw, vE.z); vec3 t = texture(uKl, vec3(a2 / ${TM.akker.toFixed(2)}, ${laagNr('akker')}.0)).rgb; vec3 bruin = t * t; float l = dot(bruin, vec3(.33)) / .07, rij = .5 + .5 * cos(dw * 5.1) * (1. - smoothstep(60., 420., distance(vW, uOog)) * .75); float groei = smoothstep(.14, .25, jt) * (1. - smoothstep(.66, .7, jt)), rijp = smoothstep(.32, .46, jt), stop = smoothstep(.66, .7, jt) * (1. - smoothstep(.86, .94, jt));
    vec3 groen = mix(vec3(.075, .115, .03), vec3(.12, .15, .045), r.b), goud = mix(vec3(.38, .25, .085), vec3(.47, .33, .13), r.b), gewas = g < .5 ? mix(groen, goud, rijp) : g < 1.5 ? mix(groen, groen * vec3(1.1, 1.05, .8), rijp) : g < 2.5 ? bruin : mix(groen * 1.1, goud * vec3(1.08, 1.06, 1.2), rijp); k = mix(bruin, gewas * mix(.62, 1.08, rij * .7 + l * .15), g > 1.5 && g < 2.5 ? 0. : groei * .93); k = mix(k, vec3(.26, .19, .09) * mix(.7, 1.1, rij) * (.6 + l * .25), g > 1.5 && g < 2.5 ? 0. : stop * .8); k *= mix(.8, 1.15, r3.r); alf = smoothstep(0., .1, vE.x - (r.r - .3) * .12);
#ifdef ULTRA
    /* Voren: rug en dal om de 62 cm (braakland breder), met losse kluiten; het gewas staat in rijen op de rug en sluit zich als het groeit. */
    float br = step(1.5, g) * step(g, 2.5), fq = mix(10.13, 7.2, br), fw = fwidth(dw) * fq, zicht = 1. - smoothstep(.55, 2., fw), kron = (r.g - .5) * 1.1, rug = .5 + .5 * cos(dw * fq + kron); vec2 gw = vec2(dFdx(dw), dFdy(dw)), wx = vec2(dFdx(vW.x), dFdy(vW.x)), wz = vec2(dFdx(vW.z), dFdy(vW.z)); float dt = wx.x * wz.y - wx.y * wz.x; vec2 dwars = abs(dt) > 1e-9 ? vec2(gw.x * wz.y - gw.y * wz.x, wx.x * gw.y - wx.y * gw.x) / dt : vec2(0.);
    vec3 tn = leesN(texture(uNo, vec3(a2 / ${TM.akker.toFixed(2)}, ${laagNr('akker')}.0))); float hoog = groei * (1. - br); n = normalize(vec3(n.x, n.y, n.z) + vec3(dwars.x, 0., dwars.y) * sin(dw * fq + kron) * mix(.5, .62, br) * zicht * (1. - hoog * .5) + vec3(tn.x, 0., tn.y) * .8 * zicht); ao *= mix(1., mix(mix(.62, .72, br), 1.06, rug), zicht);
    vec3 aa = mix(vec3(dot(bruin, vec3(.36, .5, .14))), bruin, .62) * vec3(1.02, .98, .93) * mix(.76, 1.1, r3.g) * mix(.86, 1.1, rug * zicht + .5 * (1. - zicht)); float dek = mix(smoothstep(.62, .95, rug + (r.b - .5) * .7), 1., smoothstep(.45, 1., hoog)) * smoothstep(0., .5, hoog) * smoothstep(-.12, .22, l + (r3.b - .35) * .6); if (g > .5 && g < 1.5) dek = hoog * smoothstep(.55, .9, rug + (r.b - .5) * .5); /* moestuin: aarde tussen de rijen */ dek = mix(hoog * (g > .5 && g < 1.5 ? .56 : .72), dek, zicht);
    vec3 fris = mix(vec3(.058, .098, .022), vec3(.13, .155, .042), clamp(r3.r * .7 + ma.g * .5, 0., 1.)), rp = mix(vec3(.33, .22, .078), vec3(.46, .335, .14), r.b) * mix(.85, 1.1, r3.b), gg = g < .5 ? mix(fris, rp, rijp) : g < 1.5 ? fris * vec3(.72, 1.02, .6) : mix(fris * vec3(1.15, 1.08, .9), rp * vec3(1.06, 1.05, 1.2), rijp); gg *= mix(.72, 1.12, mix(.5, rug, zicht) * .6 + l * .3);
    k = mix(aa, gg, dek * (1. - br)); /* stoppels */ k = mix(k, mix(aa, vec3(.3, .225, .115) * mix(.7, 1.15, r.b), smoothstep(.55, .85, mix(.75, rug, zicht) + (r.g - .5) * .5)), stop * (1. - br) * .85); alf = smoothstep(.0, .06, vE.x - (r.r * .6 + r.b * .4 - .25) * .13); ruw = .95;
#endif
  }
  if (uSeizoen.x > .01) { float s = sneeuwdek(ma, r3.g, r.r - (soort < 2.5 ? exp(-pow((abs(dw) - .34) * 5., 2.)) * .9 + .3 : 0.), ng, vW.y, 0.); k = mix(k, vec3(.72, .77, .85), s * .9); }
#if NORMAAL == 1
  if (soort > 1.5 && soort < 2.5) { vec3 tn = leesN(texture(uNo, vec3(wU / ${TM.kassei.toFixed(2)}, ${laagNr('kassei')}.0))); n = normalize(vec3(n.x + tn.x * .8, n.y, n.z + tn.y * .8)); }
#endif
#ifdef ULTRA
  if (soort < 2.5) { ao *= mix(.6, 1.05, bol); k *= mix(.8, 1.06, bol); if (soort > 1.5) { /* platgelopen koppen glimmen, in de voegen groeit gras */ ruw = mix(.85, .42, bol * (1. - smoothstep(.5, 1., abs(dw)) * .6)); float gv = smoothstep(.5, .15, bol) * smoothstep(.35, .7, r3.b * .5 + abs(dw) * .55); k = mix(k, vec3(.05, .075, .022), gv * .75); } else if (soort > .5) { vec3 tg = leesN(texture(uNo, vec3(wU / ${TM.grind.toFixed(2)}, ${laagNr('grind')}.0))); n = normalize(vec3(n.x + tg.x * .7, n.y, n.z + tg.y * .7)); } }
#endif
  /* Plassen: in de laagste plekken blijft het water staan, met kringen zolang het regent. */ float plas = 0.; if (uWeer.z > .05 && soort < 2.5 && uSeizoen.x < .3) { plas = smoothstep(.62 - uWeer.z * .12, .74 - uWeer.z * .12, r3.r * .55 + r.b * .45) * uWeer.z * smoothstep(1., .7, abs(dw)); if (plas > .01) { float dp = distance(vW, uOog); vec2 kr = dp < 70. ? kring(vW.xz * 2.1, uTijd.x) * uWeer.y * (1. - uWeer.w) * smoothstep(70., 25., dp) : vec2(0.); n = normalize(mix(n, vec3(kr.x * .5, 1., kr.y * .5), plas)); k *= mix(1., .5, plas); ruw = mix(ruw, .12, plas); } }
  if (alf < .01) discard; vec3 c = belicht(k, n, ng, ao, schaduw(vW, ng) * wolkSch(vW), ruw, vW); if (plas > .01) { vec3 pv = normalize(vW - uOog), pr = reflect(pv, n); c = mix(c, mix(uNevel, uTop, smoothstep(.0, .6, abs(pr.y)) * (1. - uWeer.x * .8)), plas * (.06 + .7 * pow(1. - max(dot(-pv, n), 0.), 3.))); } uit = uitvoer(nevel(c, vW)); uit.a = alf;
}`;

/** Plekken dwars over de weg: rand, karrenspoor, karrenspoor, rand. */ const DWARS = [-1, -.4, .4, 1]; /** Een weg die op een kruispunt uitkomt: richting en halve breedte. */ type Been = { w: Weg; x: number; z: number; h: number };
const CEL = 384; type Deel = { p: number[]; e: number[]; i: number[] };
const deelBij = (M: Map<number, Deel>, x: number, z: number, cel = CEL) => { const c = (Math.floor(x / cel) + 64) * 128 + Math.floor(z / cel) + 64; let d = M.get(c); if (!d) M.set(c, d = { p: [], e: [], i: [] }); return d; };
/** Legt een doorlopende weg als strook over het land. soort: 0 pad, 1 landweg, 2 kassei. */
export function lijnStrook(M: Map<number, Deel>, P: { x: number; z: number; y: number; brug: boolean; l: number }[], soort: number, hb: number, /** Laat ook de randen de grond volgen (op hellingen). */ grond?: (x: number, z: number) => number) { let D: Deel | null = null, o = 0; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, zet = (d: Deel) => { for (const q of [-1, -.4, .4, 1]) { const x = P[i].x - uz * q * hb, z = P[i].z + ux * q * hb; d.p.push(x, (grond && !P[i].brug ? Math.max(1.2, grond(x, z)) : P[i].y) + .06, z); d.e.push(soort, 1, q, P[i].l); } }; const d = deelBij(M, P[i].x, P[i].z, 768); if (D && d !== D) { zet(D); vul(D, o); D = null; } if (!D) { D = d; o = D.p.length / 3; } zet(D); } if (D) vul(D, o); }
const vul = (D: Deel, o: number) => { const n = (D.p.length / 3 - o) / 4 - 1; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { const k = o + i * 4 + q; D.i.push(k, k + 1, k + 5, k, k + 5, k + 4); } };
export class Deklaag {
  mat: THREE.RawShaderMaterial; private mesh = new Map<string, THREE.Mesh>(); private vs = -1; private av = -1;
  constructor(private k: Kern, t: Texturen, info: THREE.IUniform, private w: Wereld | null, veld: THREE.Vector4, mat?: THREE.RawShaderMaterial) { this.mat = mat ?? k.mat({ vs: VS, fs: FS, blend: true, offset: -2, u: { uInfo: info, uVeld: { value: veld }, uKl: t.U.uKl, uNo: t.U.uNo } }); }
  /** Materiaal voor wat er buiten het speelveld ligt. */ buiten: THREE.RawShaderMaterial | null = null;
  /** De grond eronder is verlegd: alles opnieuw leggen. */ opnieuw() { this.vs = this.av = -1; }
  /** Alles uit beeld halen en opruimen. */
  weg() { for (const m of this.mesh.values()) { this.k.scene.remove(m); m.geometry.dispose(); } this.mesh.clear(); }
  toon(aan: boolean) { for (const m of this.mesh.values()) m.visible = aan; }
  mesh_(d: Deel, orde: number) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.p), 3)); g.setAttribute('e', new THREE.BufferAttribute(new Float32Array(d.e), 4)); g.setIndex(d.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); m.renderOrder = orde; m.matrixAutoUpdate = false; this.k.scene.add(m); return m; }
  werkBij() { if (!this.w) return; if (this.vs !== this.w.net.versie) { this.vs = this.w.net.versie; this.wegen(); } const av = this.w.versie + this.w.schep.anders.length * 1e7; if (this.av !== av) { this.av = av; this.akkers(); } }
  private bouw(pre: string, delen: Map<number, Deel>, orde: number) { for (const [k, m] of this.mesh) if (k.startsWith(pre)) { this.k.scene.remove(m); m.geometry.dispose(); this.mesh.delete(k); } for (const [c, d] of delen) { const m = this.mesh_(d, orde), x = Math.floor(c / 128) - 64, z = c % 128 - 64, R = 1536 / CEL; if (this.buiten && (x < -R || x >= R || z < -R || z >= R)) m.material = this.buiten; this.mesh.set(pre + c, m); } }
  private deel(M: Map<number, Deel>, x: number, z: number) { return deelBij(M, x, z); }
  /** Wegen als doorlopende stroken: van kruispunt tot kruispunt één vloeiende lijn zonder naden, en op elk kruispunt een vlak met afgeronde hoeken. */
  private wegen() {
    const M = new Map<number, Deel>(), net = this.w!.net, K: Kaart = this.w!.kaart, B = stadsbruggen(this.w!), y = (x: number, z: number) => Math.max(K.hoogte(x, z), .4) + .05, srt = (w: Weg) => w.type === 'pad' ? 0 : w.type === 'weg' ? 1 : 2, half = (w: Weg) => WEGEN[w.type].b / 2 + .35;
    for (const w of net.wegen.values()) { if (!w.brug) continue; const a = net.knopen.get(w.a)!, b = net.knopen.get(w.b)!; if (inKlap(B, (a.x + b.x) / 2, (a.z + b.z) / 2)) continue; const D = this.deel(M, (a.x + b.x) / 2, (a.z + b.z) / 2), n = Math.max(1, Math.round(w.L / 4.8)), hb = half(w) * .96, ux = (b.x - a.x) / w.L, uz = (b.z - a.z) / w.L, o = D.p.length / 3; for (let i = 0; i <= n; i++) for (const q of DWARS) { const t = i / n; D.p.push(lerp(a.x, b.x, t) - uz * q * hb, lerp(a.y, b.y, t) + .07, lerp(a.z, b.z, t) + ux * q * hb); D.e.push(srt(w), 1, q, t * w.L); } vul(D, o); }
    // Welke weg loopt op een knoop door in welke? Bij een kruispunt de twee breedste die het rechtst tegenover elkaar liggen.
    const door = new Map<number, number>(), kruis: [Knoop, Been[]][] = [], sl = (k: number, w: number) => k * 2097152 + w; for (const k of net.knopen.values()) {
      const P: Been[] = []; for (const i of k.wegen) { const w = net.wegen.get(i)!; if (w.brug) continue; const o = net.knopen.get(w.a === k.id ? w.b : w.a)!; P.push({ w, x: (o.x - k.x) / w.L, z: (o.z - k.z) / w.L, h: half(w) }); } if (P.length < 2) continue;
      let best = P.length > 2 ? -.8 : -.62, p: Been | null = null, q: Been | null = null, breed = 0; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j]; if (a.w.type !== b.w.type) continue; const c = a.x * b.x + a.z * b.z, h = a.h; if (c < (P.length > 2 ? -.8 : -.62) && (h > breed || (h === breed && c < best))) { best = c; breed = h; p = a; q = b; } } if (p && q) { door.set(sl(k.id, p.w.id), q.w.id); door.set(sl(k.id, q.w.id), p.w.id); } if (P.length > 2 || !p) kruis.push([k, P]);
    }
    const klaar = new Set<number>(), rijen: { w: Weg; P: Knoop[] }[] = []; for (const w0 of net.wegen.values()) { if (w0.brug || klaar.has(w0.id)) continue; klaar.add(w0.id); const P = [net.knopen.get(w0.a)!, net.knopen.get(w0.b)!]; for (const kant of [1, 0]) { let w = w0, k = kant ? w0.b : w0.a; for (;;) { const v = door.get(sl(k, w.id)); if (v === undefined || klaar.has(v)) break; klaar.add(v); w = net.wegen.get(v)!; k = w.a === k ? w.b : w.a; const n = net.knopen.get(k)!; if (kant) P.push(n); else P.unshift(n); } } rijen.push({ w: w0, P }); }
    rijen.sort((a, b) => srt(a.w) - srt(b.w)); for (const { w, P } of rijen) {
      const s = srt(w), hb = half(w), n = P.length, rond = n > 3 && P[0] === P[n - 1], R = P.map((_, i) => { const a = P[i ? i - 1 : rond ? n - 2 : 0], b = P[i < n - 1 ? i + 1 : rond ? 1 : n - 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [(b.x - a.x) / L, (b.z - a.z) / L]; }); let D: Deel | null = null, o = 0, l = 0;
      for (let i = 0; i < n - 1; i++) { const a = P[i], b = P[i + 1], [ax, az] = R[i], [bx, bz] = R[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), krom = 1 - (ax * bx + az * bz), m = Math.max(1, Math.round(L / (krom > .02 ? 3.4 : 4.8))), d = this.deel(M, (a.x + b.x) / 2, (a.z + b.z) / 2); if (d !== D) { if (D) vul(D, o); D = d; o = d.p.length / 3; }
        for (let j = i && o !== d.p.length / 3 ? 1 : 0; j <= m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, C = (t3 - 2 * t2 + t) * L, E = 3 * t2 - 2 * t3, F = (t3 - t2) * L, x = A * a.x + C * ax + E * b.x + F * bx, z = A * a.z + C * az + E * b.z + F * bz, da = (6 * t2 - 6 * t) / L, dc = 3 * t2 - 4 * t + 1, df = 3 * t2 - 2 * t, dx = da * (a.x - b.x) + dc * ax + df * bx, dz = da * (a.z - b.z) + dc * az + df * bz, q = Math.hypot(dx, dz) || 1; for (const v of DWARS) { const px = x - dz / q * v * hb, pz = z + dx / q * v * hb; d.p.push(px, y(px, pz), pz); d.e.push(s, 1, v, l + t * L); } } l += L; }
      if (D) vul(D, o);
    }
    for (const [k, P] of kruis) this.kruispunt(this.deel(M, k.x, k.z), k, P, srt, y); this.bouw('w', M, 11);
  }
  /** Eén kruispunt: een waaier vanuit het midden. De hoeken tussen twee wegen zijn rond, en naar elke weg toe vloeit het vlak over in het wegdek met zijn karrensporen. */
  private kruispunt(D: Deel, k: Knoop, P: Been[], srt: (w: Weg) => number, y: (x: number, z: number) => number) {
    P.sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)); const s = 10 + Math.max(...P.map(p => srt(p.w))), n = P.length, N = (p: Been) => [-p.z, p.x], mond = P.map(p => p.h * .9), H: { c: number[]; a: number; b: number; t: number; th: number }[] = []; for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n]; let th = Math.atan2(q.z, q.x) - Math.atan2(p.z, p.x); if (th <= 0 || n === 1) th += Math.PI * 2; if (th > 2.95) { H.push({ c: [], a: 0, b: 0, t: 0, th }); continue; }
      /* waar de twee wegranden elkaar snijden */ const [nx, nz] = N(p), [mx, mz] = N(q), rx = -mx * q.h - nx * p.h, rz = -mz * q.h - nz * p.h, det = p.x * -q.z + p.z * q.x, a = clamp((rx * -q.z + rz * q.x) / det, 0, p.w.L * .45), b = clamp((p.x * rz - p.z * rx) / det, 0, q.w.L * .45), t = Math.max(.2, Math.min(3.4 / Math.tan(Math.max(.5, th) / 2), 5, p.w.L * .48 - a, q.w.L * .48 - b)); H.push({ c: [p.x * a + nx * p.h, p.z * a + nz * p.h], a, b, t, th }); mond[i] = Math.max(mond[i], a + t); mond[(i + 1) % n] = Math.max(mond[(i + 1) % n], b + t);
    }
    const o = D.p.length / 3, zet = (x: number, z: number, al: number, dw: number) => { D.p.push(k.x + x, y(k.x + x, k.z + z) + .02, k.z + z); D.e.push(s, al, dw, 0); }; zet(0, 0, 1, 0); for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], h = H[i], [nx, nz] = N(p), [mx, mz] = N(q), m = Math.min(mond[i] + 2.6, p.w.L * .55); zet(p.x * m - nx * p.h, p.z * m - nz * p.h, 0, 1); zet(p.x * m, p.z * m, 0, 0); zet(p.x * m + nx * p.h, p.z * m + nz * p.h, 0, 1);
      if (h.c.length) { const ax = h.c[0] + p.x * h.t, az = h.c[1] + p.z * h.t, bx = h.c[0] + q.x * h.t, bz = h.c[1] + q.z * h.t; for (const t of [0, .33, .67, 1]) { const u = 1 - t; zet(u * u * ax + 2 * u * t * h.c[0] + t * t * bx, u * u * az + 2 * u * t * h.c[1] + t * t * bz, 1, 1); } }
      else if (h.th < 3.35) { const r = Math.min(mond[i], p.w.L * .5), v = Math.min(mond[(i + 1) % n], q.w.L * .5); zet(p.x * r + nx * p.h, p.z * r + nz * p.h, 1, 1); zet(q.x * v - mx * q.h, q.z * v - mz * q.h, 1, 1); }
      else { const a0 = Math.atan2(nz, nx), br = h.th - Math.PI; for (let j = 0; j <= 4; j++) { const a = a0 + br * j / 4, r = lerp(p.h, q.h, j / 4); zet(Math.cos(a) * r, Math.sin(a) * r, 1, 1); } }
    } const c = D.p.length / 3 - o - 1; for (let i = 0; i < c; i++) D.i.push(o, o + 1 + (i + 1) % c, o + 1 + i);
  }
  private akkers() {
    const M = new Map<number, { p: number[]; e: number[]; i: number[] }>(), K = this.w!.kaart; for (const g of this.w!.gebouwen.values()) for (const q of g.akkers ?? []) { if (q.gewas > 3) continue; const D = this.deel(M, q.x, q.z), nx = Math.ceil(q.b / 6), nz = Math.ceil(q.d / 6), o = D.p.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const lx = (i / nx - .5) * q.b, lz = (j / nz - .5) * q.d, p = naarWereld(q, lx, lz); D.p.push(p.x, K.hoogte(p.x, p.z) + .04, p.z); D.e.push(3 + q.gewas, clamp(Math.min(Math.min(i, nx - i) * q.b / nx, Math.min(j, nz - j) * q.d / nz) / 6, 0, 1), lx, lz + hash01(g.id) * 9); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = o + j * (nx + 1) + i; D.i.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); } }
    this.bouw('a', M, 10);
  }
}

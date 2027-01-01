import * as THREE from 'three';
import type { Kaart } from '../core/kaart';
import type { V2 } from '../core/math';
import { Kern } from './kern';
import { PREC } from './shaders';

/** Doorzichtige tekeningen op het land: kavels, voorbeelden, bereik en infokaarten. */
export class Overlay {
  private p: number[] = []; private c: number[] = []; private i: number[] = []; readonly mesh: THREE.Mesh; private schim: THREE.Mesh | null = null; private k: Kaart;
  constructor(k: Kern, kaart: Kaart, orde = 70, lift = .22, /** Schijnt zwak door bomen en huizen heen, zodat je ziet wat je tekent. */ door = false) { this.k = kaart; const m = k.mat({ vs: PREC + `in vec3 position; in vec4 kl; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uOog; out vec4 vK; void main() { vec3 p = position; p.y += ${lift.toFixed(2)} + distance(p, uOog) * .004; vK = kl; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fs: PREC + /* glsl */`in vec4 vK; out vec4 uit; uniform vec4 uMist;
#if HDR == 1
// De kleuren zijn schermkleuren; reken ze terug naar licht, zodat ze na belichting en kleuring hetzelfde ogen.
vec3 terug(vec3 c) { vec3 y = min(pow(c, vec3(2.2)), vec3(.96)), a = 2.51 - 2.43 * y, b = .03 - .59 * y; vec3 k = (-b + sqrt(b * b + 4. * a * .14 * y)) / (2. * a) / (.72 * uMist.w); return k / (1. + max(k.r, max(k.g, k.b))); }
#else
vec3 terug(vec3 c) { return c; }
#endif
void main() { uit = vec4(terug(vK.rgb), vK.a); }`, blend: true, kant: THREE.DoubleSide }); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = orde; this.mesh.visible = false; k.scene.add(this.mesh); if (door) { const s = m.clone(); s.uniforms = m.uniforms; s.fragmentShader = s.fragmentShader.replace('terug(vK.rgb), vK.a)', 'terug(vK.rgb), vK.a * .42)'); s.depthFunc = THREE.GreaterDepth; s.depthWrite = false; this.schim = new THREE.Mesh(this.mesh.geometry, s); this.schim.frustumCulled = false; this.schim.renderOrder = orde - .5; this.schim.visible = false; k.scene.add(this.schim); } }
  begin() { this.p.length = this.c.length = this.i.length = 0; }
  private punt(x: number, z: number, k: number[], a = 1) { this.p.push(x, Math.max(this.k.hoogte(x, z), .15), z); this.c.push(k[0], k[1], k[2], k[3] * a); return this.p.length / 3 - 1; }
  /** Gedraaide rechthoek die de grond volgt. */
  blok(q: { x: number; z: number; rot: number; b: number; d: number }, k: number[], stap = 5) { const nx = Math.max(1, Math.ceil(q.b / stap)), nz = Math.max(1, Math.ceil(q.d / stap)), c = Math.cos(q.rot), s = Math.sin(q.rot), o = this.p.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const lx = (i / nx - .5) * q.b, lz = (j / nz - .5) * q.d; this.punt(q.x + lx * c + lz * s, q.z - lx * s + lz * c, k); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i; this.i.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } }
  rand(q: { x: number; z: number; rot: number; b: number; d: number }, k: number[], dik = .35) { const c = Math.cos(q.rot), s = Math.sin(q.rot), h = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: q.x + a * q.b / 2 * c + b * q.d / 2 * s, z: q.z - a * q.b / 2 * s + b * q.d / 2 * c })); this.lijn([...h, h[0]], dik, k); }
  /** Lint met zachte randen langs punten. */
  lijn(pts: V2[], br: number, k: number[], zacht = 0) { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < .05) continue; const n = Math.max(1, Math.ceil(L / 5)), nx = -(b.z - a.z) / L * br / 2, nz = (b.x - a.x) / L * br / 2, o = this.p.length / 3, w = zacht ? 4 : 2; for (let j = 0; j <= n; j++) { const t = j / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (zacht) { this.punt(x - nx * (1 + zacht), z - nz * (1 + zacht), k, 0); } this.punt(x - nx, z - nz, k); this.punt(x + nx, z + nz, k); if (zacht) this.punt(x + nx * (1 + zacht), z + nz * (1 + zacht), k, 0); } for (let j = 0; j < n; j++) for (let q = 0; q + 1 < w; q++) { const m = o + j * w + q; this.i.push(m, m + 1, m + w, m + 1, m + w + 1, m + w); } } }
  ring(x: number, z: number, r: number, k: number[], dik = .8) { const n = Math.max(32, Math.min(96, Math.round(r / 2))), p: V2[] = []; for (let i = 0; i <= n; i++) p.push({ x: x + Math.cos(i / n * 6.2832) * r, z: z + Math.sin(i / n * 6.2832) * r }); this.lijn(p, dik, k); }
  schijf(x: number, z: number, r: number, k: number[]) { const n = 24, o = this.punt(x, z, k); for (let i = 0; i < n; i++) this.punt(x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r, k); for (let i = 0; i < n; i++) this.i.push(o, o + 1 + i, o + 1 + (i + 1) % n); }
  eind() { const g = this.mesh.geometry; g.dispose(); const n = new THREE.BufferGeometry(); if (this.i.length) { n.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); n.setAttribute('kl', new THREE.BufferAttribute(new Float32Array(this.c), 4)); n.setIndex(this.i); } this.mesh.geometry = n; this.mesh.visible = this.i.length > 0; if (this.schim) { this.schim.geometry = n; this.schim.visible = this.mesh.visible; } }
  weg() { if (this.schim) { this.schim.parent?.remove(this.schim); (this.schim.material as THREE.Material).dispose(); } this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
  leeg() { if (this.mesh.visible) { this.begin(); this.eind(); } }
}

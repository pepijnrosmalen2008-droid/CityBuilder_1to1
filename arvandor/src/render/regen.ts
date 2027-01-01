import * as THREE from 'three';
import type { Kern } from './kern';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';

// ════════════════════════════════════════════════════════════════════════════════════
// REGEN EN SNEEUW: een wolk van druppels die met de camera meereist. Elke druppel heeft een vaste
// plek in een blok lucht dat zich herhaalt; de videokaart laat ze vallen. Eén tekenopdracht, en
// alleen als het echt regent.
// ════════════════════════════════════════════════════════════════════════════════════

const AANTAL = { laag: 1400, midden: 3200, hoog: 6500, ultra: 10000 };
export class Regen {
  private mesh: THREE.Mesh; private n: number; private geo: THREE.InstancedBufferGeometry; private u = { uVal: { value: new THREE.Vector4() }, uRicht: { value: new THREE.Vector3(0, -1, 0) }, uPix: { value: .001 } };
  constructor(private k: Kern) {
    const n = this.n = AANTAL[k.q.stand], g = this.geo = new THREE.InstancedBufferGeometry(), z = new Float32Array(n * 4); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < z.length; i++) z[i] = r();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('iZ', new THREE.InstancedBufferAttribute(z, 4)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
    const m = k.mat({ blend: true, u: this.u, vs: PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 iZ; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uVal; /* weg die de druppels aflegden (x, y, z), sneeuw */ uniform vec3 uRicht; uniform float uPix; out vec2 vU; out float vA; out vec3 vW;
void main() {
  float ver = step(.45, iZ.w), m = mix(1., 2.7, ver); vec3 B = vec3(26., 20., 26.) * m, val = vec3(uVal.x, uVal.y * mix(.85, 1.15, iZ.w), uVal.z); vec3 p = iZ.xyz * B + val; if (uVal.w > .5) p += vec3(sin(uTijd.x * 1.3 + iZ.x * 40.), 0., cos(uTijd.x * 1.1 + iZ.z * 40.)) * .5;
  p = mod(p - uOog, B) - B * .5 + uOog; vec3 kijk = uOog - p; float d = length(kijk), dun = clamp(uVal.w > .5 ? .024 : .0065, d * uPix * .7, d * uPix * (uVal.w > .5 ? 3.2 : 1.15)); vec3 q;
  if (uVal.w > .5) { vec3 r = normalize(cross(vec3(0., 1., 0.), kijk)), o = normalize(cross(kijk, r)); q = p + (r * position.x + o * (position.y * 2. - 1.)) * dun; vA = .85 * min(1., .024 / dun); }
  else { vec3 langs = uRicht, r = normalize(cross(langs, kijk)); q = p + langs * (position.y - .5) * mix(.45, .95, iZ.x) * mix(1., 1.7, ver) + r * position.x * dun; vA = .5 * clamp(.0065 * 2.4 / dun, .34, 1.) * mix(1., .75, iZ.x); }
  vA *= smoothstep(.6, 2.2, d) * smoothstep(B.x * .5, B.x * .36, d) * step(.4, q.y); vU = position.xy; vW = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
}`, fs: PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`uniform vec4 uVal; in vec2 vU; in float vA; in vec3 vW; out vec4 uit;
void main() { float a = uVal.w > .5 ? 1. - smoothstep(.35, 1., length(vec2(vU.x, vU.y * 2. - 1.))) : (1. - abs(vU.x)) * smoothstep(0., .25, vU.y) * smoothstep(1., .7, vU.y) * 1.5; a *= vA; if (a < .004) discard; uit = uitvoer(uVal.w > .5 ? uHemel * 1.9 + uNevel * .4 : uNevel * 1.25 + uHemel * .5); uit.a = min(a, 1.); }` });
    const o = this.mesh = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 78; o.visible = false; k.scene.add(o);
  }
  stap(dt: number, hoogte: number) { const W = this.k.weer, sn = (this.k.U.uWeer.value as THREE.Vector4).w > .5, c = this.k.cam; this.mesh.visible = W.regen > .03; const v = this.u.uVal.value; if (!this.mesh.visible) { v.set(0, 0, 0, 0); return; } const w = W.wind, q = this.u.uRicht.value.set((sn ? 1.9 : 7) * w, sn ? -1.7 : -19, (sn ? .7 : 2.4) * w), t = Math.min(.1, dt); v.set(v.x + q.x * t, v.y + q.y * t, v.z + q.z * t, sn ? 1 : 0); q.normalize(); this.u.uPix.value = 2 * Math.tan(c.fov * Math.PI / 360) / Math.max(1, hoogte); this.geo.instanceCount = Math.round(this.n * Math.min(1, .15 + W.regen * .85)); }
}

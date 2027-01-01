import * as THREE from 'three';
import { Kern } from './kern';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';
import type { Texturen } from './texturen';

/** Hemelkleur: verloop, zonneschijf, gloed en gefotografeerde wolken die met het licht meekleuren. */
export const HEMEL_GLSL = /* glsl */`
uniform vec3 uTop; uniform mediump sampler2D uWolk; uniform float uAzi;
float gWolk = 1.; /* 0: een lucht zonder wolken */
vec3 open_(vec3 d, float schijf) {
  float h = max(d.y, 0.); vec3 k = mix(uNevel, uTop, pow(smoothstep(0., .62, h), .62)); float z = max(dot(d, uZon), 0.); k += uGloed * (pow(z, 6.) * .22 + pow(z, 40.) * .35) * (1. - .6 * h); k += uZonKl * smoothstep(.99965, .9999, z) * 14. * schijf;
  if (gWolk < .01) return k; float el = asin(clamp(d.y, 0., 1.)) / 1.5708, az = atan(d.x, d.z) / 6.2832 + uAzi + uTijd.x * .00005; vec2 wu = vec2(az, 1. - max(el - .012, 0.)); vec4 w = schijf > .5 ? texture(uWolk, wu) : textureLod(uWolk, wu, 3.5); float a = smoothstep(.04, .75, w.a) * smoothstep(.012, .06, el);
  vec3 licht = uZonKl * .3 * (1. + pow(z, 4.) * 1.2) + uHemel * .55, donker = uHemel * .62 + uNevel * .22; vec3 wk = mix(donker, licht, smoothstep(.18, .95, w.r)); wk = mix(uNevel, wk, smoothstep(0., .16, el)); return mix(k, wk, a * .92 * gWolk);
}
/** Bij slecht weer trekt er een grijs dek voor: het sluit eerst aan de horizon. */
vec3 lucht(vec3 d, float schijf) {
  float b = uWeer.x; if (b < .01) return open_(d, schijf); vec3 k = b < .99 ? open_(d, schijf) : vec3(0.); float h = max(d.y, 0.); vec2 p = d.xz / (h + .22); float r = gWolk < .01 ? .5 : texture(uRuis, p * .11 + uTijd.x * .0011).r * .6 + texture(uRuis, p * .31 + uTijd.x * .0019).g * .4;
  vec3 g = uNevel * mix(1., mix(.6, 1.16, smoothstep(.3, .72, r)), smoothstep(.0, .22, h)); return mix(k, g, clamp(b * 1.35 - smoothstep(.0, .8, h) * .35 * (1. - b), 0., 1.));
}
`;
export class Lucht {
  mesh: THREE.Mesh; mat: THREE.RawShaderMaterial; u: Record<string, THREE.IUniform>;
  constructor(k: Kern, t: Texturen) {
    this.u = { uWolk: k.U.uWolk, uAzi: k.U.uAzi }; this.u.uWolk.value = t.wolken; this.mat = k.mat({ vs: PREC + `in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uOog; out vec3 vD; void main() { vD = position; vec4 q = projectionMatrix * viewMatrix * vec4(position * 8000. + uOog, 1.); gl_Position = q.xyww; }`, fs: PREC + UNIFORMS_GLSL + LICHT_GLSL + HEMEL_GLSL + /* glsl */`in vec3 vD; out vec4 uit; uniform highp sampler2D uSter;
float ster(vec3 d) { vec3 p = floor(d * 190.); float h = fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); return step(.9972, h) * fract(h * 917.); }
void main() { vec3 d = normalize(vD); vec3 k = lucht(normalize(vec3(d.x, max(d.y, 0.), d.z)), 1.); if (uTijd.z > .3 && d.y > 0.) k += vec3(.5, .55, .7) * ster(d) * (uTijd.z - .3) * smoothstep(.02, .3, d.y); uit = uitvoer(k); }`, u: this.u, kant: THREE.BackSide, diepte: false }); this.mat.depthFunc = THREE.LessEqualDepth;
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; k.scene.add(this.mesh);
  }
  /** Draait de wolkenfoto zo dat zijn zon bij die van het spel staat. */
  stap(k: Kern) { const z = k.U.uZon.value as THREE.Vector3; this.u.uAzi.value = 1218 / 2048 - Math.atan2(z.x, z.z) / 6.2832; }
}

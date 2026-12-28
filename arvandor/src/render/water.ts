import * as THREE from 'three';
import { HALF, MAAT, N, STAP } from '../core/kaart';
import type { Wijd } from './wijd';
import { Kern } from './kern';
import { HEMEL_GLSL } from './lucht';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';

/** Golfslag op plek vW, tijd t en afstand d; ook gebruikt voor de weerspiegeling in effect.ts. */
export const GOLF_GLSL = /* glsl */`vec2 st = vec2(t * .55, t * .06); vec4 a = texture(uRuis, (vW.xz - st * 1.6) / vec2(41., 27.)), b = texture(uRuis, (vW.zx + st * .9) / vec2(9.5, 17.)), c = texture(uRuis, (vW.xz - st * 2.2) / vec2(3.4, 5.7)); float ver = 1. - smoothstep(60., 900., d); /* een tweede, gedraaid patroon verbergt de herhaling */ a = mix(a, texture(uRuis, (mat2(.8, .6, -.6, .8) * vW.xz + st) / vec2(127., 83.)), smoothstep(40., 400., d) * .75); vec2 g = (a.rg - .5) * .07 * (.3 + .7 * ver) + (b.rg - .5) * .12 * (.06 + .94 * ver * ver) + (c.ba - .5) * .2 * ver * ver; vec3 n = normalize(vec3(g.x, 1., g.y));`;

/** Rivier en meren: diepteverloop, stroming, weerspiegelde lucht, zonneglinstering en schuim langs de oevers. */
export class Water {
  mat: THREE.RawShaderMaterial;
  constructor(k: Kern, info: THREE.IUniform, lucht: Record<string, THREE.IUniform>, wijd: Wijd | null) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1); g.rotateX(-Math.PI / 2); this.mat = k.mat({ blend: true, u: { uInfo: info, ...(wijd ? { uInfoW: wijd.u.uInfo, uVeldW: { value: wijd.uvVeld() } } : {}), ...lucht }, def: (wijd ? { WIJD: 1 } : {}) as never, vs: PREC + `in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW; void main() { vW = position * 64000.; vW.y = 0.; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fs: PREC + UNIFORMS_GLSL + LICHT_GLSL + HEMEL_GLSL + /* glsl */`
uniform mediump sampler2D uInfo; in vec3 vW; out vec4 uit;
#ifdef WIJD
uniform mediump sampler2D uInfoW; uniform vec4 uVeldW;
#endif
void main() {
  vec2 uv = (vW.xz + ${HALF.toFixed(1)}) / ${(MAAT + STAP).toFixed(1)} + ${(.5 / N).toFixed(6)}; float bui = max(abs(vW.x), abs(vW.z)) - ${(HALF - 5).toFixed(1)}; vec2 dU = dFdx(vW.xz), dV = dFdy(vW.xz);
#ifdef WIJD
  float diep = bui > 0. ? (textureGrad(uInfoW, (vW.xz - uVeldW.xy) * uVeldW.zw, dU * uVeldW.zw, dV * uVeldW.zw).b - .5) * 16. : (textureGrad(uInfo, uv, dU / 3075., dV / 3075.).b - .5) * 16.;
#else
  float diep = bui > 0. ? 4. : (texture(uInfo, uv).b - .5) * 16.;
#endif
  if (diep < -.25) discard; float d = distance(vW, uOog), t = uTijd.x;
  ${GOLF_GLSL} vec3 v = normalize(vW - uOog);
  float nv = max(dot(-v, n), 0.02), fr = .025 + .975 * pow(1. - nv, 5.); vec3 r = reflect(v, n); r.y = abs(r.y); vec3 sp = lucht(normalize(r), 0.); float sch = schaduw(vW, vec3(0., 1., 0.)) * wolkSch(vW), dg = 1. - exp(-max(diep, 0.) * .62);
  vec3 bodem = mix(vec3(.2, .17, .1), vec3(.016, .036, .034), dg) + vec3(.004, .018, .016) * (1. - dg); vec3 licht = uZonKl * max(uZon.y, 0.) * sch * .9 + uHemel; vec3 k = bodem * licht; sp *= mix(.55, 1., sch); k = mix(k, sp, fr); vec3 h = normalize(uZon - v); float gl = pow(max(dot(n, h), 0.), 420.) * 11. + pow(max(dot(n, h), 0.), 70.) * .09; k += uZonKl * gl * sch * (.3 + .7 * ver);
  float golf = sin(diep * 7. - t * 1.1 + a.r * 9.) * .5 + .5, sr = (1. - smoothstep(.0, .55, diep + (b.r - .5) * .5)) * smoothstep(.45, .75, c.r * .6 + golf * .4); k = mix(k, licht * .5, sr * .5); if (uSeizoen.x > .6) k = mix(k, licht * vec3(.5, .56, .62), smoothstep(.6, 1., uSeizoen.x) * smoothstep(1.4, .3, diep + a.b * 1.2) * .75); k += stadslicht(vW) * .1;
  uit = uitvoer(nevel(k, vW)); uit.a = smoothstep(-.12, .3, diep + (b.b - .5) * .12) * mix(.72, 1., dg + fr);
}` }); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 60; k.scene.add(m);
  }
}

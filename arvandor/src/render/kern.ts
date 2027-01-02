import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { MAAT } from '../core/kaart';
import { HELDER, Weer } from '../core/weer';
import { MACRO_BREED } from './shaders';

// ════════════════════════════════════════════════════════════════════════════════════
// RENDERKERN: gedeelde uniforms, licht per uur en seizoen, schaduwkaarten, kwaliteitsstand
// ════════════════════════════════════════════════════════════════════════════════════

export type Stand = 'laag' | 'midden' | 'hoog' | 'ultra';
export interface Kwaliteit { stand: Stand; dpr: number; aa: boolean; sch0: number; sch1: number; zacht: 0 | 1; /** Levensecht: schaduw die zachter wordt met de afstand, weerkaatst licht, spiegelend water, lichtbundels, echt gras. */ ultra: boolean; lod: number; boomNabij: number; mensen: number; gras: number; hdr: boolean; tex: 'laag' | 'hoog'; norm: 0 | 1; rook: number; buitenbomen: number; /** Hoeveel pakketten fijne huizen er tegelijk binnen mogen zijn. */ fijn?: number; /** Het beeld viel al eens weg: alles wat veel geheugen vraagt een stap lichter. */ mager?: boolean }
export const STANDEN_K: Record<Stand, Kwaliteit> = {
  laag: { stand: 'laag', dpr: 1, aa: false, sch0: 1024, sch1: 0, zacht: 0, ultra: false, lod: .6, boomNabij: .5, mensen: 60, gras: 0, hdr: false, tex: 'laag', norm: 0, rook: .5, buitenbomen: 0 },
  midden: { stand: 'midden', dpr: 1.25, aa: true, sch0: 1024, sch1: 1024, zacht: 0, ultra: false, lod: .88, boomNabij: .8, mensen: 170, gras: .5, hdr: false, tex: 'laag', norm: 1, rook: 1, buitenbomen: .5 },
  hoog: { stand: 'hoog', dpr: 2, aa: true, sch0: 2048, sch1: 2048, zacht: 1, ultra: false, lod: 1.9, boomNabij: 1.5, mensen: 420, gras: 1, hdr: true, tex: 'hoog', norm: 1, rook: 1, buitenbomen: 1 },
  ultra: { stand: 'ultra', dpr: 2, aa: true, sch0: 4096, sch1: 4096, zacht: 1, ultra: true, lod: 2.8, boomNabij: 2.4, mensen: 520, gras: 1, hdr: true, tex: 'hoog', norm: 1, rook: 1, buitenbomen: 1 },
};
const kl = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
interface Licht { zon: THREE.Color; hemel: THREE.Color; grond: THREE.Color; nevel: THREE.Color; gloed: THREE.Color; top: THREE.Color; dicht: number; bel: number }
/** Lichtsferen per zonshoogte (lineaire kleuren). */
const SFEER: [number, Licht][] = [
  [-14, { zon: kl(.10, .15, .28), hemel: kl(.045, .07, .14), grond: kl(.018, .022, .036), nevel: kl(.03, .045, .085), gloed: kl(.06, .08, .13), top: kl(.006, .012, .035), dicht: 1, bel: 2.1 }],
  [-4, { zon: kl(.16, .16, .26), hemel: kl(.12, .15, .25), grond: kl(.045, .043, .055), nevel: kl(.17, .17, .24), gloed: kl(.62, .33, .2), top: kl(.03, .06, .15), dicht: 1.2, bel: 1.55 }],
  [2, { zon: kl(2.1, .95, .4), hemel: kl(.27, .29, .4), grond: kl(.1, .08, .07), nevel: kl(.5, .4, .38), gloed: kl(1.7, .86, .42), top: kl(.09, .16, .33), dicht: 1.3, bel: 1.15 }],
  [14, { zon: kl(3.9, 2.45, 1.25), hemel: kl(.36, .45, .62), grond: kl(.17, .135, .095), nevel: kl(.58, .6, .66), gloed: kl(1.75, 1.22, .75), top: kl(.12, .25, .52), dicht: 1.1, bel: .98 }],
  [30, { zon: kl(4.3, 3.25, 2.1), hemel: kl(.4, .53, .75), grond: kl(.2, .17, .12), nevel: kl(.56, .67, .8), gloed: kl(1.35, 1.18, .95), top: kl(.13, .29, .62), dicht: .9, bel: .92 }],
  [60, { zon: kl(4.5, 3.95, 3.1), hemel: kl(.42, .57, .82), grond: kl(.21, .19, .14), nevel: kl(.56, .71, .88), gloed: kl(1.1, 1.08, 1), top: kl(.12, .3, .68), dicht: .8, bel: .88 }],
];

/** De macrokaart: vier lagen brede ruis over het hele rijk, één keer door de videokaart uitgerekend. Zonder herhaling, dus van hoog in de lucht is er geen patroon te zien. */
function maakMacro(r: THREE.WebGLRenderer, n: number): THREE.Texture {
  const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: 'in vec3 position; out vec2 v; void main() { v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: /* glsl */`precision highp float; precision highp int; in vec2 v; out vec4 uit;
float h(ivec2 p, int s) { uint x = uint(p.x + 4096) * 374761393u + uint(p.y + 4096) * 668265263u + uint(s) * 1274126177u; x = (x ^ (x >> 13)) * 1274126177u; x ^= x >> 16; return float(x & 0xffffu) / 65535.; }
float ruis(vec2 p, int s) { vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 q = ivec2(i); return mix(mix(h(q, s), h(q + ivec2(1, 0), s), u.x), mix(h(q + ivec2(0, 1), s), h(q + ivec2(1, 1), s), u.x), u.y); }
float laag(vec2 p, float m, int s) { float a = .5, t = 0., som = 0.; mat2 d = mat2(.8, .6, -.6, .8); p /= m; for (int i = 0; i < 6; i++) { t += a * ruis(p, s + i * 31); som += a; a *= .62; p = d * p * 2.07 + 17.3; } return clamp((t / som - .5) * 1.9 + .5, 0., 1.); }
void main() { vec2 p = (v - .5) * ${MACRO_BREED.toFixed(1)}; vec2 b = vec2(laag(p, 1700., 900), laag(p, 1700., 950)) * 900.; uit = vec4(laag(p + b, 2300., 1), laag(p - b, 1500., 200), laag(p + b.yx, 3100., 400), laag(p, 1100., 600)); }` });
  const sc = new THREE.Scene(), q = new THREE.Mesh(g, m); q.frustumCulled = false; sc.add(q); const o = r.getRenderTarget(); r.setRenderTarget(t); r.render(sc, new THREE.Camera()); r.setRenderTarget(o); g.dispose(); m.dispose(); return t.texture;
}

export class Kern {
  /** Het weer van nu, en hoe fel een bliksemflits nog nagloeit (0-1). */ weer: Weer = HELDER; flits = 0;
  /** Hoe hoog de camera boven het gewone uitzicht hangt; van daar kijk je door dunnere nevel. */ ver = 0;
  readonly scene = new THREE.Scene(); readonly sch = [new THREE.Scene(), new THREE.Scene()]; readonly cam = new THREE.PerspectiveCamera(42, 1, .5, 14000);
  readonly U: Record<string, THREE.IUniform>; top = new THREE.Color(); zonHoogte = 30; azimut = 0; nacht = 0;
  private rt: (THREE.WebGLRenderTarget | null)[] = [null, null]; private lc = [new THREE.OrthographicCamera(), new THREE.OrthographicCamera()]; schVuil = [true, true]; private schMid = [new THREE.Vector3(1e9, 0, 0), new THREE.Vector3(1e9, 0, 0)]; private schZon = [new THREE.Vector3(), new THREE.Vector3()]; private schR = [0, 0]; readonly licht: THREE.DataTexture; readonly lichtN = 256;
  constructor(readonly r: THREE.WebGLRenderer, public q: Kwaliteit, ruis: THREE.Texture) {
    this.licht = new THREE.DataTexture(new Uint8Array(this.lichtN * this.lichtN), this.lichtN, this.lichtN, THREE.RedFormat); this.licht.minFilter = this.licht.magFilter = THREE.LinearFilter; this.licht.needsUpdate = true;
    this.U = { uZon: { value: new THREE.Vector3(.5, .5, .5) }, uZonKl: { value: new THREE.Color() }, uHemel: { value: new THREE.Color() }, uGrond: { value: new THREE.Color() }, uNevel: { value: new THREE.Color() }, uGloed: { value: new THREE.Color() }, uTop: { value: this.top }, /** De vier felste branden in de buurt: plek, hoe ver ze schijnen en hoe fel. */ uVuur: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uOog: { value: new THREE.Vector3() }, uMist: { value: new THREE.Vector4(.0002, .002, .5, 1) }, uSeizoen: { value: new THREE.Vector4() }, uTijd: { value: new THREE.Vector4(0, 1, 0, .4) }, uWeer: { value: new THREE.Vector4() }, uZicht: { value: new THREE.Vector4(0, -1e4, 0, 0) }, uWolk: { value: null }, uAzi: { value: 0 }, uDiepte0: { value: null }, uDiepte1: { value: null }, uBlok0: { value: null }, uBlok1: { value: null }, uSchB: { value: new THREE.Vector4(1, 1, 1, 1) }, uSch0: { value: new THREE.Matrix4() }, uSch1: { value: new THREE.Matrix4() }, uSchP: { value: new THREE.Vector4(.2, 1, 1, .001) }, uSchM: { value: new THREE.Vector4() }, uRuis: { value: ruis }, uMacro: { value: maakMacro(r, q.stand === 'laag' ? 512 : 1024) }, uLicht: { value: this.licht }, uKaart: { value: MAAT }, uBlik: { value: this.licht }, uBlikV: { value: new THREE.Vector4() }, uBlikA: { value: 0 } };
    this.maakSchaduw();
  }
  /** Materiaal met de gedeelde uniforms. */
  mat(o: { vs: string; fs: string; def?: Record<string, number>; u?: Record<string, THREE.IUniform>; kant?: THREE.Side; blend?: boolean; diepte?: boolean; offset?: number }): THREE.RawShaderMaterial {
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines: { SCHADUW_ZACHT: this.q.zacht, HDR: this.q.hdr ? 1 : 0, NORMAAL: this.q.norm, ...(this.q.ultra ? { ULTRA: 1 } : {}), ...o.def }, uniforms: { ...this.U, ...o.u }, vertexShader: o.vs, fragmentShader: o.fs, side: o.kant ?? THREE.FrontSide, transparent: !!o.blend, depthWrite: o.diepte ?? !o.blend }); if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = o.offset; } return m;
  }
  maakSchaduw() { this.rt.forEach(t => { t?.depthTexture?.dispose(); t?.dispose(); }); this.rt = [this.q.sch0, this.q.sch1].map(n => { const m = Math.max(n, 4), d = new THREE.DepthTexture(m, m, THREE.UnsignedShortType) /* 16 bits is hier centimeterwerk, en de helft van het geheugen */; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; const t = new THREE.WebGLRenderTarget(m, m, { depthTexture: d, /* op Ultra leest de schaduw hier de diepte uit, anders kijkt er niemand naar */ format: this.q.ultra ? THREE.RGFormat : THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); return t; }); const o = this.r.getRenderTarget(); for (const t of this.rt) { this.r.setRenderTarget(t); this.wit(() => this.r.clear()); } this.r.setRenderTarget(o); this.U.uDiepte0.value = this.rt[0]!.depthTexture; this.U.uDiepte1.value = this.rt[1]!.depthTexture; this.U.uBlok0.value = this.rt[0]!.texture; this.U.uBlok1.value = this.rt[1]!.texture; this.schVuil = [true, true]; }

  /** Licht voor dit uur (0-24) en jaargetijde (0-1). `vast`: altijd een lage namiddagzon. */
  zetLicht(uur: number, jaarT: number, t: number, vast: boolean) {
    const u = vast ? 16.6 : uur, dag = (u - 12) / 12 * Math.PI, zomer = Math.cos((jaarT - .54) * 6.2832), max = 40 + 12 * zomer; const h = this.zonHoogte = Math.max(-18, max * Math.cos(dag) * 1.18 + 5 - max * .05), az = this.azimut = dag * .92 + .35; const zonop = h > -2, zh = zonop ? Math.max(h, 2.2) : 38, el = THREE.MathUtils.degToRad(zh), a = zonop ? az : -1.1; (this.U.uZon.value as THREE.Vector3).set(-Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el) * .82 + .1).normalize();
    let i = 0; while (i < SFEER.length - 2 && SFEER[i + 1][0] < h) i++; const [h0, A] = SFEER[i], [h1, B] = SFEER[i + 1], f = clamp((h - h0) / (h1 - h0), 0, 1), U = this.U; const m = (n: keyof Licht, d: THREE.Color) => d.copy(A[n] as THREE.Color).lerp(B[n] as THREE.Color, f); m('zon', U.uZonKl.value); if (Math.abs(h + 2) < 2) (U.uZonKl.value as THREE.Color).multiplyScalar(Math.abs(h + 2) / 2); m('hemel', U.uHemel.value); m('grond', U.uGrond.value); m('nevel', U.uNevel.value); m('gloed', U.uGloed.value); m('top', this.top);
    const winter = smoothstep(.55, 1, Math.cos((jaarT - .03) * 6.2832)), sneeuw = smoothstep(.86, .985, Math.cos((jaarT - .035) * 6.2832)), herfst = smoothstep(.66, .8, jaarT) * (1 - smoothstep(.93, .99, jaarT)); this.nacht = 1 - smoothstep(-5, 5, h); (U.uSeizoen.value as THREE.Vector4).set(sneeuw, herfst + (jaarT < .16 || jaarT > .95 ? .75 : 0) * (1 - sneeuw * .4), jaarT, smoothstep(.2, .27, jaarT) * (1 - smoothstep(.36, .43, jaarT))); if (winter > 0) (U.uHemel.value as THREE.Color).lerp(kl(.5, .55, .62), winter * .3 * (1 - this.nacht));
    (U.uMist.value as THREE.Vector4).set(.000175 * lerp(A.dicht, B.dicht, f) * (1 + winter * .5) / (1 + this.ver / 2000), .0016, .85, lerp(A.bel, B.bel, f)); (U.uTijd.value as THREE.Vector4).set(t, 1, this.nacht, .42 * (1 - this.nacht)); this.bewolk(sneeuw); U.uOog.value.copy(this.cam.position);
  }
  /** Wolken voor de zon: minder en grijzer licht, geen harde schaduw, dikkere lucht. */
  private bewolk(sneeuw: number) {
    const W = this.weer, U = this.U, b = W.bewolkt, val = smoothstep(.25, .6, sneeuw); (U.uWeer.value as THREE.Vector4).set(b, W.regen, W.nat, val); if (b > .001) {
      const H = U.uHemel.value as THREE.Color, N = U.uNevel.value as THREE.Color, Z = U.uZonKl.value as THREE.Color, M = U.uMist.value as THREE.Vector4, T = U.uTijd.value as THREE.Vector4, lum = (c: THREE.Color) => c.r * .26 + c.g * .62 + c.b * .12, dik = b * (1 - W.regen * .12), ln = lum(N), lh = lum(H) * 1.12 + lum(Z) * .075, lz = lum(Z);
      Z.lerp(kl(lz * .98, lz, lz * 1.04), b * .7).multiplyScalar(1 - .8 * dik); H.lerp(kl(lh * .96, lh * 1.01, lh * 1.1), b * .8); N.lerp(kl(ln * .8, ln * .85, ln * .92), b * .85).multiplyScalar(1 - W.regen * .12); (U.uGloed.value as THREE.Color).lerp(N, b * .92); this.top.lerp(kl(ln * .5, ln * .55, ln * .63), b * .85); M.x *= 1 + b * .35 + W.regen * (.75 + val * 1.5); M.w *= 1 + b * .1; T.w *= 1 - b; }
    if (this.flits > .01) { const f = this.flits; (U.uHemel.value as THREE.Color).add(kl(1.5 * f, 1.7 * f, 2.2 * f)); (U.uNevel.value as THREE.Color).add(kl(.5 * f, .58 * f, .8 * f)); }
  }
  /** Vernieuwt een schaduwkaart als de zon, het midden of de wereld veranderde. */
  schaduwNodig(i: 0 | 1, mid: THREE.Vector3, straal: number, altijd = false): boolean { if (i === 1 && !this.q.sch1) return false; const z = this.U.uZon.value as THREE.Vector3; const n = altijd || this.schVuil[i] || this.schZon[i].distanceTo(z) > (i ? .03 : .012) || this.schMid[i].distanceTo(mid) > straal * (i ? .16 : .1) || Math.abs(this.schR[i] / straal - 1) > .12; if (!n) return false; this.schMid[i].copy(mid); this.schR[i] = straal; this.schZon[i].copy(z); this.schVuil[i] = false; return true; }
  /** Straal die de kaart echt dekt (iets ruimer dan gevraagd, zodat kleine bewegingen geen nieuwe kaart vragen). */
  tekenSchaduw(i: 0 | 1) {
    const c = this.lc[i], R = this.schR[i] * 1.15, z = this.schZon[i], n = this.rt[i]!.width, tx = 2 * R / n; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; const H = 420; c.far = 2 * H + R * 2; const op = Math.abs(z.y) > .98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), rx = new THREE.Vector3().crossVectors(op, z).normalize(), ry = new THREE.Vector3().crossVectors(z, rx), m = this.schMid[i]; const a = Math.round(m.dot(rx) / tx) * tx - m.dot(rx), b = Math.round(m.dot(ry) / tx) * tx - m.dot(ry); const mid = m.clone().addScaledVector(rx, a).addScaledVector(ry, b); c.position.copy(mid).addScaledVector(z, H + R); c.up.copy(op); c.lookAt(mid); c.updateMatrixWorld(); c.updateProjectionMatrix();
    const o = this.r.getRenderTarget(), ac = this.r.autoClear; this.r.setRenderTarget(this.rt[i]); this.r.autoClear = false; this.wit(() => this.r.clear()); this.r.render(this.sch[i], c); this.r.setRenderTarget(o); this.r.autoClear = ac;
    const M = this.U[i ? 'uSch1' : 'uSch0'].value as THREE.Matrix4; M.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); const P = this.U.uSchP.value as THREE.Vector4, Q = this.U.uSchM.value as THREE.Vector4; if (i) { P.y = tx; Q.w = 2 * R; } else { P.x = tx; Q.x = this.schR[0] * 1.02; Q.y = mid.x; Q.z = mid.z; } const S = this.U.uSchB.value as THREE.Vector4; if (i) { S.y = c.far - c.near; S.w = 2 * R; } else { S.x = c.far - c.near; S.z = 2 * R; } P.w = .0009; if (!this.q.sch1) Q.w = 0;
  }
  /** Leeg is oneindig ver: wit in de kleur (daar staat op Ultra ook de diepte in). */
  private wit(f: () => void) { const k = this.r.getClearColor(new THREE.Color()), a = this.r.getClearAlpha(); this.r.setClearColor(0xffffff, 1); f(); this.r.setClearColor(k, a); }
  schaduwCam(i: 0 | 1) { return { mid: this.schMid[i], r: this.schR[i] * 1.15 }; }
}
/** Zet alleen het gewijzigde stuk van een paar texturen op de videokaart. */
export function naarGpu(R: THREE.WebGLRenderer, lijst: [THREE.DataTexture, Float32Array | Uint8Array][], rij: number, i0: number, j0: number, w: number, h: number) {
  const gl = R.getContext() as WebGL2RenderingContext, P = (R as unknown as { properties: { get(t: THREE.Texture): { __webglTexture?: WebGLTexture } } }).properties; if (lijst.some(([t]) => !P.get(t).__webglTexture)) { for (const [t] of lijst) t.needsUpdate = true; return; }
  for (const [t, d] of lijst) { const fl = d instanceof Float32Array; R.state.activeTexture(gl.TEXTURE0); R.state.bindTexture(gl.TEXTURE_2D, P.get(t).__webglTexture!); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rij); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, i0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, j0); gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, w, h, fl ? gl.RED : gl.RGBA, fl ? gl.FLOAT : gl.UNSIGNED_BYTE, d as never); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); if (!fl) gl.generateMipmap(gl.TEXTURE_2D); }
}

import * as THREE from 'three';
import { DEEL, LAGEN, MAAT, ModelInfo, Bibliotheek, STOF, ZADEL, laagNr } from './lagen';
import { MENS_VS } from './mens';
import { STRIJD_FS, STRIJD_KL, STRIJD_VS, WAPEN_FS } from './strijd';
import { Kern } from './kern';
import { HEMEL_GLSL } from './lucht';
import { LAGEN_GLSL, LICHT_GLSL, PREC, SHADE_GLSL, UNIFORMS_GLSL } from './shaders';
import type { Texturen } from './texturen';

// ════════════════════════════════════════════════════════════════════════════════════
// MODELLENBIBLIOTHEEK EN INSTANTIES
// Alle modellen delen één hoekpuntenbuffer. Per model en detailniveau is er één tekenopdracht met
// een lijst instanties (x, y, z, draaiing | schaal, zaad, gloed, voortgang).
// ════════════════════════════════════════════════════════════════════════════════════

export const STAP_I = 8;
/** Zo steil loopt de onzichtbare helling rond gebouwen op (meter omhoog per meter). */ const HELLING = 4;
export interface HoogteKaart { h: Float32Array; /** Zonder helling. */ echt: Float32Array; n: number; c: number; R: number }
/** Wat de modellen van één pakket delen. Zodra de videokaart de hoekpunten heeft, gaat de kopie in het gewone geheugen weg; alleen de grofste vorm blijft, voor de hoogtekaart. */
interface Bron { at: Record<string, THREE.BufferAttribute>; ix: THREE.BufferAttribute; van: number; /** Hoeken van de grofste driehoeken, en per model waar ze beginnen. */ grof: Int16Array; gi: Int32Array }
/** Halve kommagetallen zonder de extra kopie die three er zelf van maakt. */ const half = (a: Uint16Array) => Object.assign(new THREE.BufferAttribute(a, 2), { isFloat16BufferAttribute: true });
const GEDEELD = new WeakSet<THREE.BufferAttribute>();
/** Staat los van `maakBron`: een functie die daarbinnen ontstaat, zou de hele kopie alsnog vasthouden. */ function leegNa(this: THREE.BufferAttribute) { this.array = new (this.array.constructor as new (n: number) => THREE.TypedArray)(0); this.onUploadCallback = niets; } const niets = () => {};
function maakBron(at: Record<string, THREE.BufferAttribute>, ix: THREE.BufferAttribute, info: ModelInfo[]): Bron {
  const P = at.p.array as Int16Array, I = ix.array as Uint32Array, gi = new Int32Array(info.length + 1), L = (q: ModelInfo) => q.niv.length > 1 ? q.niv[q.niv.length - 1] : null; info.forEach((q, i) => { gi[i + 1] = gi[i] + (L(q)?.ic ?? 0) * 3; }); const grof = new Int16Array(gi[info.length]);
  info.forEach((q, i) => { const l = L(q); if (l) for (let k = 0, o = gi[i]; k < l.ic; k++) { const v = I[l.is + k] * 4; grof[o++] = P[v]; grof[o++] = P[v + 1]; grof[o++] = P[v + 2]; } });
  for (const a of [...Object.values(at), ix]) { GEDEELD.add(a); a.onUpload(leegNa); } return { at, ix, van: 0, grof, gi };
}
/** Een model om te tekenen. Opruimen laat de gedeelde hoekpunten altijd staan: die zijn maar één keer naar de videokaart gegaan. */
class ModelGeo extends THREE.InstancedBufferGeometry { /** Alleen waar tijdens het opruimen van een heel pakket: dan gaan de hoekpunten zelf ook weg. */ static alles = false; dispose() { if (!ModelGeo.alles) for (const k in this.attributes) if (GEDEELD.has(this.attributes[k] as THREE.BufferAttribute)) this.deleteAttribute(k); if (!ModelGeo.alles && this.index && GEDEELD.has(this.index)) this.setIndex(null); super.dispose(); } }
export class Bieb {
  /** Tot hoe ver (m) de fijnste huismodellen staan; beeld.ts maakt dit korter op een traag toestel. */ fijnAf = LF; geos: THREE.InstancedBufferGeometry[][] = []; info: ModelInfo[] = []; nr = new Map<string, number>(); namen: string[]; bomen: Record<string, { R: number; cen: [number, number, number]; hoogte: number; breed: number }>; private bron: Bron[] = []; schaal: number; /** Loopt op als er modellen bij komen. */ versie = 0; /** Haalt de huizen van een bouwstijl op zodra er een nodig is. */ vraag: ((stijl: number) => void) | null = null; /** Uit welk pakket een model komt: 0 het begin, 1-3 een latere eeuw, daarna een volk; -1 heeft nooit een fijne versie. */ pakVan: number[] = []; /** Zolang dit aan staat, wordt er niets opgehaald: de stad die erom vraagt ligt te ver weg om het verschil te zien. */ ver = false; gemist = false; wil(stijl: number) { if (this.ver) this.gemist = true; else this.vraag?.(stijl); }
  constructor(j: Bibliotheek & { bomen: Bieb['bomen'] }, buf: ArrayBuffer) {
    const v = j.vc; let o = 0; const p = new Int16Array(buf, o, v * 4); o += v * 8; const n = new Int8Array(buf, o, v * 4); o += v * 4; const u = new Uint16Array(buf, o, v * 2); o += v * 4; const e = new Uint8Array(buf, o, v * 4); o += v * 4; const ix = new Uint32Array(buf, o, j.ic); this.schaal = j.schaal; this.bomen = j.bomen;
    const at = { p: new THREE.BufferAttribute(p, 4, true), n: new THREE.BufferAttribute(n, 4, true), u: half(u), e: new THREE.BufferAttribute(e, 4, false) }; this.namen = Object.keys(j.modellen); this.namen.forEach((k, i) => { this.nr.set(k, i); this.info.push(j.modellen[k]); this.pakVan.push(0); }); this.bron = [maakBron(at, new THREE.BufferAttribute(ix, 1), this.info)];
  }
  /** Latere gevels hebben meer vormen dan vakwerk; ze gaan wat eerder naar het lichtere model, zodat een straat even snel tekent als in 1254. Het derde getal geldt op Laag en Midden. */ kort: [number, number, number][] = [];
  /** Voegt de modellen van een later opgehaald pakket toe; elk pakket houdt zijn eigen hoekpunten. */
  bij(b: Bieb, pak = -1) { const van = this.info.length; for (const q of b.bron) this.bron.push({ ...q, van: q.van + van }); b.namen.forEach((n, i) => { this.nr.set(n, van + i); this.namen.push(n); this.info.push(b.info[i]); this.pakVan.push(pak); const [a, c] = b.info[i].niv.map(q => q.ic / 3); this.kort[van + i] = [Math.min(1, Math.max(.46, Math.sqrt(640 / a))), Math.min(1, Math.max(.62, Math.sqrt(210 / (c ?? 1)))), Math.min(1, Math.max(.4, Math.sqrt(560 / a)))]; }); this.versie++; }
  private uit(m: number) { let k = this.bron.length - 1; while (this.bron[k].van > m) k--; return this.bron[k]; }
  private hk: (HoogteKaart | undefined)[] = [];
  /** Hoogte van een model per plek, met een helling rondom: daarmee schuift de camera er soepel overheen in plaats van erdoor. */
  hoogteKaart(m: number): HoogteKaart {
    const oud = this.hk[m]; if (oud) return oud; const I = this.info[m], c = Math.max(.75, I.r / 26), rand = I.h / HELLING + c, R = I.r + rand, n = Math.ceil(2 * R / c) + 1, h = new Float32Array(n * n).fill(-99), B = this.uit(m), P = B.grof, F = this.schaal / 32767;
    for (let t = B.gi[m - B.van]; t < B.gi[m - B.van + 1]; t += 9) { const v = [0, 3, 6].map(k => { const i = t + k; return [(P[i] * F + R) / c, P[i + 1] * F, (P[i + 2] * F + R) / c]; }), L = Math.max(...[0, 1, 2].map(k => Math.hypot(v[k][0] - v[(k + 1) % 3][0], v[k][2] - v[(k + 1) % 3][2]))), s = Math.max(1, Math.ceil(L * 1.5)); for (let a = 0; a <= s; a++) for (let b = 0; a + b <= s; b++) { const u = a / s, w = b / s, q = 1 - u - w, i = Math.round(v[0][0] * q + v[1][0] * u + v[2][0] * w), j = Math.round(v[0][2] * q + v[1][2] * u + v[2][2] * w), y = v[0][1] * q + v[1][1] * u + v[2][1] * w; if (i >= 0 && j >= 0 && i < n && j < n && y > h[j * n + i]) h[j * n + i] = y; } }
    const echt = h.slice(), d1 = HELLING * c, d2 = d1 * 1.414, zak = (i: number, j: number, a: number, b: number, d: number) => { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < n && z < n) { const y = h[z * n + x] - d; if (y > h[j * n + i]) h[j * n + i] = y; } }; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { zak(i, j, -1, 0, d1); zak(i, j, 0, -1, d1); zak(i, j, -1, -1, d2); zak(i, j, 1, -1, d2); } for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { zak(i, j, 1, 0, d1); zak(i, j, 0, 1, d1); zak(i, j, 1, 1, d2); zak(i, j, -1, 1, d2); }
    return this.hk[m] = { h, echt, n, c, R };
  }
  /** Ruimt een geometrie op zonder de gedeelde buffers van de bibliotheek te wissen. */
  los(g: THREE.BufferGeometry) { g.dispose(); }
  geo(m: number, niv: number): THREE.InstancedBufferGeometry { const g = new ModelGeo(), I = this.info[m].niv[Math.min(niv, this.info[m].niv.length - 1)], B = this.uit(m); for (const k in B.at) g.setAttribute(k, B.at[k]); g.setIndex(B.ix); g.setDrawRange(I.is, I.ic); return g; }
  /** Gooit het fijnste niveau weg. Op een zwak toestel scheelt dat voor de steden van andere volken twee derde van het geheugen. */
  licht(): this {
    const { at, ix } = this.bron[0], oud = ix.array as Uint32Array, her = new Int32Array(at.p.count).fill(-1), P: number[] = [], I: number[] = []; this.info = this.info.map(q => { if (q.niv.length < 2) return { ...q, niv: q.niv.map(r => neem(r)) }; const [, a, b] = q.niv, m = neem(a); return { ...q, niv: b ? [m, m, neem(b)] : [m, m] }; });
    function neem(r: { is: number; ic: number }) { const is = I.length; for (let i = r.is; i < r.is + r.ic; i++) { let v = her[oud[i]]; if (v < 0) { v = her[oud[i]] = P.length; P.push(oud[i]); } I.push(v); } return { is, ic: r.ic }; }
    const over = <T extends Int16Array | Int8Array | Uint16Array | Uint8Array>(b: T, n: number) => { const d = new (b.constructor as new (n: number) => T)(P.length * n); for (let i = 0; i < P.length; i++) for (let k = 0; k < n; k++) d[i * n + k] = b[P[i] * n + k]; return d; };
    this.bron[0] = maakBron({ p: new THREE.BufferAttribute(over(at.p.array as Int16Array, 4), 4, true), n: new THREE.BufferAttribute(over(at.n.array as Int8Array, 4), 4, true), u: half(over(at.u.array as Uint16Array, 2)), e: new THREE.BufferAttribute(over(at.e.array as Uint8Array, 4), 4, false) }, new THREE.BufferAttribute(new Uint32Array(I), 1), this.info); return this;
  }
  static async laad(basis: string, naam = 'modellen'): Promise<Bieb> { const [j, b] = await Promise.all([fetch(`${basis}bak/${naam}.json`).then(r => r.json()), fetch(`${basis}bak/${naam}.bin`).then(r => r.arrayBuffer())]); return new Bieb(j, b); }
}

/** Verzamelt per model en detailniveau de zichtbare instanties en tekent ze. */
export class Emmers {
  private em = new Map<number, { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; d: Float32Array; b: THREE.InstancedInterleavedBuffer; n: number }>(); private mats: THREE.Material[]; driehoeken = 0; opdrachten = 0; private fijn = new Map<number, { E: Emmers; b: Bieb; nr: number[]; v: number; laatst: number }>(); /** Haalt fijne huizen op; staat alleen op Ultra aan. */ fijnVraag: ((pak: number) => void) | null = null;
  constructor(private bieb: Bieb, private scene: THREE.Scene, mat: THREE.Material | THREE.Material[], private kies: (m: number) => number = () => 0, private orde = 0) { this.mats = Array.isArray(mat) ? mat : [mat]; }
  /** Van heel dichtbij (stand Ultra) komen gebouwen uit een eigen bibliotheek met reliëf, luiken en losse pannen. Elk pakket komt binnen als je er in de buurt bent, en gaat weer weg als je er lang niet was. */
  zetFijn(pak: number, b: Bieb) { this.fijn.set(pak, { E: new Emmers(b, this.scene, this.mats), b, nr: [], v: -1, laatst: performance.now() }); }
  /** Het pakket waar het langst niemand bij stond; -1 als ze allemaal in beeld zijn. */ oudsteFijn(): number { let b = -1, t = this.nu; for (const [p, q] of this.fijn) if (q.laatst < t) { t = q.laatst; b = p; } return b; }
  fijnWeg(pak: number) { const q = this.fijn.get(pak); if (!q) return; ModelGeo.alles = true; try { q.E.weg(); } finally { ModelGeo.alles = false; } this.fijn.delete(pak); }
  /** Zet het fijne model neer als het er is; `bij` is onwaar zolang je alleen nog in de buurt komt. */
  dichtbij(m: number, a: Float32Array, o: number, bij: boolean): boolean { const pak = this.bieb.pakVan[m]; if (!(pak >= 0)) return false; const q = this.fijn.get(pak); if (!q) { this.fijnVraag!(pak); return false; } q.laatst = this.nu; const nr = q.nr[m]; if (!bij || !(nr >= 0)) return false; q.E.zet(nr, 0, a, o); return true; } private nu = 0;
  begin() { for (const e of this.em.values()) e.n = 0; this.nu = performance.now(); for (const q of this.fijn.values()) { if (q.v !== this.bieb.versie) { q.v = this.bieb.versie; q.nr = this.bieb.namen.map(n => q.b.nr.get(n) ?? -1); } q.E.begin(); } }
  zet(m: number, niv: number, a: Float32Array, o: number) {
    const k = m * 4 + Math.min(niv, this.bieb.info[m].niv.length - 1); let e = this.em.get(k); if (!e) { const g = this.bieb.geo(m, k & 3), d = new Float32Array(16 * STAP_I), b = new THREE.InstancedInterleavedBuffer(d, STAP_I); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); const mesh = new THREE.Mesh(g, this.mats[this.kies(m)]); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = this.orde; this.scene.add(mesh); e = { mesh, geo: g, d, b, n: 0 }; this.em.set(k, e); }
    if ((e.n + 1) * STAP_I > e.d.length) { const d = new Float32Array(e.d.length * 2); d.set(e.d); e.d = d; const b = new THREE.InstancedInterleavedBuffer(d, STAP_I); b.setUsage(THREE.DynamicDrawUsage); e.b = b; const og = e.geo; const g = this.bieb.geo(m, k & 3); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); e.geo = g; e.mesh.geometry = g; og.dispose(); }
    const q = e.n++ * STAP_I, d = e.d; for (let i = 0; i < STAP_I; i++) d[q + i] = a[o + i];
  }
  eind() { this.driehoeken = this.opdrachten = 0; for (const [k, e] of this.em) { e.mesh.visible = e.n > 0; if (!e.n) continue; e.geo.instanceCount = e.n; e.b.clearUpdateRanges(); e.b.addUpdateRange(0, e.n * STAP_I); e.b.needsUpdate = true; const I = this.bieb.info[k >> 2]; this.driehoeken += I.niv[k & 3].ic / 3 * e.n; this.opdrachten++; } for (const { E } of this.fijn.values()) { E.eind(); this.driehoeken += E.driehoeken; this.opdrachten += E.opdrachten; } }
  weg() { for (const q of this.fijn.values()) q.E.weg(); for (const e of this.em.values()) { this.scene.remove(e.mesh); this.bieb.los(e.geo); } this.em.clear(); }
  wissel(mat: THREE.Material[]) { this.mats = mat; for (const [k, e] of this.em) e.mesh.material = mat[this.kies(k >> 2)]; }
}

/** Vaste instanties in cellen van 64 m; kiest per keer wat zichtbaar is en in welk detail. */
export class Verzameling {
  static CEL = 64; private cel = new Map<number, { x: number; z: number; m: number[]; id: number[]; d: Float32Array; n: number; y0: number; y1: number; groot: boolean }>(); versie = 0; aantal = 0;
  constructor(readonly bieb: Bieb) {}
  private sl(x: number, z: number) { return (Math.floor(x / Verzameling.CEL) + 256) * 512 + Math.floor(z / Verzameling.CEL) + 256; }
  voeg(m: number, x: number, y: number, z: number, rot: number, schaal = 1, zaad = 0, gloed = 0, voort = 999, id = 0) {
    const s = this.sl(x, z), C = Verzameling.CEL; let c = this.cel.get(s); if (!c) this.cel.set(s, c = { x: (Math.floor(x / C) + .5) * C, z: (Math.floor(z / C) + .5) * C, m: [], id: [], d: new Float32Array(STAP_I * 8), n: 0, y0: 1e9, y1: -1e9, groot: false }); if (this.bieb.info[m].r > 21) c.groot = true; if ((c.n + 1) * STAP_I > c.d.length) { const d = new Float32Array(c.d.length * 2); d.set(c.d); c.d = d; } const o = c.n * STAP_I; c.d.set([x, y, z, rot, schaal, zaad, gloed, voort], o); c.m[c.n] = m; c.id[c.n] = id; c.n++; c.y0 = Math.min(c.y0, y - 4); c.y1 = Math.max(c.y1, y + this.bieb.info[m].h * schaal); this.versie++; this.aantal++;
  }
  /** Haalt alles met deze id weg uit de cel bij (x, z). */
  haal(id: number, x: number, z: number, r = 0) { for (let i = Math.floor((x - r) / 64); i <= Math.floor((x + r) / 64); i++) for (let j = Math.floor((z - r) / 64); j <= Math.floor((z + r) / 64); j++) { const c = this.cel.get((i + 256) * 512 + j + 256); if (!c) continue; for (let k = c.n - 1; k >= 0; k--) if (c.id[k] === id) { const l = --c.n; c.d.copyWithin(k * STAP_I, l * STAP_I, (l + 1) * STAP_I); c.m[k] = c.m[l]; c.id[k] = c.id[l]; this.aantal--; } } this.versie++; }
  /** Hoogte van wat hier staat (met de helling eromheen, of `echt` alleen het gebouw zelf), of heel laag als er niets in de buurt is. */
  hoogteOp(x: number, z: number, echt = false): number {
    const C = Verzameling.CEL; let y = -1e3; for (let i = Math.floor(x / C) - 2; i <= Math.floor(x / C) + 2; i++) for (let j = Math.floor(z / C) - 2; j <= Math.floor(z / C) + 2; j++) { const c = this.cel.get((i + 256) * 512 + j + 256); if (!c) continue; for (let k = 0; k < c.n; k++) {
      const o = k * STAP_I, d = c.d, s = d[o + 4], dx = (x - d[o]) / s, dz = (z - d[o + 2]) / s, I = this.bieb.info[c.m[k]], r = I.r + I.h / HELLING; if (I.r < 2.4 || dx * dx + dz * dz > r * r) continue; const K = this.bieb.hoogteKaart(c.m[k]), co = Math.cos(d[o + 3]), si = Math.sin(d[o + 3]), u = (co * dx - si * dz + K.R) / K.c, w = (si * dx + co * dz + K.R) / K.c, a = Math.floor(u), b = Math.floor(w); if (a < 0 || b < 0 || a >= K.n - 1 || b >= K.n - 1) continue;
      const f = u - a, g = w - b, q = b * K.n + a, T = K.h, h = echt ? K.echt[(b + Math.round(g)) * K.n + a + Math.round(f)] : (T[q] * (1 - f) + T[q + 1] * f) * (1 - g) + (T[q + K.n] * (1 - f) + T[q + K.n + 1] * f) * g; y = Math.max(y, d[o + 1] + Math.min(h, Math.abs(d[o + 7])) * s);
    } } return y;
  }
  leeg() { this.cel.clear(); this.aantal = 0; this.versie++; }
  /** Zichtbare instanties voor de camera. `f` schaalt de detailafstanden. */
  voorCamera(E: Emmers, fr: THREE.Frustum, oog: THREE.Vector3, f: number, ver: number) {
    const b = new THREE.Box3(), L0 = LOD0 * f, L1 = LOD1 * f; for (const c of this.cel.values()) { if (!c.n) continue; const dx = c.x - oog.x, dz = c.z - oog.z; const buiten = dx * dx + dz * dz > (ver + 60) ** 2; if (buiten && (!c.groot || dx * dx + dz * dz > 81e6)) continue; b.min.set(c.x - 58, c.y0, c.z - 58); b.max.set(c.x + 58, c.y1, c.z + 58); if (!fr.intersectsBox(b)) continue;
      for (let k = 0; k < c.n; k++) { const o = k * STAP_I, m = c.m[k], I = this.bieb.info[m], x = c.d[o] - oog.x, y = c.d[o + 1] - oog.y, z = c.d[o + 2] - oog.z, r = I.r * c.d[o + 4], d = Math.max(0, Math.sqrt(x * x + y * y + z * z) - r * .6); if (buiten && I.r <= 21) continue; const g = Math.max(.35, Math.min(2.4, r / 9)); if (r < 2.4 && d > r * 130 * f) continue; const F = this.bieb.fijnAf * g; if (!E.fijnVraag || d >= F * 3 || !E.dichtbij(m, c.d, o, d < F)) { const q = this.bieb.kort[m]; E.zet(m, d < L0 * g * (q ? q[f < 1 ? 2 : 0] : 1) ? 0 : d < L1 * g * (q ? q[1] : 1) ? 1 : 2, c.d, o); } } }
  }
  /** Alles binnen een cirkel, voor de schaduwkaarten. */
  binnen(E: Emmers, mx: number, mz: number, R: number, niv: number, min = 0, grof = false) { for (const c of this.cel.values()) { if (Math.hypot(c.x - mx, c.z - mz) > R + 90) continue; for (let k = 0; k < c.n; k++) { const m = c.m[k], I = this.bieb.info[m]; if (I.r < min || (min > 2 && I.b * I.d < 2)) continue; /* ver weg werpt een lantaarnpaal geen schaduw die je ziet */ const o = k * STAP_I; /* latere gevels: hun ramen en luiken doen er in de schaduw niet toe, dus verderop volstaat de grove vorm */ E.zet(m, I.r > 24 && !grof ? Math.min(niv, 1) : niv === 1 && this.bieb.kort[m] && Math.abs(c.d[o] - mx) + Math.abs(c.d[o + 2] - mz) > 52 ? 2 : niv, c.d, o); } } }
}
export const LOD0 = 62, LOD1 = 230, LF = 44;

const num = (n: number) => n.toFixed(1), L = (l: typeof LAGEN[number]) => num(laagNr(l));
/** Gemeenschappelijk: plaatsing en beweging van een instantie. */
export const INST_VS = /* glsl */`
#ifndef STRIJD
#define STRIJD 0
#endif
#if STRIJD == 1 && MENS == 0
#define MAATVAN 1.
#else
#define MAATVAN iB.x
#endif
in vec4 p; in vec4 n; in vec2 u; in vec4 e; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix;
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
#if MENS == 0 && STRIJD == 0
/** In aanbouw: alles boven de bouwhoogte zakt naar die hoogte. Zo blijft het gebouw op elk moment dicht, met een vloer als deksel, en is de schaduw net zo hoog als het werk. */
/** Een negatieve hoogte is een ruïne: dan is de rand grillig, met diepe happen, in plaats van een rechte bouwlaag. */
float rafel(vec2 p) { return .5 + .5 * sin(p.x * .41 + iB.y * 40. + 1.9 * sin(p.y * .23 + iB.y * 9.)) * sin(p.y * .47 + 1.6 * sin(p.x * .19)) + .16 * sin(p.x * 1.9 + p.y * 1.3); }
bool deksel(inout vec3 q) { float t = iB.w < 0. ? -iB.w * mix(.5, 1.45, rafel(q.xz)) : iB.w; if (q.y <= t) return false; q.y = t; return true; }
#endif
#if MENS == 1
void knik(inout vec3 q, inout vec3 nn, float y, float h) { mat2 R = mat2(cos(h), sin(h), -sin(h), cos(h)); vec2 a = R * vec2(q.y - y, q.z); q.y = a.x + y; q.z = a.y; nn.yz = R * nn.yz; }
void draai(inout vec3 q, inout vec3 nn, float h) { mat2 R = mat2(cos(h), -sin(h), sin(h), cos(h)); q.xz = R * q.xz; nn.xz = R * nn.xz; }
${MENS_VS}
#endif
#if STRIJD == 1
${STRIJD_VS(ZADEL)}
#else
void beweeg(inout vec3 q, inout vec3 nn, float deel, float w) {
  float t = uTijd.x, s = iB.y * 6.2832;
#if MENS == 1
  // iB.z = loopfase, iB.w = tempo (0 = staat stil, onder nul = werkt met de handen).
  if (deel > 8.5) { mensBeweeg(q, nn, deel, w, s, e.w); return; }
  // Vee: in stap zet een paard zijn benen één voor één neer (links achter, links voor, rechts achter, rechts voor), in draf twee aan twee.
  float draf = smoothstep(.74, .82, iB.w), kr = min(1., iB.w / .7); if (deel > 2.5 && deel < 6.5) {
    bool ach = deel > 4.5, li = deel < 3.5 || (ach && deel < 5.5); float u = fract(iB.z / 6.2832 - (ach ? (li ? 0. : .5) : li ? mix(.25, .5, draf) : mix(.75, 1., draf))), st = mix(.62, .46, draf), op = max(0., u - st) / (1. - st), z0 = ach ? -.7 : .55; q.z -= z0;
    float kn = -(ach ? .8 : 1.1) * kr * sin(3.1416 * op) * smoothstep(w * .5 + .06, w * .5 - .06, q.y), a = .45 * kr * (u < st ? 1. - 2. * u / st : 2. * smoothstep(0., 1., op) - 1.); mat2 K = mat2(cos(kn), sin(kn), -sin(kn), cos(kn)), H = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 yz = vec2(q.y - w * .5, q.z) * K; yz = vec2(yz.x - w * .5, yz.y) * H; q.y = yz.x + w; q.z = yz.y + z0; nn.yz = (nn.yz * K) * H;
  } else if (deel < 8.5) { float graas = iB.w > .01 && iB.w < .3 ? smoothstep(-.1, .5, sin(t * .11 + s * 3.)) : 0.; if (deel > 6.5) { float a = -(1.7 * graas + (.05 + .03 * draf) * kr * sin(iB.z * 2. + .8) + .05 * sin(t * .6 + s * 8.) * (1. - kr)) * smoothstep(.3, .72, q.z + (q.y - 1.35) * .4); mat2 H = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 yz = vec2(q.y - w, q.z - .45) * H; q.y = yz.x + w; q.z = yz.y + .45; nn.yz = nn.yz * H; } q.y += mix(.014, .038, draf) * kr * cos(iB.z * 2.); }
#else
  if (deel > .5 && deel < 1.5) { float a = t * (.35 + .25 * fract(iB.y)) + s; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); q.xy = R * q.xy; nn.xy = R * nn.xy; }
#endif
  if (deel > 1.5 && deel < 2.5) { float f = sin(t * 2.6 + q.x * 1.7 + q.y * 1.1 + s) + .5 * sin(t * 4.3 + q.x * 3.1 + s * 2.); q.z += f * w * .16; q.x += f * w * .03; nn.x += f * w * .12; }
}
#endif
`;
/** Per laag de soort: 0 dak, 1 riet, 2 ruwe steen, 3 gehouwen steen, 4 baksteen, 5 pleister (en de vakken van vakwerk), 6 balk, 7 plank. */
const STREEKSOORT = LAGEN.slice(0, 25).map(l => ({ leien: 0, pannen: 0, rood: 0, lei: 0, riet: 1, breuk: 2, veld: 2, blok: 3, baksteen: 4, pleister: 5, vakwerk: 5, balk: 6, plank: 7, plankgrijs: 7 } as Record<string, number>)[l] ?? -1);
/** De kleuren van ridder, kust, woud, orde en berg, in die volgorde van soorten. Het vierde getal is hoe sterk. */
const STREEKKLEUR: number[][][] = [
  [[.082, .094, .122, .92], [.24, .19, .11, .5], [.42, .38, .3, .85], [.5, .45, .355, .9], [.45, .38, .28, .85], [.62, .57, .47, .85], [.108, .05, .037, .85], [.19, .125, .085, .6]],
  [[.285, .118, .064, .92], [.3, .21, .115, .7], [.46, .4, .3, .85], [.56, .46, .32, .85], [.55, .43, .31, .85], [.73, .7, .63, .95], [.15, .115, .085, .7], [.24, .19, .14, .6]],
  [[.082, .078, .055, .9], [.165, .138, .08, .8], [.155, .16, .125, .85], [.185, .19, .15, .8], [.17, .12, .085, .8], [.36, .33, .22, .85], [.05, .035, .025, .85], [.092, .06, .041, .9]],
  [[.108, .116, .128, .9], [.24, .19, .11, .5], [.24, .11, .075, .5], [.55, .5, .41, .8], [.25, .105, .07, .9], [.62, .59, .52, .8], [.07, .055, .043, .7], [.165, .132, .1, .6]],
  [[.142, .139, .133, .9], [.14, .15, .075, .8], [.215, .22, .226, .85], [.265, .27, .275, .85], [.26, .24, .215, .8], [.52, .39, .23, .8], [.125, .073, .042, .85], [.205, .122, .068, .85]],
];
/** Waar de verver per streek goed in is: Ridderland meekrap en goud, Kustland wit, zeegroen en saffraan, Woudland mos en schors, Ordeland grijs, wit en nachtblauw, Bergland loden, oker en bruin. */
const VOLKSVERF: number[][][] = [
  [[.33, .05, .04], [.07, .1, .22], [.4, .28, .1], [.24, .045, .07], [.17, .11, .07], [.46, .4, .3], [.16, .05, .11], [.3, .09, .05], [.11, .13, .2]],
  [[.5, .47, .4], [.09, .22, .22], [.44, .28, .08], [.42, .17, .09], [.56, .53, .46], [.12, .2, .28], [.48, .36, .22], [.07, .15, .17], [.52, .44, .34]],
  [[.1, .125, .055], [.14, .095, .055], [.075, .1, .05], [.19, .14, .07], [.2, .085, .035], [.12, .11, .07], [.065, .075, .045], [.25, .2, .12], [.09, .06, .04]],
  [[.14, .14, .145], [.045, .06, .11], [.5, .48, .44], [.07, .07, .075], [.12, .06, .12], [.24, .235, .23], [.4, .385, .35], [.05, .045, .05], [.18, .165, .15]],
  [[.12, .135, .1], [.3, .19, .06], [.17, .11, .065], [.25, .055, .04], [.2, .19, .175], [.085, .1, .08], [.34, .27, .17], [.11, .07, .045], [.27, .13, .05]],
];
const BOUW_VS = PREC + UNIFORMS_GLSL + INST_VS + /* glsl */`
const float MAAT_L[14] = float[14](${LAGEN.slice(0, 14).map(l => num(MAAT[l])).join(', ')});
out vec3 vW; out vec3 vN; out vec2 vU; out vec3 vL; flat out vec4 vE; flat out vec4 vI; out float vAo;
#if MENS == 0 && STRIJD == 0
out float vRu; flat out vec4 vV; // kleur die deze streek aan dit materiaal geeft, en hoe sterk
const int SOORT[25] = int[25](${STREEKSOORT.join(', ')}); const vec4 STREEK[40] = vec4[40](${STREEKKLEUR.flat().map(k => `vec4(${k.map(q => q.toFixed(3)).join(', ')})`).join(', ')});
#endif
#if MENS == 1
flat out vec4 vK; // kleur en soort: 0 stof, 1 huid, 2 metaal, 3 haar, 4 dier
#if STRIJD == 1
float kans(float a) { return fract(fract(iB.y) * a); }
out vec3 vR; flat out vec4 vZ;
#else
float kans(float a) { return fract(fract(iB.y) * a); }
#endif
#if STRIJD == 0
const vec3 VERF[45] = vec3[45](${VOLKSVERF.flat().map(k => `vec3(${k.join(', ')})`).join(', ')});
#endif
vec3 verf(float s) { float k = floor(s * 9.);
#if STRIJD == 0
  if (iB.y >= 1.) return VERF[(int(iB.y) - 1) * 9 + int(k)];
#endif
  return k < 1. ? vec3(.27, .062, .045) : k < 2. ? vec3(.07, .1, .175) : k < 3. ? vec3(.33, .245, .13) : k < 4. ? vec3(.105, .135, .062) : k < 5. ? vec3(.17, .11, .07) : k < 6. ? vec3(.42, .37, .29) : k < 7. ? vec3(.19, .085, .12) : k < 8. ? vec3(.075, .135, .14) : vec3(.28, .145, .065); }
/** Verfstof, haar en huid uit het zaad; codes gelijk aan C in bak/mensen.ts. */
vec4 kleurMens(float c, float deel) {
  float licht = .82 + .36 * kans(311.7);
${STRIJD_KL}  if (deel < 8.5) { float k = kans(97.3); vec3 d = k < .3 ? vec3(.62, .42, .27) : k < .55 ? vec3(.34, .22, .15) : k < .72 ? vec3(.17, .14, .13) : k < .88 ? vec3(1.25, 1.12, .95) : vec3(.85, .6, .38); return vec4(c > 60. ? d : vec3(1.), 4.); }
  if (c < 15.) return vec4(1., 1., 1., 0.);
  if (c < 47.) return vec4(mix(vec3(1.05, .97, .92), vec3(.44, .33, .27), pow(kans(523.1), 2.6)) * mix(1., .93, kans(77.)) * (c > 35. ? vec3(.86, .62, .58) : c < 26. ? vec3(1., .84, .78) : vec3(1.)), 1.);
  if (c < 83.) { float h = kans(613.9); return vec4(h < .3 ? vec3(.075, .045, .028) : h < .5 ? vec3(.03, .022, .02) : h < .68 ? vec3(.17, .095, .045) : h < .8 ? vec3(.42, .28, .12) : h < .87 ? vec3(.3, .1, .035) : vec3(.42, .4, .38), 3.); }
  if (c < 115.) return vec4(1., 1., 1., 2.);
  if (c < 140.) return vec4(verf(kans(141.7)) * .62 * licht, 0.);
  if (c < 165.) { float h = kans(211.3); return vec4(h < .5 ? vec3(.17, .11, .07) : h < .75 ? vec3(.055, .05, .048) : h < .9 ? vec3(.36, .34, .31) : vec3(.62, .58, .5), 0.); }
  if (c < 190.) return vec4(verf(kans(173.9)) * licht * .95, 0.);
  if (c < 230.) { float h = kans(251.9) * 7.; return vec4(h < 1. ? vec3(.24, .03, .028) : h < 2. ? vec3(.045, .07, .2) : h < 3. ? vec3(.035, .105, .058) : h < 4. ? vec3(.13, .042, .13) : h < 5. ? vec3(.3, .185, .05) : h < 6. ? vec3(.03, .028, .034) : vec3(.18, .04, .085), 0.); }
  vec3 k = verf(kans(7.13)); return vec4(mix(k, vec3(dot(k, vec3(.33))) * vec3(1.15, 1., .8), .35 * kans(389.)) * licht, 0.);
}
#endif
#if STRIJD == 1 && MENS == 0
flat out vec3 vH;
#endif
void main() { vec3 q = p.xyz * SCHAAL, nn = n.xyz;
#if STRIJD == 1 && MENS == 0
  vH = e.z > 230. ? huisKleur(0) : e.z > 140. ? huisKleur(1) : vec3(1.);
#endif
#if MENS == 1
  vK = kleurMens(e.z, e.y);
#if STRIJD == 1
  vR = q; if (e.y > 28.5) vR += vec3(0., -${ZADEL.toFixed(3)}, .08); vZ = vec4(huisKleur(1), e.z > 245. && e.z < 252. && (e.y < 11.5 || e.y > 15.5) ? float(volkVan()) : -1.);
#endif
  if ((STRIJD == 1 || e.y < 11.5 || e.y > 15.5) && !draagt(e.w)) q = vec3(0., .9, 0.); else
#endif
  beweeg(q, nn, e.y, p.w * 4.);
  vU = u;
#if MENS == 0 && STRIJD == 0
  if (iB.w > 900. && e.y > 1.5 && e.y < 2.5 && abs(u.x - ${(((16 + STOF.blauw) % 8 + .5) / 8).toFixed(4)}) < .02 && abs(u.y - ${((Math.floor((16 + STOF.blauw) / 8) + .5) / 8).toFixed(4)}) < .02) vU.x += (iB.w - 999.) / 8.; // de vlag van het huis dat hier woont
  vRu = 0.; { float y0 = q.y; bool weg = deksel(q); if (iB.w < 0. && weg) vRu = 1.; if (weg && e.x < ${num(LAGEN.indexOf('schors') + 1)} && abs(nn.y) < .5) vU.y += (y0 - q.y) / MAAT_L[int(e.x + .5)]; } // stenen houden hun maat
#endif
  vL = q; q *= MAATVAN; float c = cos(iA.w), s = sin(iA.w); mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vW = R * q + iA.xyz; vN = R * nn;
#if MENS == 0
  if (e.y > 3.5 && e.y < 4.5) { float a = (STRIJD == 1 ? iB.w : iB.w - 999.) / max(p.w * 4., .2) * sign(n.x), ca = cos(a), sa = sin(a); vU = vec2(.625, .875) + mat2(ca, sa, -sa, ca) * (u - vec2(.625, .875)); } // wielen rollen in de textuur
#endif
#if MENS == 0 && STRIJD == 0
  { int v = int(iB.y), k = v > 0 && e.x < 24.5 ? SOORT[int(e.x + .5)] : -1; vV = k < 0 ? vec4(0.) : STREEK[(v - 1) * 8 + k]; if (v == 2 && k == 5) { float z = fract(iB.y * 6.1); vV.rgb = z < .62 ? vV.rgb : z < .8 ? vec3(.6, .47, .29) : z < .92 ? vec3(.58, .41, .32) : vec3(.46, .53, .54); } if (v == 4 && e.x < .5) vV = vec4(.17, .29, .24, .92); /* koper */ if (v == 5 && k == 5 && fract(iB.y * 6.1) > .6) vV.rgb = vec3(.6, .575, .52); }
#endif
  vE = vec4(e.x, e.y, e.z / 255., e.w / 255.); vI = iB; vAo = n.w * .5 + .5; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const BOUW_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + SHADE_GLSL + /* glsl */`
in vec3 vW; in vec3 vN; in vec2 vU; in vec3 vL; flat in vec4 vE; flat in vec4 vI; in float vAo;
#if MENS == 0 && STRIJD == 0
in float vRu; flat in vec4 vV;
#endif
 out vec4 uit;
#ifdef ULTRA
${HEMEL_GLSL}
/** Hoe hoog een steen of pan uitsteekt, afgelezen uit de foto: voegen zijn donker. */
float bult(vec2 u, float l, float m) { return smoothstep(.12, .62, dot(textureLod(uKl, vec3(u, l), m).rgb, vec3(.35, .45, .2))); }
/** Reliëf: volgt de blik door het hoogteverloop van de foto, zodat voegen echt diep liggen. Geeft de verschoven plek en de hoogte daar. */
vec3 relief(vec2 u, float l, vec3 n, float d) {
  vec3 px = dFdx(vW), py = dFdy(vW), a = cross(py, n), b = cross(n, px); vec2 ux = dFdx(u), uy = dFdy(u); float dt = dot(px, a); if (abs(dt) < 1e-12) return vec3(u, .6); vec3 V = normalize(uOog - vW); vec3 gu = (a * ux.x + b * uy.x) / dt, gv = (a * ux.y + b * uy.y) / dt; vec2 s = vec2(dot(gu, V), dot(gv, V)) / max(dot(V, n), .3) * (l > 7.5 && l < 8.5 ? .018 : .042) * smoothstep(48., 26., d);
  float mp = clamp(log2(max(length(ux), length(uy)) * 1024.), 0., 6.), h = 1., v = 1., H = bult(u, l, mp), w = H; vec2 q = u; for (int i = 0; i < 9; i++) { if (h <= H) break; w = H; v = h; h -= 1. / 9.; q -= s / 9.; H = bult(q, l, mp); } float t = clamp((v - w) / max((v - w) + (H - h), 1e-3), 0., 1.); return vec3(mix(q + s / 9., q, t), mix(w, H, t));
}
#else
uniform vec3 uTop;
#endif
vec3 palet(float s) { return s < .2 ? vec3(1.04, .99, .9) : s < .4 ? vec3(1.02, .94, .8) : s < .55 ? vec3(.95, .97, .97) : s < .7 ? vec3(1.06, .96, .82) : s < .85 ? vec3(.98, .92, .84) : vec3(1.03, 1.01, .97); }
/** Kleuren van stucwerk: gebroken wit, lichtgrijs, salie en duifblauw. Nooit beige. */ vec3 gestuukt(float s) { return s < .4 ? vec3(.72, .71, .67) : s < .62 ? vec3(.58, .6, .61) : s < .82 ? vec3(.5, .555, .47) : vec3(.45, .52, .58); }
/** Elke straat heeft panden van andere steen: rood, oranje, paarsbruin, bruin, zalm, zwart geteerd en ossenbloed. */ vec3 steenkleur(float s) { return s < .24 ? vec3(1.02, .96, .94) : s < .42 ? vec3(1.3, 1.02, .78) : s < .58 ? vec3(.62, .5, .54) : s < .72 ? vec3(.82, .82, .76) : s < .86 ? vec3(1.12, .84, .76) : s < .92 ? vec3(.6, .64, .66) : vec3(.92, .6, .52); }
#if MENS == 1
flat in vec4 vK;
#if STRIJD == 1
in vec3 vR; flat in vec4 vZ;
#endif
#endif
#if STRIJD == 1 && MENS == 0
flat in vec3 vH;
#endif
void main() {
#if STRIJD == 1 && MENS == 0
  ${STRIJD_FS}
#endif
  float lg = vE.x, eigen = vE.z; vec2 U = vU; vec3 nW = vN;
#if MENS == 0 && STRIJD == 0
  // De bouwlaag: een vloer van planken over de muren, tot het dak erop zit.
  // Bij een ruïne ligt daar los puin.
  bool vloer = vI.w < 0. ? vRu > .97 : vL.y > vI.w - .004; if (vloer && vI.w < 0.) { lg = ${L('breuk')}; U = vL.xz / 2.6; nW = normalize(cross(dFdx(vW), dFdy(vW))); if (nW.y < 0.) nW = -nW; eigen = .3; } else if (vloer) { lg = ${L('plank')}; U = vL.xz / 1.7; nW = vec3(0., 1., 0.); eigen = 0.; }
#endif
#if defined(ULTRA) && MENS == 0
  float dO = distance(vW, uOog); bool steen = lg < 8.5 && lg != ${L('riet')}; vec3 re = vec3(U, .6), nR = normalize(gl_FrontFacing ? nW : -nW); vec2 gx = dFdx(U), gy = dFdy(U); if (steen && dO < 48.) { re = relief(U, lg, nR, dO); U = re.xy; }
  vec4 t = textureGrad(uKl, vec3(U, lg), gx, gy); vec2 U2 = U; float af = 0.;
  if (lg == ${L('breuk')} || lg == ${L('veld')} || lg == ${L('blok')} || lg == ${L('pleister')}) { /* tweede stuk van dezelfde foto, met ruis gemengd: geen zichtbare herhaling */ af = smoothstep(.44, .56, texture(uRuis, vec2(dot(vW.xz, vec2(.73, .68)), vW.y) / 11.).b); U2 = U + (lg == ${L('blok')} ? vec2(.5, .5) : vec2(.37, .61)); if (af > .01) t = mix(t, textureGrad(uKl, vec3(U2, lg), gx, gy), af); }
#else
  vec4 t = texture(uKl, vec3(U, lg));
#endif
  vec3 alb = t.rgb * t.rgb;
#if MENS == 0 && STRIJD == 0
  if (abs(eigen - 234. / 255.) < .001 && lg == ${L('stof')}) { float k = fract(vI.y * 97.3), v = texture(uRuis, vL.zy * .9 + vI.y).b; alb = k < .34 ? vec3(.15, .062, .03) : k < .56 ? vec3(.06, .032, .02) : k < .7 ? vec3(.02, .018, .018) : k < .86 ? mix(vec3(.2), vec3(.5, .48, .45), smoothstep(.35, .6, v)) : vec3(.21, .12, .062); alb *= .8 + .4 * v; } // elk paard zijn eigen vacht
#endif
#if STRIJD == 1 && MENS == 0
  alb *= vH * roet;
#endif
  vec3 ng = normalize(gl_FrontFacing ? nW : -nW), nn = ng; float glas = 0., ao = vAo, ruw = .82; vec3 em = vec3(0.);
#if NORMAAL == 1
  
#if defined(ULTRA) && MENS == 0
  vec3 tn = leesN(mix(textureGrad(uNo, vec3(U, lg), gx, gy), textureGrad(uNo, vec3(U2, lg), gx, gy), step(.5, af)));
#else
  vec3 tn = leesN(texture(uNo, vec3(U, lg)));
#endif
   vec3 T = abs(ng.y) > .97 ? vec3(1., 0., 0.) : normalize(vec3(ng.z, 0., -ng.x)); nn = normalize(T * tn.x * 1.25 + cross(ng, T) * tn.y * 1.25 + ng * tn.z);
#endif
#if MENS == 1
  alb *= vK.rgb;
#if STRIJD == 1
  ${WAPEN_FS}
#endif
  vec3 kijk = normalize(uOog - vW); float rand = 1. - max(dot(kijk, ng), 0.); ruw = .95;
  if (vK.w < .5) { // Stof: brede vouwen die langs het lijf naar beneden trekken, geweven draad van dichtbij, en straatvuil langs de zoom.
    float hk = atan(vL.x, vL.z), va = distance(vW, uOog); vec2 pu = vec2(hk * .32 + vI.y * 7. + vL.y * .11 * sin(hk * 2. + vI.y * 40.), vL.y * .23 + vI.y); float pl = texture(uRuis, pu).g, ps = texture(uRuis, pu + vec2(.03, .0)).g - pl, pv = texture(uRuis, pu + vec2(0., .035)).g - pl;
    nn = normalize(nn + vec3(ng.z, 0., -ng.x) * ps * 1.9 - vec3(0., 1., 0.) * pv * 1.1); alb *= mix(.9, 1.06, pl) * mix(.93, 1.05, texture(uRuis, pu * 5.3).r); float dr = smoothstep(9., 2.5, va); if (dr > 0.) { vec2 wu = vec2(hk * 46., vL.y * 210.); alb *= 1. + .045 * dr * sin(wu.x * 6.2832 / 2.) * sin(wu.y * 3.1416); }
    alb *= mix(vec3(1.), vec3(.6, .53, .44), smoothstep(.34, .02, vL.y) * .7); alb += alb * rand * rand * .5;
  } else if (vK.w < 1.5) { ruw = .72; alb *= mix(vec3(1.), vec3(1.12, .96, .9), rand); em = alb * uZonKl * .05 * max(.35 - abs(dot(ng, uZon)), 0.); }
  else if (vK.w < 2.5) { // Metaal: spiegelt lucht en grond; donker staal is maliën, met ringetjes van dichtbij.
    float mal = step(alb.g, .13); if (mal > .5) { vec2 mu = vec2(atan(vL.x, vL.z) * 26., vL.y * 150.); float w = max(fwidth(mu.y), fwidth(mu.x)); alb *= 1. + (sin(mu.x * 6.2832 / 2. + floor(mu.y) * 3.14) * sin(mu.y * 6.2832)) * .7 * smoothstep(.7, .2, w); }
    float nh = dot(reflect(-kijk, nn), vec3(0., 1., 0.)); em = alb * mix(uGrond * .9, uHemel * 1.15 + uNevel * .25, smoothstep(-.3, .75, nh)) * (.3 + .7 * vAo) * mix(1., .7, mal); alb *= .5; ruw = mix(.26, .5, mal); }
  else if (vK.w < 3.5) { float st = texture(uRuis, vec2(atan(vL.x, vL.z) * 2.4 + vI.y, vL.y * .5)).r; alb *= mix(.62, 1.35, st); ruw = .82; }
#else
#if STRIJD == 1
  float s = fract(vI.y), vlek = texture(uRuis, vL.xz / 9. + vL.y / 7.).g; alb *= mix(.84, 1.12, vlek);
#else
  if (vloer) { ao = .9; alb *= vI.w < 0. ? .62 : 1.15; } float s = fract(vI.y), vlek = texture(uRuis, vW.xz / 37. + vW.y / 23.).g; alb *= mix(vec3(1.), palet(fract(s * 5.3)) * (.84 + .3 * fract(s * 17.7)), eigen) * mix(.84, 1.12, vlek);
  if (vE.w > .15 && vE.w < .35) { vec3 gem = pow(textureLod(uKl, vec3(.5, .5, lg), 8.).rgb, vec3(2.)); alb = gestuukt(fract(s * 7.1)) * mix(1., dot(alb, vec3(.33)) / max(dot(gem, vec3(.33)), .01), .45) * (.94 + .12 * fract(s * 17.7)); nn = normalize(mix(nn, ng, .7)); } // glad gestuukte gevel van latere eeuwen
  else if (vE.w > .07 && vE.w < .13) alb *= .42; // lijnolieverf
  else if (vE.w > .36 && vE.w < .48) { vec3 st = steenkleur(fract(s * 11.3)); if (lg == ${L('ver')}) { vec2 q = fract(U * 2.); q.y = 1. - q.y; float raam = step(abs(fract(q.x * 3.) - .5), .235) * step(min(abs(q.y - .24), abs(q.y - .72)), .108); st = mix(st, vec3(2.3, 2.4, 2.6), raam * smoothstep(.27, .16, t.r - t.b) * smoothstep(-.12, .04, t.r - t.b)); } alb *= st; } // elk pand zijn eigen steen; van ver blijven de geschilderde kozijnen wit
  if (vV.w > 0. && !vloer) { // De streek: elk volk zijn eigen dakpan, steen en hout. De foto geeft de tekening, de streek de kleur.
    vec3 gem = textureLod(uKl, vec3(.5, .5, lg), 8.).rgb; gem *= gem; float lu = dot(alb, vec3(.3, .55, .15)), gl = max(dot(gem, vec3(.3, .55, .15)), .004); vec3 doel = vV.rgb; if (lg == ${L('vakwerk')}) { float stijl_ = smoothstep(gl * .62, gl * .3, lu); gl = mix(gl * 1.25, gl * .22, stijl_); doel = mix(doel, vI.y < 2. ? vec3(.105, .046, .033) : vec3(.055, .038, .026), stijl_); }
    alb = mix(alb, doel * mix(vec3(lu / gl), alb / gem * .9, .22) * (.88 + .24 * fract(s * 23.7)), vV.w); }
  // Opspattend vuil onderaan, mos en strepen naar beneden.
  float muur = 1. - abs(ng.y); alb *= mix(vec3(1.), vec3(.66, .61, .53), muur * (1. - smoothstep(.0, 1.5, vL.y)) * .75); float regen = texture(uRuis, vec2(dot(vW.xz, vec2(.71, .7)) / 5., vW.y / 60.)).a; alb *= mix(1., .8, muur * smoothstep(.5, .85, regen)); if (ng.y > .3) alb = mix(alb, alb * vec3(.72, .86, .5), smoothstep(.6, .85, vlek) * .55);
#ifdef ULTRA
  { // Verwering: optrekkend vocht en alg onderaan, lekstrepen, mos op de schaduwkant van daken, verbleekte nokken.
    float r1 = texture(uRuis, vec2(dot(vW.xz, vec2(.71, .7)) / 2.1, vW.y / 9.)).r, r2 = texture(uRuis, vec2(dot(vW.xz, vec2(.71, .7)) / .9, vW.y / 26. + s)).g, no = .5 - .5 * dot(normalize(ng.xz + 1e-4), normalize(uZon.xz)); bool hout = lg > 9.5 && lg < 12.5;
    if (lg < 13.) { float vocht = muur * smoothstep(1.9, .1, vL.y + (r1 - .5) * 2.2); alb *= mix(vec3(1.), vec3(.6, .62, .5), vocht * .7); ruw -= vocht * .12; alb *= mix(1., .72, muur * smoothstep(.52, .8, r2) * smoothstep(.35, .65, r1) * .8); alb = mix(alb, dot(alb, vec3(.33)) * vec3(.62, .98, .38), (vocht * .5 + .25 * muur) * no * smoothstep(.45, .7, r1) * .55); if (ng.y > .25 && !hout) { float mos = smoothstep(.5, .72, r1 * .55 + vlek * .45 + no * .12); alb = mix(alb, dot(alb, vec3(.4)) * vec3(.92, 1.02, .5), mos * (lg == ${L('riet')} ? .16 : .42)); ruw = mix(ruw, .95, mos); } alb *= .86 + .28 * texture(uRuis, vec2(dot(vW.xz, vec2(.71, .7)), vW.y) / 3.7).b; /* geverfd hout en baksteen verschieten in weer en wind */ alb = mix(alb, vec3(dot(alb, vec3(.3, .5, .2))) * vec3(1.08, 1., .92), .2 + .12 * vlek); }
    if (steen) { ao *= mix(.62, 1.06, re.z); alb *= mix(.82, 1.05, re.z); }
    if (lg == ${L('lei')} || lg == ${L('leien')}) ruw = min(ruw, .5); else if (lg == ${L('blok')}) ruw = min(ruw, .7); else if (lg == ${L('pannen')} || lg == ${L('rood')}) ruw = min(ruw, .66);
  }
#endif
#endif
  if (lg == ${L('ramen')} || lg == ${L('ver')}) { glas = smoothstep(.02, .05, t.b - t.r); if (glas > 0.) { vec3 v = normalize(vW - uOog), r = reflect(v, normalize(mix(ng, nn, .25))); float fr = .06 + .94 * pow(1. - max(dot(-v, ng), 0.), 4.); 
#ifdef ULTRA
    /* Oud glas is nooit vlak: elk ruitje spiegelt een ander stukje lucht, of de overkant van de straat. */ vec2 rt = floor(vU * 32.); vec3 sch = vec3(fract(sin(dot(rt, vec2(12.9, 78.2))) * 437.5), fract(sin(dot(rt, vec2(39.3, 11.1))) * 837.1), .5) - .5; r = normalize(reflect(v, normalize(ng + sch * .07 + (nn - ng) * .12))); vec3 hem = mix(uGrond * 1.4 + uZonKl * .05, lucht(normalize(vec3(r.x, max(r.y, .02), r.z)), 0.), smoothstep(-.04, .16, r.y + .14 + (texture(uRuis, r.xz * .7 + s).r - .5) * .22)) + uZonKl * pow(max(dot(r, uZon), 0.), 420.) * 6.; fr = .09 + .91 * pow(1. - max(dot(-v, ng), 0.), 4.);
#else
    vec3 hem = mix(uNevel, uTop * 1.6, smoothstep(0., .5, r.y)) + uGloed * pow(max(dot(r, uZon), 0.), 60.) * 3.;
#endif
     alb = mix(alb, alb * .3, glas); em = hem * glas * (fr * .85 + .07); vec2 vak = floor(vU * 4.); float aan = step(fract(s * 91.7 + vak.x * .37 + vak.y * .61 + floor(vL.y / 2.6) * .43 + floor(dot(vL.xz, vec2(.31, .27))) * .29), vI.z < 0. ? 1. : .62) * (vI.z < 0. ? smoothstep(.12, .5, fract(-vI.z)) * (.35 + 1.9 * smoothstep(.3, .75, texture(uRuis, vec2(dot(vW.xz, vec2(.71, .7)) / 2.9 + s, vW.y / 4.1 - uTijd.x * .33)).r)) : vI.z * uTijd.z); /* in een brandend huis slaat het vuur achter elke ruit */ if (vI.z < 0.) em *= .3; em += (vI.z < 0. ? vec3(.82, .25, .012) : vec3(1.5, .62, .15)) * (.55 + .45 * smoothstep(.02, .3, t.g)) * glas * aan * .95; ruw = mix(ruw, .3, glas); } }
  if (vE.w > .5) { float f = .75 + .25 * sin(uTijd.x * 9. + s * 40.) * sin(uTijd.x * 5.3); em += alb * vec3(3.2, 1.7, .7) * f * (.6 + 1.6 * uTijd.z); }
#if STRIJD == 0
  if (vI.z < -.01) { // Brand en roet: achter de komma staat hoe heet het is, ervoor in achtsten hoe zwart.
    float roet = floor(-vI.z) / 8., heet = fract(-vI.z), q1 = texture(uRuis, vec2(dot(vW.xz, vec2(.71, .7)), vW.y * .6) / 7.).r, q2 = texture(uRuis, vW.xz / 2.3 + vW.y / 3.1).g, korst = clamp((roet * 1.5 + heet * .12 + .1 * smoothstep(0., 6., vL.y) * roet - (q1 * .65 + q2 * .35)) * 2.6, 0., 1.); alb = mix(alb, vec3(.021, .019, .018) + alb * .07 + .02 * q2 * q2, korst * .95); ruw = mix(ruw, .92, korst); glas *= 1. - korst;
    vec3 an = abs(ng); vec2 vl = an.y > .6 ? vW.xz : vec2(dot(vW.xz, normalize(vec2(ng.z, -ng.x) + 1e-4)), vW.y); float ad = texture(uRuis, vl / 1.3).r, /* van ver vervaagt het tot een gloed, anders zie je de herhaling in de ruis */ fijn = clamp(1.3 - (fwidth(vl.x) + fwidth(vl.y)) * 11., 0., 1.), gr = texture(uRuis, vl / 7.3 - uTijd.x * .008).g * .55 + texture(uRuis, vl.yx / 21.7 + .37).r * .45, fl = mix(.56, texture(uRuis, vl / .9 + vec2(0., -uTijd.x * .05)).b, .25 + .75 * fijn), naad = mix(.055, (1. - smoothstep(.0, .045, abs(ad - .5))) * smoothstep(.42, .62, fl), fijn), kool = smoothstep(.47, .68, gr + heet * .12) * korst * heet * (an.y > .3 ? 1. : .5); em += (mix(vec3(.55, .04, .004), vec3(1.5, .36, .04), smoothstep(.5, .8, fl)) * naad + vec3(.2, .02, .003) * smoothstep(.35, .7, fl) * (.18 + .5 * fijn)) * kool * (.6 + .3 * uTijd.z); }
#endif
  if (uSeizoen.x > .01) { float sn = smoothstep(.42, .72, ng.y + (vlek - .5) * .5) * uSeizoen.x; if (vI.z < 0.) sn *= 1. - smoothstep(.04, .38, fract(-vI.z) + (vlek - .5) * .3); alb = mix(alb, vec3(.74, .79, .87), sn * .95); ruw = mix(ruw, .7, sn); nn = normalize(mix(nn, ng, sn * .6)); }
#endif
  gStad = mix(1., .22, smoothstep(2.5, 10., vL.y)) * (1. - .7 * max(ng.y, 0.));
  float sch = max(dot(ng, uZon), 0.) > 0. ? schaduw(vW, ng) * wolkSch(vW) : 0.; vec3 k = belicht(alb, nn, ng, ao, sch, ruw, vW) + em; uit = uitvoer(nevel(k, vW));
}`;
const DIEPTE_VS = PREC + UNIFORMS_GLSL + INST_VS + /* glsl */`
#ifdef SCHIM
flat out vec3 vKl;
#endif
void main() { vec3 q = p.xyz * SCHAAL, nn = n.xyz;
#if MENS == 1
  if ((STRIJD == 1 || e.y < 11.5 || e.y > 15.5) && !draagt(e.w)) q = vec3(0., .9, 0.); else
#endif
  beweeg(q, nn, e.y, p.w * 4.);
#if MENS == 0 && STRIJD == 0
  deksel(q);
#endif
  q *= MAATVAN; float c = cos(iA.w), s = sin(iA.w); vec3 w = mat3(c, 0., -s, 0., 1., 0., s, 0., c) * q + iA.xyz; vec4 z = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * z;
#ifdef SCHIM
  vKl = huisKleur(0); z.z += 1.6; vec4 v = projectionMatrix * z; gl_Position.z = v.z / v.w * gl_Position.w; // pas zichtbaar als er echt iets voor staat
#endif
}`;
/** Silhouet in huiskleur, alleen waar een gebouw de figuur verbergt. */
const SCHIM_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + `flat in vec3 vKl; out vec4 uit; void main() { uit = uitvoer(vKl * 1.5 + .16); uit.a = .62; }`;
export const LEEG_FS = PREC + `out vec4 uit; void main() { uit = pakDiep(gl_FragCoord.z); }`;
export function bouwMaterialen(k: Kern, t: Texturen, b: Bieb) {
  const u = { uKl: t.U.uKl, uNo: t.U.uNo }, def = { SCHAAL: b.schaal.toFixed(1) as never, STRIJD: 0 };
  const uTint = { value: new THREE.Vector4(.6, 1, .5, .93) }; const SPOOK_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + LAGEN_GLSL + `in vec3 vN; in vec2 vU; flat in vec4 vE; in float vAo; out vec4 uit; uniform vec4 uTint; void main() { vec3 t = texture(uKl, vec3(vU, vE.x)).rgb, n = normalize(vN); vec3 k = t * t * (uZonKl * max(dot(n, uZon), 0.) + hemel(n) * vAo); uit = uitvoer(mix(k, uTint.rgb * (dot(k, vec3(.33)) * 1.6 + .12), .46)); uit.a = uTint.a; }`;
  return { uTint, spook: k.mat({ vs: BOUW_VS, fs: SPOOK_FS, u: { ...u, uTint }, def: { ...def, MENS: 0 }, blend: true, diepte: true }), bouw: k.mat({ vs: BOUW_VS, fs: BOUW_FS, u, def: { ...def, MENS: 0 } }), plaat: k.mat({ vs: BOUW_VS, fs: BOUW_FS, u, def: { ...def, MENS: 0, HDR: 0 } }), mens: k.mat({ vs: BOUW_VS, fs: BOUW_FS, u, def: { ...def, MENS: 1 }, kant: THREE.DoubleSide }), diepte: k.mat({ vs: DIEPTE_VS, fs: LEEG_FS, def: { ...def, MENS: 0 }, kant: THREE.DoubleSide }), diepteMens: k.mat({ vs: DIEPTE_VS, fs: LEEG_FS, def: { ...def, MENS: 1 }, kant: THREE.DoubleSide }), u };
}
/** Materialen voor soldaten, tuig en schepen; dezelfde belichting, eigen bewegingen en huiskleuren. */
export function strijdMaterialen(k: Kern, t: Texturen, b: Bieb, uHuis: THREE.IUniform, kanten = 2) {
  const u = { uKl: t.U.uKl, uNo: t.U.uNo, uHuis }, def = { SCHAAL: b.schaal.toFixed(1) as never, STRIJD: 1, KANTEN: kanten }, D = THREE.DoubleSide;
  return { mens: k.mat({ vs: BOUW_VS, fs: BOUW_FS, u, def: { ...def, MENS: 1 }, kant: D }), tuig: k.mat({ vs: BOUW_VS, fs: BOUW_FS, u, def: { ...def, MENS: 0 } }), diepteMens: k.mat({ vs: DIEPTE_VS, fs: LEEG_FS, u: { uHuis }, def: { ...def, MENS: 1 }, kant: D }), diepteTuig: k.mat({ vs: DIEPTE_VS, fs: LEEG_FS, u: { uHuis }, def: { ...def, MENS: 0 }, kant: D }), schim: [1, 0].map(MENS => { const m = k.mat({ vs: DIEPTE_VS, fs: SCHIM_FS, u: { uHuis }, def: { ...def, MENS, SCHIM: 1 }, kant: D }); m.depthFunc = THREE.GreaterDepth; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; return m; }) };
}
export { DEEL, STOF };

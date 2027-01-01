import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { LAGEN } from './lagen';
import { hash32 } from '../core/rng';

/**
 * Laadt gecomprimeerde texturen (KTX2) en voegt lagen samen tot één reeks. Zo zijn alle gebouwen en het
 * terrein met één gebonden textuur te tekenen. De lage reeks (512) komt eerst; de hoge vervangt hem later.
 */
export class Texturen {
  /** Uitpakkers draaien in eigen geheugen; staan ze even stil, dan gaan ze weg. */ private lader: KTX2Loader | null = null; private bezig = 0; private rust = 0; private uitpakker() { return this.lader ??= new KTX2Loader().setTranscoderPath(this.basis + 'basis/').setWorkerLimit(Math.min(4, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 1))).detectSupport(this.r); } kleur!: THREE.CompressedArrayTexture; norm!: THREE.CompressedArrayTexture; blad!: THREE.CompressedArrayTexture; bladN!: THREE.CompressedArrayTexture; imp!: THREE.CompressedArrayTexture; impN!: THREE.CompressedArrayTexture; wolken!: THREE.Texture; /** Ondergroei en stenen, alleen op Ultra. */ natK!: THREE.CompressedArrayTexture; natN!: THREE.CompressedArrayTexture; ruis: THREE.DataTexture;
  /** Gedeeld door alle materialen: een nieuwe reeks aansluiten en de oude opruimen gebeurt zo in één keer. */
  readonly U: Record<'uKl' | 'uNo' | 'uBlad' | 'uBladN' | 'uImp' | 'uImpN' | 'uWolk', THREE.IUniform> = { uKl: { value: null }, uNo: { value: null }, uBlad: { value: null }, uBladN: { value: null }, uImp: { value: null }, uImpN: { value: null }, uWolk: { value: null } };
  static SOORTEN = ['eik', 'linde', 'wilg', 'spar', 'den'] as const;
  constructor(private r: THREE.WebGLRenderer, private basis: string) { this.ruis = maakRuis(); }
  private async een(naam: string): Promise<THREE.CompressedTexture> { this.bezig++; clearTimeout(this.rust); try { return await this.uitpakker().loadAsync(`${this.basis}bak/tex/${naam}.ktx2`) as THREE.CompressedTexture; } finally { if (!--this.bezig) this.rust = setTimeout(() => { this.lader?.dispose(); this.lader = null; }, 4000) as unknown as number; } }
  private async reeks(namen: string[], q: string, af: () => void, aniso = 4): Promise<THREE.CompressedArrayTexture> {
    const t = await Promise.all(namen.map(async n => { const x = await this.een(`${n}-${q}`); af(); return x; })), m0 = t[0].mipmaps!, mips = m0.map((m, l) => { const g = (m.data as Uint8Array).byteLength, d = new Uint8Array(g * t.length); t.forEach((x, i) => d.set(new Uint8Array((x.mipmaps![l].data as Uint8Array).buffer, (x.mipmaps![l].data as Uint8Array).byteOffset, g), i * g)); return { data: d, width: m.width, height: m.height }; });
    const a = new THREE.CompressedArrayTexture(mips as never, m0[0].width, m0[0].height, t.length, t[0].format as THREE.CompressedPixelFormat, t[0].type); a.colorSpace = THREE.NoColorSpace; a.wrapS = a.wrapT = THREE.RepeatWrapping; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.anisotropy = Math.min(aniso, this.r.capabilities.getMaxAnisotropy()); a.needsUpdate = true; t.forEach(x => x.dispose()); this.r.initTexture(a); a.mipmaps = []; /* staat nu op de videokaart; een telefoon heeft dit geheugen hard nodig */ return a;
  }
  static NATUUR = ['fern_02', 'nettle_plant', 'weed_plant_02', 'dandelion_01', 'periwinkle_plant', 'rock_moss_set_02', 'rock_moss_set_01', 'tree_stump_01', 'dead_tree_trunk_02', 'dry_branches_medium_01', 'struik1', 'struik2', 'jongespar'].map((n, i) => `nat-${String(i).padStart(2, '0')}-${n}`);
  async laadNatuur() { [this.natK, this.natN] = await Promise.all([this.reeks(Texturen.NATUUR.map(n => n + '-k'), 'hoog', () => {}), this.reeks(Texturen.NATUUR.map(n => n + '-n'), 'hoog', () => {}, 2)]); }
  async laad(q: 'laag' | 'hoog', voortgang: (f: number) => void) {
    const L = LAGEN.map((l, i) => `${String(i).padStart(2, '0')}-${l}`), S = Texturen.SOORTEN; let n = 0; const tot = L.length * 2 + S.length * 4 + 3, af = () => voortgang(++n / tot); const oud = [this.kleur, this.norm, this.blad, this.bladN, this.imp, this.impN, this.wolken];
    const w0 = this.een(`wolken-${q}`).then(x => { af(); return x; }), na: Promise<unknown>[] = [], rij = (f: () => Promise<THREE.CompressedArrayTexture>) => { /* de scherpe reeksen één voor één: dat scheelt een telefoon honderden MB aan piekgeheugen */ const p = q === 'hoog' && na.length ? na[na.length - 1].then(f) : f(); na.push(p); return p; };
    const [k, no, b, bn, im, imn, w] = await Promise.all([rij(() => this.reeks(L.map(x => x + '-k'), q, af, q === 'hoog' ? 8 : 4)), rij(() => this.reeks(L.map(x => x + '-n'), q, af, 2)), rij(() => this.reeks([...S.map(s => s + '-blad-k'), 'kruid-k'], q, af)), rij(() => this.reeks([...S.map(s => s + '-blad-n'), 'kruid-n'], q, af)), rij(() => this.reeks(S.map(s => s + '-imp-k'), q, af)), rij(() => this.reeks(S.map(s => s + '-imp-n'), q, af)), w0]);
    this.kleur = k; this.norm = no; this.blad = b; this.bladN = bn; this.imp = im; this.impN = imn; for (const x of [im, imn]) { x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; } w.wrapS = THREE.RepeatWrapping; w.wrapT = THREE.ClampToEdgeWrapping; w.colorSpace = THREE.NoColorSpace; w.minFilter = THREE.LinearMipmapLinearFilter; w.magFilter = THREE.LinearFilter; w.needsUpdate = true; this.wolken = w; const U = this.U; U.uKl.value = k; U.uNo.value = no; U.uBlad.value = b; U.uBladN.value = bn; U.uImp.value = im; U.uImpN.value = imn; U.uWolk.value = w; for (const o of oud) o?.dispose();
  }
}
/** Naadloze ruis: vier onafhankelijke kanalen fBm. */
function maakRuis(): THREE.DataTexture {
  const N = 256, d = new Uint8Array(N * N * 4), v = (x: number, y: number, p: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), h = (a: number, b: number) => hash32(((a % p) + p) % p, ((b % p) + p) % p, s) / 4294967296; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w; };
  for (let c = 0; c < 4; c++) { const t = new Float32Array(N * N); let lo = 9, hi = -9; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, a = .5, p = c === 3 ? 16 : 4; for (let o = 0; o < 6; o++) { s += a * v(x / N * p, y / N * p, p, c * 17 + o); a *= .55; p *= 2; } t[y * N + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s); } for (let i = 0; i < N * N; i++) d[i * 4 + c] = Math.round((t[i] - lo) / (hi - lo) * 255); }
  const T = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.generateMipmaps = true; T.needsUpdate = true; return T;
}

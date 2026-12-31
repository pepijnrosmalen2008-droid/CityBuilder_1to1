import * as THREE from 'three';
import type { Veldtocht } from '../simulatie/veldtocht';
import type { Kern } from './kern';

// ════════════════════════════════════════════════════════════════════════════════════
// MIST: over land waar niemand van ons kijkt, hangt een dik wolkendek
// Een kleine kaart van het hele land met hoeveel licht erdoor komt. De nevel, die elk materiaal al gebruikt, leest hem
// mee: grond, bomen, huizen en zee worden samen dof. Kost één keer kijken per beeldpunt en verder niets.
// ════════════════════════════════════════════════════════════════════════════════════
/** Meters per vakje. */ const VAK = 96, /** Zoveel kleur en licht blijft er over: nooit gezien, ooit gezien, zee uit het zicht. */ ZON = [.34, .56, .56];

export class Mistlaag {
  private T: THREE.DataTexture; private d: Uint8Array; private nu: Float32Array; private wil: Float32Array; private prov: Uint8Array; private nx: number; private nz: number; private x0: number; private z0: number; private t = -9; private f = 0; private sterk = -1; private anders = true;
  constructor(private k: Kern, private v: Veldtocht) {
    const C = v.C, s = C.gwx(1) - C.gwx(0); this.x0 = C.gwx(0) - s / 2; this.z0 = C.gwz(0) - s / 2; this.nx = Math.ceil(C.gx * s / VAK); this.nz = Math.ceil(C.gz * s / VAK); const N = this.nx * this.nz; this.d = new Uint8Array(N).fill(255); this.nu = new Float32Array(N).fill(1); this.wil = new Float32Array(N).fill(1); this.prov = new Uint8Array(N);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.prov[j * this.nx + i] = C.provincie(Math.min(C.gwx(C.gx - 2), this.x0 + (i + .5) * VAK), Math.min(C.gwz(C.gz - 2), this.z0 + (j + .5) * VAK));
    this.T = new THREE.DataTexture(this.d, this.nx, this.nz, THREE.RedFormat, THREE.UnsignedByteType); this.T.unpackAlignment = 1; this.T.minFilter = this.T.magFilter = THREE.LinearFilter; this.T.needsUpdate = true; this.reken(); this.nu.set(this.wil); this.schrijf();
  }
  /** Waar kijken onze mensen nu? */
  private reken() {
    const z = this.v.rijk.z, P = this.v.rijk.prov, W = this.wil, S = P.map(p => p.zee ? ZON[2] : z.stand(p) === 2 && !p.eigenaar ? 1 : ZON[Math.min(1, z.stand(p))]); for (let k = 0; k < W.length; k++) W[k] = S[this.prov[k]] ?? 1;
    for (const o of z.ogen(0)) { const r = o.r / VAK, x = (o.x - this.x0) / VAK - .5, y = (o.z - this.z0) / VAK - .5; for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(this.nz - 1, Math.ceil(y + r)); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(this.nx - 1, Math.ceil(x + r)); i++) { const d = Math.hypot(i - x, j - y) / r; if (d >= 1) continue; const k = j * this.nx + i, a = Math.min(1, (1 - d) * 4); W[k] = Math.max(W[k], W[k] + (1 - W[k]) * a); } }
    this.anders = true;
  }
  private schrijf() { for (let k = 0; k < this.d.length; k++) this.d[k] = this.nu[k] * 255; this.T.needsUpdate = true; }
  /** Schuift het wolkendek mee. Hooguit tien keer per seconde, en alleen als er iets verandert. */
  stap(tijd: number, aan: boolean) {
    const U = this.k.U, z = this.v.rijk.z, wil = aan && z.mist ? 1 : 0; if (this.sterk < 0) this.sterk = wil; this.sterk += (wil - this.sterk) * .06; if (Math.abs(wil - this.sterk) < .004) this.sterk = wil; U.uBlikA.value = this.sterk; if (U.uBlik.value !== this.T) { U.uBlik.value = this.T; (U.uBlikV.value as THREE.Vector4).set(this.x0, this.z0, 1 / (this.nx * VAK), 1 / (this.nz * VAK)); }
    if (!wil || this.f++ % 6) return; if (Math.abs(tijd - this.t) > 1) { this.t = tijd; this.reken(); } if (!this.anders) return; let m = 0; const A = this.nu, W = this.wil; for (let k = 0; k < A.length; k++) { const q = W[k] - A[k]; if (q > .004 || q < -.004) { A[k] += q * .22; m = 1; } } this.anders = m > 0; if (m) this.schrijf();
  }
  weg() { this.T.dispose(); }
}

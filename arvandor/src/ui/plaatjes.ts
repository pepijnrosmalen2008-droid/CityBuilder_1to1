import * as THREE from 'three';
import { Gebouw, GebouwType, STANDEN, info } from '../core/gebouwen';
import { VOLKPAK, modelIn, volkModel } from '../core/stijl';
import { modelNaam } from '../render/stad';
import type { Beeld } from '../render/beeld';
import { STAP_I } from '../render/bieb';

/** Kleine foto's van de echte 3D-modellen, één per beeldje gemaakt zodat het spel niet hapert. */
export class Plaatjes {
  private klaar = new Map<string, string>(); private rij: string[] = []; versie = 0; private rt = new THREE.WebGLRenderTarget(240, 156, { samples: 4 }); private cam = new THREE.PerspectiveCamera(26, 240 / 156, 1, 900); private sc = new THREE.Scene(); private buf = new Uint8Array(240 * 156 * 4); private cv = document.createElement('canvas');
  constructor(private B: Beeld) { this.sc.matrixWorldAutoUpdate = false; this.cv.width = 240; this.cv.height = 156; }
  /** Verwijzing naar het plaatje; leeg zolang het nog in de rij staat. */
  van(model: string) { const p = this.klaar.get(model); if (p === undefined && !this.rij.includes(model) && this.B.bieb.nr.has(model)) this.rij.push(model); return p ?? ''; }
  /** Hetzelfde gebouw in een andere stijl; leeg zolang dat pakket nog binnenkomt. */ stijlfoto(model: string, s: number) { const n = s ? modelIn(model, s) : volkModel(model, this.volk); if (!this.B.bieb.nr.has(n)) { this.B.bieb.vraag?.(s || VOLKPAK + this.volk); return ''; } return this.van(n); }
  /** Een gebouw zoals het er nu bij staat. */ gebouw(g: Gebouw, stijl: number) { return this.van(modelNaam(this.B.bieb, g, stijl, this.volk)); }
  /** Bouwstijl waarin nu gebouwd wordt, voor de plaatjes in de bouwbalk. */ stijl = 0; private get volk() { return this.B.stad?.volk ?? 0; }
  type(t: GebouwType, stand = 0) { const m = t === 'huis' ? STANDEN[stand].modellen[0] : info(t).modellen[Math.min(stand, info(t).modellen.length - 1)], n = this.stijl ? modelIn(m, this.stijl) : volkModel(m, this.volk); return this.van(this.B.bieb.nr.has(n) ? n : m); }
  stap() {
    const model = this.rij.shift(); if (!model) return; const B = this.B, k = B.k, nr = B.bieb.nr.get(model)!, I = B.bieb.info[nr], g = B.bieb.geo(nr, 0), d = new Float32Array(STAP_I); d.set([0, 0, 0, 0, 1, .37 + this.volk, 0, 999]); const b = new THREE.InstancedInterleavedBuffer(d, STAP_I); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 1; const m = new THREE.Mesh(g, B.mats.plaat); m.frustumCulled = false; this.sc.add(m);
    const r = Math.max(I.r, 2), a = .62, H = I.h; this.cam.position.set(Math.sin(a) * r * 3.7, H * .45 + r * 1.55, Math.cos(a) * r * 3.7); this.cam.lookAt(0, H * .42, 0); this.cam.updateMatrixWorld(); const U = k.U, mist = (U.uMist.value as THREE.Vector4).clone(), oog = (U.uOog.value as THREE.Vector3).clone(), zon = (U.uZon.value as THREE.Vector3).clone(), schM = (U.uSchM.value as THREE.Vector4).clone(), tijd = (U.uTijd.value as THREE.Vector4).clone(), sz = (U.uSeizoen.value as THREE.Vector4).clone(); U.uSchM.value.set(schM.x, 1e7, 1e7, 0); (U.uMist.value as THREE.Vector4).set(0, .0016, 0, 1.12); U.uTijd.value.set(0, 0, 0, 0); U.uSeizoen.value.set(0, 0, .5, 1); (U.uOog.value as THREE.Vector3).copy(this.cam.position); (U.uZon.value as THREE.Vector3).set(-.35, .55, .75).normalize();
    const R = B.r, o = R.getRenderTarget(), kl = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(); R.setRenderTarget(this.rt); R.setClearColor(0, 0); R.clear(); R.render(this.sc, this.cam); R.readRenderTargetPixels(this.rt, 0, 0, 240, 156, this.buf); R.setRenderTarget(o); R.setClearColor(kl, al); (U.uMist.value as THREE.Vector4).copy(mist); (U.uOog.value as THREE.Vector3).copy(oog); (U.uZon.value as THREE.Vector3).copy(zon); (U.uSchM.value as THREE.Vector4).copy(schM); (U.uTijd.value as THREE.Vector4).copy(tijd); (U.uSeizoen.value as THREE.Vector4).copy(sz); this.sc.clear(); B.bieb.los(g);
    const c = this.cv.getContext('2d')!, D = c.createImageData(240, 156); for (let y = 0; y < 156; y++) D.data.set(this.buf.subarray((155 - y) * 960, (156 - y) * 960), y * 960); for (let i = 3; i < D.data.length; i += 4) D.data[i] = D.data[i] ? 255 : 0; c.putImageData(D, 0, 0); this.klaar.set(model, this.cv.toDataURL('image/webp', .86)); this.versie++;
  }
}

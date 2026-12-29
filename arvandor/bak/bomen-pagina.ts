// Draait in een onzichtbare browser (zie bomen.mjs). Zet een fotogescande boom om in:
// 1. een impostor-atlas van 8 x 8 aanzichten over de halve bol (kleur+alfa en normaal+occlusie);
// 2. een bladkaarten-atlas (2 x 2 stukken kroon, gefotografeerd uit het echte model);
// 3. twee lichte modellen: stam met takken plus bladkaarten op de zwaartepunten van het echte blad.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'meshoptimizer';

interface Opt { naam: string; url: string; alfa: string; knopen: string[] | null; blad: string; hoogte: number; naald: boolean; frame: number; K: [number, number]; kaart: number; k: number; /** Alleen de fijne modellen voor stand Ultra maken. */ fijn?: boolean; /** Alleen de bladkaarten opnieuw. */ blad2?: boolean; fijnK?: number; /** Driehoeken voor het hout per niveau. */ hout?: [number, number] }
const G = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false });
const post = (naam: string, data: BodyInit) => fetch('/uit/' + naam, { method: 'POST', body: data });
const log = (...a: unknown[]) => console.log(...a);

const VS = `attribute float aAo; varying vec2 vUv; varying vec3 vN; varying float vAo; varying vec3 vP;
void main(){ vUv = uv; vN = normal; vAo = aAo; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = `uniform sampler2D tK, tA; uniform float uAlfa, uModus; uniform vec3 uMid; uniform vec4 uBol; uniform vec3 uUit; uniform float uRafel; varying vec2 vUv; varying vec3 vN; varying float vAo; varying vec3 vP;
float h(vec3 p){ return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.7))) * 43758.5); }
void main(){
  if (uAlfa > 0.5 && texture2D(tA, vUv).r < 0.3) discard;
  // Bladkaart: naar de rand toe steeds minder plukjes, zodat de kroon rafelt in plaats van bolletjes te vormen.
  if (uBol.w > 0.0 && distance(vP, uBol.xyz) > uBol.w * mix(1.0, 0.5 + 0.5 * h(vP * 11.0 / uBol.w) * (0.55 + 0.45 * h(vP * 4.0 / uBol.w + 9.0)), uRafel)) discard;
  if (uModus < 0.5) { vec3 k = texture2D(tK, vUv).rgb; if (uBol.w > 0.0) { /* wat dieper in de kluit zit ligt in de schaduw van de rest */ float dp = dot(vP - uBol.xyz, uUit) / uBol.w; vec3 q = normalize(gl_FrontFacing ? vN : -vN); k *= mix(0.42, 1.08, smoothstep(-0.55, 0.5, dp)) * (0.9 + 0.2 * abs(q.y)); } gl_FragColor = vec4(k * (0.82 + 0.18 * vAo), 1.0); }
  else { vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    // Blad: mengen met de bolnormaal van de kroon; geeft zachte, ronde belichting.
    if (uAlfa > 0.5) { vec3 b = normalize(vP - uMid); if (dot(n, b) < 0.0) n = -n; n = normalize(mix(n, b, 0.6)); }
    gl_FragColor = vec4(n * 0.5 + 0.5, max(0.02, vAo)); }
}`;

const tex = async (u: string) => { const t = await new THREE.TextureLoader().loadAsync(u); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };

/** Tekent en geeft RGBA terug, verkleind met factor ss (alfa = dekking; kleur alleen uit bedekte pixels). */
function teken(scene: THREE.Scene, cam: THREE.Camera, maat: number, ss: number) {
  const n = maat * ss;
  G.setSize(n, n, false); G.setClearColor(0x000000, 0); G.clear(); G.render(scene, cam);
  const gl = G.getContext(), d = new Uint8Array(n * n * 4); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, d);
  return { d, n };
}
/** Kleur en normaal samen verkleinen; dekking komt uit de kleurpas (alfa 255 = geraakt). */
function verklein(kl: Uint8Array, nr: Uint8Array, n: number, ss: number) {
  const m = n / ss, a = new Float32Array(m * m * 4), b = new Float32Array(m * m * 4);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    let c = 0; const o = ((m - 1 - y) * m + x) * 4;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const q = ((y * ss + j) * n + x * ss + i) * 4;
      if (kl[q + 3] > 127) { c++; for (let k = 0; k < 3; k++) a[o + k] += kl[q + k]; for (let k = 0; k < 4; k++) b[o + k] += nr[q + k]; }
    }
    if (c) { for (let k = 0; k < 3; k++) a[o + k] /= c; for (let k = 0; k < 4; k++) b[o + k] /= c; }
    a[o + 3] = c / (ss * ss) * 255;
  }
  return { a, b, m };
}
/** Kleur uitsmeren in doorzichtige pixels (geen donkere randen bij verkleinen). */
function smeer(a: Float32Array, b: Float32Array, m: number, stappen: number) {
  let vol = new Uint8Array(m * m); for (let i = 0; i < m * m; i++) vol[i] = a[i * 4 + 3] > 8 ? 1 : 0;
  for (let s = 0; s < stappen; s++) {
    const nv = vol.slice();
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const i = y * m + x; if (vol[i]) continue;
      let c = 0; const sa = [0, 0, 0], sb = [0, 0, 0, 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m || Y >= m) continue; const j = Y * m + X; if (!vol[j]) continue; c++; for (let k = 0; k < 3; k++) sa[k] += a[j * 4 + k]; for (let k = 0; k < 4; k++) sb[k] += b[j * 4 + k]; }
      if (c) { for (let k = 0; k < 3; k++) a[i * 4 + k] = sa[k] / c; for (let k = 0; k < 4; k++) b[i * 4 + k] = sb[k] / c; nv[i] = 1; }
    }
    vol = nv;
  }
}
const hemiDir = (u: number, v: number) => { const px = u * 2 - 1, pz = v * 2 - 1; const x = (px + pz) / 2, z = (px - pz) / 2, y = 1 - Math.abs(x) - Math.abs(z); return new THREE.Vector3(x, Math.max(y, 0), z).normalize(); };

async function bak(o: Opt) {
  const t0 = performance.now();
  const gltf = await new GLTFLoader().loadAsync(o.url);
  const alfa = await tex(o.alfa); alfa.generateMipmaps = false; alfa.minFilter = THREE.LinearFilter; // geen mipmaps: die maken blad op afstand te dun
  gltf.scene.updateMatrixWorld(true);
  const delen: { geo: THREE.BufferGeometry; blad: boolean; k: THREE.Texture; stam: boolean }[] = [];
  gltf.scene.traverse(q => {
    const m = q as THREE.Mesh; if (!m.isMesh) return;
    if (o.knopen && !o.knopen.some(k => m.name.includes(k) || (m.parent?.name ?? '').includes(k))) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const g = m.geometry; const w = new THREE.Matrix4().makeRotationFromQuaternion(m.quaternion); g.applyMatrix4(w);
    const k = mat.map!; k.colorSpace = THREE.NoColorSpace; k.needsUpdate = true;
    delen.push({ geo: g, blad: mat.name.includes(o.blad), k, stam: /trunk|^island_tree_02$/.test(mat.name) });
  });
  // Maat: voet op nul, midden van de stam op de oorsprong, hoogte volgens opgave.
  const doos = new THREE.Box3(); for (const d of delen) { d.geo.computeBoundingBox(); doos.union(d.geo.boundingBox!); }
  const hout = delen.filter(d => !d.blad); let vx = 0, vz = 0, vn = 0;
  for (const d of (hout.length ? hout : delen)) { const p = d.geo.attributes.position; for (let i = 0; i < p.count; i += 7) if (p.getY(i) < doos.min.y + (doos.max.y - doos.min.y) * .06) { vx += p.getX(i); vz += p.getZ(i); vn++; } }
  const f = o.hoogte / (doos.max.y - doos.min.y), M = new THREE.Matrix4().makeScale(f, f, f).multiply(new THREE.Matrix4().makeTranslation(-vx / Math.max(1, vn), -doos.min.y, -vz / Math.max(1, vn)));
  for (const d of delen) d.geo.applyMatrix4(M);
  doos.applyMatrix4(M);
  // Blad: zwaartepunten van driehoeken; dichtheidsraster voor de occlusie.
  const V = 44, maat = doos.getSize(new THREE.Vector3()), cel = Math.max(maat.x, maat.y, maat.z) / V, R3 = new Float32Array(V * V * V);
  const vi = (x: number, y: number, z: number) => { const i = Math.floor((x - doos.min.x) / cel), j = Math.floor((y - doos.min.y) / cel), k = Math.floor((z - doos.min.z) / cel); return i < 0 || j < 0 || k < 0 || i >= V || j >= V || k >= V ? -1 : (k * V + j) * V + i; };
  const pts: number[] = []; let area = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (const d of delen) {
    const p = d.geo.attributes.position, ix = d.geo.index!; const stap = Math.max(1, Math.floor(ix.count / 3 / 400000));
    for (let t = 0; t < ix.count; t += 3 * stap) {
      A.fromBufferAttribute(p, ix.getX(t)); B.fromBufferAttribute(p, ix.getX(t + 1)); C.fromBufferAttribute(p, ix.getX(t + 2));
      const ar = B.clone().sub(A).cross(C.clone().sub(A)).length() * .5 * stap; const c = A.add(B).add(C).multiplyScalar(1 / 3); const q = vi(c.x, c.y, c.z);
      if (q >= 0) R3[q] += ar; if (d.blad) { area += ar; pts.push(c.x, c.y, c.z); }
    }
  }
  const mid = new THREE.Vector3(); for (let i = 0; i < pts.length; i += 3) mid.add(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2])); mid.multiplyScalar(3 / Math.max(3, pts.length));
  const kroonMid = mid.clone(); kroonMid.y -= maat.y * .12;
  const richt: THREE.Vector3[] = []; for (let i = 0; i < 18; i++) { const y = 1 - (i + .5) / 18 * 1.35, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; richt.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  const kDicht = o.k * 1 / (cel * cel);
  const aoV = new Float32Array(V * V * V);
  for (let k = 0; k < V; k++) for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    let s = 0; for (const r of richt) { let som = 0; for (let t = 1; t < 16; t++) { const x = Math.round(i + r.x * t), y = Math.round(j + r.y * t), z = Math.round(k + r.z * t); if (x < 0 || y < 0 || z < 0 || x >= V || y >= V || z >= V) break; som += R3[(z * V + y) * V + x]; } s += Math.exp(-som * kDicht); }
    aoV[(k * V + j) * V + i] = s / richt.length;
  }
  const ao = (x: number, y: number, z: number) => { const q = vi(x, y, z); return q < 0 ? 1 : aoV[q]; };
  const scene = new THREE.Scene(), mats: THREE.ShaderMaterial[] = [], stammen: THREE.Mesh[] = [];
  for (const d of delen) {
    const p = d.geo.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = Math.min(1, ao(p.getX(i), p.getY(i), p.getZ(i)) * 1.15);
    d.geo.setAttribute('aAo', new THREE.BufferAttribute(a, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, uniforms: { tK: { value: d.k }, tA: { value: alfa }, uAlfa: { value: d.blad ? 1 : 0 }, uModus: { value: 0 }, uMid: { value: kroonMid }, uBol: { value: new THREE.Vector4(0, 0, 0, 0) }, uUit: { value: new THREE.Vector3() }, uRafel: { value: o.hout ? .35 : 1 } } });
    mats.push(m); const me = new THREE.Mesh(d.geo, m); me.frustumCulled = false; scene.add(me); if (d.stam) stammen.push(me);
  }
  // 1. Impostor.
  const cen = doos.getCenter(new THREE.Vector3()); let R = 0;
  for (const d of delen) { const p = d.geo.attributes.position; for (let i = 0; i < p.count; i += 5) R = Math.max(R, Math.hypot(p.getX(i) - cen.x, p.getY(i) - cen.y, p.getZ(i) - cen.z)); }
  if (o.fijn) { await fijn(o, delen, pts, ao, kroonMid, maat, cen, R); log(o.naam, 'fijn klaar', ((performance.now() - t0) / 1000).toFixed(0) + ' s'); return; }
  const F = 8, fr = o.frame, N = F * fr, atA = new Uint8ClampedArray(N * N * 4), atB = new Uint8ClampedArray(N * N * 4);
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, .1, R * 4);
  const foto = (c: THREE.Camera, px: number, ss: number) => { mats.forEach(m => m.uniforms.uModus.value = 0); const k = teken(scene, c, px, ss); mats.forEach(m => m.uniforms.uModus.value = 1); const n = teken(scene, c, px, ss); return verklein(k.d, n.d, k.n, ss); };
  if (!o.blad2) for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    const dir = hemiDir(i / (F - 1), j / (F - 1));
    cam.position.copy(cen).addScaledVector(dir, R * 2); cam.up.set(0, 1, 0); if (dir.y > .999) cam.up.set(0, 0, -1); cam.lookAt(cen); cam.updateMatrixWorld();
    const { a, b, m } = foto(cam, fr, 3); smeer(a, b, m, 6);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const s = (y * m + x) * 4, q = ((j * m + y) * N + i * m + x) * 4; for (let k = 0; k < 4; k++) { atA[q + k] = a[s + k]; atB[q + k] = b[s + k]; } }
  }
  if (!o.blad2) log(o.naam, 'impostor klaar', ((performance.now() - t0) / 1000).toFixed(0) + ' s', 'R', R.toFixed(2));
  if (!o.blad2) await post(`${o.naam}-imp-k.rgba?w=${N}&h=${N}`, atA.buffer); if (!o.blad2) await post(`${o.naam}-imp-n.rgba?w=${N}&h=${N}`, atB.buffer);
  // 2. Bladkaarten: vier stukken buitenkroon.
  let zaad = 7; const rnd = () => { zaad = (zaad * 16807) % 2147483647; return zaad / 2147483647; };
  const kmeans = (K: number, n: number) => {
    const P: THREE.Vector3[] = []; for (let i = 0; i < n; i++) { const q = Math.floor(rnd() * pts.length / 3) * 3; P.push(new THREE.Vector3(pts[q], pts[q + 1], pts[q + 2])); }
    // Buitenste blad telt zwaarder: dat zie je.
    const w = P.map(p => .35 + Math.pow(Math.min(1, ao(p.x, p.y, p.z) * 1.3), 1.5));
    let c = P.slice(0, K).map(p => p.clone()); const van = new Int32Array(n);
    for (let it = 0; it < 14; it++) {
      const s = c.map(() => new THREE.Vector3()), g = new Float32Array(K);
      for (let i = 0; i < n; i++) { let b = 0, bd = 1e9; for (let k = 0; k < K; k++) { const d = P[i].distanceToSquared(c[k]); if (d < bd) { bd = d; b = k; } } van[i] = b; s[b].addScaledVector(P[i], w[i]); g[b] += w[i]; }
      c = c.map((q, k) => g[k] ? s[k].multiplyScalar(1 / g[k]) : q);
    }
    const r = new Float32Array(K), t = new Float32Array(K); for (let i = 0; i < n; i++) { r[van[i]] += P[i].distanceTo(c[van[i]]); t[van[i]]++; }
    return c.map((p, k) => ({ p, r: t[k] ? r[k] / t[k] : 0 })).filter(q => q.r > 0);
  };
  // Stukken met het meeste blad eerst, maar niet te dicht bij elkaar.
  const rr0 = Math.max(maat.x, maat.y) * o.kaart, telBij = (c: THREE.Vector3) => { let n = 0; for (let i = 0; i < pts.length; i += 3 * 37) if ((pts[i] - c.x) ** 2 + (pts[i + 1] - c.y) ** 2 + (pts[i + 2] - c.z) ** 2 < rr0 * rr0) n++; return n * (.6 + .4 * Math.min(1, c.distanceTo(kroonMid) / (maat.y * .3))); };
  const rang = kmeans(o.K[0], 7000).map(c => ({ ...c, n: telBij(c.p) })).sort((a, b) => b.n - a.n), groot: typeof rang = [];
  for (const c of rang) if (groot.length < 4 && groot.every(g => g.p.distanceTo(c.p) > rr0 * .9)) groot.push(c); while (groot.length < 4) groot.push(rang[groot.length]);
  const KN = 1024, kA = new Uint8ClampedArray(KN * KN * 4), kB = new Uint8ClampedArray(KN * KN * 4);
  for (const s of stammen) s.visible = false; // geen stukken stam op een bladkaart
  for (let q = 0; q < 4; q++) {
    const c = groot[q], rr = Math.max(maat.x, maat.y) * o.kaart;
    const uit = c.p.clone().sub(kroonMid).normalize(); if (o.naald) { uit.y = .75; uit.normalize(); } else { uit.y = uit.y * .5 + .1; uit.normalize(); }
    mats.forEach(m => { m.uniforms.uBol.value.set(c.p.x, c.p.y, c.p.z, rr); m.uniforms.uUit.value.copy(uit); });
    const kc = new THREE.OrthographicCamera(-rr, rr, rr, -rr, .01, rr * 6); kc.position.copy(c.p).addScaledVector(uit, rr * 3); kc.up.set(0, 1, 0); kc.lookAt(c.p); kc.updateMatrixWorld();
    const { a, b, m } = foto(kc, 512, 3); smeer(a, b, m, 24);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const s = (y * m + x) * 4, t = (((q >> 1) * m + y) * KN + (q & 1) * m + x) * 4; for (let k = 0; k < 4; k++) { kA[t + k] = a[s + k]; kB[t + k] = b[s + k]; } }
  }
  mats.forEach(m => m.uniforms.uBol.value.set(0, 0, 0, 0));
  await post(`${o.naam}-blad-k.rgba?w=${KN}&h=${KN}`, kA.buffer); await post(`${o.naam}-blad-n.rgba?w=${KN}&h=${KN}`, kB.buffer);
  for (const s of stammen) s.visible = true; if (o.blad2) { log(o.naam, 'bladkaarten klaar'); return; }
  // 3. Modellen. Stam: doorsneden van het echte hout per hoogte; takken: vanaf de stam naar de bladgroepen.
  const stam: { p: THREE.Vector3; r: number }[] = [];
  const HS = 9, top = o.naald ? .9 : .42;
  for (let s = 0; s <= HS; s++) {
    const y = s / HS * top * maat.y; const c = new THREE.Vector3(); let n = 0; const L: number[] = []; const vorig = stam[stam.length - 1]?.p ?? new THREE.Vector3(0, 0, 0), rz = (stam[stam.length - 1]?.r ?? maat.y * .06) * 2.2 + maat.y * .02;
    for (const d of (hout.length ? hout : [])) { const p = d.geo.attributes.position; for (let i = 0; i < p.count; i += 3) { const py = p.getY(i); if (Math.abs(py - y) > maat.y * .025) continue; const x = p.getX(i), z = p.getZ(i); if (Math.hypot(x - vorig.x, z - vorig.z) > rz) continue; c.x += x; c.z += z; n++; L.push(x, z); } }
    if (n < 8) break; c.multiplyScalar(1 / n); c.y = y; let r = 0; for (let i = 0; i < L.length; i += 2) r += Math.hypot(L[i] - c.x, L[i + 1] - c.z); r /= n;
    stam.push({ p: c, r: Math.max(maat.y * .004, stam.length ? Math.min(r, stam[stam.length - 1].r * 1.02) : r) });
  }
  const model = (niv: 0 | 1) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], ex: number[] = [], idx: number[] = []; // ex: ao, laag (0 = schors, 1 = blad), zwaai
    const buis = (a: THREE.Vector3, ra: number, b: THREE.Vector3, rb: number, z: number) => {
      const as = b.clone().sub(a), L = as.length(); if (L < 1e-3) return; as.normalize(); const u = new THREE.Vector3(1, 0, 0); if (Math.abs(as.x) > .9) u.set(0, 0, 1); u.cross(as).normalize(); const v = as.clone().cross(u), o0 = pos.length / 3;
      for (const [q, r, t] of [[a, ra, 0], [b, rb, 1]] as const) for (let i = 0; i <= z; i++) { const h = i / z * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(h)).addScaledVector(v, Math.sin(h)); const p = q.clone().addScaledVector(n, r); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(i / z * Math.max(1, Math.round(ra * 2.5)), (q.y + t * L * .2) / 2.2); ex.push(Math.min(1, ao(p.x, p.y, p.z) * 1.1), 0, Math.max(0, (p.y / maat.y - .3) * .5)); }
      for (let i = 0; i < z; i++) { const p = o0 + i; idx.push(p, p + 1, p + z + 1, p + 1, p + z + 2, p + z + 1); }
    };
    const st = niv ? stam.filter((_, i) => i % 3 === 0 || i === stam.length - 1) : stam;
    for (let i = 0; i + 1 < st.length; i++) buis(st[i].p, st[i].r * (i === 0 ? 1.15 : 1), st[i + 1].p, st[i + 1].r, niv ? 4 : 8);
    const cl = kmeans(o.K[niv], niv ? 5000 : 9000);
    if (!o.naald && st.length) {
      // Takken: telkens de dichtstbijzijnde knoop onder/binnen, van dik naar dun.
      const kn = st.slice(Math.floor(st.length * .45)).map(q => ({ p: q.p.clone(), r: q.r })); if (!kn.length) kn.push({ p: st[st.length - 1].p.clone(), r: st[st.length - 1].r });
      const vol = cl.slice().sort((a, b) => a.p.distanceTo(kn[kn.length - 1].p) - b.p.distanceTo(kn[kn.length - 1].p)).slice(0, niv ? 6 : 34);
      for (const c of vol) { let b = kn[0], bd = 1e9; for (const k of kn) { const d = k.p.distanceTo(c.p) + Math.max(0, k.p.y - c.p.y) * 2; if (d < bd) { bd = d; b = k; } } const eind = b.p.clone().lerp(c.p, .92), r1 = Math.max(maat.y * .0035, b.r * .5); buis(b.p, Math.min(b.r * .75, r1 * 1.7), eind, r1 * .6, niv ? 3 : 4); kn.push({ p: eind, r: r1 }); }
    }
    let ci = 0;
    for (const c of cl) {
      const rad = c.p.clone().sub(kroonMid); rad.normalize(); const s = Math.max(c.r * (niv ? 2.35 : 2.2), Math.max(maat.x, maat.y) * o.kaart * (niv ? .75 : .62));
      const richting = new THREE.Vector3(c.p.x - (st[0]?.p.x ?? 0), 0, c.p.z - (st[0]?.p.z ?? 0)).normalize();
      for (let q = 0; q < (niv ? 2 : 3); q++) {
        let u: THREE.Vector3, v: THREE.Vector3;
        if (o.naald) { // Takken als hangende waaiers: plat en rechtop, telkens langs de tak naar buiten.
          const zij = new THREE.Vector3(-richting.z, 0, richting.x); const uit = richting.clone().multiplyScalar(.93); uit.y = -.28;
          if (q === 0) { u = zij; v = uit; } else { u = uit.clone(); v = new THREE.Vector3(0, 1, 0).addScaledVector(zij, q === 1 ? .35 : -.5).normalize(); }
        } else { const h = q * Math.PI / (niv ? 2 : 3) + rnd() * .7; u = new THREE.Vector3(Math.cos(h), (rnd() - .5) * .5, Math.sin(h)).normalize(); v = new THREE.Vector3((rnd() - .5) * .6, 1, (rnd() - .5) * .6); v.addScaledVector(u, -v.dot(u)).normalize(); if (q === 2) { v = new THREE.Vector3().crossVectors(u, v).addScaledVector(v, .35).normalize(); } }
        const vak = (ci + q) % 4, ux = (vak & 1) * .5, uy = (vak >> 1) * .5, spiegel = rnd() < .5, o0 = pos.length / 3;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p = c.p.clone().addScaledVector(u, a * s).addScaledVector(v, b * s); pos.push(p.x, p.y, p.z);
          const n = p.clone().sub(kroonMid).normalize(); n.y += .15; n.normalize(); nor.push(n.x, n.y, n.z);
          uv.push(ux + .5 * (spiegel ? (1 - a) / 2 : (1 + a) / 2), uy + .5 * (1 - (1 + b) / 2)); ex.push(Math.min(1, ao(p.x, p.y, p.z) * .55 + ao(c.p.x, c.p.y, c.p.z) * .6), 1, .35 + .65 * Math.min(1, p.distanceTo(st[0]?.p ?? mid) / maat.y));
        }
        idx.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3);
      }
      ci++;
    }
    return { pos, nor, uv, ex, idx };
  };
  const m0 = model(0), m1 = model(1);
  await post(`${o.naam}.json`, JSON.stringify({ naam: o.naam, R, cen: [cen.x, cen.y, cen.z], hoogte: maat.y, breed: Math.max(maat.x, maat.z), niv: [m0, m1] }));
  log(o.naam, 'klaar', ((performance.now() - t0) / 1000).toFixed(0) + ' s', 'tri', m0.idx.length / 3, m1.idx.length / 3, 'blad m2', area.toFixed(0));
}
/**
 * Fijne modellen (Ultra): het gescande hout zelf, teruggebracht tot een paar duizend driehoeken, met honderden kleine
 * bladkaarten op de plek van het echte blad. De kroon houdt zo de grillige vorm van de scan.
 */
async function fijn(o: Opt, delen: { geo: THREE.BufferGeometry; blad: boolean }[], pts: number[], ao: (x: number, y: number, z: number) => number, kroonMid: THREE.Vector3, maat: THREE.Vector3, cen: THREE.Vector3, R: number) {
  await MeshoptSimplifier.ready; let zaad = 11; const rnd = () => { zaad = (zaad * 16807) % 2147483647; return zaad / 2147483647; };
  // Hout: alle delen samen, gelijke punten aan elkaar.
  const wp: number[] = [], wn: number[] = [], wi: number[] = [], pl = new Map<string, number>(); for (const d of delen) { if (d.blad) continue; const p = d.geo.attributes.position, n = d.geo.attributes.normal, ix = d.geo.index!, her = new Int32Array(p.count); for (let i = 0; i < p.count; i++) { const s = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`; let j = pl.get(s); if (j === undefined) { j = wp.length / 3; pl.set(s, j); wp.push(p.getX(i), p.getY(i), p.getZ(i)); wn.push(0, 0, 0); } wn[j * 3] += n.getX(i); wn[j * 3 + 1] += n.getY(i); wn[j * 3 + 2] += n.getZ(i); her[i] = j; } for (let i = 0; i < ix.count; i += 3) { const a = her[ix.getX(i)], b = her[ix.getX(i + 1)], c = her[ix.getX(i + 2)]; if (a !== b && b !== c && a !== c) wi.push(a, b, c); } }
  const model = (doel: number, K: number, lagen: number, ms: number) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], ex: number[] = [], idx: number[] = [];
    if (wi.length) { const [r, fout] = MeshoptSimplifier.simplify(new Uint32Array(wi), new Float32Array(wp), 3, doel * 3, .08, ['Prune']); const m = new Map<number, number>(); for (const v of r) { let j = m.get(v); if (j === undefined) { j = pos.length / 3; m.set(v, j); const x = wp[v * 3], y = wp[v * 3 + 1], z = wp[v * 3 + 2], l = Math.hypot(wn[v * 3], wn[v * 3 + 1], wn[v * 3 + 2]) || 1; pos.push(x, y, z); nor.push(wn[v * 3] / l, wn[v * 3 + 1] / l, wn[v * 3 + 2] / l); uv.push(0, 0); ex.push(Math.min(1, ao(x, y, z) * 1.1), 0, Math.max(0, (y / maat.y - .3) * .5)); } idx.push(j); } log(o.naam, 'hout', wi.length / 3, '->', r.length / 3, 'fout', fout.toFixed(4)); }
    // Blad: groepen rond echte zwaartepunten; buitenste blad telt zwaarder, want dat zie je.
    const n = Math.min(26000, K * 40), P: number[] = [], w: number[] = []; for (let i = 0; i < n; i++) { const q = Math.floor(rnd() * pts.length / 3) * 3; P.push(pts[q], pts[q + 1], pts[q + 2]); w.push(.3 + Math.pow(Math.min(1, ao(pts[q], pts[q + 1], pts[q + 2]) * 1.3), 1.5)); }
    const c = P.slice(0, K * 3), van = new Int32Array(n); for (let it = 0; it < 9; it++) { const s = new Float64Array(K * 4); for (let i = 0; i < n; i++) { let b = 0, bd = 1e9; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let k = 0; k < K; k++) { const dx = c[k * 3] - x, dy = c[k * 3 + 1] - y, dz = c[k * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; b = k; } } van[i] = b; s[b * 4] += x * w[i]; s[b * 4 + 1] += y * w[i]; s[b * 4 + 2] += z * w[i]; s[b * 4 + 3] += w[i]; } for (let k = 0; k < K; k++) if (s[k * 4 + 3]) for (let q = 0; q < 3; q++) c[k * 3 + q] = s[k * 4 + q] / s[k * 4 + 3]; }
    const rr = Math.max(maat.x, maat.y) * o.kaart, sr = new Float32Array(K), sn = new Float32Array(K); for (let i = 0; i < n; i++) { const k = van[i]; sr[k] += Math.hypot(P[i * 3] - c[k * 3], P[i * 3 + 1] - c[k * 3 + 1], P[i * 3 + 2] - c[k * 3 + 2]); sn[k]++; }
    for (let k = 0; k < K; k++) {
      if (sn[k] < 3) continue; const mid = new THREE.Vector3(c[k * 3], c[k * 3 + 1], c[k * 3 + 2]), s = THREE.MathUtils.clamp(sr[k] / sn[k] * 2.1, rr * .42, rr * .85) * ms * (.9 + rnd() * .25), buiten = new THREE.Vector3(mid.x, 0, mid.z).normalize(), a0 = ao(mid.x, mid.y, mid.z);
      for (let q = 0; q < lagen; q++) {
        let u: THREE.Vector3, v: THREE.Vector3; if (o.naald) { const zij = new THREE.Vector3(-buiten.z, 0, buiten.x), uit = buiten.clone(); uit.y = -.25 - rnd() * .2; uit.normalize(); if (q === 0) { u = zij; v = uit.multiplyScalar(-1); } else { u = uit; v = new THREE.Vector3(0, 1, 0).addScaledVector(zij, q === 1 ? .45 : -.6).normalize(); } } else { const h = q * Math.PI / lagen + rnd() * 1.2; u = new THREE.Vector3(Math.cos(h), (rnd() - .5) * .9, Math.sin(h)).normalize(); v = new THREE.Vector3((rnd() - .5) * .9, 1, (rnd() - .5) * .9); v.addScaledVector(u, -v.dot(u)).normalize(); if (q === lagen - 1) v = new THREE.Vector3().crossVectors(u, v).addScaledVector(v, .5).normalize(); }
        const vak = Math.floor(rnd() * 4), ux = (vak & 1) * .5, uy = (vak >> 1) * .5, sp = rnd() < .5, o0 = pos.length / 3, vl = u.clone().cross(v).normalize();
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = mid.clone().addScaledVector(u, a * s).addScaledVector(v, b * s); pos.push(p.x, p.y, p.z); const nk = p.clone().sub(kroonMid).normalize(), ng = p.clone().sub(mid).normalize(); if (vl.dot(nk) < 0) vl.negate(); nk.addScaledVector(ng, .45).addScaledVector(vl, .5); nk.y += .15; nk.normalize(); nor.push(nk.x, nk.y, nk.z); uv.push(ux + .5 * (sp ? (1 - a) / 2 : (1 + a) / 2), uy + .5 * (1 - (1 + b) / 2)); ex.push(Math.min(1, ao(p.x, p.y, p.z) * .55 + a0 * .6), 1, .35 + .65 * Math.min(1, p.length() / maat.y)); } idx.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3);
      }
    }
    return { pos, nor, uv, ex, idx };
  };
  const z = o.naald ? 1.25 : 1, niv = [model(o.hout?.[0] ?? 2600, Math.round(o.fijnK! * z), 3, 1), model(o.hout?.[1] ?? 700, Math.round(o.fijnK! * .36 * z), 2, 1.42)]; if (o.hout) niv.push(model(24, Math.round(o.fijnK! * .13 * z), 2, 2)); await post(`fijn-${o.naam}.json`, JSON.stringify({ naam: o.naam, R, cen: [cen.x, cen.y, cen.z], hoogte: maat.y, breed: Math.max(maat.x, maat.z), niv })); log(o.naam, 'driehoeken', niv.map(q => q.idx.length / 3).join('/'));
}
(window as unknown as { bak: typeof bak }).bak = bak;

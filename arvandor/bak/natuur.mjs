// Natuurbak (alleen stand Ultra): node bak/natuur.mjs <werkmap> [alleen-modellen]
// Zet CC0-scans (Poly Haven) om in lichte modellen met drie detailniveaus en één reeks texturen. Het echte model wordt
// ingekort; blaadjes die daarbij wegvallen worden goedgemaakt door de rest iets te vergroten, zodat een plant vol blijft.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const [werk, wat = ''] = process.argv.slice(2), uit = `${werk}/natuur-uit`; mkdirSync(uit, { recursive: true });

/** Texturen: naam → bron. De volgorde is die van de reeks (zie src/render/ondergroei.ts). */
export const BRON = ['fern_02', 'nettle_plant', 'weed_plant_02', 'dandelion_01', 'periwinkle_plant', 'rock_moss_set_02', 'rock_moss_set_01', 'tree_stump_01', 'dead_tree_trunk_02', 'dry_branches_medium_01'];
/** Modellen: bron, knoop, hoogte in m (of schaal), driehoeken per niveau, soort (0 hard, 1 blad), zwaai in de wind. */
const M = {
  varen1: { b: 'fern_02', k: 'fern_02_b', s: 1.35, n: [900, 260, 70], z: .5 }, varen2: { b: 'fern_02', k: 'fern_02_a', s: 1.5, n: [500, 180, 60], z: .5 },
  netel1: { b: 'nettle_plant', k: ['nettle_plant_tall_a', 'nettle_plant_tall_b', 'nettle_plant_medium_a'], s: 3.4, n: [900, 260, 60], z: .7, spreid: .16 },
  zuring: { b: 'weed_plant_02', k: ['weed_plant_02_a', 'weed_plant_02_c'], s: 2.6, n: [420, 130, 36], z: .3, spreid: .1 },
  paardenbloem: { b: 'dandelion_01', k: ['dandelion_01_a', 'dandelion_01_c', 'dandelion_01_d'], s: 1.9, n: [900, 240, 60], z: .4, spreid: .24 },
  paarsbloem: { b: 'periwinkle_plant', k: ['periwinkle_plant_03', 'periwinkle_plant_04', 'periwinkle_plant_05'], s: 1.6, n: [900, 280, 70], z: .8, spreid: .2 },
  steen1: { b: 'rock_moss_set_02', k: 'rock_moss_set_02_rock10', s: 1, n: [420, 130, 40], hard: 1 }, steen2: { b: 'rock_moss_set_02', k: 'rock_moss_set_02_rock11', s: 1, n: [420, 130, 40], hard: 1 }, steen3: { b: 'rock_moss_set_02', k: 'rock_moss_set_02_rock08', s: .55, n: [200, 70, 26], hard: 1 },
  rots1a: { b: 'rock_moss_set_01', k: 'rock_moss_set_01_rock01', s: 1.35, n: [520, 150, 44], hard: 1 }, rots2a: { b: 'rock_moss_set_01', k: 'rock_moss_set_01_rock04', s: 1.2, n: [520, 150, 44], hard: 1 },
  stronk: { b: 'tree_stump_01', k: 'tree_stump_01', s: .95, n: [700, 200, 60], hard: 1 }, stam: { b: 'dead_tree_trunk_02', k: 'dead_tree_trunk_02', s: 1.15, n: [800, 240, 70], hard: 1 },
  takken: { b: 'dry_branches_medium_01', k: ['dry_branches_medium_01_a', 'dry_branches_medium_01_b', 'dry_branches_medium_01_c'], s: 1.25, n: [420, 130, 40], hard: 1, echt: true },
};

function lees(bron) {
  const map = `${werk}/bomen/${bron}/`, g = JSON.parse(readFileSync(map + bron + '.gltf', 'utf8')), buf = readFileSync(map + g.buffers[0].uri), T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, D = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], K = T[a.componentType], n = D[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); if (v.byteStride && v.byteStride !== n * K.BYTES_PER_ELEMENT) throw new Error('stride'); return new K(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + a.count * n * K.BYTES_PER_ELEMENT)); };
  return { g, acc, knoop: naam => { const n = g.nodes.find(q => q.name === naam || q.name === naam + '_LOD0'); if (!n) throw new Error(naam); return { t: n.translation ?? [0, 0, 0], prims: g.meshes[n.mesh].primitives.map(p => ({ mat: g.materials[p.material].name, pos: acc(p.attributes.POSITION), nor: acc(p.attributes.NORMAL), uv: acc(p.attributes.TEXCOORD_0), idx: acc(p.indices) })) }; } };
}
/** Losse stukken (blaadjes) van een net: per driehoek het nummer van zijn stuk. */
function stukken(idx, pos) { const her = new Map(), van = new Int32Array(pos.length / 3); for (let i = 0; i < van.length; i++) { const s = `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`; let j = her.get(s); if (j === undefined) her.set(s, j = i); van[i] = j; } const ou = van.slice(), w = i => { while (ou[i] !== i) i = ou[i] = ou[ou[i]]; return i; }; for (let t = 0; t < idx.length; t += 3) { const a = w(van[idx[t]]), b = w(van[idx[t + 1]]), c = w(van[idx[t + 2]]); ou[b] = a; ou[w(c)] = a; } const M = new Map(); for (let t = 0; t < idx.length; t += 3) { const r = w(van[idx[t]]); let l = M.get(r); if (!l) M.set(r, l = []); l.push(t); } return [...M.values()]; }
let zaad = 5; const rnd = () => (zaad = zaad * 16807 % 2147483647) / 2147483647;
/** Voegt punten samen die alleen in hun normaal verschillen; anders houdt elke scherpe kant het inkorten tegen. */
function las(p) { const her = new Map(), van = new Int32Array(p.pos.length / 3), pos = [], uv = [], nor = []; for (let i = 0; i < van.length; i++) { const s = `${Math.round(p.pos[i * 3] * 5e4)},${Math.round(p.pos[i * 3 + 1] * 5e4)},${Math.round(p.pos[i * 3 + 2] * 5e4)},${Math.round(p.uv[i * 2] * 4096)},${Math.round(p.uv[i * 2 + 1] * 4096)}`; let j = her.get(s); if (j === undefined) { her.set(s, j = pos.length / 3); pos.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); uv.push(p.uv[i * 2], p.uv[i * 2 + 1]); nor.push(0, 0, 0); } for (let k = 0; k < 3; k++) nor[j * 3 + k] += p.nor[i * 3 + k]; van[i] = j; } for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; } return { mat: p.mat, pos: new Float32Array(pos), uv: new Float32Array(uv), nor: new Float32Array(nor), idx: new Uint32Array(Array.from(p.idx, i => van[i])) }; }
/** Kort een blad- of stamnet in tot ongeveer `doel` driehoeken. */
function kort(p, doel, hard) {
  p = las(p); const n = p.idx.length / 3; if (n <= doel) return p; const deel = stukken(p.idx, p.pos), st = 3;
  if (hard || deel.length < 12) { const [r] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(p.idx), p.pos, st, Float32Array.from({ length: p.pos.length / 3 * 5 }, (_, i) => i % 5 < 2 ? p.uv[(i / 5 | 0) * 2 + i % 5] : p.nor[(i / 5 | 0) * 3 + i % 5 - 2]), 5, [.6, .6, .12, .12, .12], null, doel * 3, 1, ['Prune', 'Permissive']); return { ...p, idx: r }; }
  // Eerst elk blad zelf inkorten, dan zo nodig blaadjes weglaten en de rest vergroten.
  let idx = new Uint32Array(p.idx); const [r] = MeshoptSimplifier.simplify(idx, p.pos, st, Math.max(doel, deel.length * 2) * 3, .02, []); idx = r; const D = stukken(idx, p.pos); let som = idx.length / 3; if (som <= doel * 1.15) return { ...p, idx };
  const pos = p.pos.slice(), hou = [], f = doel / som, gr = Math.min(2.6, Math.sqrt(1 / f)); D.sort((a, b) => b.length - a.length); const extra = []; for (const l of D) { if (rnd() > f) continue; const v = new Set(); for (const t of l) { hou.push(idx[t], idx[t + 1], idx[t + 2]); v.add(idx[t]).add(idx[t + 1]).add(idx[t + 2]); } let x = 0, y = 0, z = 0; for (const i of v) { x += pos[i * 3]; y += pos[i * 3 + 1]; z += pos[i * 3 + 2]; } x /= v.size; y /= v.size; z /= v.size; for (const i of v) { pos[i * 3] = x + (pos[i * 3] - x) * gr; pos[i * 3 + 1] = y + (pos[i * 3 + 1] - y) * gr; pos[i * 3 + 2] = z + (pos[i * 3 + 2] - z) * gr; } } void extra; return { ...p, pos, idx: new Uint32Array(hou) };
}
const rap = [];
for (const [naam, m] of Object.entries(M)) {
  const B = lees(m.b), knopen = [m.k].flat().map(k => B.knoop(k)), laag = BRON.indexOf(m.b); let y0 = 1e9; for (const k of knopen) for (const p of k.prims) for (let i = 1; i < p.pos.length; i += 3) y0 = Math.min(y0, p.pos[i] + (m.echt ? k.t[1] : 0)); if (m.hard && !m.echt) y0 = Math.max(y0, -.12);
  const vol = m.n[0], tot = knopen.reduce((s, k) => s + k.prims.reduce((a, p) => a + p.idx.length / 3, 0), 0); let hoog = 0, breed = 0;
  const niv = m.n.map((doel, l) => {
    const pos = [], nor = [], uv = [], ex = [], idx = []; zaad = 5; knopen.forEach((k, q) => {
      const hoek = q * 2.4, c = Math.cos(hoek), s = Math.sin(hoek), sp = m.spreid ? m.spreid / m.s * (q ? 1 : 0) : 0, dx = m.echt ? k.t[0] : Math.cos(q * 2.1) * sp, dz = m.echt ? k.t[2] : Math.sin(q * 2.1) * sp, prT = k.prims.reduce((a, p) => a + p.idx.length / 3, 0);
      for (const pr of k.prims) {
        const blad = !m.hard && (k.prims.length === 1 || /leaves|twigs/.test(pr.mat)), deel = k.prims.length === 1 ? 1 : /leaves/.test(pr.mat) ? .72 : /twigs/.test(pr.mat) ? .1 : m.tak ?? .2; const d = kort(pr, Math.max(8, Math.round(doel * prT / tot * deel)), !blad); const her = new Map();
        for (const i of d.idx) { let j = her.get(i); if (j === undefined) { j = pos.length / 3; her.set(i, j); const x = d.pos[i * 3], y = d.pos[i * 3 + 1] + (m.echt ? k.t[1] : 0) - y0, z = d.pos[i * 3 + 2]; const X = (m.echt ? x + dx : x * c + z * s + dx) * m.s, Z = (m.echt ? z + dz : -x * s + z * c + dz) * m.s, Y = y * m.s; pos.push(X, Y, Z); const a = d.nor[i * 3], b = d.nor[i * 3 + 1], e = d.nor[i * 3 + 2]; if (m.echt) nor.push(a, b, e); else nor.push(a * c + e * s, b, -a * s + e * c); uv.push(d.uv[i * 2], d.uv[i * 2 + 1]); ex.push(laag, blad ? 1 : 0, m.hard ? 0 : (m.z ?? 0) * Math.max(0, Y)); if (!l) { hoog = Math.max(hoog, Y); breed = Math.max(breed, Math.hypot(X, Z)); } } idx.push(j); }
      }
    }); return { pos, nor, uv, ex, idx };
  }); void vol;
  writeFileSync(`${uit}/${naam}.json`, JSON.stringify({ hoog, breed, hard: !!m.hard, niv })); rap.push(`${naam} ${niv.map(q => q.idx.length / 3).join('/')} h${hoog.toFixed(2)} r${breed.toFixed(2)}`);
}
// Struiken en jonge sparren komen uit de bomenbak: echt hout met bladkaarten.
for (const [q, naam] of ['struik1', 'struik2', 'jongespar'].entries()) {
  const t = JSON.parse(readFileSync(`${werk}/bomen-uit/fijn-${naam}.json`, 'utf8')); writeFileSync(`${uit}/${naam}.json`, JSON.stringify({ hoog: t.hoogte, breed: t.breed / 2, hard: false, niv: t.niv.map(m => { const uv = m.uv.slice(), ex = [], ao = []; for (let i = 0; i < m.pos.length / 3; i++) { const blad = m.ex[i * 3 + 1] > .5; if (!blad) { uv[i * 2] = (m.pos[i * 3] + m.pos[i * 3 + 2]) * .9; uv[i * 2 + 1] = m.pos[i * 3 + 1] * .7; } ex.push(blad ? BRON.length + q : BRON.length - 1, blad ? 1 : 0, m.ex[i * 3 + 2] * .8); ao.push(m.ex[i * 3]); } return { pos: m.pos, nor: m.nor, uv, ex, ao, idx: m.idx }; }) })); for (const e of 'kn') copyFileSync(`${werk}/bomen-uit/${naam}-blad-${e}.png`, `${uit}/${String(BRON.length + q).padStart(2, '0')}-${naam}-${e}.png`); rap.push(`${naam} ${t.niv.map(m => m.idx.length / 3).join('/')} h${t.hoogte.toFixed(2)}`);
}
console.log(rap.join('\n'));
if (wat !== 'alleen-modellen') for (const [i, b] of BRON.entries()) {
  const t = `${werk}/bomen/${b}/`, al = ['png', 'jpg'].map(e => `${t}bron-alfa.${e}`).find(existsSync), k = `${t}textures/${b}_diff_1k.jpg`, n = `${t}textures/${b}_nor_gl_1k.jpg`; execFileSync('python3', ['-I', new URL('./natuur-tex.py', import.meta.url).pathname, k, n, al ?? '-', `${uit}/${String(i).padStart(2, '0')}-${b}`]);
}

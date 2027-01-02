import * as THREE from 'three';
import { Eenheid, eenheid, isStuk, troepTel } from '../core/eenheden';
import { clamp } from '../core/math';
import type { Strijd } from '../simulatie/oorlog';
import { ROMP } from '../simulatie/slag/slag';
import type { Veldtocht } from '../simulatie/veldtocht';
import type { Beeld } from './beeld';
import type { BelegBeeld } from './beleg';
import type { Emmers } from './bieb';
import type { Fig, Groep } from './legers';
import { LICHT_GLSL, PREC, UNIFORMS_GLSL } from './shaders';
import { DOET, UITERLIJK } from './strijd';

// ════════════════════════════════════════════════════════════════════════════════════
// EEN TREFFEN IN BEELD
// De simulatie zegt waar elke groep staat en hoeveel man er nog leeft. Hier zoekt iedere figuur zelf zijn
// tegenstander: zwaardvolk loopt op de dichtstbijzijnde vijand af, schutters blijven staan en schieten,
// tuig slingert, schepen draaien hun zij naar de vijand. Wie wegvalt, blijft nog even liggen.
// Dit beeld verandert niets aan het spel; het leest alleen wat er is.
// ════════════════════════════════════════════════════════════════════════════════════

type Zet = (E: Emmers, n: string, x: number, y: number, z: number, rot: number, a: number, b: number, c: number, e: number, oog: THREE.Vector3 | null, groot?: number) => void;
/** Hoeveel gevallenen blijven liggen, pijlen per salvo, en hoe vaak er stof opwaait. */
const VEEL = { laag: { dood: 26, salvo: 1, stof: .25, vlieg: 30 }, midden: { dood: 60, salvo: 1, stof: .6, vlieg: 64 }, hoog: { dood: 120, salvo: 2, stof: 1, vlieg: 120 }, ultra: { dood: 190, salvo: 2, stof: 1.2, vlieg: 160 } };
/** Zo lang ligt een gevallene er, en zo lang zinkt een schip. */
const LIG = 36, ZINK = 26, HT = 7;
interface Gevallen { x: number; z: number; rot: number; e: Eenheid; h: number; zaad: number; t: number; fase: number }
interface Kring { s: Strijd; vijand: Groep[] }
/** Loopt na een uitval de poort weer in. */
interface Thuis { F: Fig[]; x: number; z: number; t: number; h: number }

export class GevechtBeeld {
  private bij = new Map<number, Kring>(); private kijkT = 1; private t = 0; private dt = 0; private dood: Gevallen[] = []; private thuis: Thuis[] = []; private stofT = 0; private zege = 0; private laatst = new WeakMap<Fig, number>();
  constructor(private B: Beeld, private v: Veldtocht, private groepen: Map<number, Groep>, private zet: Zet, private y: (x: number, z: number) => number, private beleg: BelegBeeld) {}
  private get veel() { return VEEL[this.B.q.stand]; }
  /** Wordt er nu ergens in beeld gevochten? */ get bezig() { return this.bij.size > 0; }
  /** Vecht dit leger, zo dat zijn figuren zelf hun tegenstander zoeken? */ vecht(g: Groep) { return !!g.l.slag && this.bij.has(g.l.id); }

  stap(dt: number) {
    this.dt = dt; this.t += dt; if ((this.kijkT += dt) > .2 || !dt) {
      this.kijkT = 0; this.bij.clear(); this.beleg.ruim_ = this.veel.vlieg; const o = this.v.rijk.o; for (const s of o.strijden) { if (!s.veld) continue; const K = [s.a, s.v].map(k => k.legers.map(id => this.groepen.get(id)).filter((g): g is Groep => !!g?.dicht && !!g.l.slag)); for (const i of [0, 1]) for (const g of K[i]) this.bij.set(g.l.id, { s, vijand: K[1 - i] }); }
      // Wie won, juicht even.
      const Z = o.tr.zeges; if (Z.length !== this.zege) { for (const ids of Z.slice(this.zege)) for (const id of ids) { const g = this.groepen.get(id); if (g?.dicht) g.juicht = 4.2; } this.zege = Z.length; }
    }
    if (!(dt > 0)) return; for (let i = this.dood.length - 1; i >= 0; i--) { const q = this.dood[i]; q.t += dt * (this.dood.length > this.veel.dood ? 3 : 1); if (q.t > (eenheid(q.e).zee ? ZINK : LIG)) this.dood.splice(i, 1); }
    for (let i = this.thuis.length - 1; i >= 0; i--) { const q = this.thuis[i]; q.t += dt; q.F = q.F.filter(f => { const dx = q.x - f.x, dz = q.z - f.z, D = Math.hypot(dx, dz); if (D < 2.5) return false; const st = Math.min(D, 4.6 * dt); f.x += dx / D * st; f.z += dz / D * st; f.v = 4.6; f.rot = Math.atan2(dx, dz); f.fase += 4.6 * dt * 2.3; return true; }); if (!q.F.length || q.t > 30) this.thuis.splice(i, 1); }
  }

  // ─── Wat elke figuur doet ───
  private naaste(g: Groep, f: Fig, K: Kring): Fig | null { let b: Fig | null = null, bd = 1e9; const doel = g.l.slag!.doel; for (const e of K.vijand) { if (doel !== undefined && e.l.id !== doel && K.vijand.some(q => q.l.id === doel && q.F.length)) continue; if (Math.hypot(e.x - f.x, e.z - f.z) - e.r > 260) continue; for (const q of e.F) { const d = (q.x - f.x) ** 2 + (q.z - f.z) ** 2, s = d * (1 + Math.min(6, q.aan) * .22) + 2; if (s < bd) { bd = s; b = q; } } } return b; }
  private los(f: Fig) { if (f.tegen) { f.tegen.aan = Math.max(0, f.tegen.aan - 1); f.tegen = undefined; } }
  /** Waar op het moment dat een cyclus dit punt passeert. */
  private over(f: Fig, w: number, punt: number) { const v = this.laatst.get(f) ?? w; this.laatst.set(f, w); return v < punt && w >= punt && w - v < .5; }
  /** Plaats en daad van één figuur; null als hij gewoon in de slagorde staat of op mars is. */
  plek(g: Groep, f: Fig): { x: number; z: number; rot: number } | null {
    const q = g.l.slag, K = q && this.bij.get(g.l.id); f.snel = undefined; if (!q || !K) { if (f.tegen) { this.los(f); f.doet = undefined; } if (g.juicht && !g.l.vloot && !isStuk(f.e)) { f.doet = f.v < .6 ? DOET.juich * 2 : undefined; return { x: f.x, z: f.z, rot: f.rot }; } return null; }
    f.doet = undefined; f.arm = 0; if (q.mars) { this.los(f); return null; } const E = eenheid(f.e), t = this.t, ruiter = E.klasse === 'ruiter'; f.snel = Math.max(ruiter ? 10.5 : isStuk(f.e) ? 3 : 5.4, (g.gang ?? 0) * 1.35);
    if ((f.zoekT -= this.dt) <= 0 || !f.tegen || f.tegen.weg) { f.zoekT = .45 + f.zaad * .5; const n = this.naaste(g, f, K); if (n !== f.tegen) { this.los(f); if (n) { n.aan++; f.tegen = n; } } } const e = f.tegen; if (!e) return null; const dx = e.x - f.x, dz = e.z - f.z, D = Math.hypot(dx, dz) || .01, kijk = Math.atan2(dx, dz);
    if (g.l.vloot) return this.schip(f, e, D, kijk); const stil = f.v < .7;
    if (isStuk(f.e)) { if (E.schot && stil && D > (E.schot.min ?? 0) && D < E.schot.bereik) this.beleg.veldschot(f, e.x, this.y(e.x, e.z), e.z); return { x: f.sx, z: f.sz, rot: kijk }; }
    // Schutters blijven staan en schieten, tot iemand te dichtbij komt.
    if (E.schot && D > (q.af < 30 ? 7 : 11)) { const vuur = E.schot.soort === 'kogel', w = (t * (vuur ? .15 : E.schot.soort === 'bout' ? .17 : .24) + f.zaad * (vuur ? .5 : 1)) % 1, mag = D < E.schot.bereik * 1.02; if (stil && mag) { f.doet = w < .5 ? DOET.schiet * 2 + w * .99 : w < .62 ? DOET.schiet * 2 + .52 + (w - .5) / .12 * .47 : 0; if (this.over(f, w, .5)) this.schot(f, e, D, vuur); } return { x: f.sx, z: f.sz, rot: mag ? kijk : g.plek.rot }; }
    // De rest stapt pas uit de rij als de groepen vlak bij elkaar staan.
    if (q.af > (ruiter ? 62 : 34) && D > 13) { f.doet = f.v > .9 ? undefined : DOET.geveld * 2; return { x: f.sx, z: f.sz, rot: g.plek.rot }; }
    const reik = E.reik * (ruiter ? .8 : .72) + .45 + (isStuk(e.e) ? 1.8 : eenheid(e.e).klasse === 'ruiter' ? .7 : 0); if (D < reik + .75) { const w = (t * (.72 + f.zaad * .34) + f.zaad * 3) % 1; f.doet = f.v > 2.2 ? undefined : DOET.slag * 2 + w * .99; if (this.over(f, w, .58)) this.raak(f, e); }
    const ver = Math.hypot(f.x - g.x, f.z - g.z); if (ver > g.r + 34) return { x: f.sx, z: f.sz, rot: kijk }; /* van opzij erop af als het vooraan vol is */ const zij = e.aan > 3 && D < 9 ? (f.zaad - .5) * 1.6 : 0, h = kijk + Math.PI + zij; return { x: e.x + Math.sin(h) * reik, z: e.z + Math.cos(h) * reik, rot: kijk };
  }
  /** Houdt figuren van dezelfde groep uit elkaar, zodat ze niet in elkaar lopen. */
  duw(g: Groep) { const F = g.F, n = F.length, m = Math.min(.12, this.dt * 2.4); if (n < 2 || g.l.vloot) return; for (let i = 0; i < n; i++) { const a = F[i], ra = eenheid(a.e).klasse === 'ruiter' ? .85 : isStuk(a.e) ? 2 : .5; for (let j = i + 1; j < n; j++) { const b = F[j], dx = a.x - b.x, dz = a.z - b.z; if (dx > 4 || dx < -4 || dz > 4 || dz < -4) continue; const R = ra + (eenheid(b.e).klasse === 'ruiter' ? .85 : isStuk(b.e) ? 2 : .5), d = Math.hypot(dx, dz); if (d >= R) continue; const k = Math.min(m, (R - d) * .5) / (d || 1), ux = d ? dx * k : (a.zaad - .5) * m, uz = d ? dz * k : (b.zaad - .5) * m; a.x += ux; a.z += uz; b.x -= ux; b.z -= uz; } } }
  private schot(f: Fig, e: Fig, D: number, vuur: boolean) {
    const r = Math.random, y = this.y(f.x, f.z) + (eenheid(f.e).klasse === 'ruiter' ? 2.1 : 1.5), v = this.beleg.dicht(f.x, f.z); if (vuur) { const u = 1 / D, x = f.x + (e.x - f.x) * u * 1.2, z = f.z + (e.z - f.z) * u * 1.2, Q = this.beleg.D; Q.zet(x, y, z, 0, 0, 0, .1, 1, .6, .22, 1, .18, .5, 1); for (let i = 0; i < 2; i++) Q.zet(x, y, z, (e.x - f.x) * u * 2 + r() - .5, .5 + r() * .4, (e.z - f.z) * u * 2 + r() - .5, 1.9 + r() * 1.6, .78, .77, .74, .5, .25, 1.5, 0); if (v > .05 && r() < .5) this.beleg.klank('knal', v * .22); return; }
    for (let i = 0; i < this.veel.salvo; i++) { const mis = 1 + D * .035; this.beleg.pijl(f.x + (r() - .5) * .5, y, f.z + (r() - .5) * .5, e.x + (r() - .5) * mis * 2, this.y(e.x, e.z) + .7, e.z + (r() - .5) * mis * 2); } if (v > .05 && r() < .4) this.beleg.klank('pijlen', v * .6);
  }
  private raak(f: Fig, e: Fig) { const r = Math.random, v = this.beleg.dicht(f.x, f.z); if (v > .04 && r() < .34) this.beleg.klank('kling', v); if (r() < .16 * this.veel.stof) { const x = (f.x + e.x) / 2, z = (f.z + e.z) / 2; this.beleg.D.zet(x, this.y(x, z) + .3, z, (r() - .5) * .8, .7, (r() - .5) * .8, 1.3 + r(), .44, .37, .27, .34, .4, 1.7, 0); } }

  // ─── Op zee ───
  private schip(f: Fig, e: Fig, D: number, kijk: number) {
    const E = eenheid(f.e), s = E.schot, breed = !!s?.breed; let rot = kijk; if (breed) { /* de zij naar de vijand */ const a = kijk + 1.45, b = kijk - 1.45, h = (k: number) => Math.abs(Math.atan2(Math.sin(k - f.rot), Math.cos(k - f.rot))); rot = h(a) < h(b) ? a : b; } if (!s || D > s.bereik * 1.25) return D > 150 ? null : { x: f.sx, z: f.sz, rot }; const duur = breed ? 6.5 : 3.6, w = (this.t / duur + f.zaad) % 1;
    if (this.over(f, w, .5)) { const r = Math.random, [L, W] = ROMP[f.e]!, ux = (e.x - f.x) / D, uz = (e.z - f.z) / D, v = this.beleg.dicht(f.x, f.z), Q = this.beleg.D; if (breed) { const n = Math.max(2, Math.round((s.salvo ?? 4) * (this.B.q.stand === 'laag' ? .3 : .55))), c = Math.cos(f.rot), si = Math.sin(f.rot); for (let i = 0; i < n; i++) { const l = ((i + .5) / n - .5) * L * .7, x = f.x + si * l + ux * W * .55, z = f.z + c * l + uz * W * .55, na = i * .07; Q.zet(x, 2.4, z, 0, 0, 0, .13, 1, .62, .22, 1, .5, 1.1, 1, 0, na); Q.zet(x, 2.4, z, ux * 3 + r() - .5, .7, uz * 3 + r() - .5, 3 + r() * 2, .76, .75, .72, .6, .6, 3.2, 0, 0, na); if (i < 3) { const ex = e.x + (r() - .5) * 20, ez = e.z + (r() - .5) * 20; for (let k = 0; k < 3; k++) Q.zet(ex + r(), .2, ez + r(), (r() - .5) * 1.5, 4 + r() * 2.5, (r() - .5) * 1.5, 1.2, .86, .91, .94, .7, .4, 1.4, 0, 1, na + .6); } } if (v > .03) this.beleg.klank('knal', v); }
      else { for (let i = 0; i < 2 + this.veel.salvo; i++) this.beleg.pijl(f.x + (r() - .5) * W, 5, f.z + (r() - .5) * L * .4, e.x + (r() - .5) * 9, 2.5, e.z + (r() - .5) * 12); if (v > .04) this.beleg.klank('pijlen', v * .8); } }
    return { x: f.sx, z: f.sz, rot };
  }

  // ─── Wie er valt ───
  /** Haalt er zoveel figuren uit als er mannen gevallen zijn; de klappen komen terecht bij wie vooraan staat. */
  dun(g: Groep) {
    const T = g.l.troep, per = new Map<Eenheid, Fig[]>(), r = Math.random; for (const f of g.F) { const p = per.get(f.e); if (p) p.push(f); else per.set(f.e, [f]); }
    let weg = false; for (const [e, F] of per) { const rest = T[e] ?? 0; let over = F.reduce((s, f) => s + f.n * f.hp, 0) - rest, hulp = 0; while (over > F[0].n * .03 && F.length && hulp++ < 80) { let b = F[0], bs = -1; for (let k = 0; k < 5; k++) { const q = F[Math.floor(r() * F.length)], s = Math.min(3, q.aan) * .5 + (1 - q.hp) * 1.1 + r() * .6; if (s > bs) { bs = s; b = q; } } const n = Math.min(over / b.n, b.hp, .4 + r() * .6); b.hp -= n; over -= n * b.n; if (b.hp < .07 && (F.length > 1 || rest < .5)) { over -= b.hp * b.n; F.splice(F.indexOf(b), 1); this.sterf(g, b); weg = true; if (!F.length) break; } else b.hp = Math.max(.07, b.hp); } }
    if (weg) g.F = g.F.filter(f => !f.weg);
  }
  private sterf(g: Groep, f: Fig) { f.weg = true; this.los(f); if (!isStuk(f.e)) this.dood.push({ x: f.x, z: f.z, rot: f.rot, e: f.e, h: g.l.huis, zaad: f.zaad, t: 0, fase: f.fase }); const v = this.beleg.dicht(f.x, f.z); if (g.l.vloot) { if (v > .03) this.beleg.klank('plons', v); } else if (v > .05 && Math.random() < .3) this.beleg.klank('val', v); }
  /** Een leger verdwijnt uit beeld: is het verslagen, dan vallen de laatsten; kwam het uit de poort, dan loopt het terug. */
  eind(g: Groep) { if (!g.streed || !g.dicht) return; if (g.poort) { if (g.F.length) this.thuis.push({ F: g.F.filter(f => !isStuk(f.e)), x: g.poort.x, z: g.poort.z, t: 0, h: g.l.huis }); } else if (troepTel(g.l.troep) < 1) for (const f of g.F) this.sterf(g, f); }
  /** Een gewonde van dit leger staat weer op waar hij viel. */
  opstaan(e: Eenheid, h: number, x: number, z: number): Gevallen | null { const i = this.dood.findIndex(q => q.e === e && q.h === h && !eenheid(e).zee && Math.hypot(q.x - x, q.z - z) < 90); return i < 0 ? null : this.dood.splice(i, 1)[0]; }

  // ─── Tekenen ───
  teken(E: Emmers, oog: THREE.Vector3, ziet: (x: number, y: number, z: number, r: number) => boolean) {
    for (const q of this.dood) {
      const U = UITERLIJK[q.e]; if (eenheid(q.e).zee) { const [L] = ROMP[q.e]!, t = q.t, k = q.zaad > .5 ? 1 : -1, zin = 22 * (t / ZINK) ** 1.35; if (ziet(q.x, 4, q.z, L)) this.zet(E, U.model, q.x, -zin, q.z, q.rot, .9, q.h + q.zaad * .98, k * .85 * Math.min(1, t / 15) ** 1.4, 1000, oog, 5); continue; }
      const y = this.y(q.x, q.z) - Math.max(0, q.t - LIG + 5) * .1; if (ziet(q.x, y, q.z, 2.5)) this.zet(E, U.model, q.x, y, q.z, q.rot, 1, U.houding * HT + q.h + q.zaad * .98, q.fase, DOET.dood * 2 + Math.min(1, q.t / .8), oog, eenheid(q.e).klasse === 'ruiter' ? 1.25 : 1);
    }
    for (const q of this.thuis) for (const f of q.F) { const U = UITERLIJK[f.e], y = this.y(f.x, f.z); if (ziet(f.x, y, f.z, 2.5)) this.zet(E, U.model, f.x, y, f.z, f.rot, 1, U.houding * HT + q.h + f.zaad * .98, f.fase, .8, oog); }
  }
  /** Stof onder rennende paarden en voeten, rook uit een geraakt schip. */
  stof(dt: number) {
    if ((this.stofT += dt) < .16) return; this.stofT = 0; const r = Math.random, k = this.veel.stof; for (const id of this.bij.keys()) { const g = this.groepen.get(id); if (!g?.dicht || !g.F.length) continue; if (g.l.vloot) { for (const f of g.F) if (f.hp < .6 && r() < (1 - f.hp) * .7 * this.B.q.rook) this.beleg.D.zet(f.x + (r() - .5) * 8, 4, f.z + (r() - .5) * 8, 0, 2.2, 0, 4.5, .1, .09, .085, .55, .9, 4.6, 0); continue; }
      const n = Math.ceil(g.F.length * .09 * k); for (let i = 0; i < n; i++) { const f = g.F[Math.floor(r() * g.F.length)]; if (f.v > 3 && r() < .6 * this.B.q.rook) this.beleg.D.zet(f.x, this.y(f.x, f.z) + .25, f.z, (r() - .5) * .5, .6, (r() - .5) * .5, 1.5 + r(), .4, .33, .23, .28, .4, 1.7 + r(), 0); } }
    for (const q of this.dood) if (eenheid(q.e).zee && r() < .5) this.beleg.D.zet(q.x + (r() - .5) * 14, .2, q.z + (r() - .5) * 14, 0, .5, 0, 1.6, .85, .9, .92, .5, .5, 2.6, 0);
  }
}

// ─── Levensbalkjes ───
const BALK_VS = PREC + UNIFORMS_GLSL + /* glsl */`in vec3 position; in vec4 iA; in vec4 iB; uniform mat4 viewMatrix, projectionMatrix; out vec2 vU; flat out vec4 vB;
void main() { vU = position.xy; vB = vec4(iA.w, iB); vec4 p = viewMatrix * vec4(iA.xyz, 1.); p.xy += position.xy * iB.xy; gl_Position = projectionMatrix * p; }`;
const BALK_FS = PREC + UNIFORMS_GLSL + LICHT_GLSL + /* glsl */`in vec2 vU; flat in vec4 vB; out vec4 uit;
void main() { vec2 r = vec2(vB.z / vB.y, 1.) * .34, q = 1. - abs(vU); float rand = step(min(q.x / r.x, q.y / r.y), 1.), f = vU.x / (1. - r.x) * .5 + .5; int s = int(vB.w + .5); vec3 vol = s == 2 ? vec3(.86, .13, .07) : s == 1 ? vec3(.95, .68, .12) : mix(vec3(.9, .5, .05), vec3(.12, .78, .16), smoothstep(.2, .6, vB.x)); vec3 k = rand > .5 ? vec3(.012) : f < vB.x ? vol * (.75 + .5 * smoothstep(-.6, .7, vU.y)) : vec3(.1, .02, .015);
#if HDR == 1
  uit = uitvoer(k * 1.2);
#else
  uit = vec4(pow(k, vec3(.4545)), 1.);
#endif
  uit.a = .92; }`;
/** Kleine balken boven figuren en schepen: hoe lang hij het nog volhoudt. Alles in één opdracht. */
export class Balken {
  private g = new THREE.InstancedBufferGeometry(); private b: THREE.InstancedInterleavedBuffer; private d: Float32Array; private n = 0; private mesh: THREE.Mesh;
  constructor(k: Beeld['k'], readonly max = 420) { const g = this.g; this.d = new Float32Array(max * 8); const b = this.b = new THREE.InstancedInterleavedBuffer(this.d, 8); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; const m = k.mat({ vs: BALK_VS, fs: BALK_FS, blend: true }); m.depthTest = false; const mesh = this.mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 76; k.scene.add(mesh); }
  begin() { this.n = 0; }
  /** soort: 0 van ons, 1 van een ander, 2 van de vijand. */
  zet(x: number, y: number, z: number, b: number, h: number, vol: number, soort: number) { if (this.n >= this.max) return; this.d.set([x, y, z, clamp(vol, 0, 1), b, h, soort, 0], this.n++ * 8); }
  eind() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; this.b.clearUpdateRanges(); this.b.addUpdateRange(0, this.n * 8); this.b.needsUpdate = true; }
}

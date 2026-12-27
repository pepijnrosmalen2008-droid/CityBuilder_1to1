import * as THREE from 'three';
import { DEK_LIJST, Dekking, Gebouw, GebouwType, Bestemming, heeftDek, info } from './core/gebouwen';
import { naarWereld } from './core/kavels';
import { V2, dist2 } from './core/math';
import { WEGEN, WegType, Wegennet } from './core/wegen';
import type { Loper } from './simulatie/straat';
import type { Muur, Uitslag } from './simulatie/wereld';
import type { Beeld } from './render/beeld';
import type { StadCamera } from './render/camera';
import { STAP_I } from './render/bieb';
import { Overlay } from './render/overlay';
import type { Spel } from './spel';

// ════════════════════════════════════════════════════════════════════════════════════
// GEREEDSCHAP: kiezen, wegen, kavels, gebouwen, muren en slopen; muis en aanraking
// ════════════════════════════════════════════════════════════════════════════════════
export type Modus = { soort: 'kies' } | { soort: 'weg'; type: WegType; bocht: boolean } | { soort: 'kavel'; zone: Bestemming } | { soort: 'bouw'; type: GebouwType } | { soort: 'muur' } | { soort: 'sloop' };
export type Laag = 'geen' | 'waarde' | 'tevreden' | 'drukte' | Dekking;
export type Keus = { soort: 'gebouw'; id: number } | { soort: 'loper'; l: Loper } | null;
export interface Hulp { tekst: string; fout: string | null; bevestig: boolean; draai: boolean; sluit: boolean }
const ZK: Record<Bestemming, number[]> = { vrij: [.92, .88, .74, .16], wonen: [.45, .78, .38, .42], ambacht: [.95, .62, .2, .45] }, GOED = [.55, .95, .5, .5], FOUT = [1, .3, .22, .5], GOUD = [1, .84, .45, .85];
const verloop = (v: number, a = .55) => v < .5 ? [.86, .25 + v * 1.1, .16, a] : [.86 - (v - .5) * 1.25, .8, .2, a];

export class Gereedschap {
  modus: Modus = { soort: 'kies' }; laag: Laag = 'geen'; keus: Keus = null; muis: V2 | null = null; rot = 0; private punten: V2[] = []; private spook: THREE.Mesh; private spookM = -1; private spookD = new Float32Array(STAP_I); private O: Overlay; private K: Overlay; private S: Overlay; private vers = ''; private neer: { x: number; y: number; t: number; knop: number; bewoog: boolean; raak: V2 | null } | null = null; private ligt: { x: number; z: number; rot: number } | null = null; hulp: Hulp | null = null; aanraak = matchMedia('(pointer: coarse)').matches; private hover = 0; private sleepWeg = false; private vinger = 0;
  opKeus: () => void = () => {}; opModus: () => void = () => {}; meld: (t: string, fout?: boolean) => void = () => {}; geluid: (n: string) => void = () => {};
  constructor(private spel: Spel, private B: Beeld, private cam: StadCamera, private doek: HTMLCanvasElement) {
    const k = B.k; this.K = new Overlay(k, spel.w.kaart, 68, .16); this.S = new Overlay(k, spel.w.kaart, 69, .2); this.O = new Overlay(k, spel.w.kaart, 71, .26); this.spook = new THREE.Mesh(new THREE.BufferGeometry(), B.mats.spook); this.spook.frustumCulled = false; this.spook.visible = false; this.spook.renderOrder = 75; k.scene.add(this.spook);
    cam.eenVingerPannen = () => this.modus.soort === 'kies' || this.modus.soort === 'muur' || this.modus.soort === 'sloop' || (this.modus.soort === 'bouw' && this.aanraak); const w = spel.w; cam.hinder = (x, z) => { const g = w.gebouwOp({ x, z }); if (!g) return w.muurRaakt({ x, z, rot: 0, b: 1, d: 1 }, 2.6) ? w.kaart.hoogte(x, z) + 11 : -1e3; const i = B.bieb.nr.get(g.model); return g.y + (i === undefined ? 4 : B.bieb.info[i].h); };
    const o = { signal: this.uit.signal }; doek.addEventListener('pointerdown', e => this.omlaag(e), o); doek.addEventListener('pointermove', e => this.beweeg(e), o); doek.addEventListener('pointerup', e => this.omhoog(e), o); doek.addEventListener('pointercancel', () => { this.neer = null; this.sleepWeg = false; }, o); doek.addEventListener('dblclick', () => { if (this.modus.soort === 'muur') this.maakMuur(false); }, o); addEventListener('keydown', e => { if (e.target instanceof HTMLInputElement) return; if (e.key === 'Escape') this.terug(); else if (e.key === 'r' && this.modus.soort === 'bouw') { this.draai(); e.preventDefault(); } else if (e.key === 'Enter') this.bevestig(); }, o); cam.negeer = t => t === 'r' && this.modus.soort === 'bouw';
  }
  private uit = new AbortController(); ruimOp() { this.uit.abort(); }
  kies(m: Modus) { this.modus = m; this.punten = []; this.ligt = null; this.hulp = null; this.rot = 0; if (m.soort !== 'kies') this.kiesDing(null); this.O.leeg(); this.spook.visible = false; this.vers = ''; if (m.soort === 'bouw' && this.aanraak) { const d = this.cam.doel; this.muis = { x: d.x, z: d.z }; this.richtSpook(); } this.opModus(); }
  zetLaag(l: Laag) { this.laag = l; this.vers = ''; this.opModus(); }
  kiesDing(k: Keus) { this.keus = k; this.cam.volg = null; this.S.leeg(); this.opKeus(); }
  /** Escape of terugknop: eerst het laatste punt, dan het gereedschap, dan de selectie. */
  terug() { if (this.punten.length) { this.punten = []; this.O.leeg(); this.hulp = null; this.opModus(); } else if (this.modus.soort !== 'kies') this.kies({ soort: 'kies' }); else if (this.laag !== 'geen') this.zetLaag('geen'); else if (this.keus) this.kiesDing(null); }
  draai() { this.rot += Math.PI / 4; this.richtSpook(); }
  bevestig() { if (this.modus.soort === 'bouw' && this.ligt) this.plaats(); else if (this.modus.soort === 'muur') this.maakMuur(false); }

  // ─── Prikken ───
  /** Grond- of gebouwpunt onder het scherm. */
  prik(cx: number, cy: number): { p: V2; g: Gebouw | null } | null {
    const r = this.doek.getBoundingClientRect(), c = this.B.k.cam, q = new THREE.Vector3((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, .5).unproject(c).sub(c.position).normalize(), o = c.position, K = this.spel.w.kaart; let t = 0; for (let n = 0; n < 420 && t < 5000; n++) { const x = o.x + q.x * t, y = o.y + q.y * t, z = o.z + q.z * t, h = Math.max(K.hoogte(x, z), 0); if (y - h < 62 && this.modus.soort !== 'weg' && this.modus.soort !== 'kavel') { const g = this.spel.w.gebouwOp({ x, z }); if (g) { const i = this.B.bieb.nr.get(g.model), top = i === undefined ? 3.4 : this.B.bieb.info[i].h * .82; if (y < g.y + top) return { p: { x, z }, g }; } } if (y <= h) { let a = Math.max(0, t - 6), b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + q.y * m > Math.max(K.hoogte(o.x + q.x * m, o.z + q.z * m), 0)) a = m; else b = m; } return { p: { x: o.x + q.x * b, z: o.z + q.z * b }, g: this.spel.w.gebouwOp({ x: o.x + q.x * b, z: o.z + q.z * b }) }; } t += y - h < 62 ? Math.max(.8, Math.min(2.5, (y - h) * .4)) : Math.max(3, (y - h - 58) * .7); } return null;
  }
  private omlaag(e: PointerEvent) { this.aanraak = e.pointerType === 'touch'; if (this.aanraak) { this.vinger++; if (this.vinger > 1) { this.neer = null; this.sleepWeg = false; if (this.modus.soort === 'weg') { this.punten = []; this.O.leeg(); } return; } } const r = this.prik(e.clientX, e.clientY); this.neer = { x: e.clientX, y: e.clientY, t: performance.now(), knop: e.button, bewoog: false, raak: r?.p ?? null }; if (!r || e.button) return; this.muis = r.p; if (this.modus.soort === 'kavel') this.kwast(r.p); if (this.modus.soort === 'weg' && this.aanraak && !this.punten.length) { this.punten = [this.klik(r.p)]; this.sleepWeg = true; } }
  private beweeg(e: PointerEvent) {
    const n = this.neer; if (n && !n.bewoog && Math.hypot(e.clientX - n.x, e.clientY - n.y) > (e.pointerType === 'touch' ? 10 : 5)) n.bewoog = true; if (this.vinger > 1) return; const nu = performance.now(); if (nu - this.hover < 24) return; this.hover = nu; const s = this.modus.soort; if (s === 'kies' || (e.pointerType === 'touch' && (s === 'bouw' || s === 'muur' || s === 'sloop'))) return; const r = this.prik(e.clientX, e.clientY); if (!r) return; this.muis = r.p; if (s === 'kavel') { if (n && !n.knop) this.kwast(r.p); this.kwastRing(r.p); } else if (s === 'weg') this.tekenWeg(r.p); else if (s === 'bouw') this.richtSpook(); else if (s === 'muur') this.tekenMuur(r.p); else if (s === 'sloop') this.tekenSloop(r.p, r.g);
  }
  private omhoog(e: PointerEvent) {
    const touch = e.pointerType === 'touch'; if (touch) this.vinger = Math.max(0, this.vinger - 1); const n = this.neer; this.neer = null; if (!n) return; if (n.knop === 2 && !n.bewoog) { this.terug(); return; } if (n.knop) return; const s = this.modus.soort, r = this.prik(e.clientX, e.clientY); if (!r) return;
    if (s === 'weg') { if (touch && this.sleepWeg) { this.sleepWeg = false; if (dist2(this.punten[0], r.p) > 8) this.eindWeg(r.p); else { this.meld('Sleep met je vinger om een weg te trekken'); this.punten = []; } return; } if (!n.bewoog) this.klikWeg(r.p); return; } if (s === 'kavel') { this.geluid('kavel'); return; } if (n.bewoog) return;
    if (s === 'bouw') { this.muis = r.p; this.richtSpook(); if (!touch) this.plaats(); } else if (s === 'muur') this.klikMuur(r.p); else if (s === 'sloop') this.sloop(r.p, r.g); else { const l = this.B.leven.bij(r.p, this.cam.afstand < 180 ? 1.6 + this.cam.afstand * .012 : 0); if (l && l.soort !== 'troep') { this.kiesDing({ soort: 'loper', l }); this.geluid('klik'); } else { this.kiesDing(r.g ? { soort: 'gebouw', id: r.g.id } : null); if (r.g) this.geluid('klik'); } }
  }

  // ─── Wegen ───
  private klik(p: V2) { return this.spel.w.net.klik(p, Math.max(6, this.cam.afstand * .014)).p; }
  private lijn(p: V2): V2[] { const a = this.punten; const e = this.klik(p); return a.length > 1 ? Wegennet.lijn(a[0], a[1], e) : Wegennet.lijn(a[0], null, e); }
  private tekenWeg(p: V2) {
    const m = this.modus as Extract<Modus, { soort: 'weg' }>, O = this.O, w = this.spel.w; O.begin(); const e = this.klik(p); if (!this.punten.length) { O.ring(e.x, e.z, WEGEN[m.type].b * .7, GOUD, .5); O.eind(); return; } const l = this.lijn(p), k = w.net.keur(l, m.type); let f = k.fout; if (!f) for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], g = w.botst({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: Math.atan2(-(b.z - a.z), b.x - a.x), b: dist2(a, b), d: WEGEN[m.type].b }, 0, .7); if (g) { f = `${info(g.type).naam} staat in de weg`; O.rand(w.blok(g), FOUT, .6); break; } } f ??= w.heeft(k.goud, { steen: k.steen }); O.lijn(l, WEGEN[m.type].b, f ? FOUT : GOED, .12); O.ring(e.x, e.z, WEGEN[m.type].b * .7, f ? FOUT : GOUD, .5); O.eind(); this.hulp = { tekst: `${Math.round(k.lengte)} m · ${k.goud} goud${k.steen ? ` · ${k.steen} steen` : ''}${k.brug ? ' · brug' : ''}`, fout: f, bevestig: false, draai: false, sluit: false }; this.opModus();
  }
  private klikWeg(p: V2) { const m = this.modus as Extract<Modus, { soort: 'weg' }>; if (!this.punten.length) { this.punten = [this.klik(p)]; this.geluid('klik'); return; } if (m.bocht && this.punten.length === 1) { this.punten.push({ ...p }); this.geluid('klik'); return; } this.eindWeg(p); }
  private eindWeg(p: V2) { const m = this.modus as Extract<Modus, { soort: 'weg' }>, l = this.lijn(p), r = this.spel.w.legWeg(l, m.type); if (!r.ok) { this.meld(r.reden!, true); if (this.aanraak) this.punten = []; this.O.leeg(); return; } this.geluid('weg'); this.punten = this.aanraak ? [] : [l[l.length - 1]]; this.O.leeg(); this.hulp = null; this.vers = ''; this.opModus(); }

  // ─── Kavels ───
  private straal() { return Math.max(7, this.cam.afstand * .035); }
  private kwast(p: V2) { const m = this.modus as Extract<Modus, { soort: 'kavel' }>, w = this.spel.w, r = this.straal(); let n = 0; for (const k of w.kavels.bij(p.x, p.z, r + 9)) { const dx = p.x - k.x, dz = p.z - k.z, c = Math.cos(k.rot), s = Math.sin(k.rot), lx = Math.max(0, Math.abs(dx * c - dz * s) - k.b / 2), lz = Math.max(0, Math.abs(dx * s + dz * c) - k.d / 2); if (Math.hypot(lx, lz) < r * .55 && w.bestem(k, m.zone)) n++; } if (n) this.vers = ''; }
  private kwastRing(p: V2) { this.O.begin(); this.O.ring(p.x, p.z, this.straal() * .75, GOUD, Math.max(.4, this.cam.afstand * .003)); this.O.eind(); }

  // ─── Bouwen ───
  private richtSpook() {
    if (this.modus.soort !== 'bouw' || !this.muis) return; const t = this.modus.type, w = this.spel.w, T = info(t), q = w.richt(t, this.muis, this.rot, false); if (T.plek === 'oever' || !w.net.wegBij(this.muis, w.maten(t).d / 2 + 16)) q.rot += this.rot * (T.plek === 'oever' ? 1 : 0); this.ligt = q; const f = w.keur(t, q.x, q.z, q.rot) ?? w.heeft(T.goud, T.mat), m = w.maten(t, t === 'kasteel' ? 'kasteel1' : ''), mod = this.B.bieb.nr.get(t === 'kasteel' ? 'kasteel1' : T.modellen[0]) ?? this.B.bieb.nr.get('put')!;
    if (this.spookM !== mod) { this.spookM = mod; this.B.bieb.los(this.spook.geometry); const g = this.B.bieb.geo(mod, 1), b = new THREE.InstancedInterleavedBuffer(this.spookD, STAP_I); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 1; this.spook.geometry = g; } const y = Math.max(w.kaart.hoogte(q.x, q.z), T.plek === 'oever' ? 1.3 : .4); this.spookD.set([q.x, y + .05, q.z, q.rot, 1, .4, 0, 999]); ((this.spook.geometry.getAttribute('iA') as THREE.InterleavedBufferAttribute).data as THREE.InstancedInterleavedBuffer).needsUpdate = true; (this.B.mats.uTint.value as THREE.Vector4).set(f ? 1 : .62, f ? .3 : 1, f ? .22 : .55, .8); this.spook.visible = true;
    const O = this.O; O.begin(); O.rand({ ...q, ...m }, f ? FOUT : GOED, .5); if (T.dekt) { O.ring(q.x, q.z, T.dekt.bereik / 1.35, [1, .86, .5, .55], Math.max(.8, this.cam.afstand * .003)); for (const g of w.gebouwenBij(q.x, q.z, T.dekt.bereik / 1.35)) if (g.type === 'huis' && O.mesh) O.blok(w.blok(g), heeftDek(g, T.dekt.soort) ? [.6, .75, .95, .3] : [.5, 1, .45, .5], 9); } if (T.plek) { const W = w.plekWaarde(t, q.x, q.z); O.ring(q.x, q.z, 48, verloop(W, .7), 1.2); } if (T.akkers) O.ring(q.x, q.z, 118, [.9, .8, .3, .35], 1); O.eind();
    const kost = [T.goud ? `${T.goud} goud` : '', ...Object.entries(T.mat ?? {}).map(([k, v]) => `${v} ${k}`)].filter(Boolean).join(' · '); this.hulp = { tekst: `${T.naam} · ${kost || 'gratis'}${T.plek ? ` · ligging ${Math.round(w.plekWaarde(t, q.x, q.z) * 100)}%` : ''}`, fout: f, bevestig: this.aanraak, draai: true, sluit: false }; this.opModus();
  }
  private plaats() { if (this.modus.soort !== 'bouw' || !this.ligt) return; const q = this.ligt, t = this.modus.type, r = this.spel.w.plaats(t, q.x, q.z, q.rot); if (!r.ok) { this.meld(r.reden!, true); this.geluid('fout'); return; } this.geluid('bouw'); this.vers = ''; if (info(t).uniek || this.aanraak) this.kies({ soort: 'kies' }); else this.richtSpook(); }

  // ─── Muren ───
  private tekenMuur(p: V2) { const O = this.O; O.begin(); const l = [...this.punten], a = l[0], dicht = l.length > 2 && dist2(a, p) < 12; if (l.length) { l.push(dicht ? a : p); let L = 0; for (let i = 0; i + 1 < l.length; i++) L += dist2(l[i], l[i + 1]); const k = this.spel.w.muurKosten(L), f = this.spel.w.heeft(k.goud, { steen: k.steen }); O.lijn(l, 3, f ? FOUT : GOED, .1); this.hulp = { tekst: `${Math.round(L)} m muur · ${k.goud} goud · ${k.steen} steen`, fout: f, bevestig: l.length > 2, draai: false, sluit: this.punten.length > 2 }; } O.ring(dicht ? a.x : p.x, dicht ? a.z : p.z, dicht ? 6 : 2.6, GOUD, .6); O.eind(); this.opModus(); }
  private klikMuur(p: V2) { if (this.punten.length > 2 && dist2(this.punten[0], p) < 12) { this.maakMuur(true); return; } this.punten.push({ ...p }); this.geluid('klik'); this.tekenMuur(p); }
  maakMuur(dicht: boolean) { const p = this.punten.filter((q, i, l) => !i || dist2(q, l[i - 1]) > 4); if (p.length < (dicht ? 3 : 2)) return; const r: Uitslag = this.spel.w.legMuur(p, dicht); if (!r.ok) { this.meld(r.reden!, true); this.geluid('fout'); return; } this.geluid('bouw'); this.punten = []; this.O.leeg(); this.hulp = null; this.opModus(); }

  // ─── Slopen ───
  private muurBij(p: V2): Muur | null { for (const m of this.spel.w.muren) for (const s of this.spel.w.muurDelen(m).stukken) { const L = dist2(s.a, s.b) || 1, t = Math.max(0, Math.min(1, ((p.x - s.a.x) * (s.b.x - s.a.x) + (p.z - s.a.z) * (s.b.z - s.a.z)) / L / L)); if (Math.hypot(s.a.x + (s.b.x - s.a.x) * t - p.x, s.a.z + (s.b.z - s.a.z) * t - p.z) < 3.4) return m; } return null; }
  private tekenSloop(p: V2, g: Gebouw | null) { const O = this.O, w = this.spel.w; O.begin(); let t = ''; if (g) { const b = w.blok(g); O.blok({ ...b, b: b.b + 2, d: b.d + 2 }, FOUT); O.rand({ ...b, b: b.b + 2, d: b.d + 2 }, FOUT, .6); t = info(g.type).naam; } else { const q = w.net.wegBij(p, 5); if (q) { const a = w.net.knopen.get(q.weg.a)!, b = w.net.knopen.get(q.weg.b)!; O.lijn([a, b], WEGEN[q.weg.type].b + .6, FOUT); t = q.weg.naam; } else { const m = this.muurBij(p); if (m) { for (const s of w.muurDelen(m).stukken) O.lijn([s.a, s.b], 4, FOUT); t = 'Stadsmuur'; } } } O.eind(); this.hulp = { tekst: t ? `Slopen: ${t}` : 'Wijs aan wat weg mag', fout: null, bevestig: false, draai: false, sluit: false }; this.opModus(); }
  private sloop(p: V2, g: Gebouw | null) { const w = this.spel.w; if (g) { if (g.type === 'kasteel') { this.meld('De burcht blijft staan', true); return; } w.sloop(g.id); this.geluid('sloop'); } else { const q = w.net.wegBij(p, 5); if (q) { w.sloopWeg(q.weg.id); this.geluid('sloop'); } else { const m = this.muurBij(p); if (m) { w.sloopMuur(m.id); this.geluid('sloop'); } } } this.O.leeg(); this.vers = ''; }

  // ─── Per beeld ───
  stap() {
    const w = this.spel.w, toon = this.modus.soort === 'kavel' || this.modus.soort === 'weg' || this.laag !== 'geen', v = toon ? `${this.modus.soort}|${this.laag}|${w.kavels.versie}|${w.versie}|${w.net.versie}|${this.laag !== 'geen' ? Math.floor(w.tel / 40) : 0}` : ''; if (v !== this.vers) { this.vers = v; if (toon) this.tekenLaag(); else this.K.leeg(); }
    const k = this.keus; if (k?.soort === 'gebouw') { const g = w.gebouwen.get(k.id); if (!g) this.kiesDing(null); else { const b = w.blok(g), S = this.S; S.begin(); S.rand({ ...b, b: b.b + 1.6, d: b.d + 1.6 }, GOUD, Math.max(.4, this.cam.afstand * .0035)); const T = info(g.type); if (T.dekt && g.staat === 'klaar') S.ring(g.x, g.z, T.dekt.bereik / 1.35, [1, .86, .5, .4], Math.max(.8, this.cam.afstand * .003)); S.eind(); } } else if (k?.soort === 'loper') { if (!this.B.straat.lopers.includes(k.l)) this.kiesDing(null); else { this.S.begin(); this.S.ring(k.l.x, k.l.z, .9, GOUD, .14); this.S.eind(); } }
  }
  private tekenLaag() {
    const w = this.spel.w, K = this.K; K.begin(); if (this.laag === 'geen') { for (const k of w.kavels.alle.values()) { const z = ZK[k.zone]; K.blok({ x: k.x, z: k.z, rot: k.rot, b: k.b - .5, d: k.d - .5 }, k.gebouw ? [z[0], z[1], z[2], z[3] * .55] : z, 7.5); } } else if (this.laag === 'drukte') { let m = 1; for (const g of w.net.wegen.values()) m = Math.max(m, g.druk); for (const g of w.net.wegen.values()) { const a = w.net.knopen.get(g.a)!, b = w.net.knopen.get(g.b)!; K.lijn([a, b], WEGEN[g.type].b + 2, verloop(1 - Math.min(1, Math.sqrt(g.druk / m)), .75)); } } else { const nr = DEK_LIJST.indexOf(this.laag as Dekking); for (const g of w.gebouwen.values()) { if (g.type !== 'huis') { if (nr >= 0 && info(g.type).dekt?.soort === this.laag) { const b = w.blok(g); K.blok({ ...b, b: b.b + 5, d: b.d + 5 }, [.95, .8, .4, .8], 9); } continue; } const v = nr >= 0 ? (g.dek >> nr) & 1 : this.laag === 'tevreden' ? Math.max(0, Math.min(1, (g.tevreden - .3) / .6)) : Math.min(1, g.waarde * 1.15); const b = w.blok(g), p = naarWereld(g, 0, -1); K.blok({ x: p.x, z: p.z, rot: g.rot, b: b.b + 1.2, d: b.d + 7 }, verloop(v, .62), 9); } } K.eind();
  }
}

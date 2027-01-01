import * as THREE from 'three';
import type { Wereld } from '../simulatie/wereld';
import { Loper, Straat } from '../simulatie/straat';
import { Tafereel, Taferelen, toestandThuis } from '../simulatie/tafereel';
import { Bieb, Emmers, LF, bouwMaterialen } from './bieb';
import { Bomen } from './bomen';
import { Deklaag } from './dek';
import { Grasveld } from './gras';
import { Ondergroei } from './ondergroei';
import { Effect } from './effect';
import { Kern, Kwaliteit, STANDEN_K, Stand } from './kern';
import { LegersBeeld } from './legers';
import { Leven } from './leven';
import { Lucht } from './lucht';
import { Stad, modelNaam } from './stad';
import { VOLKPAK } from '../core/stijl';
import { Regen } from './regen';
import { Terrein } from './terrein';
import { Texturen } from './texturen';
import { Water } from './water';
import { Wijd } from './wijd';
import type { Veldtocht } from '../simulatie/veldtocht';

/** Tot deze afstand staan gebouwen er als model; daarachter als blokje met een dak. */
const VER = 2500;
/** Het hele beeld: laadt wat nodig is, houdt alles gelijk met de wereld en tekent één frame. */
export class Beeld {
  /** Hoogtelijnen over het land (1 = aan), voor het landschapsgereedschap. */ relief = 0; private reliefNu = 0;
  k!: Kern; tex!: Texturen; bieb!: Bieb; terrein!: Terrein; water!: Water; lucht!: Lucht; private regen!: Regen; stad!: Stad; bomen!: Bomen; dek!: Deklaag; sprieten: Grasveld | null = null; groei: Ondergroei | null = null; /** De rest van het rijk; null op een los slagveld. */ wijd: Wijd | null = null; leven!: Leven; straat!: Straat; wereld!: Wereld; kijk = new THREE.Vector3(); afstand = 600; hoofd!: Emmers; sch0!: Emmers; sch1!: Emmers; mats!: ReturnType<typeof bouwMaterialen>; r: THREE.WebGLRenderer; private laatste = new THREE.Matrix4(); private versies = ''; tijd = 0; schaal = 1; extra: ((dt: number, fr: THREE.Frustum) => void)[] = []; schaduwExtra: ((E: Emmers) => void)[] = []; altijdMiddag = true; /** Laat de landsgrenzen zien terwijl je bouwt (0-1). */ grens = 0; private grensNu = 0; stats = { ms: 0, opdrachten: 0, driehoeken: 0, bomen: 0 }; private frustum = new THREE.Frustum(); private schKlaar = false; private vers = true; private stadV = 0; hdr: Effect | null = null;
  constructor(readonly doek: HTMLCanvasElement, readonly basis: string, public q: Kwaliteit) {
    if (q.hdr && !Effect.kan()) q.hdr = false; this.r = new THREE.WebGLRenderer({ canvas: doek, antialias: q.aa && !q.hdr, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.toneMapping = THREE.NoToneMapping; this.r.autoClear = false; this.r.info.autoReset = false; this.r.sortObjects = true;
  }
  /** Laadt texturen en modellen (los van de wereld). */
  async laad(voortgang: (f: number) => void) { this.tex = new Texturen(this.r, this.basis); this.k = new Kern(this.r, this.q, this.tex.ruis); this.tex.U.uWolk = this.k.U.uWolk; if (this.q.hdr) this.hdr = new Effect(this.k); const [b] = await Promise.all([Bieb.laad(this.basis), this.tex.laad('laag', voortgang)]); this.bieb = b; b.vraag = s => void this.stijl(s); if (this.q.ultra) { /* extra's: ontbreekt er een, dan speel je gewoon zonder */ const mis = (e: unknown) => { console.warn('Ultra start zonder een onderdeel', e); return null; }, [f, n, t] = await Promise.all([Bieb.laad(this.basis, 'bomen').catch(mis), Bieb.laad(this.basis, 'natuur').catch(mis), this.tex.laadNatuur().then(() => true, mis)]); this.fijn = f; this.natuur = t ? n : null; } }
  /** Huizen in de stijl van een latere eeuw; elk pakket komt pas binnen als er een stad om vraagt. */
  private stijlen = new Map<number, Promise<void>>(); stijl(s: number) { let p = this.stijlen.get(s); if (!p) this.stijlen.set(s, p = this.haalStijl(s).catch(e => { console.warn('Bouwstijl niet geladen', e); setTimeout(() => { this.stijlen.delete(s); this.bieb.versie++; }, 20000); })); return p; }
  private async haalStijl(s: number) { const b = await Bieb.laad(this.basis, s > VOLKPAK ? `volk${s - VOLKPAK}` : `stijl${s}`); if (this.q.stand === 'laag' && s > VOLKPAK && s - VOLKPAK !== this.stad.volk) b.licht(); this.bieb.bij(b, s); this.versies = ''; }
  /** Wacht tot de gevels binnen zijn die de eigen stad nu nodig heeft. */ async stijlBinnen() { const w = this.wereld; for (const g of w.gebouwen.values()) modelNaam(this.bieb, g, w.stijl, this.stad.volk); await Promise.race([Promise.all(this.stijlen.values()), new Promise(k => setTimeout(k, 8000))]); }
  /** Losse spullen voor taferelen op straat: klein, en pas na het begin opgehaald. */ async haalSpullen() { if (this.bieb.nr.has('d-zakken')) return; try { this.bieb.bij(await Bieb.laad(this.basis, 'tafereel')); this.versies = ''; } catch (e) { console.warn('Taferelen niet geladen', e); } }
  /** Huizen van dichtbij (alleen Ultra): zwaar, dus elk pakket komt pas als je er in de buurt bent. Wat het langst ongebruikt is, maakt plaats. */
  private fijnAan = false; private huizen = new Map<number, Bieb>(); private fijnBezig = new Set<number>(); private metFijn() { this.fijnAan = true; if (!this.hoofd) return; for (const [p, b] of this.huizen) this.hoofd.zetFijn(p, b); this.hoofd.fijnVraag = p => void this.fijnPak(p); }
  private async fijnPak(p: number) {
    if (this.fijnBezig.has(p) || this.huizen.has(p)) return; this.fijnBezig.add(p);
    try { const b = await Bieb.laad(this.basis, p > VOLKPAK ? `fijnvolk${p - VOLKPAK}` : p ? `fijn${p}` : 'fijn'); while (this.huizen.size >= (this.q.fijn ?? 4)) { const o = this.hoofd.oudsteFijn(); if (o < 0) break; this.hoofd.fijnWeg(o); this.huizen.delete(o); } this.huizen.set(p, b); this.hoofd.zetFijn(p, b); this.versies = ''; this.fijnBezig.delete(p); } catch (e) { console.warn('Fijne gevels niet geladen', e); setTimeout(() => this.fijnBezig.delete(p), 20000); }
  }
  /** Soldaten, tuig en schepen; pas opgehaald bij de eerste slag. */
  oorlog: Bieb | null = null; async laadOorlog() { return this.oorlog ??= await Bieb.laad(this.basis, 'oorlog'); }
  /** Legers en vloten in de wereld: komen erbij zodra hun modellen binnen zijn. */
  legers: LegersBeeld | null = null; async metLegers(v: Veldtocht) { const w = this.wereld, b = await this.laadOorlog(); if (this.wereld === w && this.wijd && !this.legers) this.legers = new LegersBeeld(this, v, b); return this.legers; }
  /** Fijne boommodellen, alleen op Ultra. */
  private fijn: Bieb | null = null; private natuur: Bieb | null = null;
  /** Geeft het geheugen van de vorige wereld terug. */
  private ruim() { const mats = new Set<THREE.Material>(); for (const s of [this.k.scene, ...this.k.sch]) { s.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const q of Array.isArray(m.material) ? m.material : [m.material]) mats.add(q); }); s.clear(); } for (const m of mats) { for (const u of Object.values((m as THREE.RawShaderMaterial).uniforms ?? {})) if ((u.value as THREE.DataTexture)?.isDataTexture) (u.value as THREE.DataTexture).dispose(); m.dispose(); } }
  /** Bouwt de scène voor een wereld. */
  /** Van welk volk een huis is (plek in VOLKLIJST): voor bouwkunst, kleding en wapenkleed. */ volkHuis: (h: number) => number = () => 0;
  begin(w: Wereld, v: Veldtocht | null = null) {
    this.wereld = w; this.volkHuis = v ? h => v.rijk.af.nr(h) : () => 0; const k = this.k; this.ruim(); k.schVuil = [true, true]; this.extra = []; this.schaduwExtra = []; this.legers = null; this.terrein = new Terrein(k, this.tex, w.kaart); this.lucht = new Lucht(k, this.tex); this.regen = new Regen(k); this.wijd = v ? new Wijd(k, this.tex, this.bieb, v, w, this.terrein) : null; this.water = new Water(k, this.terrein.u.uInfo, this.lucht.u, this.wijd); this.vers = true; this.stad = new Stad(k, this.bieb, w, this.terrein); if (v) { this.stad.oog = this.kijk; this.stad.heer = g => v.rijk.f.heer(g); this.stad.volk = v.rijk.af.nr(0); this.stad.volkVan = g => v.rijk.af.nr(Math.max(0, v.rijk.f.heer(g))); this.stad.taf = new Taferelen(w, () => toestandThuis(w, v.rijk)); } this.terrein.alles(); w.kaart.haalVuil(); this.bomen = new Bomen(k, this.tex, this.bieb, w); this.bomen.kaal = (x, z) => this.wijd && Math.max(Math.abs(x), Math.abs(z)) > 1536 ? this.wijd.kaal(x, z) : this.terrein.kaal(x, z); if (this.fijn) this.bomen.zetFijn(this.fijn); this.sprieten = this.q.ultra ? new Grasveld(k, this.tex, this.terrein) : null; this.groei = this.natuur ? new Ondergroei(k, this.tex, this.natuur, w, (x, z) => Math.max(this.bomen.kaal(x, z), this.terrein.vrijBij(x, z))) : null; this.dek = new Deklaag(k, this.tex, this.terrein.u.uInfo, w, Wijd.VELD); if (this.wijd) { this.dek.buiten = this.wijd.wegmat; this.wijd.schilder = (r, z, a) => this.terrein.schilder(r, z, a); } this.mats = bouwMaterialen(k, this.tex, this.bieb);
    const boom = new Set(Texturen.SOORTEN.map(s => this.bieb.nr.get(s)!)), kies = (m: number) => boom.has(m) ? 1 : 0; this.hoofd = new Emmers(this.bieb, k.scene, [this.mats.bouw, this.bomen.mat], kies); if (this.fijnAan) this.metFijn(); this.sch0 = new Emmers(this.bieb, k.sch[0], [this.mats.diepte, this.bomen.diep], kies); this.sch1 = new Emmers(this.bieb, k.sch[1], [this.mats.diepte, this.bomen.diep], kies); this.versies = ''; this.straat = new Straat(w); this.straat.zonderKamp = !!v; this.straat.taf = this.stad.taf; this.elders = null; this.tafT = 0; this.rijk = v; this.leven = new Leven(this, this.straat, v ?? null);
  }
  /** Het leven in het stadje van een ander, zolang de camera daar is. */ elders: Straat | null = null; private tafT = 0; private rijk: Veldtocht | null = null;
  /** Schuift het leven op straat door: thuis, en in het stadje waar je nu kijkt. */
  straten(dt: number, doel: { x: number; z: number }, R: number) {
    this.tafT -= dt; if (this.tafT <= 0) { this.tafT = 1.3; this.stad.taf?.stap(); } this.straat.stap(dt, doel, R, 1); const v = this.rijk, p = v && this.afstand < 900 ? this.wijd?.bij(doel.x, doel.z, R * .5) ?? null : null; if (!p || !v) { this.elders = null; return; }
    if (this.elders?.w !== p.w) { const P = v.rijk.prov[p.prov]; this.elders = new Straat(p.w, { klok: this.wereld, volk: () => P.bevolking, huis: () => Math.max(0, P.eigenaar), soldaten: () => P.garnizoen }); this.elders.zonderKamp = true; this.elders.max = this.straat.max; this.elders.taf = p.stad.taf; } this.elders.regen = this.straat.regen; this.elders.stap(dt, doel, R, 1);
  }
  /** Alles wat er nu op straat te zien is van hoe het gaat, hier en in het stadje onder de camera. */
  taferelen(): Tafereel[] { const a = this.stad.taf?.lijst ?? [], b = this.elders?.taf?.lijst; return b?.length ? [...a, ...b] : a; }
  tafereelBij(x: number, z: number, ruim = 0) { return this.elders?.taf?.bij(x, z, ruim) ?? this.stad.taf?.bij(x, z, ruim) ?? null; }
  loopt(l: Loper) { return this.straat.lopers.includes(l) || !!this.elders?.lopers.includes(l); } beschrijf(l: Loper) { return (this.elders?.lopers.includes(l) ? this.elders : this.straat).beschrijf(l); }
  /** Haalt na de start de scherpe texturen op (Hoog en Ultra) en op Ultra de fijne huizen. */
  private klaar: Promise<void> | null = null; verfijn() { return this.klaar ??= this.scherper(); }
  private async scherper() { if (this.q.ultra) this.metFijn(); await this.tex.laad('hoog', () => {}); }
  maat(b: number, h: number, dpr: number) { /* wie het beeld kleiner moet rekenen, krijgt de fijnste huizen ook pas van dichterbij */ this.bieb.fijnAf = LF * Math.min(1, Math.max(.4, 1 - (1 - this.schaal) * 1.5)); const p = Math.min(dpr, this.q.dpr) * this.schaal; this.r.setPixelRatio(p); this.r.setSize(b, h, false); this.k.cam.aspect = b / h; this.k.cam.fov = b < h ? 52 : 40; this.k.cam.updateProjectionMatrix(); this.hdr?.maat(Math.round(b * p), Math.round(h * p)); }

  /** Hoe hoog de gebouwen op deze plek komen, in je hoofdstad en in de andere steden. */
  bouwhoogte(x: number, z: number, echt = false) { let y = this.stad.vast.hoogteOp(x, z, echt); if (this.wijd) for (const p of this.wijd.plaatsen.values()) if (Math.hypot(p.x - x, p.z - z) < p.r + 90) y = Math.max(y, p.stad.vast.hoogteOp(x, z, echt)); return y; }
  teken(w: Wereld, dt: number, doel: THREE.Vector3, afstand: number) {
    if (this.wijd) this.wijd.mist.stap(this.tijd, true); else this.k.U.uBlikA.value = 0; this.kijk.copy(doel); this.afstand = afstand; const t0 = performance.now(), k = this.k, cam = k.cam; this.tijd += dt; this.r.info.reset(); const v = w.kaart.haalVuil(); const anders = this.stad.werkBij(); if (v) { this.terrein.gebied(v); this.groei?.vuil(v); k.schVuil = [true, true]; } else if (anders) { const r = { x0: doel.x - 260, z0: doel.z - 260, x1: doel.x + 260, z1: doel.z + 260 }; this.terrein.gebied(r); this.groei?.vuil(r); } if (anders) this.wijd?.rond(doel.x, doel.z, 260); this.dek.werkBij(); if (anders) this.stadV = this.tijd + 3; if (this.stadV && this.tijd > this.stadV) { this.stadV = 0; this.wijd?.stadAnders(); } const wijdNieuw = this.wijd?.werkBij(doel.x, doel.z, this.vers) ?? false;
    cam.near = Math.min(30, Math.max(.5, (afstand - 140) * .012)); cam.far = this.wijd ? 30000 : 14000; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const bo = [this.bomen.werkBij(), this.bomen.stroom(cam.position, doel, this.vers), this.groei?.stap(cam.position, this.vers) ?? false].some(Boolean) || wijdNieuw; this.vers = false; k.ver = Math.max(0, cam.position.y - 700); (k.U.uZicht.value as THREE.Vector4).set(doel.x, w.kaart.hoogte(doel.x, doel.z), doel.z, Math.min(30, Math.max(5, afstand * .5))); k.zetLicht(w.uur, w.jaarT, this.tijd, this.altijdMiddag); k.flits = Math.max(0, k.flits - Math.min(.1, dt || .016) * (k.flits > .5 ? 6 : 1.6)); this.lucht.stap(k); this.regen.stap(dt, this.r.domElement.height); const pv = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(pv); const oog = cam.position;
    const vers = `${this.stad.vast.versie}|${this.legers?.kampen.versie}|${this.bomen.versie}|${this.q.lod}|${this.relief}`; let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(pv.elements[i] - this.laatste.elements[i])); const nieuw = d > 1e-4 || vers !== this.versies || anders || bo; if (nieuw) { this.laatste.copy(pv); this.versies = vers; this.terrein.fijn = this.relief > 0; this.terrein.kies(this.frustum, oog); this.wijd?.kies(this.frustum, oog, VER, this.bomen.kroon); (this.terrein.u.uKroon.value as THREE.Vector2).set(this.bomen.wegVer * .55, this.bomen.wegVer * .92); }
    // Stilstaande camera en niets gebouwd: de lijsten van het vorige frame kloppen nog, dus geen werk en geen verkeer naar de videokaart.
    if (nieuw) { this.hoofd.begin(); this.stad.vast.voorCamera(this.hoofd, this.frustum, oog, this.q.lod, VER); this.wijd?.voorCamera(this.hoofd, this.frustum, oog, this.q.lod, VER); this.legers?.kampen.voorCamera(this.hoofd, this.frustum, oog, this.q.lod, VER); this.stats.bomen = this.bomen.voorCamera(this.hoofd, this.frustum, oog); this.hoofd.eind(); this.sprieten?.kies(this.frustum, oog); this.groei?.voorCamera(this.frustum, oog); } this.bomen.gras(oog, doel, afstand); for (const f of this.extra) f(dt, this.frustum);
    // Schaduwkaarten: dichtbij rond het kijkpunt, ver over het hele stuk land in beeld.
    (k.U.uSchP.value as THREE.Vector4).z = 1 - Math.min(1, Math.max(0, (afstand - 1700) / 1000)); this.grensNu += (this.grens - this.grensNu) * .14; this.reliefNu += (this.relief - this.reliefNu) * .16; for (const u of [this.terrein.u, this.wijd?.u]) if (u?.uRooster) (u.uRooster.value as THREE.Vector4).set(this.reliefNu < .01 ? 0 : this.reliefNu, doel.x, doel.z, Math.max(220, afstand * 1.9)); (this.terrein.u.uRijkA.value as THREE.Vector2).set(Math.max(Math.min(1, Math.max(0, (afstand - 2700) / 1700)) * .9, this.grensNu * .62), Math.max(afstand * .0042, 1.6)); const s0 = Math.min(430, Math.max(48, afstand * .95)), dyn = this.q.hdr && afstand < 160; let bezig = afstand > 2700; if (!bezig && k.schaduwNodig(0, doel, s0, dyn)) { bezig = !dyn && this.schKlaar; this.sch0.begin(); this.stad.vast.binnen(this.sch0, doel.x, doel.z, s0 * 1.2, afstand < 130 * this.q.lod ? 1 : 2, afstand > 300 ? 1.4 : 0, !this.q.hdr && afstand > 200); this.wijd?.schaduw(this.sch0, doel.x, doel.z, s0 * 1.2, afstand < 130 * this.q.lod ? 1 : 2, afstand > 300 ? 1.4 : 0, !this.q.hdr && afstand > 200); this.legers?.kampen.binnen(this.sch0, doel.x, doel.z, s0 * 1.2, 2, 1); this.bomen.schaduw(0, this.sch0, doel.x, doel.z, s0 * 1.2); this.groei?.schaduw(doel.x, doel.z, s0 * 1.2); if (dyn) for (const f of this.schaduwExtra) f(this.sch0); this.sch0.eind(); k.tekenSchaduw(0); }
    const s1 = Math.min(2000, Math.max(620, afstand * 2.1)); if (!bezig && k.schaduwNodig(1, doel, s1)) { this.schKlaar = true; /* nooit twee schaduwkaarten in één frame */ this.sch1.begin(); this.stad.vast.binnen(this.sch1, doel.x, doel.z, s1 * 1.15, 2, 2.9 /* fakkels en karren: hun schaduw zie je van hier niet */, !this.q.hdr); this.wijd?.schaduw(this.sch1, doel.x, doel.z, s1 * 1.15, 2, 2.2, !this.q.hdr); this.bomen.schaduw(1, null, doel.x, doel.z, s1 * 1.15); this.sch1.eind(); k.tekenSchaduw(1); }
    if (this.hdr) this.hdr.teken(k); else { this.r.setRenderTarget(null); this.r.clear(); this.r.render(k.scene, cam); } this.stats.opdrachten = this.r.info.render.calls; this.stats.driehoeken = this.r.info.render.triangles; this.stats.ms = performance.now() - t0;
  }
  static kwaliteit(s: Stand): Kwaliteit { return { ...STANDEN_K[s] }; }
}

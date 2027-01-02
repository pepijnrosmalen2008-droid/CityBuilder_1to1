import { toren } from '../core/torens';
import { AMBTEN } from '../core/ambten';
import { Troepen, eenheid, troepLijst, troepTel } from '../core/eenheden';
import { V2, clamp } from '../core/math';
import { Rng, hash01 } from '../core/rng';
import type { Leger } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// ZICHT: wie ziet wat
// Elk huis ziet alleen wat zijn mensen zien: eigen en bevriende grond, en wat er rond legers, torens en gezanten
// gebeurt. De rest is wat we het laatst hoorden, en dat wordt ouder. Een leger dat stil in het bos staat, ziet niemand,
// behalve verkenners. De andere vorsten hebben hetzelfde probleem: ook zij rekenen met wat ze denken te weten.
// ════════════════════════════════════════════════════════════════════════════════════

/** Iemand die op de uitkijk staat. Scherp: vindt ook wie zich verstopt. */
export interface Oog { x: number; z: number; r: number; scherp: boolean }
/** Wat we van een streek weten, en sinds wanneer. */
export interface Weet { t: number; gar: number; fort: number; bev: number; /** Man in legers die er toen lagen. */ man: number }
/** Waar we een vreemd leger het laatst zagen. */
export interface Spoor { id: number; huis: number; vloot: boolean; naam: string; x: number; z: number; rot: number; t: number; n: number; prov: number }
/** Schatting van een garnizoen: van en tot, en hoe oud het bericht is (null: alleen geruchten). */
export interface Schatting { van: number; tot: number; maanden: number | null; zeker: boolean }

/** Zo ver kijken troepen, schepen, ruiters, torens en steden, in meters. */
export const BLIK = { voet: 620, zee: 1500, ruiter: 1400, toren: 1050, stad: 760, thuis: 1250, wagen: 420, ambt: 620 };
/** Zoveel ruiters rijden nog ongezien een vreemd land in. */
export const SPION = 30;
/** Verder dan dit ziet een toren het vuur van de volgende niet. */
const SEIN = 2700, SEINTIJD = MAAND * 1.5, VERGEET = MAAND * 8;

export class Zicht {
  /** Uit: de hele kaart ligt open, zoals voor de komst van de mist. */ mist = true; private nu = new Uint8Array(0); private weet: (Weet | null)[] = []; private gezien = new Set<number>(); /** Vreemde legers die we kwijt zijn. */ sporen = new Map<number, Spoor>(); private oogV = new Map<number, { t: number; L: Oog[] }>(); private rng: Rng; private gemeld = new Map<number, number>(); /** Torens waarvan het vuur brandt, tot wanneer. */ vuren = new Map<number, number>(); private alarm = new Map<number, number>(); /** Telt op als er iets in of uit het zicht verdwijnt. */ versie = 0;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x5c1d); }
  private get w() { return this.r.w; }
  private get P() { return this.r.prov; }
  private get o() { return this.r.o; }

  // ─── Wie kijkt er ───
  /** Hoe ver een leger of vloot om zich heen kijkt. */
  blik(l: Leger): number { const n = l.troep.verkenner ?? 0, w = (this.w.seizoen === 0 ? .86 : 1) * this.r.af.zicht(l.huis); if (l.vloot) return BLIK.zee * w; const berg = this.P[l.prov]?.aard === 'gebergte' ? 1.15 : 1, S = clamp(n / 10, 0, 1); return (BLIK.voet + (BLIK.ruiter - BLIK.voet) * S + (this.r.a.bij(l).some(p => p.ambt === 'aanvoerder') ? 90 : 0)) * w * berg; }
  /** Een toren ziet verder naarmate hij hoger staat. */
  toren(x: number, z: number, hoog = 0) { return BLIK.toren + hoog + clamp(this.r.v.C.kaart.hoogte(x, z) - 8, 0, 60) * 13; }
  /** Torens en forten van de kroon die kunnen seinen. */
  torens() { const f = this.r.af.zicht(0), u: { id: number; x: number; z: number; r: number }[] = this.r.f.alle().filter(q => !q.huis && this.r.f.staat(q)).map(q => ({ id: q.g.id, x: q.g.x, z: q.g.z, r: this.toren(q.g.x, q.g.z, 330) * f })); for (const g of this.w.gebouwen.values()) if (g.type === 'wachttoren' && g.staat === 'klaar') u.push({ id: g.id, x: g.x, z: g.z, r: this.toren(g.x, g.z, toren(g.stand).zicht) * f }); return u; }
  /** Alle ogen van een huis en zijn vrienden. */
  ogen(h: number): Oog[] {
    const t = this.w.tel, c = this.oogV.get(h); if (c && t - c.t >= 0 && t - c.t < 10) return c.L; const { o, r, P } = this, L: Oog[] = [], mee = new Set([h, ...r.huizen.filter(q => q.id !== h && o.isVriend(h, q.id)).map(q => q.id)]);
    for (const l of o.legers) if (mee.has(l.huis)) { const p = r.v.plek(l); L.push({ x: p.x, z: p.z, r: this.blik(l), scherp: (l.troep.verkenner ?? 0) >= 3 }); } for (const p of P) if (!p.zee && mee.has(p.eigenaar)) { const thuis = p.id === r.thuis.id, q = thuis ? this.w.kaart.burcht : r.v.zetel(p.id); if (q) L.push({ x: q.x, z: q.z, r: thuis ? BLIK.thuis : BLIK.stad + p.fort * 70, scherp: false }); }
    for (const p of r.a.lijst) if (mee.has(p.huis) && r.a.werkt(p) && p.leger === undefined && !mee.has(P[p.prov].eigenaar)) { const q = p.prov === r.thuis.id ? this.w.kaart.burcht : r.v.zetel(p.prov); if (q) L.push({ x: q.x, z: q.z, r: BLIK.ambt + (p.ambt === 'gezant' ? 200 : 0), scherp: false }); }
    if (mee.has(0)) { for (const q of this.torens()) L.push({ x: q.x, z: q.z, r: q.r, scherp: false }); } for (const q of r.f.alle()) if (q.huis && mee.has(q.huis) && r.f.staat(q)) L.push({ x: q.g.x, z: q.g.z, r: this.toren(q.g.x, q.g.z, 330), scherp: false }); for (const k of r.h.konvooien) if (k.huis === h) { const q = r.h.plek(k); L.push({ x: q.x, z: q.z, r: BLIK.wagen * (k.zee ? 2 : 1), scherp: false }); }
    this.oogV.set(h, { t, L }); return L;
  }

  // ─── Verstoppen ───
  /** Hoe dicht het bos rond deze plek staat, 0 tot 1. */
  bos(x: number, z: number) { const K = this.r.v.C.kaart; let s = K.bosBij(x, z); for (let i = 0; i < 8; i++) s += K.bosBij(x + Math.sin(i * .785) * 34, z + Math.cos(i * .785) * 34); return s / 9; }
  /** Staat dit leger ergens waar niemand het ziet? Tuig verstop je niet, en duizend man ook niet. */
  verscholen(l: Leger): boolean { if (l.vloot || l.beleg || l.pad.length || l.keer || troepTel(l.troep) > 700 || troepLijst(l.troep).some(([e]) => eenheid(e).klasse === 'tuig')) return false; const p = this.r.v.plek(l); return !p.loopt && this.bos(p.x, p.z) > .3; }
  /** Een kleine groep verkenners mag ook door een land waar we geen oorlog mee hebben, zolang niemand hen betrapt. */
  spion(l: Leger) { return !l.vloot && this.lichte(l.troep); }
  /** Een handvol lichte ruiters en verder niemand. */ lichte(t: Troepen) { return troepTel(t) <= SPION && troepLijst(t).every(([e]) => e === 'verkenner'); }
  /** Kijkt er nu iemand van ons naar deze plek? */ zietPlek(x: number, z: number) { return !this.mist || this.ogen(0).some(k => (k.x - x) ** 2 + (k.z - z) ** 2 < k.r * k.r); }

  // ─── Zien ───
  /** Ziet dit huis dat leger? */
  ziet(h: number, l: Leger): boolean {
    if (l.huis === h || this.o.isVriend(h, l.huis) || (!h && !this.mist)) return true; const p = this.r.v.plek(l), weg = this.verscholen(l), klein = troepTel(l.troep) < 32 ? .72 : 1, C = this.r.v.C, n = C.provincie(p.x, p.z), e = this.P[n]?.eigenaar ?? -1; if (!weg && !this.P[n]?.zee && (e === h || this.o.isVriend(h, e)) && !this.spion(l)) return true;
    for (const q of this.ogen(h)) { const f = q.r * (weg ? q.scherp ? .45 : .17 : klein); if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < f * f) return true; } return false;
  }
  /** Mag dit leger op het scherm? */
  toont(l: Leger) { return !l.huis || !this.mist || this.gezien.has(l.id); }
  /** 2: we zien het nu, 1: we waren er ooit, 0: alleen geruchten. */
  stand(p: Provincie): 0 | 1 | 2 { return !this.mist || p.zee || !p.eigenaar || this.nu[p.id] ? 2 : this.weet[p.id] ? 1 : 0; }
  /** Ziet dit huis de stad van deze provincie? */
  zietStad(h: number, p: Provincie) { const e = p.eigenaar; if (e === h || this.o.isVriend(h, e)) return true; const q = p.id === this.r.thuis.id ? this.w.kaart.burcht : this.r.v.zetel(p.id); return !!q && this.ogen(h).some(k => Math.hypot(k.x - q.x, k.z - q.z) < k.r); }
  weetVan(p: Provincie) { return this.weet[p.id] ?? null; }
  /** Hoeveel man er in de vesting ligt, voor zover we weten. */
  schat(p: Provincie): Schatting {
    const s = this.stand(p); if (s === 2) return { van: p.garnizoen, tot: p.garnizoen, maanden: 0, zeker: true }; const rond = (n: number) => Math.max(0, Math.round(n / 10) * 10), k = this.weet[p.id]; if (k) { const m = (this.w.tel - k.t) / MAAND, f = clamp(.08 + m * .022, .08, .5); return { van: rond(k.gar * (1 - f)), tot: rond(k.gar * (1 + f * 1.2) + m * 1.5), maanden: Math.floor(m), zeker: false }; }
    const g = p.garnizoen * (.62 + hash01(p.id, this.w.seed, 31) * .8); return { van: rond(g * .55), tot: rond(g * 1.6 + 20), maanden: null, zeker: false };
  }
  /** Kans om deze stad te nemen, van en tot, met alleen wat we weten. Legers die we niet zien, tellen niet mee. */
  kans(l: Leger, p: Provincie): { van: number; tot: number; zeker: boolean } {
    const o = this.o; if (this.stand(p) === 2) { const k = o.kansTegen(l, p); return { van: k, tot: k, zeker: true }; } const s = this.schat(p), was = p.garnizoen, bij = (id: number) => { const q = o.legers.find(k => k.id === id); return !!q && this.toont(q); }; p.garnizoen = s.tot; const van = o.kansTegen(l, p, bij); p.garnizoen = s.van; const tot = o.kansTegen(l, p, bij); p.garnizoen = was; return { van: Math.min(van, tot), tot: Math.max(van, tot), zeker: Math.abs(van - tot) < .03 };
  }
  /** Zoveel keer zo sterk denkt een ander huis dat deze verdediging is. Wie er geen ogen heeft, zit er soms flink naast. */
  gok(h: number, p: Provincie) { return this.zietStad(h, p) ? 1 : this.r.sp.gok(h, p); }

  // ─── De klok ───
  begin(showcase: boolean) { this.maat(); /* wat iedereen weet: de buren, en wie langer bestaat ook de buren daarvan */ const thuis = this.r.thuis, D = new Map<number, number>([[thuis.id, 0]]), q = [thuis.id]; while (q.length) { const a = q.shift()!, d = D.get(a)!; for (const b of this.P[a].buren) if (!D.has(b)) { D.set(b, d + 1); q.push(b); } } for (const p of this.P) if (!p.zee && p.eigenaar && (D.get(p.id) ?? 9) <= (showcase ? 2 : 1)) this.noteer(p); this.kijk(false); }
  private maat() { if (this.nu.length !== this.P.length) { this.nu = new Uint8Array(this.P.length); while (this.weet.length < this.P.length) this.weet.push(null); } }
  private noteer(p: Provincie) { let man = 0; for (const l of this.o.legers) if (l.prov === p.id && l.huis && !l.vloot && this.gezien.has(l.id)) man += troepTel(l.troep); this.weet[p.id] = { t: this.w.tel, gar: p.garnizoen, fort: p.fort, bev: p.bevolking, man: Math.round(man) }; }
  /** Eén keer per seconde: wat zien we nu, en wat zijn we kwijt? */
  private kijk(roep: boolean) {
    this.maat(); const { o, w, P } = this, t = w.tel; let anders = false; for (const p of P) { if (p.zee || !p.eigenaar) continue; const z = this.zietStad(0, p) ? 1 : 0; if (z !== this.nu[p.id]) { this.nu[p.id] = z; anders = true; } if (z && (t + p.id * 10) % 50 < 10) this.noteer(p); }
    const er = new Set<number>(); for (const l of o.legers) { if (!l.huis) continue; er.add(l.id); if (!this.ziet(0, l)) { if (this.gezien.delete(l.id)) anders = true; continue; } const q = this.r.v.plek(l), nieuw = !this.gezien.has(l.id); this.sporen.set(l.id, { id: l.id, huis: l.huis, vloot: l.vloot, naam: l.naam, x: Math.round(q.x), z: Math.round(q.z), rot: +q.rot.toFixed(2), t, n: Math.round(troepTel(l.troep)), prov: l.prov }); if (nieuw) { this.gezien.add(l.id); anders = true; if (roep) this.inZicht(l, q); } }
    for (const id of this.gezien) if (!er.has(id)) this.gezien.delete(id); for (const [id, s] of this.sporen) { if (this.gezien.has(id)) continue; /* oud nieuws, of we staan er nu zelf en er is niemand */ if (t - s.t > VERGEET || (!er.has(id) && t - s.t > MAAND) || (t - s.t > 60 && this.ogen(0).some(k => Math.hypot(k.x - s.x, k.z - s.z) < k.r * .5))) { this.sporen.delete(id); anders = true; } }
    for (const [id, tot] of this.vuren) if (t > tot) { this.vuren.delete(id); anders = true; } for (const [id, tot] of this.alarm) if (t > tot) this.alarm.delete(id); if (anders) this.versie++;
  }
  /** Laatst geziene plekken van legers die nu uit het zicht zijn. */
  kwijt() { return [...this.sporen.values()].filter(s => !this.gezien.has(s.id)); }

  // ─── Seinvuren ───
  /** Er duikt een vijand op: wie hem ziet steekt het vuur aan, en dat gaat van toren tot toren naar de stad. */
  private inZicht(l: Leger, q: V2) {
    if (l.speur) { this.r.sp.inZicht(l, q); return; } const { o, w, P } = this; if (!o.isVijand(0, l.huis) || w.tel - (this.gemeld.get(l.id) ?? -1e9) < MAAND * 4) return; const n = this.r.v.C.provincie(q.x, q.z), hier = P[n]?.eigenaar === 0 ? n : -1, eind = l.pad.length ? l.pad[l.pad.length - 1] : -1, doel = hier >= 0 ? hier : eind >= 0 && P[eind].eigenaar === 0 ? eind : -1, dicht = doel >= 0 || P[n]?.buren.some(b => P[b].eigenaar === 0 && !P[b].zee); if (!dicht) return; this.gemeld.set(l.id, w.tel); if (this.gemeld.size > 90) this.gemeld.delete(this.gemeld.keys().next().value!);
    const K = this.sein(q), man = Math.round(troepTel(l.troep) / 10) * 10, h = this.r.huizen[l.huis], waar = doel >= 0 ? P[doel].naam : P[n]?.naam ?? 'de grens'; if (doel >= 0 && K.length) { for (const id of K) this.vuren.set(id, w.tel + SEINTIJD * .5); this.alarm.set(doel, w.tel + SEINTIJD); }
    w.meld('gevaar', K.length ? 'vuur' : l.vloot ? 'schip' : 'oog', K.length ? 'De seinvuren branden' : l.vloot ? 'Vreemde zeilen' : 'Vijand in zicht', `${h.naam} ${hier >= 0 ? `staat met ${l.vloot ? 'een vloot' : `ongeveer ${man} man`} in ${waar}` : `komt met ${l.vloot ? 'een vloot' : `ongeveer ${man} man`} richting ${waar}`}.${K.length ? ' De boeren halen hun speren van zolder.' : ''}`, { x: q.x, z: q.z });
  }
  /** Torens die elkaar het bericht doorgeven, van wie de vijand ziet tot aan een stad van ons. Leeg als de rij ergens ophoudt. */
  sein(q: V2): number[] {
    const T = this.torens(), start = T.filter(k => Math.hypot(k.x - q.x, k.z - q.z) < k.r * 1.1); if (!start.length) return []; const S = [this.w.kaart.burcht, ...this.r.landen(0).map(p => this.r.v.zetel(p.id)).filter((z): z is NonNullable<typeof z> => !!z)], uit = new Set<number>(start.map(k => k.id)), rij = [...start]; let klaar = false; while (rij.length) { const a = rij.shift()!; if (S.some(z => Math.hypot(z.x - a.x, z.z - a.z) < SEIN * .5)) klaar = true; for (const b of T) if (!uit.has(b.id) && Math.hypot(a.x - b.x, a.z - b.z) < SEIN) { uit.add(b.id); rij.push(b); } } return klaar ? [...uit] : [];
  }
  /** Boeren met een speer die op tijd gewaarschuwd zijn en in de vesting klaarstaan. */
  gewaarschuwd(p: Provincie) { return p.eigenaar === 0 && this.alarm.has(p.id) ? Math.round(14 + p.garnizoen * .16 + Math.min(60, p.bevolking * .004)) : 0; }

  // ─── Verkennen ───
  /** Waar een groep verkenners nu het beste heen kan: wat we nooit zagen eerst, dan wat we het langst niet zagen. */
  doel(l: Leger): { p: Provincie; x: number; z: number } | null {
    const v = this.r.v, hier = v.plek(l), L = this.P.filter(p => !p.zee && p.eigenaar > 0 && !this.nu[p.id] && !this.o.isVriend(0, p.eigenaar)).map(p => { const q = v.zetel(p.id)!, k = this.weet[p.id], oud = k ? (this.w.tel - k.t) / MAAND : 60; return { p, q, s: Math.hypot(q.x - hier.x, q.z - hier.z) / 420 - Math.min(60, oud) * .55 }; }).sort((a, b) => a.s - b.s);
    for (const { p } of L.slice(0, 6)) { const k = this.kijkplek(l, p); if (k) return { p, x: k.x, z: k.z }; } return null;
  }
  /** Een plek buiten schot vanwaar deze stad goed te zien is, of null als het leger er niet kan komen. */
  kijkplek(l: Leger, p: Provincie): V2 | null { const v = this.r.v, hier = v.plek(l), q = p.id === this.r.thuis.id ? { ...this.w.kaart.burcht, r: 560 } : v.zetel(p.id); if (!q || this.r.o.magHeen(l, p.id)) return null; const a = Math.atan2(hier.x - q.x, hier.z - q.z); /* het liefst in de streek zelf, maar net over de grens zie je de muur ook */ let b: V2 | null = null; for (const da of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const d = q.r + 330, k = v.vrij(q.x + Math.sin(a + da) * d, q.z + Math.cos(a + da) * d, false); if (!k || this.r.o.magNaar(l, k.x, k.z)) continue; if (v.C.provincie(k.x, k.z) === p.id) return k; b ??= k; } return b; }
  /** Laat verkenners uit zichzelf rondrijden, of haalt ze terug. */
  verken(l: Leger, aan = !l.verken): string | null { if (!aan) { l.verken = undefined; this.r.versie++; return null; } if (!this.spion(l)) return `Alleen een groep van hooguit ${SPION} lichte ruiters kan ongezien verkennen`; l.verken = true; l.houding = 'mijd'; this.r.versie++; return null; }
  /** Rijdt door naar de volgende streek als er hier niets meer te zien is. */
  private rijd() {
    for (const l of this.o.eigen()) { if (!l.verken) continue; if (!this.spion(l)) { l.verken = undefined; continue; } if (l.pad.length || l.keer || l.terug || l.rust > 0 || (this.w.tel + l.id * 10) % 60) continue; const d = this.doel(l); if (!d) { l.verken = undefined; this.w.meld('info', 'oog', `${l.naam} is klaar`, 'Alles wat te bereiken is, is bekeken.', this.r.v.plek(l)); this.o.naarHuis(l); continue; } const f = this.o.naar(l, d.x, d.z); if (f) l.verken = undefined; }
  }
  maand() {
    const { o, w, r, P } = this, g = this.rng; for (const l of [...o.eigen()]) { if (!this.spion(l)) continue; const q = r.v.plek(l), p = P[r.v.C.provincie(q.x, q.z)]; if (!p || p.zee || p.eigenaar <= 0 || o.isVriend(0, p.eigenaar)) continue; const h = r.huizen[p.eigenaar], n = troepTel(l.troep), vij = o.isVijand(0, h.id), kans = (vij ? .13 : .1) * (.4 + n / SPION) * (this.verscholen(l) ? .25 : 1); if (g.next() > kans) continue;
      if (vij || h.opstand) { const weg = Math.max(1, Math.round(n * (.35 + g.next() * .4))); l.troep.verkenner = Math.max(0, n - weg); w.meld('let', 'e-verkenner', 'Verkenners betrapt', `${weg} ruiters komen niet terug uit ${p.naam}.`, q); if (l.troep.verkenner < 1) { o.verwijder(l); continue; } } else { h.relatie = Math.max(-100, h.relatie - 7); w.meld('let', 'e-verkenner', `Betrapt in ${p.naam}`, `${h.naam} heeft onze ruiters gezien en brengt ze naar de grens. De band zakt 7 punten.`, q); } l.verken = undefined; o.naarHuis(l); }
    /* kooplui en vrienden vertellen wat ze zagen */ for (const h of r.vorsten()) if (h.band === 'handel' || h.band === 'verbond') { const L = r.landen(h.id).filter(p => !this.nu[p.id]).sort((a, b) => (this.weet[a.id]?.t ?? -1) - (this.weet[b.id]?.t ?? -1)); if (L[0]) this.noteer(L[0]); }
    for (const p of r.a.eigen()) if (r.a.werkt(p) && p.leger === undefined && AMBTEN[p.ambt] && P[p.prov].eigenaar > 0) this.noteer(P[p.prov]);
  }
  stap() { const t = this.w.tel; if (t % 10 === 0) { this.kijk(true); this.rijd(); } }

  naarJson() { return { mist: this.mist, weet: this.weet.map(k => k ? [k.t, Math.round(k.gar), k.fort, Math.round(k.bev), k.man] : 0), sporen: [...this.sporen.values()], gezien: [...this.gezien], nu: [...this.nu], alarm: [...this.alarm], vuren: [...this.vuren], gemeld: [...this.gemeld] }; }
  vanJson(j: ReturnType<Zicht['naarJson']> | undefined) {
    this.maat(); this.oogV.clear(); this.gezien.clear(); this.sporen.clear(); if (!j) { for (const p of this.P) if (!p.zee && p.eigenaar) this.noteer(p); this.w.meld('info', 'oog', 'Er hangt mist over de grenzen', 'Voortaan zie je alleen wat je eigen mensen zien. Stuur lichte ruiters op verkenning of zet wachttorens langs de grens. Bij de instellingen gaat de mist ook weer uit.'); this.kijk(false); return; }
    this.mist = j.mist; this.weet = j.weet.map(k => Array.isArray(k) ? { t: k[0], gar: k[1], fort: k[2], bev: k[3], man: k[4] } : null); this.maat(); for (const s of j.sporen) this.sporen.set(s.id, s); this.alarm = new Map(j.alarm); this.vuren = new Map(j.vuren); this.gemeld = new Map(j.gemeld); /* precies zoals het was: opnieuw rondkijken zou sporen wissen van legers die net uit het zicht reden */ if (j.gezien && j.nu.length === this.P.length) { for (const id of j.gezien) this.gezien.add(id); this.nu.set(j.nu); this.versie++; } else this.kijk(false);
  }
}

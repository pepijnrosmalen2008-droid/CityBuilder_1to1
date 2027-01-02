import { EenheidInfo, Troepen, eenheid, troepLijst } from '../core/eenheden';
import { clamp } from '../core/math';
import type { V2 } from '../core/math';
import { wal } from './bouwplan';
import type { Leger } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import type { Reden } from './staatkunde';

// ════════════════════════════════════════════════════════════════════════════════════
// VELDGROND: waar je vecht telt net zo zwaar als met hoeveel
// Wie hoger staat slaat harder en wordt minder geraakt, wie over een brug moet komt met een handvol tegelijk, en
// in een bos hebben ruiters niets te zoeken. Zo houdt een klein leger op een goede plek een veel groter leger
// tegen. Marcheren en vechten maakt moe, en een moe leger slaat trager. En elk leger heeft een eigen karakter:
// waar het goed in is, waar het bang voor moet zijn en welke slagen het won.
// ════════════════════════════════════════════════════════════════════════════════════

/** Vanaf dit hoogteverschil (m) telt een helling voluit. */ const STEIL = 11;
export interface Karakter { naam: string; icoon: string; goed: string; zwak: string }
/** Burgers die meevechten als er een muur of palissade is om achter te staan. */ const WEER = [.004, .02, .028];

export class Veldgrond {
  constructor(private r: Rijk) {}
  private get C() { return this.r.v.C; }
  private nat(x: number, z: number) { return this.C.hoogte(x, z) < .9; }
  /** Ligt er een rivier of beek tussen deze twee plekken? */
  water(a: V2, b: V2) { const d = Math.hypot(a.x - b.x, a.z - b.z), n = Math.min(14, Math.max(2, Math.ceil(d / 12))); for (let i = 1; i < n; i++) if (this.nat(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return true; return false; }
  bos(p: V2) { const C = this.C; return (C.boomBij(p.x, p.z) * 2 + C.boomBij(p.x + 16, p.z) + C.boomBij(p.x - 16, p.z) + C.boomBij(p.x, p.z + 16) + C.boomBij(p.x, p.z - 16)) / 6; }
  /** Hoeveel hoger a staat dan b, van -1 tot 1. */
  hoog(a: V2, b: V2) { return clamp((this.C.hoogte(a.x, a.z) - this.C.hoogte(b.x, b.z)) / STEIL, -1, 1); }
  /** Wat het terrein doet met de klappen van a op b; `over` zegt of er water tussen ligt, `bosA` en `bosB` hoe dicht het bos is waar ze staan. */
  klap(x: EenheidInfo, hoog: number, over: boolean, bosA: number, bosB: number) { let f = 1 + (hoog > 0 ? .3 : .34) * hoog; if (over && !x.schot) f *= .45; if (x.klasse === 'ruiter') f *= 1 - .42 * Math.max(bosA, bosB); else if (x.schot) f *= 1 - .3 * bosB; return f; }
  /** Dekking van wie op plek v staat en vanaf a wordt aangevallen: zoveel keer zo moeilijk te verslaan. */
  dek(v: V2, a: V2) { const b = this.bos(v), h = this.hoog(v, a); return clamp((1 + .34 * Math.max(0, h) + .2 * Math.min(0, h)) * (1 + .3 * Math.max(0, h)) * (this.water(v, a) ? 1.6 : 1) * (1 + .16 * b), .8, 2.5); }
  /** Zelfde, voor een vijand die nog verder weg is: alleen de kant waar hij vandaan komt telt. */ dekVan(v: V2, a: V2) { const d = Math.hypot(a.x - v.x, a.z - v.z), f = d > 130 ? 130 / d : 1; return d < 1 ? 1 : this.dek(v, { x: v.x + (a.x - v.x) * f, z: v.z + (a.z - v.z) * f }); }
  /** Waarom deze plek goed of slecht is, voor het leger dat er staat. */
  redenen(v: V2, a: V2 | null): Reden[] { const R: Reden[] = [], o = a ?? this.laagste(v), h = this.hoog(v, o), b = this.bos(v); if (h > .15) R.push({ tekst: 'Hoger dan de vijand', n: 34 * h + 30 * h }); if (h < -.15) R.push({ tekst: 'De vijand staat hoger', n: 34 * h }); if (a ? this.water(v, a) : this.oever(v)) R.push({ tekst: 'Achter het water', n: 60 }); if (b > .3) R.push({ tekst: 'Dekking van bomen, lastig voor ruiters', n: 16 * b }); return R; }
  private laagste(v: V2): V2 { let b = v, h = 1e9; for (let i = 0; i < 8; i++) { const p = { x: v.x + Math.sin(i * .785) * 90, z: v.z + Math.cos(i * .785) * 90 }, q = this.C.hoogte(p.x, p.z); if (q < h && q > .9) { h = q; b = p; } } return b; }
  private oever(v: V2) { for (let i = 0; i < 8; i++) if (this.nat(v.x + Math.sin(i * .785) * 62, v.z + Math.cos(i * .785) * 62)) return true; return false; }
  /** De beste plek om stand te houden binnen een straal: hoog, achter water of met een bos in de rug. */
  beste(v: V2, R: number, van?: V2, /** Hoe goed het nu al staat; zonder opgave de plek zelf. */ nu0?: number): V2 | null { const r = this.r.v; let best: V2 | null = null, bs = .16; const ruw = van ?? null, punt = (p: V2) => { let s = 0; if (ruw) s = this.dek(p, { x: p.x + (ruw.x - p.x) * Math.min(1, 150 / (Math.hypot(ruw.x - p.x, ruw.z - p.z) || 1)), z: p.z + (ruw.z - p.z) * Math.min(1, 150 / (Math.hypot(ruw.x - p.x, ruw.z - p.z) || 1)) }); else { for (let i = 0; i < 6; i++) s += this.dek(p, { x: p.x + Math.sin(i * 1.047) * 120, z: p.z + Math.cos(i * 1.047) * 120 }); s /= 6; } return s; }, nu = nu0 ?? punt(v); for (let k = 1; k <= 5; k++) for (let i = 0; i < 6 + k * 3; i++) { const a = i / (6 + k * 3) * 6.2832, p = { x: v.x + Math.sin(a) * R * k / 5, z: v.z + Math.cos(a) * R * k / 5 }; if (this.nat(p.x, p.z)) continue; const s = punt(p) - nu - k * .015; if (s > bs) { const q = r.vrij(p.x, p.z, false); if (q) { bs = s; best = q; } } } return best; }

  // ─── Moe ───
  /** Elke paar dagen: marcheren, belegeren en vechten kost kracht, stilliggen in eigen land geeft die terug. In eigen of bevriend land slapen ze onder een dak en wijst iedereen de weg: daar gaat het vlotter en worden ze half zo moe. */
  moe(l: Leger) { if (l.vloot) return; const { o, prov } = this.r, was = l.moe ?? 0, loopt = !l.slag && (l.pad.length > 0 || !!l.keer), plek = loopt ? this.r.v.plek(l) : null, p = prov[plek ? Math.max(0, this.r.v.gebied(plek.x, plek.z, false)) : l.prov], w = this.r.w.seizoen === 3 ? 1.5 : 1, eigen = p && (p.eigenaar === l.huis || o.isVriend(l.huis, p.eigenaar)), d = l.slag ? 2.4 : loopt ? (eigen ? .36 : .68) * w * (p?.aard === 'gebergte' ? 1.5 : p?.aard === 'woud' ? 1.2 : 1) * (this.rijdt(l.troep) ? .7 : 1) * (this.r.v.ijlt(l) ? 1.9 : 1) : l.beleg ? .38 * w : eigen ? -3.4 : -1.5 / w; const n = clamp(was + d, 0, 100); l.moe = n > .5 ? +n.toFixed(1) : undefined; l.gids = loopt && eigen ? true : undefined; }
  private rijdt(t: Troepen) { let n = 0, s = 0; for (const [e, k] of troepLijst(t)) { s += k; if (eenheid(e).klasse === 'ruiter') n += k; } return s > 0 && n / s > .85; }
  /** Zo hard slaat een vermoeid leger nog. */ fris(l: Leger) { return 1 - (l.moe ?? 0) * .0032; }

  // ─── Wie er meevecht ───
  /** Burgers van een vreemde of veroverde stad die naar de wapens grijpen: achter een muur of palissade veel meer, en alleen voor een heer die ze willen. */
  weerbaar(p: Provincie): number { if (p.zee || p.id === this.r.thuis.id) return 0; const H = this.r.h.h[p.id], m = wal(p), trouw = H?.heer === p.eigenaar ? 1 : .25; return Math.round(Math.min(380, p.bevolking * WEER[m] * trouw * clamp(1 - p.onrust / 90, 0, 1))); }

  // ─── Karakter ───
  /** Wat voor leger dit is, aan de hand van wie erin meelopen. */
  karakter(t: Troepen): Karakter { let n = 0, licht = 0, zwaar = 0, schut = 0, lang = 0, tuig = 0, voet = 0, kruit = 0; for (const [e, k] of troepLijst(t)) { const i = eenheid(e); if (i.zee) continue; if (i.klasse === 'tuig') { tuig += k; continue; } n += k; if (i.klasse === 'ruiter') e === 'ridder' || e === 'dragonder' ? zwaar += k : licht += k; else if (e === 'speer' || e === 'piek') lang += k; else if (i.schot) { schut += k; if (e === 'haakbus' || e === 'musket') kruit += k; } else voet += k; } if (!n) return { naam: tuig ? 'Belegeringstrein' : 'Leeg', icoon: 'beleg', goed: tuig ? 'Muren en poorten' : '', zwak: tuig ? 'Alles wat te paard is' : '' }; const f = (k: number) => k / n;
    if (tuig >= 4 && tuig > n / 90) return { naam: 'Belegeringsleger', icoon: 'e-blijde', goed: 'Muren en poorten', zwak: 'Snelle ruiters in de flank' }; if (f(licht + zwaar) > .5) return zwaar >= licht ? { naam: 'Ridderleger', icoon: 'e-ridder', goed: 'Schutters in het open veld', zwak: 'Speren, pieken en bos' } : { naam: 'Snelle ruiterij', icoon: 'e-verkenner', goed: 'Wagens, schutters en achtervolgen', zwak: 'Speren, pieken en bos' }; if (f(schut) > .44) return { naam: kruit > schut / 2 ? 'Vuurlinie' : 'Schuttersleger', icoon: kruit > schut / 2 ? 'e-musket' : 'e-boog', goed: 'Alles wat langzaam op je af komt', zwak: 'Ruiters die dichtbij komen' }; if (f(lang) > .42) return { naam: 'Muur van speren', icoon: 'e-speer', goed: 'Ruiters', zwak: 'Schutters en zwaardvechters' }; if (f(voet) > .42) return { naam: 'Zwaar voetvolk', icoon: 'e-zwaard', goed: 'Speren en gevecht op de muur', zwak: 'Schutters op een heuvel' }; return { naam: 'Gemengd leger', icoon: 'leger', goed: 'Iedereen een beetje', zwak: 'Een vijand die in één ding uitblinkt' }; }
  /** Na een gewonnen of verloren slag: het leger onthoudt waar het vocht. */
  eer(l: Leger, prov: number, won: boolean) { (l.eer ??= []).push([this.r.w.jaar, prov, won ? 1 : 0]); if (l.eer.length > 8) l.eer.splice(0, l.eer.length - 8); }
  /** Erenaam van een leger dat vaker won dan verloor. */
  erenaam(l: Leger) { const W = (l.eer ?? []).filter(q => q[2]); if (W.length < 3 || W.length * 2 <= (l.eer?.length ?? 0)) return ''; const p = this.r.prov[W[W.length - 1][1]]; return p ? `Helden van ${p.naam}` : ''; }
}

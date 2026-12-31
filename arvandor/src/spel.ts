import { TEL, Wereld } from './simulatie/wereld';
import { begindorp, hoofdstad } from './simulatie/steden';
import { Rijk } from './simulatie/rijk';
import type { Volk } from './core/volk';
import { STARTJAREN } from './core/tijdperken';
import { bewaar, Bewaard, Plek } from './opslag';

/** Eén lopend spel: stad, rijk en de vaste simulatieklok. */
export class Spel {
  snelheid = 1; pauze = false; private rest = 0; begin = { x: 0, z: 0 }; /** Gemiddelde rekentijd van een tel in ms. */ telMs = 0;
  constructor(readonly w: Wereld, readonly r: Rijk, readonly showcase: boolean) {}
  static nieuw(soort: 'dorp' | 'stad', seed: number, naam = 'Arvandor', vorst = 'Reinoud', vrouw = false, /** Tijdperk waarin het verhaal begint. */ start = soort === 'stad' ? 1 : 0, volk: Volk = 'rivier') { const w = new Wereld(seed); w.begin = STARTJAREN[start].jaar; w.naam = naam; w.vorst = vorst; const p = soort === 'stad' ? hoofdstad(w) : begindorp(w); if (soort === 'dorp') { w.handel.ijzer.min = 0; w.mk.smid = false; } const s = new Spel(w, new Rijk(w, soort === 'stad', start), soort === 'stad'); s.r.huizen[0].naam = naam; s.r.d.noem(vorst, vrouw); s.r.af.kies(volk); s.begin = { x: p.x, z: p.z }; return s; }
  static van(b: Bewaard) { const w = Wereld.vanJson(b.wereld), r = new Rijk(w, false); w.technieken = new Set(b.wereld.technieken); r.vanJson(b.rijk); r.v.vanGrond(b.grond); /* het rijk opzetten vult garnizoenen en feest een beetje; dat is allemaal al eens gebeurd */ Object.assign(w.voorraad, b.wereld.voorraad); w.goud = b.wereld.goud; w.aanzien = b.wereld.aanzien; w.kennis = b.wereld.kennis; w.volg = b.wereld.volg; if (b.showcase && b.wereld.oudWonder === undefined) w.oudWonder = Math.min(...[...w.gebouwen.values()].filter(g => g.type === 'kathedraal').map(g => g.id), 1e9); /* spel van voor deze regel */ w.meldingen = b.wereld.meldingen; const s = new Spel(w, r, b.showcase); s.begin = { x: b.camera.x, z: b.camera.z }; return s; }
  /** Vaste stappen van 0,1 s, los van het beeld; bij een trage telefoon loopt de tijd iets langzamer in plaats van te haperen. */
  stap(dt: number, budget = 7) { if (this.pauze) return 0; this.rest += Math.min(dt, .1) * this.snelheid; this.w.dagklok(Math.min(dt, .1) * Math.min(2, this.snelheid)); const t0 = performance.now(); let n = 0; while (this.rest >= TEL) { this.rest -= TEL; this.w.stap(); this.r.stap(); n++; if (performance.now() - t0 > budget) { this.rest = Math.min(this.rest, TEL); break; } } if (n) this.telMs += ((performance.now() - t0) / n - this.telMs) * .05; return n; }
  pak(plek: Plek, camera: Bewaard['camera']): Bewaard { const w = this.w; return { plek, naam: w.naam, jaar: w.jaar, maand: w.maand, bewoners: w.stat.bewoners, op: Date.now(), showcase: this.showcase, wereld: w.naarJson(), rijk: JSON.parse(JSON.stringify(this.r.naarJson())), grond: this.r.v.naarGrond(), camera }; }
  async bewaar(plek: Plek, camera: Bewaard['camera']) { await bewaar(this.pak(plek, camera)); }
}

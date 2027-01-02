import { deel, eenheid, troepLijst, troepMaal, troepNet, troepTel } from '../core/eenheden';
import type { Leger } from './oorlog';
import type { Provincie, Rijk } from './rijk';

// ════════════════════════════════════════════════════════════════════════════════════
// PROVIAND: een leger leeft van het land
// In eigen streken eet het mee uit de schuren, in vijandelijk land pakt het wat er ligt, en verder moet het
// van de wagens komen. Is er niets meer, dan zakt de moed en lopen er elke week mannen weg. Zo beslist
// een lange belegering zich ook zonder storm, en kan een leeg land een groot leger tegenhouden.
// ════════════════════════════════════════════════════════════════════════════════════
export type Bron = { soort: 'eigen' | 'roof' | 'haven' | 'geen'; p: Provincie | null };
const STAP = 30, DEEL = .1;

export class Proviand {
  constructor(private r: Rijk) {}
  man(l: Leger) { let n = 0; for (const [e, k] of troepLijst(l.troep)) n += k * eenheid(e).man; return n; }
  /** Karrenvrachten eten per maand. */
  eet(l: Leger) { return Math.max(.25, this.man(l) * .02); }
  max(l: Leger) { return l.vloot ? l.troep.transport ? 9 : 6 : 4; }
  /** Voor een lange overtocht laden ze de ruimen vol uit de schuren van de havenstad. */
  laadVol(l: Leger, p: Provincie) { const nu = l.mond ?? 3, eet = this.eet(l), wil = this.max(l) - nu; if (wil > 0 && eet > 0) l.mond = nu + this.pak(p, wil * eet, false, false) / eet; }
  /** Waar het leger nu van eet. */
  bron(l: Leger): Bron {
    const { o, prov, v } = this.r, mee = (p: Provincie) => p.eigenaar === l.huis || o.isVriend(l.huis, p.eigenaar); if (l.vloot) { const N = prov[l.prov]?.buren.map(b => prov[b]).filter(p => !p.zee && mee(p) && !o.belegeraars(p).length) ?? [], b = N.sort((a, c) => +this.r.h.isThuis(c.id) - +this.r.h.isThuis(a.id) || this.r.h.ligt(c.id, 'graan') - this.r.h.ligt(a.id, 'graan'))[0]; return b && !l.pad.length ? { soort: 'haven', p: b } : { soort: 'geen', p: null }; }
    let n = l.prov; if (l.pad.length) { const q = v.plek(l), g = v.gebied(q.x, q.z, false); if (g >= 0) n = g; } const p = prov[n]; if (!p || p.zee) return { soort: 'geen', p: null }; return mee(p) ? { soort: 'eigen', p } : o.isVijand(l.huis, p.eigenaar) ? { soort: 'roof', p } : { soort: 'geen', p };
  }
  /** Pakt eten uit een voorraad en geeft terug hoeveel er kwam. */
  private pak(p: Provincie, n: number, roof: boolean, ring = false) { /* wie voor de muren ligt, eet van het land eromheen en niet uit de schuren in de stad */ if (ring) return this.r.bl.oogst(p, n); const h = this.r.h, w = this.r.w; if (h.isThuis(p.id)) { let nog = n; for (const g of ['graan', 'meel', 'vis', 'brood'] as const) { const k = Math.min(nog, w.voorraad[g] * .5); if (k > 0) { w.stop(g, -k); nog -= k; } } return n - nog; } const v = h.h[p.id].v, er = v.graan + v.vis, k = Math.min(n, er * (roof ? 1 : .6)); if (k <= 0) return 0; const f = k * (roof ? 1.35 : 1) / er; v.graan = Math.max(0, v.graan * (1 - f)); v.vis = Math.max(0, v.vis * (1 - f)); return k; }

  stap() {
    if (this.r.w.tel % STAP) return; const r = this.r, o = r.o, w = r.w; for (const l of [...o.legers]) {
      r.vg.moe(l); const eet = this.eet(l), was = l.mond ?? 3; let m = was - DEEL * (/* onderweg op zee: scheepsbeschuit op rantsoen, en elke dag vis */ l.vloot && l.pad.length ? .5 : 1); const b = this.bron(l), klein = !!l.los && troepTel(l.troep) < 30; if (b.p && b.soort !== 'geen') { const wil = Math.min(this.max(l) - m, DEEL * 4), k = this.pak(b.p, wil * eet, b.soort === 'roof', b.soort === 'roof' && !!l.beleg && !!r.bl.van(b.p)); m += k / eet; if (b.soort === 'roof' && k > .5) b.p.welvaart = Math.max(.1, b.p.welvaart - Math.min(.006, k * .0012)); }
      /* Een losse groep eet mee uit de wagens van het leger in de buurt. */ if (l.los && m < 2) { const p = r.v.plek(l), g = o.legers.find(q => q !== l && !q.los && q.huis === l.huis && q.vloot === l.vloot && (q.mond ?? 3) > .5 && (() => { const c = r.v.plek(q); return Math.hypot(c.x - p.x, c.z - p.z) < 1500; })()); if (g) { const d = Math.min(.4, g.mond ?? 3); g.mond = (g.mond ?? 3) - d * eet / this.eet(g); m += d; } }
      m = Math.max(0, Math.min(this.max(l), m)); l.mond = +m.toFixed(3); const ver = b.soort === 'geen' || b.soort === 'roof'; if (m < 2.4 && m <= was && !l.vloot && !klein && w.tel % (STAP * 3) === 0 && ver) r.h.bevoorraad(l, eet * 3); if (l.huis === 0 && was >= .8 && m < .8 && !klein) w.meld('let', 'brood', `${l.naam} raakt door het eten heen`, b.soort === 'roof' ? 'De schuren in deze streek zijn leeg. Er is een wagen nodig, of trek terug.' : 'Breng het naar eigen land, of zorg dat er een weg vrij is voor de wagens.');
      if (m > 0) continue; l.moreel = Math.max(12, l.moreel - 1.1); if (l.huis === 0 && was > 0) w.meld('gevaar', 'brood', `${l.naam} lijdt honger`, 'De moed zakt en er lopen mannen weg.', r.v.plek(l)); if (!l.slag && troepTel(deel(l.troep, false)) > 12) l.troep = troepNet(troepMaal(l.troep, .995)); if (l.huis && !r.huizen[l.huis].opstand && !l.pad.length && !o.strijden.some(s => [...s.a.legers, ...s.v.legers].includes(l.id)) && (l.vloot || prov(r, l) !== l.huis)) { l.beleg = null; o.naarHuis(l); }
    }
  }
}
const prov = (r: Rijk, l: Leger) => r.prov[l.prov]?.eigenaar ?? -1;

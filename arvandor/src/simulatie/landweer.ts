import { clamp } from '../core/math';
import type { Rijk } from './rijk';
import { MAAND } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// LANDWEER: in oorlog kan de stad haar eigen mensen vragen de muur te bemannen
// Achter een palissade of muur durft een gewone wever een speer vast te houden. Wie op de muur staat werkt niet, en
// hoe langer het duurt, hoe meer de gezinnen ervan balen. Wie valt, komt niet meer terug. Komt er vrede, dan gaat
// iedereen vanzelf naar huis.
// ════════════════════════════════════════════════════════════════════════════════════

/** Hooguit dit deel van de bewoners. */ const DEEL = .045;

export class Landweer {
  n = 0; op = false; sinds = 0;
  constructor(private r: Rijk) {}
  private get w() { return this.r.w; }
  /** Waarom ze nu niet te roepen zijn, of null. */
  magniet(): string | null { const { w, r } = this; if (!w.muren.some(m => m.dicht) && !w.lijstGebouwen.some(g => g.type === 'kasteel' && g.staat === 'klaar')) return 'Zonder gesloten palissade, muur of burcht staat niemand graag vooraan'; if (!r.beleg && !r.o.vijanden(0).length) return 'Het is vrede'; if (w.stat.bewoners < 120) return 'De stad is nog te klein'; return null; }
  /** Hoeveel mannen en vrouwen er hooguit komen. */
  plafond() { const { w, r } = this, ring = w.muren.some(m => m.dicht), hout = ring && r.bl.hout(r.thuis); return Math.round(Math.min(640, w.stat.bewoners * DEEL * clamp(.35 + w.stat.tevreden, .5, 1.15) * (hout ? .8 : ring ? 1 : .6))); }
  roep(): string | null { const f = this.magniet(); if (f) return f; this.op = true; this.sinds = this.w.tel; this.n = Math.max(this.n, Math.round(this.plafond() * .4)); this.meet(); return null; }
  naarHuis() { this.op = false; this.n = 0; this.meet(); }
  /** Deel van de werkende mensen dat op de muur staat in plaats van aan het werk. */
  private meet() { const w = this.w; w.opDeMuur = this.n ? clamp(this.n / Math.max(40, w.stat.werkenden), 0, .5) : 0; w.opDeMuurMnd = this.op ? (w.tel - this.sinds) / MAAND : 0; }
  /** Er is gevochten: van elke tien vrijwilligers bleven er zoveel over. */
  gevallen(over: number) { const dood = Math.round(this.n * (1 - clamp(over, 0, 1))); if (dood < 1) return; this.r.tf.val(dood); this.n -= dood; const w = this.w, B = w.burgers, L: number[] = []; for (let i = 1; i <= B.top && L.length < 4000; i++) if (B.huis[i] && B.kanWerken(i)) L.push(i); let k = Math.min(dood, L.length); const huizen = new Set<number>(); while (k-- > 0 && L.length) { const j = this.r.w.rng.int(0, L.length - 1), i = L[j]; L[j] = L[L.length - 1]; L.pop(); if (!B.huis[i]) continue; huizen.add(B.huis[i]); w.rouw.set(B.huis[i], w.tel); B.weg(i); w.stat.gestorven++; } w.meld('let', 'speer', `${dood} ${dood === 1 ? 'vrijwilliger valt' : 'vrijwilligers vallen'} op de muur`, `${huizen.size} gezinnen rouwen. Ze vochten voor hun eigen stad.`); this.meet(); }
  maand() { if (!this.op) { if (this.n) this.naarHuis(); return; } if (!this.r.beleg && !this.r.o.vijanden(0).length) { const n = this.n; this.naarHuis(); this.w.meld('goed', 'speer', 'De vrijwilligers gaan naar huis', `${n} mannen en vrouwen zetten hun speer in de hoek en gaan weer aan het werk.`); return; } const p = this.magniet() ? 0 : this.plafond(); this.n = Math.round(this.n + clamp(p - this.n, -60, Math.max(10, p * .3))); this.meet(); }
  naarJson() { return { n: this.n, op: this.op, sinds: this.sinds }; }
  vanJson(j?: ReturnType<Landweer['naarJson']>) { if (j) Object.assign(this, j); this.meet(); }
}

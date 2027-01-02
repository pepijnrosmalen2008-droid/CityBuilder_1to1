import { isStuk, troepLijst, troepNet, troepTel } from '../core/eenheden';
import type { Gebouw } from '../core/gebouwen';
import { info } from '../core/gebouwen';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import { TORENS, toren } from '../core/torens';
import type { Leger } from './oorlog';
import type { Provincie, Rijk } from './rijk';
import { MAAND } from './wereld';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// TORENS: schieten op elke vijand die te dichtbij komt
// Een toren is pas iets waard met mannen erop en een heel dak erboven. Hoe hoger de stand, hoe verder hij reikt.
// Een groep plunderaars komt er niet langs, een groot leger raakt er langzaam mannen kwijt.
// ════════════════════════════════════════════════════════════════════════════════════

/** Een toren die nu schiet, voor het beeld. */
export interface Schot { g: Gebouw; w: Wereld; l: Leger; x: number; z: number; kanon: boolean }

export class Torens {
  private C = new Map<Wereld, { v: number; L: Gebouw[] }>(); /** Wie er vandaag schiet. */ schoten: Schot[] = []; private rng: Rng; private gemeld = -1e9; /** Wat onze torens deze maand raakten. */ geveld = 0;
  constructor(private r: Rijk) { this.rng = new Rng(r.w.seed ^ 0x70e4); }
  /** Alle torens in een wereld die overeind staan. */
  lijst(w: Wereld): Gebouw[] { let c = this.C.get(w); if (!c || c.v !== w.versie) { const L: Gebouw[] = []; for (const g of w.gebouwen.values()) if (g.type === 'wachttoren' && g.staat === 'klaar') L.push(g); this.C.set(w, c = { v: w.versie, L }); } return c.L; }
  /** Van wie een toren is. */
  heer(g: Gebouw, w: Wereld, p: Provincie) { return w === this.r.w ? 0 : p.eigenaar; }
  /** Hoe goed hij werkt: mannen erop, en geen gaten erin. */
  kracht(g: Gebouw, w: Wereld) { const T = toren(g.stand); return T.raak * (w === this.r.w ? .3 + .7 * Math.min(1, g.rendement || g.werkers / (info(g.type).werk ?? 6)) : 1) * (.35 + .65 * g.conditie); }
  /** Zoveel extra pijlen er van de muren komen door torens die zijn uitgebouwd. */
  extra(p: Provincie) { const w = this.r.v.stadKlaar(p.id) ?? (p.id === this.r.thuis.id ? this.r.w : null); return w ? Math.min(6, this.lijst(w).reduce((n, g) => n + g.stand * .6 * g.conditie, 0)) : 0; }
  /** Schiet hier een toren van de vijand van dit huis? */
  gedekt(x: number, z: number, huis: number) { const { r } = this, p = r.prov[r.v.C.provincie(x, z)]; if (!p || p.zee) return false; for (const w of new Set([r.v.stadKlaar(p.id), r.w])) if (w) for (const g of this.lijst(w)) if (this.heer(g, w, p) !== huis && Math.hypot(g.x - x, g.z - z) < toren(g.stand).bereik) return true; return false; }
  /** De stand die een vorst zich kan veroorloven: naar zijn tijd en zijn vesting. */
  wens(p: Provincie) { const e = this.r.b.eeuw(Math.max(0, p.eigenaar)); return clamp((p.fort > 1 ? 1 : 0) + (e > 0 && p.fort > 0 ? 1 : 0) + (e > 2 && p.fort > 1 ? 1 : 0), 0, e > 2 ? 3 : e > 0 ? 2 : 1); }
  /** Zet de torens van een stadje op de stand van nu. */
  kleed(w: Wereld, p: Provincie, meteen: boolean) { const n = this.wens(p); for (const g of this.lijst(w)) if (g.stand < n) { g.stand = n; g.model = info(g.type).modellen[n]; if (!meteen) w.br.verbouw(g); w.versie++; } }

  /** Elke dag. */
  stap() {
    const { r } = this, o = r.o; this.schoten.length = 0; for (const l of [...o.legers]) {
      if (l.vloot) continue; const h = r.v.plek(l), p = r.prov[r.v.C.provincie(h.x, h.z)]; if (!p || p.zee) continue; let n = 0, k = 0; const S = r.v.stadKlaar(p.id); for (const w of S && S !== r.w ? [S, r.w] : [r.w]) for (const g of this.lijst(w)) { const T = toren(g.stand); if ((g.x - h.x) ** 2 + (g.z - h.z) ** 2 > T.bereik * T.bereik) continue; const e = this.heer(g, w, p); if (!o.isVijand(e, l.huis) || (w === r.w && !r.z.ziet(0, l))) continue; n += this.kracht(g, w); if (T.kanon) k += g.conditie; this.schoten.push({ g, w, l, x: h.x, z: h.z, kanon: !!T.kanon }); }
      if (!n) continue; const man = troepTel(l.troep), ons = this.schoten.some(s => s.l === l && s.w === r.w); /* op een volle groep is het lastig missen, een handvol ruiters is zo voorbij */ const raak = n * clamp(.45 + man / 160, .45, 1.3) * (h.loopt ? .7 : 1), f = Math.min(.12, raak / Math.max(1, man)); if (k) for (const [e, q] of troepLijst(l.troep)) if (isStuk(e) && q >= 1 && this.rng.next() < k * .012) { l.troep[e] = q - 1; troepNet(l.troep); if (!l.huis) r.w.meld('let', 'vuur', 'Tuig verloren', `Een geschuttoren bij ${p.naam} schoot het aan stukken. Zet het kamp verder weg.`, h); break; }
      const weg = o.geraakt(l, f); if (ons && l.huis) { this.geveld += weg; if (!o.legers.includes(l)) r.w.meld('goed', 'wachttoren', 'Onze torens hielden stand', `Van de groep uit ${r.huizen[l.huis].naam} is niemand over.`, h); } else if (!l.huis && weg && r.w.tel - this.gemeld > MAAND * 1.5) { this.gemeld = r.w.tel; r.w.meld('let', 'wachttoren', `Torens schieten op ${l.naam}`, 'Blijf buiten hun bereik, of brand ze eerst af.', h); }
    }
  }
}
export { TORENS, toren };

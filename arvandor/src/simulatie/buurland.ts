import type { Continent } from '../core/continent';
import { info } from '../core/gebouwen';
import { HALF } from '../core/kaart';
import { Blok, lokaal } from '../core/kavels';
import { V2, clamp } from '../core/math';
import type { Rijk } from './rijk';
import type { Wereld } from './wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// BUURLAND: bouwen buiten het gebied van de hoofdstad
// Alles waar jouw banier wappert is bouwgrond. Hier staat van wie een plek is, en wat er al ligt:
// stadjes, rijkswegen en legerkampen. Een gebouw aan een rijksweg of een straat van een stadje is ontsloten.
// ════════════════════════════════════════════════════════════════════════════════════

const VAK = 48, BREED = 3.6;
export class Buurland {
  private M = new Map<number, [V2, V2][]>(); private v = -1;
  constructor(private r: Rijk, private C: Continent, private stad: (p: number) => Wereld | null) {}
  private sl(x: number, z: number) { return (Math.floor(x / VAK) + 512) * 1024 + Math.floor(z / VAK) + 512; }
  /** Stukken rijksweg per vak; opnieuw ingedeeld als er wegen bij komen. */
  private get stukken() { if (this.v === this.C.versie) return this.M; this.v = this.C.versie; this.M.clear(); for (const w of this.C.wegen) for (let i = 0; i + 1 < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1], k = this.sl((a.x + b.x) / 2, (a.z + b.z) / 2); if (Math.abs(a.x) < HALF - 2 && Math.abs(a.z) < HALF - 2) continue; const l = this.M.get(k); if (l) l.push([a, b]); else this.M.set(k, [[a, b]]); } return this.M; }
  private *bij(x: number, z: number, r: number) { const M = this.stukken; for (let i = Math.floor((x - r) / VAK); i <= Math.floor((x + r) / VAK); i++) for (let j = Math.floor((z - r) / VAK); j <= Math.floor((z + r) / VAK); j++) { const l = M.get((i + 512) * 1024 + j + 512); if (l) yield* l; } }
  /** Stadjes die binnen r van een plek kunnen staan. */
  private *steden(x: number, z: number, r: number) { for (const q of this.C.zetels) if (Math.hypot(q.x - x, q.z - z) < q.r + 330 + r) { const w = this.stad(q.prov); if (w) yield w; } }

  /** Van wie is deze plek? Geeft de reden waarom je er niet mag bouwen, of null. */
  grens = (x: number, z: number): string | null => {
    const C = this.C, P = this.r.prov; if (x < C.x0 + 30 || z < C.z0 + 30 || x > C.x1 - 30 || z > C.z1 - 30) return 'Hier houdt de kaart op'; let p = P[C.provincie(x, z)]; if (p.zee) { let eigen = false; for (let i = 0; i < 8 && !eigen; i++) { const q = P[C.provincie(x + Math.sin(i * .785) * 95, z + Math.cos(i * .785) * 95)]; if (q.zee) continue; p = q; eigen = q.eigenaar === 0; } if (p.zee) return 'Open zee'; }
    if (p.eigenaar) return `Dit land hoort bij ${this.r.huizen[p.eigenaar]?.naam ?? 'een ander'}: win eerst ${p.naam}`; const L = C.kaart.lappen!; return L.vol && !L.bij(x, z) ? 'Je bouwmeesters kunnen nog meer land niet aan' : null;
  };
  /** Ligt hier iets van een stadje, een rijksweg of een kamp? */
  raakt(q: Blok, straat = true): string | null {
    const r = Math.hypot(q.b, q.d) / 2; for (const w of this.steden(q.x, q.z, r)) { const g = w.botst(q); if (g) return `${info(g.type).naam} van ${w.naam} staat in de weg`; if (w.muurRaakt(q, 1.8)) return `Raakt de muur van ${w.naam}`; if (straat && (!w.kavels.wegVrij(q) || w.akkerRaakt(q))) return `Ligt op grond van ${w.naam}`; if (w !== this.r.w && w.buurland?.vrij?.(q)) return `${w.naam} houdt deze grond vrij voor de stad`; }
    if (!straat) return null; if (Math.max(Math.abs(q.x), Math.abs(q.z)) + r > HALF - 2) for (const [a, b] of this.bij(q.x, q.z, r + 30)) for (let t = 0; t <= 4; t++) { const [x, z] = lokaal(q, a.x + (b.x - a.x) * t / 4, a.z + (b.z - a.z) * t / 4); if (Math.abs(x) < q.b / 2 + BREED && Math.abs(z) < q.d / 2 + BREED) return 'Ligt op een rijksweg'; }
    for (const l of this.r.o.legers) { const p = this.r.v?.plek(l); if (p && !p.loopt && Math.hypot(p.x - q.x, p.z - q.z) < r + 34) return 'Hier kampeert een leger'; } return null;
  }
  /** Dichtstbijzijnde punt op een rijksweg of op een straat van een stadje. */
  weg(p: V2, r: number): (V2 & { d: number }) | null {
    let u: (V2 & { d: number }) | null = null; if (Math.max(Math.abs(p.x), Math.abs(p.z)) + r > HALF) for (const [a, b] of this.bij(p.x, p.z, r + 12)) { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(x - p.x, z - p.z); if (d < r && (!u || d < u.d)) u = { x, z, d }; }
    for (const w of this.steden(p.x, p.z, 0)) { const n = w.net.wegBij(p, r), d = n ? Math.hypot(n.p.x - p.x, n.p.z - p.z) : 1e9; if (n && (!u || d < u.d)) u = { x: n.p.x, z: n.p.z, d }; } return u;
  }
  /** Staat hier iets? Dan blijft de grond liggen als er vlakbij gebouwd wordt. */
  bezet = (x: number, z: number): boolean => { const w = this.r.w, p = { x, z }; if (this.dicht(w, p)) return true; if (Math.max(Math.abs(x), Math.abs(z)) < HALF) return false; for (const s of this.steden(x, z, 0)) if (this.dicht(s, p)) return true; return !!this.weg(p, BREED + 2); };
  private dicht(w: Wereld, p: V2) { if (w.gebouwenBij(p.x, p.z, 72).some(g => { const [x, z] = lokaal(w.blok(g), p.x, p.z), m = w.maten(g.type, g.model); return Math.abs(x) < m.b / 2 + 2.5 && Math.abs(z) < m.d / 2 + 2.5; })) return true; const n = w.net.wegBij(p, 6); return !!n && Math.hypot(n.p.x - p.x, n.p.z - p.z) < 4.5; }
  /** Gebouwen en kavels in land dat van eigenaar wisselde: bezet, of weer van ons. */
  eigendom() {
    const w = this.r.w; let nu = 0, terug = 0; for (const g of w.gebouwen.values()) { if (Math.abs(g.x) < HALF && Math.abs(g.z) < HALF) continue; const p = this.r.prov[this.C.provincie(g.x, g.z)], ons = p.zee || p.eigenaar === 0; if (!ons && g.staat !== 'bezet') { g.staat = 'bezet'; g.vuur = 0; g.conditie = Math.min(g.conditie, .8); nu++; } else if (ons && g.staat === 'bezet') { g.staat = g.voortgang >= 1 ? 'klaar' : 'bouw'; terug++; } }
    if (nu || terug) { w.versie++; w.cijfers(); if (nu) w.meld('gevaar', 'vlag', nu === 1 ? 'Een gebouw is in vijandelijke handen' : `${nu} gebouwen in vijandelijke handen`, 'Neem de provincie terug, dan werken ze weer voor jou.'); else w.meld('goed', 'vlag', 'Onze gebouwen zijn terug', `${terug} ${terug === 1 ? 'gebouw werkt' : 'gebouwen werken'} weer voor de kroon.`); }
  }
}

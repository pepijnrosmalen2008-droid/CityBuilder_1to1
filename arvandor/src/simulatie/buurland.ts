import type { Continent } from '../core/continent';
import { info } from '../core/gebouwen';
import { HALF } from '../core/kaart';
import { Blok, lokaal } from '../core/kavels';
import { V2, clamp } from '../core/math';
import { WEGEN } from '../core/wegen';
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
    if (!straat) return null; if (this.opRijksweg(q)) return 'Ligt op een rijksweg';
    for (const l of this.r.o.legers) { const p = this.r.v?.plek(l); if (p && !p.loopt && Math.hypot(p.x - q.x, p.z - q.z) < r + 34) return 'Hier kampeert een leger'; } return null;
  }
  /** Loopt er een rijksweg over dit stuk grond? */
  opRijksweg(q: Blok): boolean { const r = Math.hypot(q.b, q.d) / 2; if (Math.max(Math.abs(q.x), Math.abs(q.z)) + r > HALF - 2) for (const [a, b] of this.bij(q.x, q.z, r + 30)) for (let t = 0; t <= 4; t++) { const [x, z] = lokaal(q, a.x + (b.x - a.x) * t / 4, a.z + (b.z - a.z) * t / 4); if (Math.abs(x) < q.b / 2 + BREED && Math.abs(z) < q.d / 2 + BREED) return true; } return false; }
  /** Dichtstbijzijnde punt op een rijksweg of op een straat van een stadje. */
  weg(p: V2, r: number): (V2 & { d: number; /** Richting waarin die weg loopt. */ ri: V2 }) | null {
    let u: (V2 & { d: number; ri: V2 }) | null = null; const ri = (dx: number, dz: number) => { const l = Math.hypot(dx, dz) || 1; return { x: dx / l, z: dz / l }; }; if (Math.max(Math.abs(p.x), Math.abs(p.z)) + r > HALF) for (const [a, b] of this.bij(p.x, p.z, r + 12)) { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(x - p.x, z - p.z); if (d < r && (!u || d < u.d)) u = { x, z, d, ri: ri(dx, dz) }; }
    for (const w of this.steden(p.x, p.z, 0)) { const n = w.net.wegBij(p, r), d = n ? Math.hypot(n.p.x - p.x, n.p.z - p.z) : 1e9; if (n && (!u || d < u.d)) { const a = w.net.knopen.get(n.weg.a)!, b = w.net.knopen.get(n.weg.b)!; u = { x: n.p.x, z: n.p.z, d, ri: ri(b.x - a.x, b.z - a.z) }; } } return u;
  }
  private gehad = new Set<unknown>();
  /** Legt open kavels neer langs rijkswegen en straten van stadjes in ons land, zodat je er meteen kunt bouwen. Geeft terug hoeveel erbij kwamen. */
  openKavels(x: number, z: number, r: number): number {
    const K = this.r.w.kavels; let n = 0; const ons = (p: V2) => { const q = this.r.prov[this.C.provincie(p.x, p.z)]; return !q.zee && q.eigenaar === 0; }, leg = (sleutel: unknown, a: V2, b: V2, breed: number) => { if (this.gehad.has(sleutel)) return; const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; if (Math.hypot(m.x - x, m.z - z) > r) return; this.gehad.add(sleutel); if (!ons(m)) return; for (const q of K.langs(a, b, breed, 0)) { K.open(q); n++; } };
    for (const s of [...this.bij(x, z, r)]) leg(s, s[0], s[1], BREED * 2); for (const q of this.C.zetels) { if (this.r.prov[q.prov].eigenaar !== 0 || Math.hypot(q.x - x, q.z - z) > q.r + 330 + r) continue; const w = this.stad(q.prov); if (!w || w === this.r.w) continue; for (const g of w.net.wegen.values()) if (!g.brug) leg(g, w.net.knopen.get(g.a)!, w.net.knopen.get(g.b)!, WEGEN[g.type].b); } return n;
  }
  sluitKavels() { this.gehad.clear(); this.r.w.kavels.ruimOpen(); }
  /** Staat hier een huis van een stadje, of loopt er een rijksweg? Dan blijft de grond liggen als er vlakbij gebouwd wordt; alleen een eigen weg mag er overheen. */
  vreemd = (x: number, z: number): boolean => { const p = { x, z }; let er = false; for (const s of this.steden(x, z, 0)) if (this.dicht(s, p)) { er = true; break; } if (!er && !this.weg(p, BREED + 2)) return false; const n = this.r.w.net.wegBij(p, 7); return !n || Math.hypot(n.p.x - x, n.p.z - z) > WEGEN[n.weg.type].b / 2 + 2; };
  private dicht(w: Wereld, p: V2) { if (w.gebouwenBij(p.x, p.z, 72).some(g => { const [x, z] = lokaal(w.blok(g), p.x, p.z), m = w.maten(g.type, g.model); return Math.abs(x) < m.b / 2 + 2.5 && Math.abs(z) < m.d / 2 + 2.5; })) return true; const n = w.net.wegBij(p, 6); return !!n && Math.hypot(n.p.x - p.x, n.p.z - p.z) < 4.5; }
  /** Gebouwen en kavels in land dat van eigenaar wisselde: bezet, of weer van ons. */
  eigendom() {
    const w = this.r.w; let nu = 0, terug = 0; for (const g of w.gebouwen.values()) { const fort = g.type === 'fort' ? 0 : 1; if (Math.abs(g.x) < HALF && Math.abs(g.z) < HALF) continue; const p = this.r.prov[this.C.provincie(g.x, g.z)], ons = p.zee || p.eigenaar === 0; if (!ons && g.staat !== 'bezet') { if (g.staat === 'puin' || g.staat === 'brand') continue; g.staat = 'bezet'; g.vuur = 0; g.conditie = Math.min(g.conditie, .8); nu += fort; } else if (ons && g.staat === 'bezet') { g.staat = g.voortgang >= 1 ? 'klaar' : 'bouw'; if (fort) terug++; else w.versie++; } }
    if (nu || terug) { w.versie++; w.cijfers(); if (nu) w.meld('gevaar', 'vlag', nu === 1 ? 'Een gebouw is in vijandelijke handen' : `${nu} gebouwen in vijandelijke handen`, 'Neem de provincie terug, dan werken ze weer voor jou.'); else w.meld('goed', 'vlag', 'Onze gebouwen zijn terug', `${terug} ${terug === 1 ? 'gebouw werkt' : 'gebouwen werken'} weer voor de kroon.`); }
  }
}

import { Gebouw, GebouwType } from './core/gebouwen';
import { HALF } from './core/kaart';
import { clamp, smoothstep } from './core/math';
import type { Weer } from './core/weer';
import { DRUKTE, Straat } from './simulatie/straat';
import type { Wereld } from './simulatie/wereld';

// ════════════════════════════════════════════════════════════════════════════════════
// KLANKWERELD: wat je rond de camera hoort. Elk geluid hoort bij iets dat er echt staat, loopt of
// gebeurt: het geroezemoes bij een markt, slagen uit een smidse, hoeven onder een ruiter, golven bij de
// zee. Dichtbij is alles helder, verderop doffer en zachter; kerkklokken dragen het verst.
// Dit deel rekent alleen; geluid.ts speelt af. Zo is het na te rekenen zonder luidsprekers.
// ════════════════════════════════════════════════════════════════════════════════════

export interface Klanken {
  /** Een doorlopend geluid bijstellen; v = 0 laat het uitsterven. */ lus(n: string, v: number, pan: number, dof: number): void;
  /** Eén los geluid. */ los(n: string, v: number, o?: { pan?: number; dof?: number; toon?: number; over?: number }): boolean;
}
export interface Oor { x: number; z: number; /** Hoe ver de camera van de grond af is. */ afstand: number; yaw: number }
/** Wat er buiten de stad van de speler om te horen is. */
export interface Troep { x: number; z: number; paard: boolean; loopt: boolean; vloot: boolean; n: number }
export interface Buiten { /** Steden in de buurt, ook die van anderen. */ steden: Wereld[]; straat: Straat | null; troepen: Troep[]; weer: Weer; /** 0 dag, 1 nacht. */ nacht: number; uur: number; jaarT: number; /** Hoe boos het volk is (0-1). */ oproer: number; /** Staat de wereld stil? Dan zwijgt alles wat beweegt. */ pauze: boolean }

/** Wat een gebouw laat horen als er gewerkt wordt: geluid, bereik in meters, sterkte, slagen per beurt, tijd ertussen, rust erna. */
interface Ambacht { n: string; ver: number; v: number; slag: [number, number]; los: number; rust: [number, number]; toon?: number }
const AMBACHT: Partial<Record<GebouwType, Ambacht>> = {
  smidse: { n: 'aambeeld', ver: 330, v: .5, slag: [3, 7], los: .56, rust: [2, 6] }, bergsmederij: { n: 'aambeeld', ver: 380, v: .55, slag: [4, 9], los: .44, rust: [1, 4], toon: .9 }, timmerwerf: { n: 'zaag', ver: 230, v: .34, slag: [1, 1], los: 1, rust: [3, 9] }, houthakker: { n: 'bijl', ver: 300, v: .5, slag: [3, 6], los: 1.5, rust: [3, 8] },
  steengroeve: { n: 'hamer', ver: 300, v: .5, slag: [4, 9], los: .62, rust: [2, 6], toon: .8 }, ijzermijn: { n: 'hamer', ver: 260, v: .45, slag: [3, 7], los: .7, rust: [3, 7], toon: .74 }, zilvermijn: { n: 'hamer', ver: 260, v: .45, slag: [3, 7], los: .7, rust: [3, 7], toon: .74 }, scheepswerf: { n: 'hamer', ver: 320, v: .5, slag: [4, 8], los: .48, rust: [2, 5] }, werkplaats: { n: 'hamer', ver: 240, v: .4, slag: [3, 6], los: .5, rust: [3, 8] },
  molen: { n: 'kraak', ver: 170, v: .34, slag: [1, 1], los: 1, rust: [4, 9] }, kazerne: { n: 'kling', ver: 220, v: .2, slag: [3, 9], los: .5, rust: [4, 11], toon: .8 }, schietbaan: { n: 'pijl', ver: 170, v: .3, slag: [1, 3], los: .8, rust: [3, 8] }, toernooiveld: { n: 'kling', ver: 240, v: .22, slag: [2, 6], los: .6, rust: [6, 16], toon: .7 },
  stal: { n: 'hinnik', ver: 230, v: .3, slag: [1, 1], los: 1, rust: [9, 26] }, boerderij: { n: 'kip', ver: 130, v: .24, slag: [1, 1], los: 1, rust: [7, 20] }, munthuis: { n: 'aambeeld', ver: 180, v: .22, slag: [2, 5], los: .8, rust: [5, 12], toon: 1.5 },
};
/** Een werf: er wordt getimmerd zolang het gebouw in de steigers staat. */ const BOUW: Ambacht = { n: 'hamer', ver: 280, v: .42, slag: [3, 6], los: .36, rust: [1.5, 5] };
const KERKEN: Partial<Record<GebouwType, [ver: number, toon: number, v: number]>> = { kapel: [520, 1.5, .34], kerk: [1100, 1.08, .6], kathedraal: [1700, .84, .8] };
/** Op deze uren luidt de kerk: in de vroege ochtend, om twaalf uur en bij het vallen van de avond. */ export const LUIDT: Record<number, number> = { 6: 3, 12: 6, 18: 3 };

interface Bron { g: Gebouw; a: Ambacht; t: number; nog: number }
interface Hoef { t: number; stap: number }

export class Klankwereld {
  private bronnen = new Map<Gebouw, Bron>(); private alle: Gebouw[] = []; private sleutel = ''; private tel = 0; private hoeven = new Map<object, Hoef>(); private dier = 2; private vogel = 4; private luid: { t: number; x: number; z: number; ver: number; toon: number; v: number }[] = []; private uurV = -1; private feest = 0; private rouw = 0; private rouwT = 0; private donder = 6; private oor: Oor = { x: 0, z: 0, afstand: 500, yaw: 0 }; private cos = 1; private sin = 0;
  constructor(private k: Klanken, private toeval: () => number = Math.random) {}
  /** Alle klokken luiden: een huwelijk, een kroning, een overwinning. */ vier(s = 22) { this.feest = Math.max(this.feest, s); }
  /** Een zware klok, langzaam: er is iemand gestorven of de stad viel. */ treur(s = 26) { this.rouw = Math.max(this.rouw, s); }

  /** Hoe hard iets op (x, z) klinkt, van welke kant het komt en hoe dof het is. */
  private hoor(x: number, z: number, ver: number): { v: number; pan: number; dof: number; D: number } {
    const o = this.oor, dx = x - o.x, dz = z - o.z, hoogte = o.afstand * .78, D = Math.sqrt(dx * dx + dz * dz + hoogte * hoogte); if (D >= ver) return { v: 0, pan: 0, dof: 900, D }; const f = 1 - D / ver; return { v: f * f * (.55 + .45 * f) * 1.25, pan: clamp((dx * this.cos - dz * this.sin) / Math.max(40, o.afstand * .75), -1, 1) * .7, dof: clamp(13000 * Math.exp(-D / 260), 700, 12000), D };
  }
  private r(a: number, b: number) { return a + (b - a) * this.toeval(); }

  stap(dt: number, oor: Oor, b: Buiten) {
    this.oor = oor; this.cos = Math.cos(oor.yaw); this.sin = Math.sin(oor.yaw); this.tel -= dt; if (this.tel <= 0) { this.tel = .25; this.lussen(b); }
    this.feest = Math.max(0, this.feest - dt); this.rouw = Math.max(0, this.rouw - dt); this.klokken(dt, b); if (!b.pauze) { this.werk(dt, b); this.paarden(dt, b); this.natuur(dt, b); }
  }

  // ─── Doorlopend: geroezemoes, water, wind, regen ───
  private lussen(b: Buiten) {
    const k = this.k, o = this.oor, hoog = smoothstep(120, 1500, o.afstand), W = b.weer, druk = DRUKTE(b.uur) * (1 - b.nacht * .85) * (1 - W.regen * .45) * (b.pauze ? .25 : 1); this.kies(b);
    let markt = 0, mp = 0, md = 700, kroeg = 0, kp = 0, kd = 700, vuur = 0, vp = 0, vd = 700, stoom = 0, sp = 0, sd = 700;
    for (const g of this.alle) { const t = g.type;
      if (g.staat === 'brand') { const h = this.hoor(g.x, g.z, 380); if (h.v > vuur) { vuur = h.v; vp = h.pan; vd = h.dof; } continue; } if (g.staat !== 'klaar') continue;
      if (t === 'markt' || t === 'koopmanshof') { const h = this.hoor(g.x, g.z, 360); markt += h.v * .8 * (t === 'markt' ? .55 + Math.min(.6, g.rendement * .6) : .5); if (h.dof > md) { md = h.dof; mp = h.pan; } }
      else if (t === 'herberg') { const h = this.hoor(g.x, g.z, 190); if (h.v > kroeg) { kroeg = h.v; kp = h.pan; kd = h.dof; } } else if (t === 'hoogoven' || t === 'spinnerij') { const h = this.hoor(g.x, g.z, 420); if (h.v > stoom) { stoom = h.v; sp = h.pan; sd = h.dof; } }
      else if (t === 'bergsmederij' || t === 'smidse') { const h = this.hoor(g.x, g.z, 90); if (h.v * .5 > vuur) { vuur = h.v * .5; vp = h.pan; vd = h.dof; } } }
    // Ook zonder markt klinkt een volle straat.
    const S = b.straat; let volk = 0; if (S) for (const l of S.lopers) if (l.soort === 'mens') volk += this.hoor(l.x, l.z, 130).v; markt = Math.min(1, markt + Math.min(.4, volk * .035));
    const avond = smoothstep(16, 19, b.uur) * (1 - smoothstep(23, 23.9, b.uur)) + (b.uur < 1 ? .6 : 0); k.lus('markt', Math.min(.8, markt) * druk * .9, mp, md); k.lus('herberg', kroeg * (.16 + .7 * avond), kp, kd * .6 + 300); k.lus('vuur', vuur * .9, vp, vd); k.lus('stoom', stoom * .55 * (b.pauze ? 0 : 1), sp, sd); k.lus('oproer', smoothstep(.55, .95, b.oproer) * druk * Math.min(1, markt * 2.2) * .5, mp, md);
    const w = this.water(b); k.lus('zee', w.zee * (.7 + W.wind * .5), w.zp, w.zd); k.lus('rivier', w.rivier * .5, w.rp, w.rd);
    k.lus('wind', (.05 + hoog * .2 + W.wind * .22 + (W.onweer > .2 ? .08 : 0)) * 1.1, 0, 2200 + W.wind * 5200); k.lus('regen', W.regen * (.62 - hoog * .3), 0, 3600 + W.regen * 7000);
    const groen = this.groen(b), winter = 1 - smoothstep(.1, .24, b.jaarT) + smoothstep(.78, .92, b.jaarT); k.lus('vogels', (1 - b.nacht) * (1 - W.regen * .9) * (1 - hoog) * (.1 + groen * .32) * (1 - winter * .75) * (b.uur < 8 && b.uur > 4 ? 1.5 : 1), 0, 9000); k.lus('krekels', b.nacht * (1 - hoog) * (.05 + groen * .16) * (1 - winter) * (1 - W.regen), 0, 9000);
    // Karren en koetsen: het dichtstbijzijnde wiel.
    let kar = 0, xp = 0, xd = 700, galop = 0, gp = 0, gd = 700; if (!b.pauze) { if (S) for (const l of S.lopers) if ((l.soort === 'kar' || l.soort === 'koets') && l.rust <= 0) { const h = this.hoor(l.x, l.z, 120); if (h.v > kar) { kar = h.v; xp = h.pan; xd = h.dof; } } for (const t of b.troepen) if (t.loopt && t.paard && !t.vloot) { const h = this.hoor(t.x, t.z, 420), v = h.v * clamp(t.n / 260, .25, 1); if (v > galop) { galop = v; gp = h.pan; gd = h.dof; } } } k.lus('kar', kar * .34, xp, xd); k.lus('galop', galop * .55, gp, gd * .7);
    k.lus('luiden', this.feest > 0 ? this.toren(b).v * .6 * Math.min(1, this.feest / 4) : 0, this.toren(b).pan, 6000);
  }
  private toren(b: Buiten) { let best = { v: 0, pan: 0, dof: 900, D: 1e9, x: 0, z: 0, toon: 1, ver: 1 }; for (const w of b.steden) for (const g of w.lijstGebouwen) { const K = KERKEN[g.type]; if (!K || g.staat !== 'klaar') continue; const h = this.hoor(g.x, g.z, K[0]), v = h.v * K[2]; if (v > best.v) best = { ...h, v, x: g.x, z: g.z, toon: K[1], ver: K[0] }; } return best; }
  /** Alle gebouwen in de buurt; opnieuw bepaald als de camera een eind verder is of er gebouwd werd. */
  private kies(b: Buiten) {
    const o = this.oor, s = `${Math.round(o.x / 40)}|${Math.round(o.z / 40)}|${Math.round(o.afstand / 60)}|${b.steden.map(w => w.versie).join()}`; if (s === this.sleutel) return; this.sleutel = s; const R = 420; this.alle = o.afstand > 560 ? [] : b.steden.flatMap(w => w.gebouwenBij(o.x, o.z, R)); const B = new Map<Gebouw, Bron>();
    for (const g of this.alle) { const a = g.staat === 'bouw' ? BOUW : g.staat === 'klaar' ? AMBACHT[g.type] : undefined; if (!a || this.hoor(g.x, g.z, a.ver).v <= .01) continue; const q = this.bronnen.get(g); B.set(g, q && q.a === a ? q : { g, a, t: this.r(0, a.rust[1]), nog: 0 }); } this.bronnen = B;
  }
  private water(b: Buiten) {
    const o = this.oor, K = b.steden[0]?.kaart, u = { zee: 0, zp: 0, zd: 900, rivier: 0, rp: 0, rd: 900 }; if (!K) return u; const C = K.wijd; /* op de kaart van thuis ligt de kust op kustX; daarbuiten kent het continent de afstand */
    for (let i = 0; i < 9; i++) { const a = i * .785, R = i === 8 ? 0 : 130, x = o.x + Math.cos(a) * R, z = o.z + Math.sin(a) * R, d = C ? C.kust(x, z) : K.kustD(x, z); if (d < 12) { const h = this.hoor(x, z, 620), v = h.v * (d < -60 ? .55 : 1); if (v > u.zee) { u.zee = v; u.zp = i === 8 ? 0 : h.pan; u.zd = h.dof; } } }
    if (Math.abs(o.x) < HALF * 2.5) { const zr = K.rivierZ(o.x), br = K.rivierBreedte(o.x), d = Math.max(0, Math.abs(o.z - zr) - br), h = this.hoor(o.x, o.z + Math.sign(zr - o.z) * d, 260); if (K.hoogte(o.x, zr) < 0) { u.rivier = h.v; u.rp = h.pan; u.rd = h.dof; } } return u;
  }
  private groen(b: Buiten) { const K = b.steden[0]?.kaart; if (!K) return 0; const o = this.oor; let s = 0; for (let i = 0; i < 5; i++) s += K.bosBij(o.x + (i === 1 ? 90 : i === 2 ? -90 : 0), o.z + (i === 3 ? 90 : i === 4 ? -90 : 0)); return clamp(s / 3, 0, 1); }

  // ─── Klokken ───
  private klokken(dt: number, b: Buiten) {
    const u = Math.floor(b.uur); if (u !== this.uurV) { const slagen = this.uurV >= 0 && (u - this.uurV + 24) % 24 === 1 ? LUIDT[u] ?? 0 : 0; this.uurV = u; if (slagen) { let n = 0; for (const w of b.steden) for (const g of w.lijstGebouwen) { const K = KERKEN[g.type]; if (!K || g.staat !== 'klaar' || n >= 3 || this.hoor(g.x, g.z, K[0]).v < .01) continue; for (let i = 0; i < slagen; i++) this.luid.push({ t: n * .9 + i * 1.75, x: g.x, z: g.z, ver: K[0], toon: K[1], v: K[2] }); n++; } } }
    if (this.rouw > 0) { this.rouwT -= dt; if (this.rouwT <= 0) { this.rouwT = 3.4; const T = this.toren(b); if (T.v > 0) this.k.los('klok', T.v * .9, { pan: T.pan, dof: T.dof, toon: T.toon * .8 }); } }
    for (const l of this.luid) { l.t -= dt; if (l.t <= 0) { const h = this.hoor(l.x, l.z, l.ver); this.k.los('klok', h.v * l.v, { pan: h.pan, dof: h.dof + 900, toon: l.toon }); } } this.luid = this.luid.filter(l => l.t > 0);
  }

  // ─── Ambachten ───
  private werk(dt: number, b: Buiten) {
    const open = (b.uur > 6.5 && b.uur < 19.5) || b.nacht < .3; for (const q of this.bronnen.values()) { q.t -= dt; if (q.t > 0) continue; const { a, g } = q; if (q.nog <= 0) q.nog = Math.round(this.r(a.slag[0], a.slag[1]));
      const stil = !open || (g.staat === 'klaar' && g.type !== 'boerderij' && g.type !== 'stal' && g.werkers <= 0 && g.rendement <= 0); if (stil) { q.nog = 0; q.t = this.r(2, 6); continue; } const h = this.hoor(g.x, g.z, a.ver); this.k.los(a.n, h.v * a.v * (.75 + this.toeval() * .4), { pan: h.pan, dof: h.dof, toon: a.toon }); q.nog--; q.t = q.nog > 0 ? a.los * (.86 + this.toeval() * .28) : this.r(a.rust[0], a.rust[1]); }
  }

  // ─── Hoeven onder ruiters en voor karren ───
  private paarden(dt: number, b: Buiten) {
    const S = b.straat; if (!S || this.oor.afstand > 170) { this.hoeven.clear(); return; } const L: { l: object; v: number; pan: number; dof: number; x: number; z: number; snel: number }[] = []; for (const l of S.lopers) { if (l.soort === 'mens' || l.soort === 'troep' || l.rust > 0) continue; const h = this.hoor(l.x, l.z, 170); if (h.v > .02) L.push({ l, ...h, x: l.x, z: l.z, snel: l.v }); } L.sort((p, q) => q.v - p.v); L.length = Math.min(3, L.length);
    for (const q of L) { let H = this.hoeven.get(q.l); if (!H) this.hoeven.set(q.l, H = { t: this.r(0, .3), stap: 0 }); H.t -= dt; if (H.t > 0) continue; const draf = q.snel > 3; H.stap++; H.t = draf ? (H.stap % 2 ? .2 : .24) : (H.stap % 2 ? .28 : .36); const stad = b.steden.some(w => { return w.net.wegBij(q, 5)?.weg.type === 'straat'; }); this.k.los(stad ? 'hoef' : 'hoefzand', q.v * (stad ? .3 : .24) * (H.stap % 2 ? 1 : .75), { pan: q.pan, dof: q.dof }); if (this.toeval() < .004) this.k.los('snuif', q.v * .4, { pan: q.pan, dof: q.dof }); }
    if (this.hoeven.size > 12) for (const l of this.hoeven.keys()) if (!L.some(q => q.l === l)) this.hoeven.delete(l);
  }

  // ─── Dieren en donder ───
  private natuur(dt: number, b: Buiten) {
    const o = this.oor, W = b.weer; if (W.onweer > .3) { this.donder -= dt; if (this.donder <= 0) { this.donder = this.r(9, 24); this.k.los('donder', this.r(.35, .95) * W.onweer, { pan: this.r(-.6, .6), toon: this.r(.8, 1.08), over: this.r(.4, 2.2), dof: this.r(1600, 9000) }); this.flits = 1; } } else this.donder = Math.min(this.donder, 5);
    this.dier -= dt; if (this.dier <= 0) { this.dier = this.r(2.5, 8); const S = b.straat; if (S && o.afstand < 260) { let best: { v: number; pan: number; dof: number } | null = null, soort = ''; for (const d of S.dieren) { const h = this.hoor(d.x, d.z, 200); if (h.v > (best?.v ?? .03) && this.toeval() < .5) { best = h; soort = d.soort; } } if (best) this.k.los(soort === 'paard' ? (this.toeval() < .5 ? 'hinnik' : 'snuif') : soort, best.v * .42, { pan: best.pan, dof: best.dof }); } }
    this.vogel -= dt; if (this.vogel <= 0) { this.vogel = this.r(5, 15); const p = this.r(-.7, .7), bij = clamp(1 - o.afstand / 620, 0, 1), huizen = this.alle.length, w = this.water(b); if (bij > 0) { const v = bij * this.r(.12, .3);
      if (b.nacht > .6) { if (this.groen(b) > .15) this.k.los('uil', v * .8, { pan: p, dof: 5000 }); else if (huizen > 5 && this.toeval() < .4) this.k.los('hond', v * .6, { pan: p, dof: 2400 }); } else if (b.uur > 4.5 && b.uur < 8 && huizen > 3) this.k.los('haan', v, { pan: p, dof: 5200 }); else if (w.zee > .12 && this.toeval() < .75) this.k.los('meeuw', v * 1.1, { pan: p, dof: 8000 }); else { const q = this.toeval(); if (q < .3 && huizen > 5) this.k.los('hond', v * .55, { pan: p, dof: 2800 }); else if (q < .62 && (b.jaarT < .2 || b.jaarT > .72 || this.groen(b) > .3)) this.k.los('kraai', v * .6, { pan: p, dof: 5200 }); else if (q < .75 && huizen > 3) this.k.los('haan', v * .5, { pan: p, dof: 2600 }); } } }
  }
  /** Zet het beeld op 1 zodra het bliksemt; wie het tekent, zet hem weer terug. */ flits = 0;
}

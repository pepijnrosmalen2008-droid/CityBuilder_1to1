import { Dekking, Gebouw, GebouwType, heeftDek, info } from '../../src/core/gebouwen';
import { V2, dist2 } from '../../src/core/math';
import { Rng } from '../../src/core/rng';
import type { WegType } from '../../src/core/wegen';
import { Spel } from '../../src/spel';
import { wegenVan } from '../../src/simulatie/koers';
import { TIJDPERKKOSTEN } from '../../src/simulatie/kroon';
import { TECHNIEKEN } from '../../src/simulatie/rijk';
import { KUSTEN, KUSTLIJST, Vracht } from '../../src/simulatie/verreis';
import { rechtenVan, STANDLIJST } from '../../src/simulatie/standen';
import { zoekOever, zoekPlek } from '../../src/simulatie/steden';

// Een speler die gewoon zijn best doet: legt straten, wijst kavels aan, bouwt wat er ontbreekt, onderzoekt, leidt op en antwoordt
// op gezanten. Hij gebruikt alleen wat een speler ook kan. Zo is te meten hoe een spel verloopt, en waar het vastloopt.
export class Speler {
  rng: Rng; midden: V2; log: string[] = []; mist: Record<string, number> = {}; private wacht: Record<string, number> = {};
  constructor(readonly s: Spel, /** Hoeveel van de mannen onder de wapenen gaat. */ public leger = .035) { this.rng = new Rng(s.w.seed ^ 0x9e1); this.midden = { ...s.begin }; }
  get w() { return this.s.w; }
  get r() { return this.s.r; }
  aantal(t: GebouwType) { let n = 0; for (const g of this.w.gebouwen.values()) if (g.type === t) n++; return n; }
  private zeg(t: string) { this.log.push(`${this.w.jaar}-${this.w.maand + 1} ${t}`); }

  private ver() { return 520 + this.w.haarden * .09; }

  // ─── Straten en kavels ───
  private vrij(z: 'wonen' | 'ambacht') { let n = 0; for (const k of this.w.kavels.alle.values()) if (k.zone === z && !k.gebouw) n++; return n; }
  /** Een zijstraat haaks op een bestaande weg, waar veel ruimte is en dicht bij het midden. */
  straat(type: WegType = 'weg'): boolean {
    const w = this.w, N = w.net, K = w.kaart; let best: { pts: V2[]; s: number } | null = null; const kn = [...N.knopen.values()].filter(k => dist2(k, this.midden) < this.ver());
    for (let p = 0; p < 90 && kn.length; p++) { const k = kn[Math.floor(this.rng.next() * kn.length)], e = N.wegen.get(k.wegen[0]); if (!e || k.wegen.length > 3) continue; const a = N.knopen.get(e.a)!, b = N.knopen.get(e.b)!, h = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2 * (this.rng.next() < .5 ? 1 : -1), L = 70 + this.rng.next() * 90, pts: V2[] = []; for (let d = 0; d <= L; d += 14) pts.push({ x: k.x + Math.sin(h) * d, z: k.z + Math.cos(h) * d });
      let s = 0; for (const q of pts.slice(2)) { if (!K.binnen(q.x, q.z, 30) || K.hoogte(q.x, q.z) < 1.4 || K.helling(q.x, q.z) > .32) { s = -9; break; } const v = N.wegBij(q, 40); s += v ? v.d / 40 - .3 : 1; if (w.gebouwenBij(q.x, q.z, 30).some(g => g.type !== 'huis')) s -= .8; } s -= dist2(pts[pts.length - 1], this.midden) / 260; if (s > (best?.s ?? .6) && !N.keur(pts, type).fout) best = { pts, s }; }
    if (!best) return false; const u = w.legWeg(best.pts, type); if (u.ok) this.zeg('straat'); return u.ok;
  }
  /** Rond het midden wonen, met om de zoveel kavels een stukje ambacht. */
  bestem(z: 'wonen' | 'ambacht', n: number) { const L = [...this.w.kavels.alle.values()].filter(k => k.zone === 'vrij' && !k.gebouw && dist2(k, this.midden) < this.ver() + 40).sort((a, b) => dist2(a, this.midden) - dist2(b, this.midden)); if (z === 'ambacht') L.reverse(); let i = 0; for (const k of L) { if (i >= n) break; if (z === 'ambacht') { const b = this.w.kavels.buur(k); if (!b || b.zone !== 'vrij') continue; this.w.bestem(b, z); i++; } this.w.bestem(k, z); i++; } return i; }

  // ─── Bouwen ───
  bouw(t: GebouwType, bij: V2 = this.midden, r = 420): boolean {
    const w = this.w, T = info(t); if (w.goud > T.goud * 1.5 + 300) { const k = w.mk.tekort(T.mat ?? {}); if (k && k.goud < 200 + w.goud * .22) w.mk.koopTekort(T.mat ?? {}, T.goud + 150); } if (w.heeft(T.goud, T.mat)) { this.mist[t] = (this.mist[t] ?? 0) + 1; return false; } if ((this.wacht[t] ?? 0) > w.tel) return false; let p = T.plek === 'oever' ? zoekOever(w, t, bij, 700) : zoekPlek(w, t, bij, r);
    if (!p && T.plek && T.plek !== 'oever') { const d = this.vindplek(t); if (d && this.spoor(d)) p = zoekPlek(w, t, d, 120); }
    const u = p ? w.plaats(t, p.x, p.z, p.rot) : null; if (!u?.ok) { this.wacht[t] = w.tel + 1200; this.mist[`plek ${t}`] = (this.mist[`plek ${t}`] ?? 0) + 1; return false; } const g = w.gebouwen.get(u.id!)!; if (!g.knoop) { const d = { x: g.x, z: g.z }; this.spoor(d, 24); } this.zeg(T.naam); return true;
  }
  /** Een huis dat iets mist: daar moet het gebouw komen, niet nog een keer in het midden. */
  private zonder(d: Dekking): V2 { const L: Gebouw[] = []; for (const g of this.w.gebouwen.values()) if (g.type === 'huis' && g.staat === 'klaar' && !heeftDek(g, d)) L.push(g); return L.length ? L[Math.floor(this.rng.next() * L.length)] : this.midden; }
  private vindplek(t: GebouwType): V2 | null { const w = this.w; let b: V2 | null = null, bs = .3; for (let i = 0; i < 260; i++) { const a = this.rng.next() * 6.283, d = 60 + this.rng.next() * 640, x = this.midden.x + Math.sin(a) * d, z = this.midden.z + Math.cos(a) * d; if (!w.kaart.binnen(x, z, 40)) continue; const s = w.plekWaarde(t, x, z) - d / 1400; if (s > bs && !w.keur(t, x, z, 0)) { bs = s; b = { x, z }; } } return b; }
  /** Een pad van het net naar een plek. */
  private spoor(d: V2, tot = 6): boolean { const w = this.w, K = [...w.net.knopen.values()].map(k => ({ k, d: dist2(k, d) })).sort((a, b) => a.d - b.d).slice(0, 40); if (K[0] && K[0].d < 26) return true; for (const { k, d: L } of K) { const n = Math.max(1, Math.round((L - tot) / 14)), pts: V2[] = []; for (let i = 0; i <= n; i++) { const f = i / n * (L - tot) / L; pts.push({ x: k.x + (d.x - k.x) * f, z: k.z + (d.z - k.z) * f }); } if (w.legWeg(pts, 'pad').ok) return true; } return false; }

  /** Een kleine ring om de burcht; waar een weg erdoorheen gaat komt een poort. */
  private muur() { const b = this.w.kaart.burcht; for (let p = 0; p < 40; p++) { const R = 60 + p * 4, a = this.rng.next() * 6.28, pts: V2[] = []; for (let i = 0; i < 12; i++) pts.push({ x: b.x + Math.sin(a + i / 12 * 6.283) * R, z: b.z + Math.cos(a + i / 12 * 6.283) * R }); const u = this.w.legMuur(pts, true); if (u.ok) { this.zeg('muur'); return; } this.mist['muur: ' + u.reden] = (this.mist['muur: ' + u.reden] ?? 0) + 1; } this.mist.muur = (this.mist.muur ?? 0) + 1; }

  // ─── Elke halve maand ───
  beurt() {
    const { w, r } = this, s = w.stat, V = w.voorraad, B = w.haarden, dek = (d: Dekking) => s.dekking[d] ?? 0; const u = r.uitgaven?.bind(r); void u;
    if (r.keuze) { const K = r.keuze.g.keuzes; const P = K.findIndex(q => /Sticht een post/.test(q.tekst) && !q.kan?.(w, r)); if (P >= 0) r.kies(P); else if (r.keuze.g.id === 'landdag') r.kies(Math.floor(this.rng.next() * K.length)); else for (let i = 0; i < K.length; i++) if (!K[i].kan?.(w, r)) { r.kies(i); break; } r.keuze = null; }
    const o = r.koers.open(); if (o) { const K = wegenVan(o), k = K[Math.floor(this.rng.next() * K.length)]; r.koers.kies(k); this.zeg(`kiest ${k}`); } for (const k of r.koers.van(0)) if (!r.koers.magDaad(k) && w.goud > 2600) r.koers.daad(k); const vrij = r.vorsten().find(h => !h.huwelijk && h.relatie > 30 && r.d.paar(h.id)); if (vrij && w.goud > 1400) r.actie(vrij, 'huwelijk');
    // Verre reizen en de standen.
    if (r.vr.reizen.length < r.vr.plekken() && r.vr.kapiteins.length) { const L = KUSTLIJST.filter(k => r.vr.weet[k] && KUSTEN[k].eeuw <= r.tijdperk && !r.vr.reizen.some(o => o.kust === k)).map(k => ({ k, n: r.vr.rust(k) * r.vr.stuk(k) / r.vr.duur(k) })).sort((a, b) => b.n - a.n); for (const { k } of L) { const n = Math.min(3, 1 + Math.floor(w.goud / Math.max(1, r.vr.kosten({ schepen: 1, vracht: 'ruil' }).goud) / 3)), p = { kust: k, schepen: n, kapitein: r.vr.kapiteins[0].id, vracht: 'ruil' as Vracht }, c = r.vr.kosten(p); if (w.goud < c.goud * 2) break; w.mk.koopTekort(c.mat, c.goud * 1.4); if (!r.vr.vaar(p)) { this.zeg(`vaart naar ${KUSTEN[k].naam}`); break; } } } for (const p of r.vr.posten) if (w.goud > r.vr.postKosten(p.kust, p.stand + 1).goud * 4) r.vr.breidUit(p.kust, p.stand < 3 ? 'stand' : 'fort');
    if (r.sd.actief) for (const q of STANDLIJST) if (r.sd.gunst[q] < 30) { const k = rechtenVan(q).find(o => !r.sd.magGeven(o)); if (k && this.rng.next() < .1) { r.sd.geef(k); this.zeg(`geeft ${k}`); } }
    // Onderzoek en tijdperk.
    if (!r.onderzoek) { const k = TECHNIEKEN.filter(t => r.kan(t)).sort((a, b) => a.kosten - b.kosten)[0]; if (k) r.onderzoek = k.id; } { const k = TIJDPERKKOSTEN[r.tijdperk + 1]; if (k && r.k.ontdekt() > 4 && w.goud > k.goud * 1.25) w.mk.koopTekort(k.mat, k.goud); } if (!r.k.magOpweg()) { r.k.gaVerder(); this.zeg('op weg naar het volgende tijdperk'); }
    // Genoeg eten gaat voor.
    const mnd = s.voedselMnd, boer = this.aantal('boerderij'), inBouw = [...w.gebouwen.values()].filter(g => g.staat === 'bouw' && !g.kavel).length; if (inBouw > 2 + B / 900) return;
    const wens: (() => boolean)[] = []; const wil = (t: GebouwType, als: boolean, d?: Dekking) => { if (als) wens.push(() => { const T = info(t); if (d && B > 260 && !w.heeft(0, T.mat) && w.goud < T.goud && w.goud > T.goud * .35) { spaart = true; return false; } return !spaart && this.bouw(t, d ? this.zonder(d) : this.midden, d && t !== 'put' ? 300 : d ? 120 : 420); }); }; let spaart = false;
    const houtnood = V.hout < 70; wil('houthakker', this.aantal('houthakker') < 1 + B / 1100 || (houtnood && this.aantal('houthakker') < 2 + B / 420)); wil('boerderij', boer < 1 || (mnd < 7 && boer < 2 + B / 130)); wil('molen', this.aantal('molen') < Math.max(boer ? 1 : 0, boer / 5) && V.graan > 60);
    wil('put', dek('water') < .93, 'water'); wil('markt', B > 160 && dek('markt') < .85, 'markt'); wil(B > 1400 ? 'kerk' : 'kapel', B > 180 && dek('geloof') < .85, 'geloof'); wil('steengroeve', B > 120 && V.steen < 300 && this.aantal('steengroeve') < 1 + B / 1500); wil('herberg', B > 240 && dek('vermaak') < .8, 'vermaak');
    wil('school', B > 340 && dek('onderwijs') < .6, 'onderwijs'); wil('hospitaal', B > 600 && dek('zorg') < .6, 'zorg'); wil('wachttoren', B > 380 && dek('veiligheid') < .6, 'veiligheid'); wil('raadhuis', B > 900 && !this.aantal('raadhuis'), 'markt');
    if (!spaart) { wil('ijzermijn', B > 420 && V.ijzer < 80 && this.aantal('ijzermijn') < 1 + B / 2200); wil('visserij', B > 200 && this.aantal('visserij') < B / 700 && mnd < 14); wil('schaapskooi', B > 260 && this.aantal('schaapskooi') < B / 900); wil('graanschuur', B > 450 && this.aantal('graanschuur') < B / 1600); wil('pakhuis', B > 450 && this.aantal('pakhuis') < B / 1500); wil('haven', B > 700 && this.aantal('haven') < 1 + (B > 3000 ? 2 : 0)); wil('kazerne', B > 800 && !this.aantal('kazerne')); wil('schietbaan', B > 1100 && !this.aantal('schietbaan')); wil('stal', B > 1600 && !this.aantal('stal')); wil('universiteit', B > 2500 && !this.aantal('universiteit')); wil('kathedraal', B > 4000 && !this.aantal('kathedraal')); wil('fontein', B > 1500 && w.goud > 1200 && this.aantal('fontein') < B / 900); wil('plantsoen', B > 700 && w.goud > 700 && this.aantal('plantsoen') < B / 300); }
    let n = 0; for (const f of wens) { if (n >= 2) break; if (f()) n++; }
    // Ruimte om te groeien.
    if (this.vrij('wonen') < 10 + B / 90) { if (this.bestem('wonen', 14) < 8 && w.goud > 90) for (let i = 0; i < 3; i++) if (this.straat(B > 1200 && V.steen > 300 ? 'straat' : 'weg')) break; } if (this.vrij('ambacht') < 6 + B / 260) this.bestem('ambacht', 6);
    if (B > 500 && !w.muren.some(m => m.dicht) && w.goud > 260 && V.steen > 150) this.muur();
    // Burcht en leger.
    if (w.goud > 900) { const k = w.breidBurchtUit(); if (k.ok) this.zeg('burcht uitgebreid'); } const wil2 = B * this.leger; if (B > 380 && r.w.soldaten + r.l.inOpleiding() < wil2 && w.goud > 250) { const e = (['ridder', 'zwaard', 'boog', 'speer'] as const).find((q, i) => (i > 2 || this.rng.next() < .4) && !r.l.werf(q, q === 'ridder' ? 3 : 8)); if (e) this.zeg(`leidt ${e} op`); }
  }
  /** Speelt een aantal maanden, met elke halve maand een beurt. */
  speel(maanden: number) { for (let i = 0; i < maanden * 300; i++) { this.w.stap(); this.r.stap(); while (this.r.o.teBeslissen.length) this.r.o.laatVechten(this.r.o.teBeslissen[0]); if (i % 150 === 75) this.beurt(); } }
}
